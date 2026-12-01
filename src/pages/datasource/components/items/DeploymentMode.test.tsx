/** @jest-environment jsdom */
import React from 'react';
import { Form, Input } from 'antd';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import DorisForm from '@/plugins/doris/Datasource/Form';
import ElasticsearchForm from '../../Datasources/ElasticSearch/Form';
import { getEdgeQueryStatus, getServerClusters } from '../../services';
import {
  centerAddressValidation,
  getDeploymentMode,
  getElasticsearchUrls,
  getPrometheusAddress,
  internalAddressValidation,
  normalizeDeploymentValues,
  type DeploymentDatasource,
} from '../../utils/deploymentMode';
import DeploymentModeSection, { useDeploymentMode } from './DeploymentMode';
import EdgeQuerySwitch from './EdgeQuerySwitch';
import HTTP, { HTTPAddress } from './HTTP';

let mockIsPro = true;
jest.mock('@/utils/constant', () => ({
  get IS_PRO() {
    return mockIsPro;
  },
}));
jest.mock('../../services', () => ({ getEdgeQueryStatus: jest.fn(), getServerClusters: jest.fn() }));
jest.mock('../../Form', () => ({ useGlobalState: () => ['save', jest.fn()] }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

beforeEach(() => {
  mockIsPro = true;
  jest.mocked(getEdgeQueryStatus).mockReset().mockResolvedValue({ featureEnabled: true, clusters: {} });
  jest.mocked(getServerClusters).mockResolvedValue(['edge-cluster']);
});

it.each<[DeploymentDatasource, Record<string, unknown>, string]>([
  ['prometheus', {}, 'default'],
  ['prometheus', { write_addr: 'https://write' }, 'default'],
  ['prometheus', { internal_addr: 'http://edge' }, 'edge'],
  ['elasticsearch', { use_edge: true }, 'edge'],
  ['elasticsearch', { deployment_mode: 'edge', use_edge: false }, 'edge'],
  ['elasticsearch', { internal_urls: ['http://es-edge'] }, 'edge'],
  ['elasticsearch', { internal_urls: [] }, 'default'],
  ['elasticsearch', { deployment_mode: 'default', internal_urls: ['http://es-edge'] }, 'default'],
  ['doris', { 'doris.addr': 'center:9030' }, 'default'],
  ['doris', { 'doris.internal_addr': 'edge:9030' }, 'edge'],
  ['doris', { deployment_mode: 'default', 'doris.internal_addr': 'old:9030' }, 'default'],
])('restores the deployment mode for %s with %o', (type, settings, expected) => {
  expect(getDeploymentMode(type, settings)).toBe(expected);
});

function PromForm({ settings = {}, centerUrl = 'http://center', onFinish }: { settings?: Record<string, unknown>; centerUrl?: string; onFinish: jest.Mock }) {
  const [form] = Form.useForm();
  const { initialValues, mode, queryViaEdge } = useDeploymentMode(form, 'prometheus', { settings });
  return (
    <Form form={form} initialValues={{ ...initialValues, http: { url: centerUrl } }} onFinish={(values) => onFinish(normalizeDeploymentValues('prometheus', values))}>
      <DeploymentModeSection form={form} type='prometheus' />
      <HTTP>
        {mode === 'edge' && <EdgeQuerySwitch form={form} />}
        <HTTPAddress label='Center URL' validation={centerAddressValidation()} />
        {mode === 'edge' && (
          <Form.Item name={['settings', 'internal_addr']} {...internalAddressValidation('Enter a reachable address')}>
            <Input aria-label='Internal address' />
          </Form.Item>
        )}
      </HTTP>
      <Form.Item name={['settings', 'write_addr']}>
        <Input aria-label='Remote Write URL' />
      </Form.Item>
      <button type='submit' disabled={queryViaEdge}>
        Test
      </button>
      <button type='submit'>Save</button>
    </Form>
  );
}

it('clears forwarding and the submitted internal address on return to default, while preserving Remote Write', async () => {
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(<PromForm settings={{ use_edge: true, internal_addr: 'http://edge', write_addr: 'http://write' }} onFinish={onFinish} />);

  expect(screen.getByRole('radio', { name: 'form.edge_mode' })).toBeChecked();
  expect(await screen.findByRole('switch')).toBeChecked();
  expect(screen.getByRole('button', { name: 'Test' })).toBeDisabled();
  await user.click(screen.getByRole('radio', { name: 'form.default_mode' }));
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Internal address')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Test' }));
  await waitFor(() =>
    expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ settings: { deployment_mode: 'default', use_edge: false, internal_addr: '', write_addr: 'http://write' } })),
  );

  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  expect(screen.getByRole('switch')).not.toBeChecked();
  expect(screen.getByLabelText('Internal address')).toHaveValue('http://edge');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(onFinish).toHaveBeenLastCalledWith(
      expect.objectContaining({ settings: { deployment_mode: 'edge', use_edge: false, internal_addr: 'http://edge', write_addr: 'http://write' } }),
    ),
  );
});

it('supports an edge address without exposing or submitting the professional forwarding option in the open-source edition', async () => {
  mockIsPro = false;
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(<PromForm settings={{ internal_addr: 'http://edge', use_edge: true }} onFinish={onFinish} />);
  expect(screen.getByRole('radio', { name: 'form.edge_mode' })).toBeChecked();
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  expect(getEdgeQueryStatus).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Test' }));
  await waitFor(() =>
    expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ settings: { deployment_mode: 'edge', internal_addr: 'http://edge', write_addr: undefined } })),
  );
});

it.each([{}, { internal_addr: '   ', write_addr: 42 }])('restores namespaced Prometheus addresses when the primary fields are unusable (%o)', async (settings) => {
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(<PromForm settings={{ ...settings, 'prometheus.internal_addr': ' http://old-edge ', 'prometheus.write_addr': 'http://old-write' }} onFinish={onFinish} />);
  expect(screen.getByRole('radio', { name: 'form.edge_mode' })).toBeChecked();
  expect(screen.getByLabelText('Internal address')).toHaveValue('http://old-edge');
  expect(screen.getByLabelText('Remote Write URL')).toHaveValue('http://old-write');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({ settings: { deployment_mode: 'edge', use_edge: false, internal_addr: 'http://old-edge', write_addr: 'http://old-write' } }),
    ),
  );
});

it.each(['internal_addr', 'write_addr'] as const)('prefers a usable unprefixed Prometheus %s', (key) => {
  expect(getPrometheusAddress({ [key]: ' http://current ', [`prometheus.${key}`]: 'http://older' }, key)).toBe('http://current');
});

it('validates the address for the active query route as the user changes forwarding and addresses', async () => {
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(<PromForm settings={{ deployment_mode: 'edge' }} centerUrl='' onFinish={onFinish} />);
  const center = screen.getByLabelText('Center URL');
  const centerItem = center.closest('.ant-form-item');
  const internal = screen.getByLabelText('Internal address');
  const toggle = screen.getByRole('switch');
  const save = screen.getByRole('button', { name: 'Save' });
  expect(toggle.closest('.datasource-address')).toBeNull();
  expect(toggle.closest('.datasource-section')).toContainElement(center);
  expect(toggle.compareDocumentPosition(center) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  await user.click(save);
  await waitFor(() => expect(centerItem).toHaveClass('ant-form-item-has-error'));
  await user.click(toggle);
  await user.click(save);
  expect(await screen.findByText('Enter a reachable address')).toBeVisible();
  await waitFor(() => expect(centerItem).not.toHaveClass('ant-form-item-has-error'));
  expect(onFinish).not.toHaveBeenCalled();

  await user.type(internal, 'http://edge:9090');
  await user.click(save);
  await waitFor(() =>
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({
        http: expect.objectContaining({ url: '' }),
        settings: expect.objectContaining({ use_edge: true, internal_addr: 'http://edge:9090' }),
      }),
    ),
  );

  await user.clear(internal);
  await user.type(center, 'http://shared:9090');
  await user.click(save);
  expect(await screen.findByText('Enter a reachable address')).toBeVisible();
  expect(onFinish).toHaveBeenCalledTimes(1);
  await user.click(toggle);
  await user.click(save);
  await waitFor(() =>
    expect(onFinish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        http: expect.objectContaining({ url: 'http://shared:9090' }),
        settings: expect.objectContaining({ use_edge: false, internal_addr: '' }),
      }),
    ),
  );

  await user.clear(center);
  await user.type(internal, 'http://edge:9090');
  await user.click(save);
  await waitFor(() => expect(centerItem).toHaveClass('ant-form-item-has-error'));
  expect(onFinish).toHaveBeenCalledTimes(2);
});

it('uses the stored Elasticsearch nodes or restores a legacy single URL into the editable list', () => {
  expect(getElasticsearchUrls({ urls: ['http://es1', 'http://es2'], url: 'http://old' })).toEqual(['http://es1', 'http://es2']);
  expect(getElasticsearchUrls({ urls: [], url: 'http://old' })).toEqual(['http://old']);
  expect(getElasticsearchUrls()).toEqual([]);
});

it('requires the internal Doris FE address for forwarding and the center address for direct queries', async () => {
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(
    <MemoryRouter>
      <DorisForm data={{ name: 'test-doris', cluster_name: 'edge-cluster', settings: { use_edge: true, 'doris.addr': 'center:9030' } }} onFinish={onFinish} />
    </MemoryRouter>,
  );
  const save = screen.getByRole('button', { name: 'save_btn' });
  const center = screen.getByLabelText('form.doris_center_addr');
  const internal = screen.getByLabelText('form.doris_internal_addr');
  await user.click(save);
  expect(await screen.findByText('form.edge_address_required')).toBeVisible();
  expect(onFinish).not.toHaveBeenCalled();
  await user.clear(center);
  await user.type(internal, 'edge:9030');
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  expect(onFinish.mock.calls[0][0].settings).toMatchObject({ 'doris.addr': '', 'doris.internal_addr': 'edge:9030', use_edge: true });
  await user.click(screen.getByRole('switch', { name: 'form.edge_query' }));
  await user.click(save);
  await waitFor(() => expect(center.closest('.ant-form-item')).toHaveClass('ant-form-item-has-error'));
  expect(onFinish).toHaveBeenCalledTimes(1);
});

function renderElasticsearch(http: { url?: string; urls?: string[] }, settings: Record<string, unknown>) {
  const onFinish = jest.fn();
  render(
    <MemoryRouter>
      <ElasticsearchForm data={{ name: 'test-es', cluster_name: 'edge-cluster', http, settings }} onFinish={onFinish} />
    </MemoryRouter>,
  );
  return onFinish;
}

it('edits the two Elasticsearch node lists independently and preserves them across forwarding changes', async () => {
  const user = userEvent.setup();
  const onFinish = renderElasticsearch({ urls: ['http://center-a', 'http://center-b'] }, { internal_urls: ['http://edge-a', 'http://edge-b'] });
  const center = () => screen.getAllByRole('textbox', { name: 'form.center_url' });
  const internal = () => screen.getAllByRole('textbox', { name: 'form.internal_url' });
  const save = screen.getByRole('button', { name: 'save_btn' });
  const toggle = screen.getByRole('switch', { name: 'form.edge_query' });
  expect(toggle.closest('.datasource-address')).toBeNull();
  expect(toggle.compareDocumentPosition(center()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(center()[1]).toHaveValue('http://center-b');
  expect(internal()[1]).toHaveValue('http://edge-b');
  await user.click(toggle);
  await user.click(screen.getAllByRole('button', { name: 'common:btn.delete URL (form.internal_url)' })[0]);
  await user.click(screen.getByRole('button', { name: 'common:btn.add URL (form.internal_url)' }));
  const addedItem = internal()[1].closest<HTMLElement>('.ant-form-item')!;
  addedItem.scrollIntoView = jest.fn();
  await user.click(save);
  await waitFor(() => expect(addedItem).toHaveTextContent('form.edge_address_required'));
  expect(onFinish).not.toHaveBeenCalled();
  await user.type(internal()[1], 'http://edge-c');
  await user.click(toggle);
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  expect(onFinish.mock.calls[0][0]).toMatchObject({
    http: { urls: ['http://center-a', 'http://center-b'] },
    settings: { deployment_mode: 'edge', use_edge: false, internal_urls: ['http://edge-b', 'http://edge-c'] },
  });

  await user.click(screen.getByRole('radio', { name: 'form.default_mode' }));
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(2));
  expect(onFinish.mock.calls[1][0].settings).not.toHaveProperty('internal_urls');
  expect(onFinish.mock.calls[1][0].http.urls).toEqual(['http://center-a', 'http://center-b']);
  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  expect(internal()[0]).toHaveValue('http://edge-b');
  expect(internal()[1]).toHaveValue('http://edge-c');
});

it('validates both Elasticsearch routes and omits blank rows and the retired legacy URL when saving', async () => {
  const user = userEvent.setup();
  const onFinish = renderElasticsearch({ url: 'http://legacy' }, { use_edge: true });
  const center = screen.getByRole('textbox', { name: 'form.center_url' });
  const internal = screen.getByRole('textbox', { name: 'form.internal_url' });
  const save = screen.getByRole('button', { name: 'save_btn' });
  const toggle = screen.getByRole('switch', { name: 'form.edge_query' });
  const centerItem = center.closest<HTMLElement>('.ant-form-item')!;
  centerItem.scrollIntoView = jest.fn();
  internal.closest<HTMLElement>('.ant-form-item')!.scrollIntoView = jest.fn();
  expect(center).toHaveValue('http://legacy');
  expect(internal).toHaveValue('');
  await user.clear(center);
  await user.click(save);
  expect(await screen.findByText('form.edge_address_required')).toBeVisible();
  await user.type(center, 'http://shared');
  await user.click(save);
  expect(await screen.findByText('form.edge_address_required')).toBeVisible();
  expect(onFinish).not.toHaveBeenCalled();

  await user.clear(center);
  await user.type(internal, 'http://private');
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  expect(onFinish.mock.calls[0][0]).toMatchObject({ http: { urls: [] }, settings: { internal_urls: ['http://private'], use_edge: true } });
  expect(onFinish.mock.calls[0][0].http).not.toHaveProperty('url');
  await user.click(toggle);
  await user.click(save);
  await waitFor(() => expect(centerItem).toHaveTextContent('form.url_required_msg'));
  expect(onFinish).toHaveBeenCalledTimes(1);
});
