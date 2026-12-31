/** @jest-environment jsdom */
import React from 'react';
import { act, render } from '@testing-library/react';
import { Form } from 'antd';

import { getDsQuery } from '../services';
import Graph from './Graph';

jest.mock('../services', () => ({ getDsQuery: jest.fn() }));
jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { mysql: 'mysql' } }));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: () => ({ start: 0, end: 1 }) }));
jest.mock('@/components/PromGraphCpt/components/GraphStandardOptions', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/dashboard/Renderer/Renderer/Timeseries', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/AdvancedSettings', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/HistoricalRecords', () => ({ setLocalQueryHistory: jest.fn() }));
jest.mock('../globalState', () => ({ useGlobalState: () => [[], jest.fn()] }));

const initialValues = { query: { query: 'select 1', range: { start: 'now-1h', end: 'now' }, keys: { valueKey: ['total'], labelKey: [] } } };
const setRefreshFlag = jest.fn();
function Host({ shown }: { shown: boolean }) {
  const [form] = Form.useForm();
  return (
    <Form form={form} initialValues={initialValues}>
      <Form.Item name='query'>
        <input />
      </Form.Item>
      {shown && <Graph form={form} datasourceValue={7} refreshFlag='a' setRefreshFlag={setRefreshFlag} />}
    </Form>
  );
}

it('leaves the run of the view that replaced it alone when its own answer comes late', async () => {
  let answer!: (series: unknown[]) => void;
  (getDsQuery as jest.Mock).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  const { rerender } = render(<Host shown />);
  expect(getDsQuery).toHaveBeenCalled();
  rerender(<Host shown={false} />);
  await act(async () => answer([]));
  expect(setRefreshFlag).not.toHaveBeenCalled();
});
