/**
 * Client side of the release notes service that replaced Headway.
 *
 * A browser must ask at most once a day, and the request carries no browser or
 * user id.
 */
const RELEASE_NOTES_URL = 'https://play.n9e.io/api/release';
const CACHE_KEY = 'n9e-release-notes-cache';
const SEEN_KEY = 'n9e-release-notes-seen';
const READ_KEY = 'n9e-release-notes-read';
const REQUEST_TIMEOUT = 10 * 1000;
const RETRY_INTERVAL = 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
// A new day starts at midnight in UTC+8.
const DAY_OFFSET = 8 * 60 * 60 * 1000;
const MAX_STORED_IDS = 50;

export interface ReleaseNote {
  id: string;
  title: string;
  date: string;
  category: '' | 'feat' | 'improvement' | 'fix';
  summary: string;
  content: string;
  url: string;
  headway_ids?: number[];
}

export interface ReleaseNotesData {
  changelog_url: string;
  entries: ReleaseNote[];
}

interface CacheItem {
  nextRequestAt: number;
  data?: ReleaseNotesData;
}

function readJSON<T>(key: string): T | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function getNextDay(now: number) {
  return (Math.floor((now + DAY_OFFSET) / DAY) + 1) * DAY - DAY_OFFSET;
}

async function request(lang: string, version: string): Promise<ReleaseNotesData> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    // Not utils/request: that one attaches the login token and reports errors to the user.
    const res = await fetch(`${RELEASE_NOTES_URL}?${new URLSearchParams({ lang, version })}`, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data?.entries)) {
      throw new Error('unexpected response');
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

const pending: { [contentLang: string]: Promise<ReleaseNotesData | undefined> | undefined } = {};

/** Returns the cached notes, asking the service first when today's request has not been made yet. Never rejects. */
export function loadReleaseNotes(lang: string, version: string): Promise<ReleaseNotesData | undefined> {
  // The service has Chinese and English only, so other languages share one cache entry.
  const contentLang = lang === 'zh_CN' ? 'zh_CN' : 'en_US';
  const inFlight = pending[contentLang];
  if (inFlight) {
    return inFlight;
  }

  const now = Date.now();
  const cached = readJSON<{ [contentLang: string]: CacheItem }>(CACHE_KEY)?.[contentLang];
  const save = (item: CacheItem) => writeJSON(CACHE_KEY, { ...readJSON<{ [contentLang: string]: CacheItem }>(CACHE_KEY), [contentLang]: item });

  // nextRequestAt is never more than a day ahead, unless the clock was changed.
  if (cached && now < cached.nextRequestAt && cached.nextRequestAt - now <= DAY) {
    return Promise.resolve(cached.data);
  }
  // Saved before the request, so that other tabs do not send it too and a failure is not retried on every page.
  // Without storage the limit cannot be kept, so do not ask at all.
  if (!save({ nextRequestAt: now + RETRY_INTERVAL, data: cached?.data })) {
    return Promise.resolve(undefined);
  }

  const result = request(lang, version)
    .then((data) => {
      save({ nextRequestAt: getNextDay(now), data });
      return data;
    })
    .catch(() => cached?.data)
    .finally(() => {
      delete pending[contentLang];
    });
  pending[contentLang] = result;
  return result;
}

export type MarkType = 'seen' | 'read';

const STORAGE_KEYS: Record<MarkType, string> = { seen: SEEN_KEY, read: READ_KEY };

/** What Headway remembered, so that upgrading does not turn old notes into new ones. */
function getHeadwayMarks(type: MarkType, entries: ReleaseNote[]) {
  try {
    const ids = ['7XMr1J', 'yB4rM7'].flatMap((account) => (localStorage.getItem(`HW_${type}Items[${account}]`) || '').split(','));
    return entries.filter((entry) => entry.headway_ids?.some((id) => ids.includes(String(id)))).map((entry) => entry.id);
  } catch {
    return [];
  }
}

export function getMarks(type: MarkType, entries: ReleaseNote[]): string[] {
  const marks = readJSON<string[]>(STORAGE_KEYS[type]);
  return Array.isArray(marks) ? marks : getHeadwayMarks(type, entries);
}

export function addMarks(type: MarkType, entries: ReleaseNote[], ids: string[]): string[] {
  const marks = Array.from(new Set([...getMarks(type, entries), ...ids])).slice(-MAX_STORED_IDS);
  writeJSON(STORAGE_KEYS[type], marks);
  return marks;
}
