import moment from 'moment';
import getFormattedRowData from './getFormattedRowData';
import type { TableData } from '@/pages/dashboard/transformations/types';
import type { IOverride } from '@/pages/dashboard/types';

type RowData = {
  [key: string]: string | number | null;
};

function createTableData(rows: RowData[]): TableData & { id: string; columns: string[]; rows: RowData[] } {
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  return {
    id: 'rawData',
    refId: 'rawData',
    columns,
    fields: columns.map((name) => ({
      name,
      type: 'string',
      values: rows.map((row) => row[name] ?? null),
      state: {},
    })),
    rows,
  };
}

const basePanelParams: Parameters<typeof getFormattedRowData>[1] = {
  cellOptions: { type: 'color-text', mode: 'basic', wrapText: false, valueDisplayMode: 'text' },
  options: {},
  overrides: [],
};

describe('TableNG getFormattedRowData', () => {
  it('tableData 为 undefined（activeIndex 越界）时返回空数组，不抛错', () => {
    expect(getFormattedRowData(undefined as unknown as Parameters<typeof getFormattedRowData>[0], basePanelParams)).toEqual([]);
    expect(getFormattedRowData(null as unknown as Parameters<typeof getFormattedRowData>[0], basePanelParams)).toEqual([]);
  });

  it('rows 不是数组时返回空数组', () => {
    const bad = { id: 'x', refId: 'x', columns: ['a'], fields: [], rows: undefined } as unknown as Parameters<typeof getFormattedRowData>[0];
    expect(getFormattedRowData(bad, basePanelParams)).toEqual([]);
  });

  it('数值行生成带 stat 的 TextObject，键与列一致', () => {
    const table = createTableData([
      { cpu: 10, mem: 20 },
      { cpu: 30, mem: 40 },
    ]);
    const result = getFormattedRowData(table, basePanelParams);

    expect(result).toHaveLength(2);
    expect(result[0].cpu.stat).toBe(10);
    expect(result[0].cpu.text).toBeDefined();
    expect(result[0].mem.stat).toBe(20);
    expect(result[1].cpu.stat).toBe(30);
    expect(Object.keys(result[0]).sort()).toEqual(['cpu', 'mem']);
  });

  it('null 值字段保留在行对象中', () => {
    const table = createTableData([{ host: 'web-01', status: null }]);
    const result = getFormattedRowData(table, basePanelParams);

    expect(result[0].host.stat).toBeDefined();
    // null 值不参与数值解析，仍保留字段键
    expect(result[0].status).toBeDefined();
  });

  it('字符串字段不解析为数值，保留原值展示', () => {
    const table = createTableData([{ message: 'request completed' }]);
    const result = getFormattedRowData(table, basePanelParams);

    expect(result[0].message.stat).toBeDefined();
    expect(result[0].message.value).toBe('request completed');
  });
});

test('列覆盖按本地时区显示日期，保留原始行、排序值和其它字段', () => {
  const raw = '2026-12-07T11:04:05.123+08:00';
  const table = createTableData([{ created: raw, message: raw }, { created: '2026-12-07T03:04:06Z' }]);
  const params = { ...basePanelParams, overrides: [{ matcher: { id: 'byName', value: 'created' }, properties: { standardOptions: { unit: 'datetimeIso' } } }] as IOverride[] };
  const [first, second] = getFormattedRowData(table, params);
  expect(first.created.text).toBe(moment(Date.UTC(2026, 11, 7, 3, 4, 5, 123)).format('YYYY-MM-DD HH:mm:ss'));
  expect(first.created.stat).toBeLessThan(second.created.stat as number);
  expect(first.message.value).toBe(raw);
  expect(table.rows[0].created).toBe(raw);
});

test('面板的日期单位支持空值和原文映射，列覆盖可以指定日期格式', () => {
  const raw = '2026-12-07T03:04:05.123Z';
  const [row] = getFormattedRowData(createTableData([{ created: raw, mapped: raw, empty: null }]), {
    ...basePanelParams,
    options: { standardOptions: { unit: 'datetimeIso' } },
    overrides: [
      { matcher: { id: 'byName', value: 'created' }, properties: { standardOptions: { unit: 'datetimeIso', dateFormat: 'HH:mm:ss.SSS' } } },
      { matcher: { id: 'byName', value: 'mapped' }, properties: { valueMappings: [{ type: 'textValue', match: { textValue: raw }, result: { text: '部署完成' } }] } },
    ],
  });
  expect(row.created.text).toBe(moment(Date.UTC(2026, 11, 7, 3, 4, 5, 123)).format('HH:mm:ss.SSS'));
  expect(row.mapped.text).toBe('部署完成');
  expect(row.empty.text).toBe('');
});
