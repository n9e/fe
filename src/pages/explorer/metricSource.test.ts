import { metricSource } from './metricSource';

test('do not mount an explorer panel for an unresolved, inaccessible or mismatched target', () => {
  const sources = [
    { id: 6, plugin_type: 'prometheus' },
    { id: 9, plugin_type: 'tdengine' },
    { id: 12, plugin_type: 'prometheus', status: 'disabled' },
  ];
  expect(metricSource('', sources)).toBe(undefined);
  expect(metricSource('?data_source_id=6&prom_ql=up', sources)).toBe('prometheus');
  for (const search of [
    '?data_source_id=6&prom_ql=',
    '?data_source_id=6&prom_ql=up&prom_ql=down',
    '?data_source_id=6&prom_ql=up%7Bprobe_name%3D%22%24probe_name%22%7D',
    '?prom_ql=up',
    '?data_source_id=$datasource_id',
    '?data_source_id=0',
    '?data_source_id=12',
    '?data_source_id=3',
    '?data_source_id=6&data_source_id=9',
    '?data_source_id=9&prom_ql=up',
    '?data_source_id=6&data_source_name=tdengine',
  ])
    expect(metricSource(search, sources)).toBe(null);
});

test('probe fallback stays on the selected signal and task', () => {
  const sources = [{ id: 6, plugin_type: 'prometheus' }];
  const query = 'last_over_time(cdn_dns_request{probe_busigroup="g",probe_name="p"}[10m])';
  const url = '?data_source_id=6&probe_signal=cdn_dns_request&prom_ql=' + encodeURIComponent(query);
  expect(metricSource(url, sources)).toBe('prometheus');
  for (const invalid of [
    url + '&probe_signal=cdn_dns_request',
    url.replace('cdn_dns_request', 'ping_probe_result_code'),
    url.replace('probe_busigroup', 'other'),
    '?probe_signal=cdn_dns_request',
  ])
    expect(metricSource(invalid, sources)).toBe(null);
});
