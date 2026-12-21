/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { Router } from 'react-router-dom';
import { CommonStateContext, type ICommonState } from '@/App';
import { getAuthorizedDatasourceCates } from '@/components/AdvancedWrap/utils';
import * as appUtils from '@/utils';
import * as constants from '@/utils/constant';
import request from '@/utils/request';
import { useExplorerDatasources } from './index';

jest.mock('@/App', () => ({ CommonStateContext: require('react').createContext({}) }));
jest.mock('@/components/AdvancedWrap/utils', () => ({ getAuthorizedDatasourceCates: jest.fn() }));
jest.mock('@/utils', () => ({ __esModule: true, dynamicPackages: () => [] }));
jest.mock('@/utils/constant', () => ({ __esModule: true, IS_ENT: false, IS_PLUS: false }));
jest.mock('@/utils/request', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

type Scene = Parameters<typeof useExplorerDatasources>[0];
const categories = [
  { value: 'prometheus', type: ['metric'] },
  { value: 'tdengine', type: ['metric'] },
  { value: 'loki', type: ['logging'] },
  { value: 'ck', type: ['metric', 'logging'], graphPro: true },
];
function Query({ scene }: { scene: Scene }) {
  const { datasources, guide } = useExplorerDatasources(scene);
  return guide ?? <div data-sources={datasources.map((source) => source.plugin_type).join(',')}>query workspace</div>;
}

function setup(scene: Scene, types: string[] = [], options: { admin?: boolean } = {}) {
  const history = createMemoryHistory();
  const reloadDatasourceList = jest.fn();
  const page = (types: string[], groupedTypes = types) => {
    const datasourceList = types.map((plugin_type, id) => ({ id: id + 1, plugin_type }));
    const value = {
      datasourceList,
      groupedDatasourceList: Object.fromEntries(groupedTypes.map((type) => [type, datasourceList.filter((source) => source.plugin_type === type)])),
      datasourceCateOptions: categories,
      profile: { roles: options.admin === false ? [] : ['Admin'] },
      isPlus: constants.IS_PLUS,
      reloadDatasourceList,
    };
    return (
      <CommonStateContext.Provider value={value as unknown as ICommonState}>
        <Router history={history}>
          <Query scene={scene} />
        </Router>
      </CommonStateContext.Provider>
    );
  };
  const view = render(page(types));
  return { history, reloadDatasourceList, updateSources: (types: string[], groupedTypes = types) => view.rerender(page(types, groupedTypes)) };
}

beforeEach(() => {
  jest.mocked(request).mockReset().mockResolvedValue({ err: '', dat: [] });
  jest.mocked(getAuthorizedDatasourceCates).mockReturnValue(categories as ICommonState['datasourceCateOptions']);
});
afterEach(() => jest.restoreAllMocks());

it.each<[Scene, string[], boolean]>([
  ['metric', [], false],
  ['logging', [], false],
  ['prometheus', [], false],
  ['metric', ['loki'], false],
  ['prometheus', ['loki'], false],
  ['logging', ['loki'], true],
  ['metric', ['prometheus'], true],
  ['prometheus', ['prometheus'], true],
  ['logging', ['prometheus'], false],
  ['metric', ['tdengine'], true],
  ['prometheus', ['tdengine'], false],
  ['metric', ['ck'], false],
  ['logging', ['ck'], false],
  ['logging', ['unknown'], false],
])('checks %s against the selectable sources %j', async (scene, types, available) => {
  setup(scene, types);
  expect(await screen.findByText(available ? 'query workspace' : `${scene}.title`)).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(types.length ? 0 : 1);
});

it('respects the Plus plugin capability', () => {
  jest.replaceProperty(constants, 'IS_PLUS', true);
  setup('logging', ['ck']);
  expect(screen.getByText('query workspace')).toBeInTheDocument();
});

describe.each([false, true])('standalone router with IS_ENT=%s', (isEnt) => {
  it.each<Scene>(['metric', 'logging', 'prometheus'])('opens /datasources with the %s filter', async (scene) => {
    jest.replaceProperty(constants, 'IS_ENT', isEnt);
    const { history } = setup(scene);
    fireEvent.click(await screen.findByRole('button', { name: 'add' }));
    expect(history.location.pathname).toBe('/datasources');
    expect(history.location.state).toEqual({ openAddModal: true, explorerType: scene });
  });
});

it.each<[Scene, string]>([
  ['metric', '/settings/source/timeseries'],
  ['logging', '/settings/source/log'],
  ['prometheus', '/settings/datasource/add/prometheus'],
])('opens the enterprise %s configuration', async (scene, pathname) => {
  jest.replaceProperty(constants, 'IS_ENT', true);
  jest.spyOn(appUtils, 'dynamicPackages').mockReturnValue([
    {
      routes: [
        { path: '/settings/source/:type', component: <div /> },
        { path: '/settings/datasource/:action/:type', component: <div /> },
      ],
    },
  ]);
  const { history } = setup(scene);
  fireEvent.click(await screen.findByRole('button', { name: 'add' }));
  expect(history.location.pathname).toBe(pathname);
});

it('shows how to request access for non-admin users', async () => {
  setup('metric', [], { admin: false });
  expect(await screen.findByText('contact_admin')).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
it('waits for confirmation and accepts a null empty list', async () => {
  let finish!: (res: { dat: null }) => void;
  jest.mocked(request).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  setup('metric');
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  await act(async () => finish({ dat: null }));
  expect(await screen.findByText('metric.title')).toBeInTheDocument();
});
it.each([{ err: 'failed', dat: null }, {}])('keeps failed or malformed responses out of the empty state', async (res) => {
  jest.mocked(request).mockResolvedValueOnce(res);
  setup('metric');
  expect(await screen.findByText('failed')).toBeInTheDocument();
  expect(screen.queryByText('metric.title')).not.toBeInTheDocument();
});
it('recovers through the existing datasource refresh on retry', async () => {
  jest.mocked(request).mockRejectedValueOnce(new Error('offline'));
  const { reloadDatasourceList, updateSources } = setup('metric');
  fireEvent.click(await screen.findByRole('button', { name: 'retry' }));
  expect(reloadDatasourceList).toHaveBeenCalledTimes(1);
  updateSources(['prometheus']);
  expect(await screen.findByText('query workspace')).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
});
it('confirms an empty group refresh even when the previous flat list still has sources', async () => {
  const { updateSources } = setup('metric', ['prometheus']);
  jest.mocked(request).mockRejectedValueOnce(new Error('offline'));
  updateSources(['prometheus'], []);
  expect(await screen.findByText('failed')).toBeInTheDocument();
  expect(screen.queryByText('metric.title')).not.toBeInTheDocument();
});
it('only offers configured types after a partial group refresh', () => {
  const { updateSources } = setup('metric', ['prometheus', 'tdengine']);
  updateSources(['prometheus', 'tdengine'], ['tdengine']);
  expect(screen.getByText('query workspace')).toHaveAttribute('data-sources', 'tdengine');
  expect(request).not.toHaveBeenCalled();
});
it('refreshes the picker if the confirmation finds a newly available source', async () => {
  jest.mocked(request).mockResolvedValueOnce({ dat: [{ id: 7, plugin_type: 'loki' }] });
  const { reloadDatasourceList, updateSources } = setup('logging');
  await waitFor(() => expect(reloadDatasourceList).toHaveBeenCalledTimes(1));
  updateSources(['loki']);
  expect(screen.getByText('query workspace')).toBeInTheDocument();
});
