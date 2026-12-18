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
