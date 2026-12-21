/** @jest-environment jsdom */
import { handleNav as explorerNav, replaceVarAndGenerateLink as explorerPreview } from '../components/Links';
import { handleNav as logExplorerNav, replaceVarAndGenerateLink as logExplorerPreview } from '../../logExplorer/components/Links';
import replaceLinkVariables from './replaceLinkVariables';

jest.mock('@/App', () => ({ basePrefix: '/flashcat' }));
jest.mock('@/components/IconFont', () => () => null);
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: jest.fn() }));

const message = 'time="2026-11-26T23:59:39+08:00" level=info msg="结束指标抓取, 当前时间: +0800 CST m=+1485882.652146651"';
const expectedSearch = 'message:"time=\\"2026-11-26T23:59:39+08:00\\" level=info msg=\\"结束指标抓取, 当前时间: +0800 CST m=+1485882.652146651\\""';
const template = '$local_url/log/explorer?data_source_name=aliyun-sls&query=message%3A%22${message}%22&mode=raw&power_sql=false';
const range = { start: 1795536000, end: 1795708799 };

describe.each([
  ['explorer', explorerNav, explorerPreview],
  ['logExplorer', logExplorerNav, logExplorerPreview],
] as const)('%s drilldown links', (_, navigate, preview) => {
  let open: jest.SpyInstance;
  beforeEach(() => {
    open = jest.spyOn(window, 'open').mockImplementation(() => null);
  });
  afterEach(() => jest.restoreAllMocks());

  it('escapes the reported SLS message and preserves URL characters and time bounds', () => {
    navigate(`${template}&start=$__from&end=$__to`, { message }, range);
    const url = new URL(open.mock.calls[0][0]);
    expect(open.mock.calls[0][1]).toBe('_blank');
    expect(url.pathname).toBe('/flashcat/log/explorer');
    expect(url.searchParams.get('query')).toBe(expectedSearch);
    expect(url.searchParams.get('start')).toBe('1795536000000');
    expect(url.searchParams.get('end')).toBe('1795708799000');
  });

  it('uses the same escaping for preview and navigation', () => {
    navigate(template, { message }, range);
    expect(preview(template, { message })).toBe(open.mock.calls[0][0]);
    expect(new URL(preview(template, { message })).searchParams.get('query')).toBe(expectedSearch);
  });

  it('encodes values after field extraction and parameter mapping', () => {
    const link = '$local_url/log/explorer?data_source_name=aliyun-sls&$__mapping_para__';
    const extracts = [{ field: 'payload', newField: 'message', reg: '^prefix:(.*)$' }];
    const mappings = [{ field: 'hostname', op: '=~', v: '^test$', str: 'query=message%3A%22${message}%22&mode=raw' }];
    const raw = { hostname: 'test', payload: `prefix:${message}` };
    navigate(link, raw, range, extracts, mappings);
    expect(new URL(open.mock.calls[0][0]).searchParams.get('query')).toBe(expectedSearch);
    expect(preview(link, raw, extracts, mappings)).toBe(open.mock.calls[0][0]);
  });

  it('keeps special characters inside an external URL parameter', () => {
    const value = 'Post "https://host/path?a=1&b=2#part" C:\\logs\\a + 50% %2B $host ${other}\n下一行';
    navigate('https://example.com/search?q=${message}&source=logs#result', { message: value }, range);
    const url = new URL(open.mock.calls[0][0]);
    expect(url.searchParams.get('q')).toBe(value);
    expect(Array.from(url.searchParams.keys())).toEqual(['q', 'source']);
    expect(url.hash).toBe('#result');
  });
});

describe('replaceLinkVariables', () => {
  it.each(['${message}', '$message', '%24%7Bmessage%7D'])('supports %s in encoded SLS templates', (variable) => {
    const link = `/log/explorer?data_source_name=aliyun-sls&query=message%3A%22${variable}%22`;
    const url = new URL(replaceLinkVariables(link, { message }), 'http://localhost');
    expect(url.searchParams.get('query')).toBe(expectedSearch);
  });

  it('escapes backslashes before quotes and does not interpolate inserted dollar signs', () => {
    const value = 'path=C:\\logs\\ "a&b#c+50%" $message ${hostname}';
    const url = new URL(replaceLinkVariables('/log/explorer?data_source_name=aliyun-sls&query=message:"${message}"', { message: value }), 'http://localhost');
    expect(url.searchParams.get('query')).toBe('message:"path=C:\\\\logs\\\\ \\"a&b#c+50%\\" $message ${hostname}"');
    expect(url.hash).toBe('');
  });

  it.each([
    '/log/explorer?data_source_name=elasticsearch&query=message:"${message}"',
    '/log/explorer?data_source_name=aliyun-sls&mode=sql&query=message:"${message}"',
    '/log/explorer?data_source_name=aliyun-sls&power_sql=true&query=message:"${message}"',
    'https://example.com/search?data_source_name=aliyun-sls&query=message:"${message}"',
  ])('does not apply SLS escaping to %s', (link) => {
    expect(new URL(replaceLinkVariables(link, { message }), 'http://localhost').searchParams.get('query')).toBe(`message:"${message}"`);
  });

  it('does not escape a whole query variable or SQL after an unquoted pipe', () => {
    const query = 'message:"hello" | select * from log';
    expect(new URL(replaceLinkVariables('/log/explorer?data_source_name=aliyun-sls&query=${query}', { query }), 'http://localhost').searchParams.get('query')).toBe(query);
    const link = '/log/explorer?data_source_name=aliyun-sls&query=*%20%7C%20select%20%22${column}%22';
    expect(new URL(replaceLinkVariables(link, { column: 'a\\b' }), 'http://localhost').searchParams.get('query')).toBe('* | select "a\\b"');
  });

  it('handles escaped quotes and pipes within a search literal', () => {
    const query = 'message:"prefix \\"quoted\\" | ${message}"';
    const link = `/log/explorer?data_source_name=aliyun-sls&query=${encodeURIComponent(query)}`;
    expect(new URL(replaceLinkVariables(link, { message: 'say "hi"' }), 'http://localhost').searchParams.get('query')).toBe('message:"prefix \\"quoted\\" | say \\"hi\\""');
  });

  it('preserves exact field keys, nested paths and falsy values', () => {
    const link = '/search?exact=${a.b}&nested=$a.c&zero=$zero&flag=${flag}&empty=${empty}';
    const url = new URL(replaceLinkVariables(link, { 'a.b': 'exact+', a: { b: 'wrong', c: 'nested&' }, zero: 0, flag: false, empty: '' }), 'http://localhost');
    expect(Object.fromEntries(url.searchParams)).toEqual({ exact: 'exact+', nested: 'nested&', zero: '0', flag: 'false', empty: '' });
  });

  it('preserves URL templates without field variables and full URL/path placeholders', () => {
    const link = '/search?q=a%2Bb%20c&empty=&flag#section';
    expect(replaceLinkVariables(link, {})).toBe(link);
    expect(replaceLinkVariables('${url}', { url: 'https://example.com/?a=1&b=2' })).toBe('https://example.com/?a=1&b=2');
    expect(replaceLinkVariables('/dashboards/${id}?view=1', { id: 123 })).toBe('/dashboards/123?view=1');
  });

  it('preserves Doris macros while replacing field variables', () => {
    const link = '/log/explorer?data_source_name=doris&query=select%20*%20where%20$__timeFilter(time)%20and%20host=%27${host}%27';
    const url = new URL(replaceLinkVariables(link, { host: 'host+1' }, ['__timeFilter']), 'http://localhost');
    expect(url.searchParams.get('query')).toBe("select * where $__timeFilter(time) and host='host+1'");
  });
});
