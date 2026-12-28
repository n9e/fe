/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Form } from 'antd';

import { getLogsQuery } from '../services';
import Table from './Table';

jest.mock('../services', () => ({ getLogsQuery: jest.fn() }));
jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { mysql: 'mysql' } }));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: () => ({ start: 0, end: 1 }) }));
jest.mock('../globalState', () => ({ useGlobalState: () => [[], jest.fn()] }));
jest.mock('../components/HistoricalRecords', () => ({ setLocalQueryHistory: jest.fn() }));

const initialValues = { query: { query: 'select 1', range: { start: 'now-1h', end: 'now' } } } as const;
function Host({ flag }: { flag: string }) {
  const [form] = Form.useForm();
  return (
    <Form form={form} initialValues={initialValues}>
      <Form.Item name={['query', 'query']}>
        <input aria-label='sql' />
      </Form.Item>
      <Form.Item name={['query', 'range']}>
        <input />
      </Form.Item>
      <Table form={form} datasourceValue={7} refreshFlag={flag} setRefreshFlag={() => undefined} />
    </Form>
  );
}

it.each(['an empty answer', 'an error'])('keeps the newer rows when an older request comes back late with %s', async (kind) => {
  const calls: { resolve: (rows: unknown) => void; reject: (error: Error) => void }[] = [];
  (getLogsQuery as jest.Mock).mockReset().mockImplementation(() => new Promise((resolve, reject) => calls.push({ resolve, reject })));
  const { rerender } = render(<Host flag='a' />);
  rerender(<Host flag='b' />);
  const [older, newer] = calls.slice(-2);
  await act(async () => newer.resolve([{ data: [{ host: 'web-01' }] }]));
  await act(async () => (kind === 'an error' ? older.reject(new Error('too slow')) : older.resolve([])));
  expect(screen.getByText('web-01')).toBeInTheDocument();
  expect(screen.queryByText(/too slow/)).toBeNull();
});

it('does not send the text being typed while a query is running', async () => {
  let answer!: (rows: unknown) => void;
  (getLogsQuery as jest.Mock).mockReset().mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  render(<Host flag='a' />);
  const sent = (getLogsQuery as jest.Mock).mock.calls.length;
  fireEvent.change(screen.getByLabelText('sql'), { target: { value: 'select 1 fr' } });
  expect(getLogsQuery).toHaveBeenCalledTimes(sent);
  await act(async () => answer([{ data: [{ host: 'web-01' }] }]));
  expect(screen.getByText('web-01')).toBeInTheDocument();
});
