/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import Querybuilder from '@/pages/dashboard/Variables/EditModal/Querybuilder';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import { useGlobalState } from '@/pages/dashboard/globalState';
import { getLogFields } from './logOptions';

jest.mock('@/App', () => ({ CommonStateContext: React.createContext({ datasourceList: [] }) }));
jest.mock('@/pages/dashboard/globalState', () => ({ useGlobalState: jest.fn(() => [undefined]) }));
jest.mock('@/pages/dashboard/utils', () => ({}));
jest.mock('@/components/TimeRangePicker', () => ({}));
jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { prometheus: 'prometheus', elasticsearch: 'elasticsearch', ck: 'ck' } }));
jest.mock('@/plugins/clickHouse', () => ({}));
jest.mock('@/plugins/elasticsearch', () => ({}));
jest.mock('@/plugins/prometheus', () => ({}));
jest.mock('./logOptions', () => ({ getLogFields: jest.fn(async () => []) }));

test.each(['victorialogs', 'loki'])('%s preserves the query while a datasource variable is unresolved', async (cate) => {
  const query = { field: 'host', query: 'existing filter' };
  const source: IVariable = { type: 'datasource', name: 'source', definition: cate, datasource: { cate }, value: 12 };
  const saved = jest.fn();
  const failed = jest.fn();
  const view = (variables: IVariable[]) => (
    <Form preserve={false} initialValues={{ datasource: { cate, value: '${source}' }, query }} onFinish={saved} onFinishFailed={failed}>
      <Form.Item name={['datasource', 'cate']} hidden>
        <input />
      </Form.Item>
      <Form.Item name={['datasource', 'value']} hidden>
        <input />
      </Form.Item>
      <Querybuilder variables={variables} />
      <button type='submit'>Save</button>
    </Form>
  );
  jest.clearAllMocks();
  const { rerender } = render(view([]));
  await screen.findByText(/Invalid datasource/);
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(failed).toHaveBeenCalledTimes(1));
  expect(saved).not.toHaveBeenCalled();
  expect(getLogFields).not.toHaveBeenCalled();

  rerender(view([source]));
  await screen.findByDisplayValue(query.field);
  expect(getLogFields).not.toHaveBeenCalled();
  fireEvent.change(screen.getByDisplayValue(query.query), { target: { value: 'edited filter' } });
  rerender(view([]));
  await screen.findByText(/Invalid datasource/);
  rerender(view([source]));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(saved).toHaveBeenCalledWith(expect.objectContaining({ query: { field: 'host', query: 'edited filter' } })));
  const range = { start: 'now-1h', end: 'now' };
  (useGlobalState as jest.Mock).mockReturnValue([range]);
  rerender(view([source]));
  await waitFor(() => expect(getLogFields).toHaveBeenCalledWith(cate, 12, range));
  (useGlobalState as jest.Mock).mockReturnValue([undefined]);
});
