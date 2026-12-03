/** @jest-environment jsdom */

import { requestWithSessionRetry } from './request';

jest.mock('@/App', () => ({ basePrefix: '/monitor' }));
jest.mock('@/utils/constant', () => ({ N9E_PATHNAME: 'n9e', AccessTokenKey: 'access_token' }));
jest.mock('@/components/ErrorWithDetail', () => () => null);

const savePath = '/monitor/api/n9e/config';
const refreshPath = '/monitor/api/n9e/auth/refresh';
const data = { ckey: 'password_policy', cval: '{"min_length":12,"max_length":20,"min_types":2}' };

function response(url: string, status: number, data: object): Response {
  return { url, status, clone: () => response(url, status, data), json: async () => data } as Response;
}

beforeEach(() => {
  localStorage.setItem('access_token', 'expired');
  localStorage.setItem('refresh_token', 'refresh');
});

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

test('401 refreshes the session and returns the result of retrying the original write', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(response(savePath, 401, {}))
    .mockResolvedValueOnce(response(refreshPath, 200, { err: '', dat: { access_token: 'new-access', refresh_token: 'new-refresh' } }))
    .mockResolvedValueOnce(response(savePath, 200, { err: '' }));

  await expect(requestWithSessionRetry('/api/n9e/config', { method: 'PUT', data })).resolves.toMatchObject({ success: true, err: '' });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([savePath, refreshPath, savePath]);
  expect(fetch.mock.calls[0][1]?.body).toBe(JSON.stringify(data));
  expect(fetch.mock.calls[2][1]?.body).toBe(JSON.stringify(data));
  expect(fetch.mock.calls[2][1]?.headers).toMatchObject({ Authorization: 'Bearer new-access' });
  expect(localStorage.getItem('refresh_token')).toBe('new-refresh');
});

test('failed refresh rejects the write without retrying or leaving the form page', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response(savePath, 401, {})).mockResolvedValueOnce(response(refreshPath, 401, {}));

  await expect(requestWithSessionRetry('/api/n9e/config', { method: 'PUT', data })).rejects.toMatchObject({ status: 401 });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([savePath, refreshPath]);
  expect(localStorage.getItem('access_token')).toBe('expired');
});
