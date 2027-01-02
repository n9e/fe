/** @jest-environment jsdom */
import React from 'react';
import { Form, Modal } from 'antd';
import type { FormInstance } from 'antd';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import LokiBuilder from '@/plugins/loki/ExplorerNG/Builder';
import VictoriaLogsBuilder from '@/plugins/victorialogs/ExplorerNG/Builder';
import LogQueryEditor from './index';

jest.mock('@/utils/constant', () => ({ SIZE: 8, alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), DatasourceCateEnum: { loki: 'loki', victorialogs: 'victorialogs' } }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: () => ({ start: 1000, end: 5000 }) }));
jest.mock('@/components/DocumentDrawer', () => () => null);
jest.mock('@/components/UsageDocs', () => () => null);
jest.mock('@/pages/dashboard/Variables/utils/replaceTemplateVariables', () => ({}));
jest.mock('@/plugins/loki/ExplorerNG/services', () => ({ getLabelNames: async () => [], getLabelValues: async () => [], getParsedFields: async () => [] }));
jest.mock('@/plugins/victorialogs/ExplorerNG/services', () => ({ getFieldNames: async () => [], getFieldValues: async () => [] }));
jest.mock('@/plugins/loki/ExplorerNG/Main/LogQLInput', () => ({ value }: { value: string }) => <textarea readOnly value={value} />);

const cases = [
  { cate: 'loki', query: '{host="host_a"}', mode: 'raw', builderConfig: { raw: { labels: [{ id: 'a', label: 'host', op: '=', value: 'host_a' }], limit: 42 } } },
  {
    cate: 'victorialogs',
    query: '*\n| stats count() as count',
    mode: 'timeSeries',
    builderConfig: { metric: { filters: [], aggregations: [{ id: 'a', func: 'count', alias: 'count' }] } },
  },
] as const;
afterEach(() => Modal.destroyAll());

function renderTableQuery(cate: 'loki' | 'victorialogs', target: { query?: { query: string; mode?: string; limit?: number }; resultType?: string }, type = 'tableNG') {
  let form!: FormInstance;
  function Editor() {
    const [instance] = Form.useForm();
    form = instance;
    return (
      <Form form={form} initialValues={{ type, targets: [{ refId: 'A', ...target }] }}>
        <Form.Item name='type' hidden>
          <input />
        </Form.Item>
        <LogQueryEditor cate={cate} range={{ start: 'now-1h', end: 'now' }} datasourceValue={1} />
      </Form>
    );
  }
  render(<Editor />);
  return () => form.getFieldValue(['targets', 0, 'query']);
}

test.each(cases)('$cate allows replacing a non-default limit and resets an empty input on blur', ({ cate }) => {
  const current = renderTableQuery(cate, { query: { query: 'test', mode: 'raw', limit: 200 } });
  const input = screen.getByRole('spinbutton') as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '' } });
  expect(input.value).toBe('');
  expect(current().limit).toBe(200);
  fireEvent.change(input, { target: { value: '300' } });
  fireEvent.blur(input);
  expect(current().limit).toBe(300);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.blur(input);
  expect(input.value).toBe('500');
  expect(current().limit).toBe(500);
});

test.each(['table', 'tableNG'])('%s uses the runtime fallback for saved queries without mode', (type) => {
  renderTableQuery('loki', { query: { query: 'count_over_time({job="api"}[1m])' } }, type);
  expect(screen.queryByRole('spinbutton')).toBeNull();
  expect(screen.getByText('mode.statistical_charts').closest('label')?.classList.contains('ant-segmented-item-selected')).toBe(true);
});

test.each(cases)('$cate defaults an empty table query to raw logs', ({ cate }) => {
  renderTableQuery(cate, {});
  expect(screen.getByRole('spinbutton')).toBeTruthy();
});

test('the saved logs result type also selects raw mode outside a table', () => {
  renderTableQuery('victorialogs', { query: { query: '*' }, resultType: 'logs' }, 'timeseries');
  expect(screen.getByRole('spinbutton')).toBeTruthy();
});

test.each(cases)('$cate keeps the explorer preview, execute and pin controls outside the dashboard', async ({ cate, mode, query, builderConfig }) => {
  const Builder = cate === 'loki' ? LokiBuilder : VictoriaLogsBuilder;
  const onExecute = jest.fn();
  const onPreviewQL = jest.fn();
  const onClose = jest.fn();
  const setPinned = jest.fn();
  function Explorer() {
    const [visible, setVisible] = React.useState(false);
    return (
      <Form initialValues={{ datasourceValue: 1, query: { builder: builderConfig, limit: 42, range: { start: 'now-1h', end: 'now' } } }}>
        <Form.Item name='datasourceValue' hidden>
          <input />
        </Form.Item>
        <Form.Item name='query' hidden>
          <div />
        </Form.Item>
        <button type='button' onClick={() => setVisible(true)}>
          Open
        </button>
        <Builder
          visible={visible}
          mode={mode === 'raw' ? 'raw' : 'metric'}
          queryBuilderPinned={false}
          setQueryBuilderPinned={setPinned}
          onExecute={onExecute}
          onPreviewQL={onPreviewQL}
          onClose={onClose}
        />
      </Form>
    );
  }
  render(<Explorer />);
  fireEvent.click(screen.getByText('Open'));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByText('builder.preview_ql'));
  expect(onPreviewQL.mock.calls[0]?.[0]).toBe(query);
  expect(onExecute).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('builder.execute'));
  expect(onExecute.mock.calls[0]).toEqual(onPreviewQL.mock.calls[0]);
  fireEvent.click(screen.getByText('builder.pin'));
  expect(setPinned).toHaveBeenCalledWith(true);
});

test.each(cases)('$cate restores the saved builder and clears only this query after confirmation', async ({ cate, query, mode, builderConfig }) => {
  let form: FormInstance;
  const second = { editMode: 'code', query: 'other', mode: 'raw' };
  function Editor() {
    const [instance] = Form.useForm();
    form = instance;
    return (
      <Form
        form={instance}
        initialValues={{
          targets: [
            { refId: 'A', query: { mode, limit: 42, editMode: 'builder', query, builderConfig } },
            { refId: 'B', query: second },
          ],
        }}
      >
        <LogQueryEditor cate={cate} range={{ start: 'now-1h', end: 'now' }} datasourceValue={1} />
      </Form>
    );
  }
  const { container } = render(<Editor />);
  const first = within(container.querySelector<HTMLElement>('.n9e-collapse-item')!);
  const current = () => form.getFieldValue(['targets', 0, 'query']);
  fireEvent.click(first.getByText('query.open_log_builder'));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByText(mode === 'raw' ? 'mode.statistical_charts' : 'mode.raw_logs'));
  fireEvent.click(within(dialog).getByText('Cancel'));
  expect(current()).toMatchObject({ query, mode, builderConfig });
  fireEvent.click(first.getByText('query.open_log_builder'));
  fireEvent.click(within(await screen.findByRole('dialog')).getByText('OK'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(current()).toMatchObject({ query, mode, builderConfig });
  fireEvent.click(first.getByText('Code'));
  expect(current()).toMatchObject({ query, editMode: 'code' });
  fireEvent.click(first.getByText('Builder'));
  fireEvent.click(await screen.findByText('Cancel'));
  await waitFor(() => expect(screen.queryByText('query.reset_log_builder')).toBeNull());
  expect(current()).toMatchObject({ query, editMode: 'code' });
  fireEvent.click(first.getByText('Builder'));
  fireEvent.click(await screen.findByText('OK'));
  await waitFor(() => expect(current()).toMatchObject({ query: '', editMode: 'builder' }));
  expect(current().builderConfig).toBeUndefined();
  expect(form!.getFieldValue(['targets', 1, 'query'])).toEqual(second);
});
