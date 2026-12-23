/** @jest-environment jsdom */
import React from 'react';
import { Form, Input } from 'antd';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import DocumentDrawer from '@/components/DocumentDrawer';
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
let mockIsEnt = true;
jest.mock('@/utils/constant', () => ({
  get IS_PRO() {
    return mockIsPro;
  },
  get IS_ENT() {
    return mockIsEnt;
  },
}));
jest.mock('@/App', () => ({ CommonStateContext: require('react').createContext({ darkMode: false }) }));
jest.mock('../../services', () => ({ getEdgeQueryStatus: jest.fn(), getServerClusters: jest.fn() }));
jest.mock('../../Form', () => ({ useGlobalState: () => ['save', jest.fn()] }));
jest.mock('@/components/DocumentDrawer', () => jest.fn());
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

beforeEach(() => {
  mockIsPro = true;
  mockIsEnt = true;
  jest.mocked(DocumentDrawer).mockReset();
  jest.mocked(getEdgeQueryStatus).mockReset().mockResolvedValue({ featureEnabled: true, clusters: {} });
  jest.mocked(getServerClusters).mockResolvedValue(['edge-cluster']);
});

it.each<[DeploymentDatasource, Record<string, unknown>, string]>([
  ['prometheus', {}, 'default'],
  ['prometheus', { write_addr: 'https://write' }, 'default'],
  ['prometheus', { internal_addr: 'http://edge' }, 'edge'],
  ['elasticsearch', { use_edge: true }, 'edge'],
  ['elasticsearch', { deployment_mode: 'default', use_edge: true }, 'edge'],
  ['elasticsearch', { deployment_mode: 'edge', use_edge: false }, 'default'],
  ['elasticsearch', { internal_urls: ['http://es-edge'] }, 'edge'],
  ['elasticsearch', { internal_urls: ['', '  '] }, 'default'],
  ['elasticsearch', { deployment_mode: 'default', internal_urls: ['http://es-edge'] }, 'edge'],
  ['doris', { 'doris.addr': 'center:9030' }, 'default'],
  ['doris', { 'doris.internal_addr': 'edge:9030' }, 'edge'],
  ['doris', { deployment_mode: 'default', 'doris.internal_addr': 'old:9030' }, 'edge'],
  ['doris', { deployment_mode: 'edge', 'doris.internal_addr': '  ' }, 'default'],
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
        {!queryViaEdge && <HTTPAddress label='Center URL' validation={centerAddressValidation()} />}
        {(!mockIsPro || mode === 'edge') && (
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
  render(<PromForm settings={{ deployment_mode: 'default', use_edge: true, internal_addr: 'http://edge', write_addr: 'http://write' }} onFinish={onFinish} />);

  expect(screen.getByRole('radio', { name: 'form.edge_mode' })).toBeChecked();
  expect(await screen.findByRole('switch')).toBeChecked();
  expect(screen.getByRole('button', { name: 'Test' })).toBeDisabled();
  await user.click(screen.getByRole('radio', { name: 'form.default_mode' }));
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Internal address')).not.toBeInTheDocument();
  const center = screen.getByLabelText('Center URL');
  expect(center).toHaveValue('http://center');
  await user.click(screen.getByRole('button', { name: 'Test' }));
  await waitFor(() => expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ settings: { use_edge: false, internal_addr: '', write_addr: 'http://write' } })));

  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  expect(screen.getByRole('switch')).not.toBeChecked();
  expect(screen.getByLabelText('Internal address')).toHaveValue('http://edge');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(onFinish).toHaveBeenLastCalledWith(expect.objectContaining({ settings: { use_edge: false, internal_addr: 'http://edge', write_addr: 'http://write' } })),
  );
});

it('hides the deployment mode card and professional forwarding option in the open-source edition while preserving internal_addr', async () => {
  mockIsPro = false;
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(<PromForm settings={{ deployment_mode: 'edge', internal_addr: 'http://edge', use_edge: true }} onFinish={onFinish} />);
  expect(screen.queryByRole('radio', { name: 'form.default_mode' })).not.toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: 'form.edge_mode' })).not.toBeInTheDocument();
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Internal address')).toHaveValue('http://edge');
  expect(getEdgeQueryStatus).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Test' }));
  await waitFor(() => expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ settings: { internal_addr: 'http://edge', write_addr: undefined } })));
  expect(onFinish.mock.calls[0][0].settings).not.toHaveProperty('deployment_mode');
  expect(onFinish.mock.calls[0][0].settings).not.toHaveProperty('use_edge');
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
    expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ settings: { use_edge: false, internal_addr: 'http://old-edge', write_addr: 'http://old-write' } })),
  );
});

it.each(['internal_addr', 'write_addr'] as const)('prefers a usable unprefixed Prometheus %s', (key) => {
  expect(getPrometheusAddress({ [key]: ' http://current ', [`prometheus.${key}`]: 'http://older' }, key)).toBe('http://current');
});

it('validates the address for the active query route as the user changes forwarding and addresses', async () => {
  const user = userEvent.setup();
  const onFinish = jest.fn();
  render(<PromForm settings={{ deployment_mode: 'edge' }} centerUrl='' onFinish={onFinish} />);
  expect(screen.getByRole('radio', { name: 'form.default_mode' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  const center = screen.getByLabelText('Center URL');
  const internal = screen.getByLabelText('Internal address');
  const toggle = screen.getByRole('switch');
  const save = screen.getByRole('button', { name: 'Save' });
  expect(toggle.closest('.datasource-address')).toBeNull();
  expect(toggle.closest('.datasource-section')).toContainElement(center);
  expect(toggle.compareDocumentPosition(center) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  await user.click(save);
  await waitFor(() => expect(center.closest('.ant-form-item')).toHaveClass('ant-form-item-has-error'));
  await user.type(center, 'http://old-center:9090');
  await user.click(toggle);
  expect(screen.queryByLabelText('Center URL')).not.toBeInTheDocument();
  await user.click(save);
  expect(await screen.findByText('Enter a reachable address')).toBeVisible();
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
  expect(onFinish.mock.calls[0][0].settings).not.toHaveProperty('deployment_mode');

  await user.clear(internal);
  await user.click(save);
  expect(await screen.findByText('Enter a reachable address')).toBeVisible();
  expect(onFinish).toHaveBeenCalledTimes(1);
  await user.click(toggle);
  const restoredCenter = screen.getByLabelText('Center URL');
  expect(restoredCenter).toHaveValue('http://old-center:9090');
  await user.clear(restoredCenter);
  await user.type(restoredCenter, 'http://shared:9090');
  await user.click(save);
  await waitFor(() =>
    expect(onFinish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        http: expect.objectContaining({ url: 'http://shared:9090' }),
        settings: expect.objectContaining({ use_edge: false, internal_addr: '' }),
      }),
    ),
  );

  await user.clear(restoredCenter);
  await user.type(internal, 'http://edge:9090');
  await user.click(save);
  await waitFor(() => expect(restoredCenter.closest('.ant-form-item')).toHaveClass('ant-form-item-has-error'));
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
      <DorisForm
        action='edit'
        submitLoading={false}
        data={{ name: 'test-doris', cluster_name: 'edge-cluster', settings: { use_edge: true, 'doris.addr': 'center:9030' } }}
        onFinish={onFinish}
      />
    </MemoryRouter>,
  );
  const save = screen.getByRole('button', { name: 'save_btn' });
  expect(screen.queryByLabelText('form.doris_center_addr')).not.toBeInTheDocument();
  const internal = screen.getByLabelText('form.doris_internal_addr');
  internal.closest<HTMLElement>('.ant-form-item')!.scrollIntoView = jest.fn();
  await user.click(save);
  expect(await screen.findByText('form.edge_address_required')).toBeVisible();
  expect(onFinish).not.toHaveBeenCalled();
  await user.type(internal, 'edge:9030');
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  expect(onFinish.mock.calls[0][0].settings).toMatchObject({ 'doris.addr': '', 'doris.internal_addr': 'edge:9030', use_edge: true });
  expect(onFinish.mock.calls[0][0].settings).not.toHaveProperty('deployment_mode');
  await user.click(screen.getByRole('switch', { name: 'form.edge_query' }));
  const center = screen.getByLabelText('form.doris_center_addr');
  const centerItem = center.closest<HTMLElement>('.ant-form-item')!;
  centerItem.scrollIntoView = jest.fn();
  expect(center).toHaveValue('center:9030');
  await user.clear(center);
  await user.click(save);
  await waitFor(() => expect(centerItem).toHaveClass('ant-form-item-has-error'));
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

it('preserves center Elasticsearch nodes across toggles and excludes them from Edge submissions', async () => {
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
  expect(screen.queryAllByRole('textbox', { name: 'form.center_url' })).toHaveLength(0);
  expect(screen.queryByRole('button', { name: 'common:btn.add URL (form.center_url)' })).not.toBeInTheDocument();
  await user.click(screen.getAllByRole('button', { name: 'common:btn.delete URL (form.internal_url)' })[0]);
  await user.click(screen.getByRole('button', { name: 'common:btn.add URL (form.internal_url)' }));
  const addedItem = internal()[1].closest<HTMLElement>('.ant-form-item')!;
  addedItem.scrollIntoView = jest.fn();
  await user.click(save);
  await waitFor(() => expect(addedItem).toHaveTextContent('form.edge_address_required'));
  expect(onFinish).not.toHaveBeenCalled();
  await user.type(internal()[1], 'http://edge-c');
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  expect(onFinish.mock.calls[0][0]).toMatchObject({
    http: { url: '', urls: [] },
    settings: { use_edge: true, internal_urls: ['http://edge-b', 'http://edge-c'] },
  });
  expect(onFinish.mock.calls[0][0].settings).not.toHaveProperty('deployment_mode');

  await user.click(toggle);
  expect(center()).toHaveLength(2);
  expect(center()[0]).toHaveValue('http://center-a');
  expect(center()[1]).toHaveValue('http://center-b');
  await user.clear(center()[0]);
  await user.type(center()[0], 'http://new-center');
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(2));
  expect(onFinish.mock.calls[1][0]).toMatchObject({
    http: { urls: ['http://new-center', 'http://center-b'] },
    settings: { use_edge: false, internal_urls: ['http://edge-b', 'http://edge-c'] },
  });

  await user.click(screen.getByRole('radio', { name: 'form.default_mode' }));
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(3));
  expect(onFinish.mock.calls[2][0].settings).not.toHaveProperty('internal_urls');
  expect(onFinish.mock.calls[2][0].http.urls).toEqual(['http://new-center', 'http://center-b']);
  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  expect(internal()[0]).toHaveValue('http://edge-b');
  expect(internal()[1]).toHaveValue('http://edge-c');
});

it('requires the Elasticsearch address for the active route and clears a legacy center URL on save', async () => {
  const user = userEvent.setup();
  const onFinish = renderElasticsearch({ url: 'http://legacy' }, { use_edge: true });
  expect(screen.queryByRole('textbox', { name: 'form.center_url' })).not.toBeInTheDocument();
  const internal = screen.getByRole('textbox', { name: 'form.internal_url' });
  const save = screen.getByRole('button', { name: 'save_btn' });
  const toggle = screen.getByRole('switch', { name: 'form.edge_query' });
  internal.closest<HTMLElement>('.ant-form-item')!.scrollIntoView = jest.fn();
  expect(internal).toHaveValue('');
  await user.click(save);
  expect(await screen.findByText('form.edge_address_required')).toBeVisible();
  expect(onFinish).not.toHaveBeenCalled();

  await user.type(internal, 'http://private');
  await user.click(save);
  await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
  expect(onFinish.mock.calls[0][0]).toMatchObject({ http: { url: '', urls: [] }, settings: { internal_urls: ['http://private'], use_edge: true } });
  await user.click(toggle);
  const center = screen.getByRole('textbox', { name: 'form.center_url' });
  expect(center).toHaveValue('http://legacy');
  await user.clear(center);
  const centerItem = center.closest<HTMLElement>('.ant-form-item')!;
  centerItem.scrollIntoView = jest.fn();
  await user.click(save);
  await waitFor(() => expect(centerItem).toHaveTextContent('form.url_required_msg'));
  expect(onFinish).toHaveBeenCalledTimes(1);
});

it('updates the cluster tooltip across default mode, edge mode, and query via Edge', async () => {
  const user = userEvent.setup();
  renderElasticsearch({ urls: ['http://center'] }, { deployment_mode: 'default' });
  const clusterHelpIcon = screen.getByText('form.cluster').closest('.datasource-section-title')!.querySelector<HTMLElement>('[role="img"]')!;

  await user.hover(clusterHelpIcon);
  expect(await screen.findByText('form.cluster_tip')).toBeInTheDocument();
  await user.unhover(clusterHelpIcon);

  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  await user.hover(clusterHelpIcon);
  expect(await screen.findByText('form.edge_mode_cluster_tip')).toBeInTheDocument();
  await user.unhover(clusterHelpIcon);

  const toggle = await screen.findByRole('switch', { name: 'form.edge_query' });
  await waitFor(() => expect(toggle).toBeEnabled());
  await user.click(toggle);
  await user.hover(clusterHelpIcon);
  expect(await screen.findByText('form.edge_cluster_tip')).toBeInTheDocument();
  await user.unhover(clusterHelpIcon);

  await user.click(screen.getByRole('radio', { name: 'form.default_mode' }));
  await user.hover(clusterHelpIcon);
  expect(await screen.findByText('form.cluster_tip')).toBeInTheDocument();
});

it('shows the edge mode doc link on the right only in edge mode and opens DocumentDrawer on click', async () => {
  const user = userEvent.setup();
  renderElasticsearch({ urls: ['http://center'] }, { deployment_mode: 'default' });

  expect(screen.queryByRole('button', { name: /form\.edge_mode_doc/ })).not.toBeInTheDocument();

  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  const docButton = screen.getByRole('button', { name: /form\.edge_mode_doc/ });
  expect(docButton).toBeVisible();
  expect(docButton.closest('.datasource-section-body')).not.toBeNull();
  expect(docButton.closest('.datasource-section-header')).toBeNull();
  expect(docButton.closest('[role="radiogroup"]')).toBeNull();

  await user.click(docButton);
  expect(DocumentDrawer).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'form.edge_mode_doc',
      type: 'iframe',
      documentPath: '/docs/content/flashcat/infrastructure/datasource/how-to-integrate-datasource-in-edge-mode/',
    }),
  );

  await user.click(screen.getByRole('radio', { name: 'form.default_mode' }));
  expect(screen.queryByRole('button', { name: /form\.edge_mode_doc/ })).not.toBeInTheDocument();
});

it('hides the edge mode doc link in non-enterprise editions', async () => {
  mockIsEnt = false;
  const user = userEvent.setup();
  renderElasticsearch({ urls: ['http://center'] }, { deployment_mode: 'default' });

  await user.click(screen.getByRole('radio', { name: 'form.edge_mode' }));
  expect(screen.queryByRole('button', { name: /form\.edge_mode_doc/ })).not.toBeInTheDocument();
});
