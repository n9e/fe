/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { notifyFieldTopNumberChange } from '@/pages/logExplorer/utils/useFieldTopNumber';
import { LOGS_OPTIONS_CACHE_KEY } from '../../../constants';
import { getFieldTopTerms } from '../../../services';
import FieldsSidebar from './index';

jest.mock('@/components/TimeRangePicker', () => ({ parseRange: () => ({ start: 1000, end: 2000 }) }));
jest.mock('@/pages/logExplorer/components/Guidance', () => ({ FieldsHelp: () => null }));
jest.mock('@/utils/constant', () => ({ PRIMARY_COLOR: '#666', DatasourceCateEnum: { doris: 'doris' } }));
jest.mock('@fc-components/es-query', () => ({ buildESQueryFromKuery: () => ({ filter: [] }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, args?: { n?: number }) => (key === 'field_values_topn.title' ? `Top ${args?.n}` : key) }) }));
jest.mock('../../../services', () => ({
  getESVersion: jest.fn().mockResolvedValue('8.12.0'),
  getFieldTopTerms: jest.fn().mockResolvedValue([{ label: 'api', value: 0.5 }]),
}));

const key = `${LOGS_OPTIONS_CACHE_KEY}@options`;
afterEach(() => localStorage.removeItem(key));

it('refreshes the same field and uses the validated N for both the title and terms aggregation', async () => {
  localStorage.setItem(key, JSON.stringify({ topNumber: '12' }));
  render(
    <Form initialValues={{ datasourceValue: 1, query: { syntax: 'lucene', index: 'logs-*', date_field: 'ts' } }}>
      <Form.Item name='datasourceValue' hidden>
        <input />
      </Form.Item>
      <Form.Item name='query' hidden>
        <input />
      </Form.Item>
      <FieldsSidebar
        data={[{ field: 'service', type: 'text', indexable: true }]}
        organizeFields={[]}
        setOrganizeFields={jest.fn()}
        loading={false}
        onValueFilter={jest.fn()}
        executeQuery={jest.fn()}
        requestParams={{ from: 0, limit: 20, reverse: false }}
      />
    </Form>,
  );

  async function checkTerms(size: number, call: number) {
    fireEvent.click(screen.getByTitle('service'));
    await waitFor(() => expect(getFieldTopTerms).toHaveBeenCalledTimes(call));
    expect(await screen.findByText(`Top ${size}`)).toBeInTheDocument();
    const [id, body, options] = (getFieldTopTerms as jest.Mock).mock.calls[call - 1];
    const aggName = `top${size}_service_keyword`;
    expect(id).toBe(1);
    expect(options).toEqual({ aggName, field: 'service.keyword', size });
    expect(JSON.parse(body.trim().split('\n')[1]).aggs[aggName].terms).toMatchObject({ field: 'service.keyword', size });
  }

  await checkTerms(5, 1);
  localStorage.setItem(key, JSON.stringify({ topNumber: 10000 }));
  act(notifyFieldTopNumberChange);
  await checkTerms(100, 2);
});
