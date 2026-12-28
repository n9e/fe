/** @jest-environment jsdom */
import React from 'react';
import { Form, Input } from 'antd';
import { fireEvent, render, screen } from '@testing-library/react';

import * as parser from './parseSqlTimeseriesKeys';
import { SqlTimeseriesKeys, useSwitchToSqlTimeseries, withTableLabels } from './useSqlTimeseriesKeys';

afterEach(() => {
  jest.restoreAllMocks();
});

jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { elasticsearch: 'elasticsearch', opensearch: 'opensearch', doris: 'doris', ck: 'ck' } }));

function Fields() {
  const workspace = { assistEnabled: false };
  const onSwitch = useSwitchToSqlTimeseries(workspace);
  const vizType = Form.useWatch(['query', 'sqlVizType']);
  return vizType === 'timeseries' ? (
    <SqlTimeseriesKeys workspace={workspace}>{({ value, label }) => <output>{JSON.stringify({ value, label })}</output>}</SqlTimeseriesKeys>
  ) : (
    <button type='button' onClick={onSwitch}>
      Switch
    </button>
  );
}

it.each([
  ['elasticsearch', 'date_field', 'host.name'],
  ['opensearch', 'date_field', 'host.name'],
  ['doris', 'time_field', 'name'],
  ['ck', 'time_field', 'name'],
])('uses the same %s field names for defaults and suggestions', (datasourceCate, timeField, expectedLabel) => {
  const parse = jest.spyOn(parser, 'default');
  const sql = 'SELECT COUNT(DISTINCT user_id), COUNT(*) AS "total hits", SUM(bytes) AS total, created_at, host.name FROM logs host GROUP BY created_at, host.name';
  render(
    <Form initialValues={{ datasourceCate, query: { sql, sqlVizType: 'table', [timeField]: 'created_at' } }}>
      <Form.Item name='datasourceCate' hidden>
        <Input />
      </Form.Item>
      <Form.Item name={['query', timeField]} hidden>
        <Input />
      </Form.Item>
      <Form.Item name={['query', 'sql']} hidden>
        <Input />
      </Form.Item>
      <Form.Item name={['query', 'sqlVizType']} hidden>
        <Input />
      </Form.Item>
      <Form.Item name={['query', 'keys', 'valueKey']}>
        <Input aria-label='value' />
      </Form.Item>
      <Form.Item name={['query', 'keys', 'labelKey']}>
        <Input aria-label='label' />
      </Form.Item>
      <Fields />
    </Form>,
  );
  fireEvent.click(screen.getByRole('button'));
  if (datasourceCate === 'doris' || datasourceCate === 'ck') {
    expect(parse).toHaveBeenCalledWith(sql, expect.objectContaining({ dialect: datasourceCate === 'doris' ? 'doris' : 'clickhouse' }));
  }
  expect(screen.getByLabelText('value')).toHaveValue('total');
  expect(screen.getByLabelText('label')).toHaveValue(expectedLabel);
  expect(screen.getByRole('status')).toHaveTextContent(JSON.stringify({ value: ['total'], label: [expectedLabel] }));
});

it('does not reuse group-only value fields as labels', () => {
  const metadata = { mode: 'table', value_key: ['host'], label_key: [] };
  expect(withTableLabels(metadata, ['host'])).toEqual(metadata);
  expect(withTableLabels(metadata, ['host', 'created_at', 'CREATED_AT', 'host name', 'service'], 'created_at').label_key).toEqual(['service']);
  expect(metadata.label_key).toEqual([]);
});

it('keeps explicit labels returned by the builder', () => {
  const metadata = { mode: 'table', value_key: ['total'], label_key: ['region'] };
  expect(withTableLabels(metadata, ['host'])).toBe(metadata);
});

it('switches without inferred keys when the form has no query', () => {
  render(
    <Form>
      <Form.Item name={['query', 'sqlVizType']} hidden>
        <Input />
      </Form.Item>
      <Fields />
    </Form>,
  );
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('status')).toHaveTextContent('{"value":[],"label":[]}');
});

function renderQuery(sql: string, keys: { valueKey: string[]; labelKey: string[] }, datasourceCate = 'doris', sqlVizType = 'table') {
  const form = React.createRef<import('antd').FormInstance>();
  render(
    <Form ref={form} initialValues={{ datasourceCate, query: { sql, sqlVizType, keys, time_field: 'event_date' } }}>
      <Form.Item name={['query', 'sqlVizType']} hidden>
        <Input />
      </Form.Item>
      <Fields />
    </Form>,
  );
  if (sqlVizType === 'table') fireEvent.click(screen.getByRole('button'));
  return form.current?.getFieldValue(['query', 'keys']);
}

it.each(['doris', 'ck', 'elasticsearch', 'opensearch'])('replaces obsolete value and label fields on switching to %s time series', (cate) => {
  const sql = 'SELECT COUNT(*) AS cnt, event_severity FROM logs GROUP BY event_severity';
  expect(renderQuery(sql, { valueKey: ['uniq_cnt'], labelKey: ['old_label'] }, cate)).toEqual({ valueKey: ['cnt'], labelKey: ['event_severity'] });
});

it('keeps the current Doris group when only the metric alias changes', () => {
  const sql =
    'SELECT $__timeGroup(event_date, $__interval) AS time, COUNT(*) AS cnt, event_severity FROM db_insight_doris.ewall_event WHERE $__timeFilter(event_date) GROUP BY time, event_severity ORDER BY time ASC';
  expect(renderQuery(sql, { valueKey: ['uniq_cnt'], labelKey: ['event_severity'] })).toEqual({ valueKey: ['cnt'], labelKey: ['event_severity'] });
});

it('keeps valid manual columns in order and clears a removed group without a replacement', () => {
  expect(renderQuery('SELECT ts, bytes, duration FROM logs WHERE bytes > 0', { valueKey: ['duration', 'old', 'bytes'], labelKey: ['host'] })).toEqual({
    valueKey: ['duration', 'bytes'],
    labelKey: [],
  });
});

it.each(['SELECT count(', 'SELECT t.*, COUNT(*) AS cnt FROM logs t', 'SELECT *, COUNT(*) AS cnt FROM logs'])('preserves manual fields when outputs are uncertain for %s', (sql) => {
  const keys = { valueKey: ['bytes'], labelKey: ['host'] };
  expect(renderQuery(sql, keys)).toEqual(keys);
});

it('does not rewrite saved keys when opening a time series view directly', () => {
  const keys = { valueKey: ['saved'], labelKey: ['host'] };
  expect(renderQuery('SELECT COUNT(*) AS cnt FROM logs', keys, 'doris', 'timeseries')).toEqual(keys);
});
