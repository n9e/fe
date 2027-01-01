import type { ReleaseNote } from './storage';

const HOUR = 60 * 60 * 1000;
// 09:00 in UTC+8
const MORNING = Date.UTC(2026, 11, 31, 1);
const entry = (id: string, headway_ids?: number[]) => ({ id, title: id, headway_ids } as ReleaseNote);
const notes = (id: string) => ({ changelog_url: 'https://example.com', entries: [entry(id)] });

let store: { [key: string]: string };
let now: number;
let fetchMock: jest.Mock;

const reply = (body: unknown, ok = true) => fetchMock.mockResolvedValueOnce({ ok, json: async () => body });
// A fresh module is a freshly opened tab, localStorage is shared.
const openTab = () => {
  let mod: typeof import('./storage');
  jest.isolateModules(() => {
    mod = require('./storage');
  });
  return mod!;
};

beforeEach(() => {
  store = {};
  now = MORNING;
  fetchMock = jest.fn();
  Object.assign(globalThis, {
    fetch: fetchMock,
    localStorage: {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value;
      },
    },
  });
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('loadReleaseNotes', () => {
  it('sends only the language and version, without credentials', async () => {
    reply(notes('v1.0.0'));
    await openTab().loadReleaseNotes('zh_CN', 'v9.4.1');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://play.n9e.io/api/release?lang=zh_CN&version=v9.4.1');
    expect(options).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(options.headers).toBeUndefined();
  });

  it('asks once a day, counted in UTC+8', async () => {
    reply(notes('v1.0.0'));
    reply(notes('v2.0.0'));
    await openTab().loadReleaseNotes('zh_CN', 'v1');
    now = MORNING + 14.9 * HOUR;
    expect((await openTab().loadReleaseNotes('zh_CN', 'v1'))?.entries[0].id).toBe('v1.0.0');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    now = MORNING + 15 * HOUR;
    expect((await openTab().loadReleaseNotes('zh_CN', 'v1'))?.entries[0].id).toBe('v2.0.0');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends one request for pages and tabs opened at the same time', async () => {
    reply(notes('v1.0.0'));
    const tab = openTab();
    const results = await Promise.all([tab.loadReleaseNotes('zh_CN', 'v1'), tab.loadReleaseNotes('zh_CN', 'v1'), openTab().loadReleaseNotes('zh_CN', 'v1')]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results[1]?.entries).toHaveLength(1);
  });

  it('shares the English notes between the other languages', async () => {
    reply(notes('v1.0.0'));
    reply(notes('v1.0.0'));
    const tab = openTab();
    await tab.loadReleaseNotes('en_US', 'v1');
    await tab.loadReleaseNotes('ja_JP', 'v1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await tab.loadReleaseNotes('zh_CN', 'v1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['network error', () => fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))],
    ['HTML instead of JSON', () => fetchMock.mockResolvedValueOnce({ ok: true, json: () => Promise.reject(new SyntaxError()) })],
    ['JSON without entries', () => reply({ dat: null })],
    ['HTTP error', () => reply(notes('v2.0.0'), false)],
  ])('keeps the old notes and waits an hour after a failure: %s', async (_name, fail) => {
    reply(notes('v1.0.0'));
    await openTab().loadReleaseNotes('zh_CN', 'v1');
    now += 24 * HOUR;
    fail();
    expect((await openTab().loadReleaseNotes('zh_CN', 'v1'))?.entries[0].id).toBe('v1.0.0');
    now += 0.9 * HOUR;
    await openTab().loadReleaseNotes('zh_CN', 'v1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    now += 0.1 * HOUR;
    reply(notes('v2.0.0'));
    expect((await openTab().loadReleaseNotes('zh_CN', 'v1'))?.entries[0].id).toBe('v2.0.0');
  });

  it('does not ask when the limit cannot be stored', async () => {
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(await openTab().loadReleaseNotes('zh_CN', 'v1')).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recovers from a damaged cache and from a clock that was set back', async () => {
    store['n9e-release-notes-cache'] = '{oops';
    reply(notes('v1.0.0'));
    await openTab().loadReleaseNotes('zh_CN', 'v1');
    now -= 30 * 24 * HOUR;
    reply(notes('v2.0.0'));
    expect((await openTab().loadReleaseNotes('zh_CN', 'v1'))?.entries[0].id).toBe('v2.0.0');
  });
});

describe('marks', () => {
  const entries = [entry('v9.4.1'), entry('v9.3.0', [349098, 349097]), entry('v9.1.0', [343727, 343728])];

  it('takes over what Headway remembered, from either language account', () => {
    store['HW_seenItems[7XMr1J]'] = '343727,349098';
    store['HW_readItems[yB4rM7]'] = '343728';
    const { getMarks } = openTab();
    expect(getMarks('seen', entries)).toEqual(['v9.3.0', 'v9.1.0']);
    expect(getMarks('read', entries)).toEqual(['v9.1.0']);
  });

  it('starts empty for new users', () => {
    store['HW_readItems[7XMr1J]'] = '';
    expect(openTab().getMarks('read', [entry('v1.0.0', [0]), ...entries])).toEqual([]);
  });

  it('adds marks without duplicates and keeps them for the next visit', () => {
    store['HW_seenItems[7XMr1J]'] = '349098';
    expect(openTab().addMarks('seen', entries, ['v9.4.1', 'v9.3.0'])).toEqual(['v9.3.0', 'v9.4.1']);
    expect(openTab().getMarks('seen', entries)).toEqual(['v9.3.0', 'v9.4.1']);
  });
});
