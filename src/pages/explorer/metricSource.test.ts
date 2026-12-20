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
