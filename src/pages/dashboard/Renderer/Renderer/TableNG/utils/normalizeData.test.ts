import normalizeData from './normalizeData';
import type { DashboardSeries } from '../../../datasource/types';
import type { ITransformation } from '@/pages/dashboard/types';

const rawLogSeries = (): DashboardSeries[] => [
  { id: 'B-log-1', refId: 'B', metric: { host: 'web-01', message: 'request completed', level: 'info' }, data: [], mode: 'raw' },
  { id: 'B-log-2', refId: 'B', metric: { host: 'web-02', message: 'request failed', status: '500', level: 'error' }, data: [], mode: 'raw' },
];

const timeSeries = (): DashboardSeries[] => [
  { id: 'A-1', refId: 'A', metric: { instance: 'localhost:9090', job: 'node' }, data: [[1710000000, 1]], mode: 'timeSeries' },
  { id: 'A-2', refId: 'A', metric: { instance: 'localhost:9091', job: 'node' }, data: [[1710000000, 0]], mode: 'timeSeries' },
];

describe('TableNG normalizeData', () => {
  it('在混合时序和日志结果中为日志 RefID 生成表格行', () => {
    const data = normalizeData([
      {
        id: 'A-series',
        refId: 'A',
        metric: { instance: 'localhost:9090' },
        data: [[1710000000, 1]],
        mode: 'timeSeries',
      },
      {
        id: 'B-log-1',
        refId: 'B',
        metric: { host: 'web-01', message: 'request completed' },
        data: [],
        mode: 'raw',
      },
      {
        id: 'B-log-2',
        refId: 'B',
        metric: { host: 'web-02', message: 'request failed', status: '500' },
        data: [],
        mode: 'raw',
      },
    ]);

    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({
      id: '#A',
      refId: 'A',
      columns: ['__time', 'instance', '__value_#A'],
    });
    expect(data[0].rows).toEqual([
      {
        __time: 1710000000,
        instance: 'localhost:9090',
        '__value_#A': 1,
      },
    ]);
    expect(data[1]).toMatchObject({
      id: '#B',
      refId: 'B',
      columns: ['host', 'message', 'status'],
    });
    expect(data[1].rows).toEqual([
      {
        host: 'web-01',
        message: 'request completed',
        status: null,
      },
      {
        host: 'web-02',
        message: 'request failed',
        status: '500',
      },
    ]);
  });

  describe('按名称筛选字段', () => {
    const filter = (mode: 'include' | 'exclude', names: string[]): ITransformation => ({
      id: 'filterFieldsByName',
      options: { [mode]: { names } },
    });

    it('在整理字段前过滤新增标签，同一编号的两条原始读数各自保留', () => {
      const series = timeSeries().map((s) => ({ ...s, metric: { ...s.metric, entIndex: '11', entName: 'PSU 1', scrape_region: 'east' } }));
      const fields = ['entIndex', 'entName', '__value_#A'];
      const selection = filter('include', fields);
      const beforeOrganize = normalizeData(series, [selection]);
      expect(beforeOrganize[0].columns).toEqual(fields);
      const [result] = normalizeData(series, [
        selection,
        { id: 'organize', options: { fields, renameByName: { entIndex: '部件编号', entName: '名称', '__value_#A': '电源状态' } } },
      ]);
      expect(result.columns).toEqual(['部件编号', '名称', '电源状态']);
      expect(result.rows.map((r) => r['电源状态'])).toEqual([1, 0]);
    });

    it('按当前显示名精确排除，保留未选的新列和空值', () => {
      const series = rawLogSeries().map((s) => ({ ...s, metric: { ...s.metric, axb: 'keep' } }));
      const organize = { id: 'organize', options: { fields: ['host', 'status', 'axb'], renameByName: { host: 'a.b' } } };
      const [frame] = normalizeData(series, [organize, filter('exclude', ['a.b', 'absent'])]);
      expect(frame.columns).toEqual(['status', 'axb']);
      expect(frame.rows).toEqual([
        { status: null, axb: 'keep' },
        { status: '500', axb: 'keep' },
      ]);
    });

    it('逐帧筛选，保留帧标识、原始列序和统计值', () => {
      const series = [...timeSeries(), ...rawLogSeries()];
      const result = normalizeData(series, [filter('include', ['message', '__value_#A', 'instance'])]);
      expect(result.map((f) => [f.id, f.columns])).toEqual([
        ['#A', ['instance', '__value_#A']],
        ['#B', ['message']],
      ]);
      expect(result[0].fields[1].state.calcs).toMatchObject({ min: 0, max: 1, count: 2 });
      expect(normalizeData(series, [filter('include', ['message'])]).map((f) => f.refId)).toEqual(['B']);
      expect(normalizeData(series, [filter('include', ['absent'])])).toEqual([]);
    });

    it('空选择和禁用的转换均保留原始结果', () => {
      const series = timeSeries();
      const original = normalizeData(series);
      for (const step of [filter('include', []), filter('exclude', []), { id: 'filterFieldsByName', options: {} }, { ...filter('include', ['absent']), disabled: true }]) {
        expect(normalizeData(series, [step])).toEqual(original);
      }
    });
  });

  describe('Organize fields by name 转换', () => {
    it('对日志原始数据：重排 + 重命名 + 隐藏字段', () => {
      const transformations: ITransformation[] = [
        {
          id: 'organize',
          options: {
            fields: ['host', 'message', 'status', 'level'],
            indexByName: { status: 0, host: 1, message: 2, level: 3 },
            excludeByName: { level: true },
            renameByName: { host: 'hostname' },
          },
        },
      ];

      const data = normalizeData(rawLogSeries(), transformations);

      expect(data).toHaveLength(1);
      // 隐藏的 level 不应出现在列中
      expect(data[0].columns).toEqual(['status', 'hostname', 'message']);
      // 行数据与列保持一致，且字段被重命名
      expect(data[0].rows).toEqual([
        { status: null, hostname: 'web-01', message: 'request completed' },
        { status: '500', hostname: 'web-02', message: 'request failed' },
      ]);
    });

    it('对时序数据：按 indexByName 重排列', () => {
      const transformations: ITransformation[] = [
        {
          id: 'organize',
          options: {
            fields: ['__time', 'instance', 'job', '__value_#A'],
            indexByName: { '__value_#A': 0, instance: 1, job: 2, __time: 3 },
          },
        },
      ];

      const data = normalizeData(timeSeries(), transformations);

      expect(data).toHaveLength(1);
      expect(data[0].columns).toEqual(['__value_#A', 'instance', 'job', '__time']);
      expect(data[0].rows).toEqual([
        { '__value_#A': 1, instance: 'localhost:9090', job: 'node', __time: 1710000000 },
        { '__value_#A': 0, instance: 'localhost:9091', job: 'node', __time: 1710000000 },
      ]);
    });

    it('转换后保留帧 id，多帧场景下帧切换不丢失', () => {
      const series: DashboardSeries[] = [
        { id: 'A-1', refId: 'A', metric: { instance: 'a' }, data: [[1710000000, 1]], mode: 'timeSeries' },
        { id: 'B-1', refId: 'B', metric: { instance: 'b' }, data: [[1710000000, 2]], mode: 'timeSeries' },
      ];
      const transformations: ITransformation[] = [
        {
          id: 'organize',
          options: {
            fields: ['__time', 'instance', '__value_#A', '__value_#B'],
          },
        },
      ];

      const data = normalizeData(series, transformations);

      expect(data).toHaveLength(2);
      expect(data.map((item) => item.id)).toEqual(['#A', '#B']);
    });

    it('重命名后 columns 与 rows 的键保持一致（displayName 优先）', () => {
      const transformations: ITransformation[] = [
        {
          id: 'organize',
          options: {
            fields: ['host', 'message'],
            renameByName: { host: 'hostname', message: 'msg' },
          },
        },
      ];

      const data = normalizeData(rawLogSeries(), transformations);

      expect(data[0].columns).toEqual(['hostname', 'msg']);
      // 每一行的键必须与 columns 完全一致，供 ag-grid 按列取值
      for (const row of data[0].rows) {
        expect(Object.keys(row).sort()).toEqual(['hostname', 'msg']);
      }
    });

    it('fields 中未列出的字段会被丢弃（白名单语义）', () => {
      const transformations: ITransformation[] = [
        {
          id: 'organize',
          options: {
            fields: ['host', 'message'],
          },
        },
      ];

      const data = normalizeData(rawLogSeries(), transformations);

      expect(data[0].columns).toEqual(['host', 'message']);
      expect(data[0].rows).toEqual([
        { host: 'web-01', message: 'request completed' },
        { host: 'web-02', message: 'request failed' },
      ]);
    });

    it('fields 与当前数据字段不一致时只保留可匹配的字段，不抛错', () => {
      const transformations: ITransformation[] = [
        {
          id: 'organize',
          options: {
            fields: ['host', 'not_exists'],
          },
        },
      ];

      const data = normalizeData(rawLogSeries(), transformations);

      expect(data[0].columns).toEqual(['host']);
      expect(data[0].rows).toHaveLength(2);
    });
  });
});
