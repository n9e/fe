export {};

const datasourceCateEnum = {
  doris: 'doris',
  ck: 'ck',
  aliyunSLS: 'aliyunSLS',
  elasticsearch: 'elasticsearch',
  opensearch: 'opensearch',
  loki: 'loki',
  victorialogs: 'victorialogs',
  huaweiLTS: 'huaweiLTS',
  tencentCLS: 'tencentCLS',
  cloudwatchLogs: 'cloudwatchLogs',
  bceBLS: 'bceBLS',
  volcTLS: 'volcTLS',
};

const allCates = [
  { value: 'doris', type: ['logging'], graphPro: true },
  { value: 'elasticsearch', type: ['logging'], graphPro: false },
];

function loadCreateLogExplorerTabItem(isPlus: boolean) {
  jest.resetModules();
  jest.doMock('@/utils/constant', () => ({
    DatasourceCateEnum: datasourceCateEnum,
    IS_PLUS: isPlus,
  }));
  jest.doMock('@/components/AdvancedWrap/utils', () => ({
    allCates,
  }));

  return require('./createLogExplorerTabItem').createLogExplorerTabItem as typeof import('./createLogExplorerTabItem').createLogExplorerTabItem;
}

describe('createLogExplorerTabItem', () => {
  it('starts a new embedded query with the original topic scope even after changing the active source', () => {
    const create = loadCreateLogExplorerTabItem(false);
    const initialValues = { datasourceCate: 'elasticsearch', datasourceValue: 9, query: { index: 'topic-*', date_field: '@timestamp' } };
    const result = create({
      mode: 'new',
      key: 'next',
      name: 'Query 2',
      initialValues,
      activeItem: { key: 'old', name: 'Query 1', isInited: true, formValues: { datasourceCate: 'elasticsearch', datasourceValue: 3 } },
      defaultDatasourceCate: 'elasticsearch',
      defaultDatasourceValue: 1,
    });
    expect(result).toMatchObject({ isNewTab: true, isInited: false, formValues: initialValues });
  });

  afterEach(() => {
    jest.dontMock('@/utils/constant');
    jest.dontMock('@/components/AdvancedWrap/utils');
  });

  it('copies the active tab when its datasource is supported', () => {
    const createLogExplorerTabItem = loadCreateLogExplorerTabItem(false);

    expect(
      createLogExplorerTabItem({
        activeItem: {
          key: 'old',
          name: 'Current',
          formValues: {
            datasourceCate: 'elasticsearch',
            datasourceValue: 1,
            query: { query: 'status:200' },
          },
        },
        key: 'new',
        name: 'Query 2',
        defaultDatasourceCate: 'elasticsearch',
        defaultDatasourceValue: 2,
      }),
    ).toEqual({
      key: 'new',
      name: 'Query 2',
      isInited: false,
      isNewTab: true,
      formValues: {
        datasourceCate: 'elasticsearch',
        datasourceValue: 1,
        query: { query: 'status:200' },
      },
    });
  });

  it('uses the default supported datasource when the active tab is not supported', () => {
    const createLogExplorerTabItem = loadCreateLogExplorerTabItem(false);

    expect(
      createLogExplorerTabItem({
        activeItem: {
          key: 'old',
          formValues: {
            datasourceCate: 'doris',
            datasourceValue: 1,
          },
        },
        key: 'new',
        name: 'Query 2',
        defaultDatasourceCate: 'elasticsearch',
        defaultDatasourceValue: 2,
        logsDefaultRange: { start: 'now-1h', end: 'now' },
      }),
    ).toEqual({
      key: 'new',
      name: 'Query 2',
      isInited: false,
      isNewTab: true,
      formValues: {
        datasourceCate: 'elasticsearch',
        datasourceValue: 2,
        query: {
          range: { start: 'now-1h', end: 'now' },
        },
      },
    });
  });

  it('uses the default supported datasource when the active datasource no longer exists', () => {
    const createLogExplorerTabItem = loadCreateLogExplorerTabItem(false);

    expect(
      createLogExplorerTabItem({
        activeItem: {
          key: 'old',
          formValues: {
            datasourceCate: 'elasticsearch',
            datasourceValue: 1,
          },
        },
        key: 'new',
        name: 'Query 2',
        defaultDatasourceCate: 'elasticsearch',
        defaultDatasourceValue: 2,
        datasourceList: [{ id: 2, plugin_type: 'elasticsearch' }],
      }),
    ).toEqual({
      key: 'new',
      name: 'Query 2',
      isInited: false,
      isNewTab: true,
      formValues: {
        datasourceCate: 'elasticsearch',
        datasourceValue: 2,
        query: {
          range: undefined,
        },
      },
    });
  });

  it('creates a new tab with only the active datasource', () => {
    const createLogExplorerTabItem = loadCreateLogExplorerTabItem(false);

    expect(
      createLogExplorerTabItem({
        mode: 'new',
        activeItem: {
          key: 'old',
          formValues: {
            datasourceCate: 'elasticsearch',
            datasourceValue: 1,
            query: { query: 'status:200' },
            view: 2,
          },
        },
        key: 'new',
        name: 'Query 2',
        defaultDatasourceCate: 'elasticsearch',
        defaultDatasourceValue: 2,
      }),
    ).toEqual({
      key: 'new',
      name: 'Query 2',
      isInited: false,
      isNewTab: true,
      formValues: {
        datasourceCate: 'elasticsearch',
        datasourceValue: 1,
      },
    });
  });
});
