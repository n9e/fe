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

test('T14.02 event and explicit drilldown cannot both control the panel', () => {
  const sources = [{ id: 6, plugin_type: 'prometheus' }];
  expect(metricSource('?__event_id=123', sources)).toBe(undefined);
  for (const query of ['data_source_id=6&__event_id=123', 'data_source_id=6&prom_ql=up&__event_id=123', '__event_id=&data_source_id=6'])
    expect(metricSource('?' + query, sources)).toBe(null);
});

test('T14.01 probe fallback uses one exact source and protocol selector', () => {
  const sources = [{ id: 6, plugin_type: 'prometheus' }];
  const metric = 'net_response_probe_result_code';
  const query = 'last_over_time(' + metric + '{probe_name="n",probe_busigroup="g",protocol="tcp"}[10m])';
  const url = (q: string) => '?data_source_id=6&probe_signal=' + metric + '&prom_ql=' + encodeURIComponent(q);
  for (const q of [query, query.replace('tcp', 'udp')]) expect(metricSource(url(q), sources)).toBe('prometheus');
  for (const q of [query.replace('tcp', 'http'), query + ' or last_over_time(other{}[10m])', query.replace('protocol', 'other'), query.replace('probe_name=', 'probe_name=~')])
    expect(metricSource(url(q), sources)).toBe(null);
});
