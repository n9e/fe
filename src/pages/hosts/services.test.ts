/** @jest-environment jsdom */
import { getCategrafInstallMeta } from './services';

jest.mock('@/App', () => ({ basePrefix: '/monitor' }));
jest.mock('@/utils/constant', () => ({ IS_PLUS: false, AccessTokenKey: 'token' }));
jest.mock('@/utils/request', () => ({}));
jest.mock('@/store/common', () => ({}));

const response = (version: string) => ({
  ok: true,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify({ dat: { version } }),
});

it('shares a pending Categraf probe but refreshes the version on each subsequent open', async () => {
  const fetchMeta = jest.fn().mockResolvedValueOnce(response('v0.5.15')).mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce(response('v0.5.26'));
  global.fetch = fetchMeta;

  const initial = getCategrafInstallMeta();
  expect(getCategrafInstallMeta()).toBe(initial);
  await expect(initial).resolves.toMatchObject({ version: 'v0.5.15' });
  expect(fetchMeta).toHaveBeenCalledWith('/monitor/api/n9e/agents/categraf/meta', expect.objectContaining({ cache: 'no-store' }));

  await expect(getCategrafInstallMeta()).resolves.toBeNull();
  await expect(getCategrafInstallMeta()).resolves.toMatchObject({ version: 'v0.5.26' });
  expect(fetchMeta).toHaveBeenCalledTimes(3);
});
