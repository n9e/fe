import React, { useEffect, useRef } from 'react';
import { Form, Button, Space, Tooltip, Pagination, Empty, Popover } from 'antd';
import { useTranslation, Trans } from 'react-i18next';
import _ from 'lodash';
import moment from 'moment';
import { useRequest, useGetState } from 'ahooks';

import { DatasourceCateEnum, IS_ENT, IS_PLUS } from '@/utils/constant';
import { parseRange } from '@/components/TimeRangePicker';
import { NAME_SPACE as logExplorerNS, DEFAULT_FLATTEN_DEPTH } from '@/pages/logExplorer/constants';
import { useLogOptionsWithTopNumber } from '@/pages/logExplorer/utils/useFieldTopNumber';
import LogsViewer from '@/pages/logExplorer/components/LogsViewer';
import calcColWidthByData from '@/pages/logExplorer/components/LogsViewer/utils/calcColWidthByData';
import flatten from '@/pages/logExplorer/components/LogsViewer/utils/flatten';
import normalizeLogStructures from '@/pages/logExplorer/utils/normalizeLogStructures';
import useFieldConfig from '@/pages/logExplorer/components/RenderValue/useFieldConfig';

import { NAME_SPACE, NG_QUERY_LOGS_OPTIONS_CACHE_KEY, DEFAULT_LOGS_PAGE_SIZE, QUERY_LOGS_TABLE_COLUMNS_WIDTH_CACHE_KEY, HIGHLIGHT_FIELD } from '../../../constants';
import { getDorisLogsQuery as queryDorisLogs, getDorisHistogram, getDorisContextLogs } from '../../../services';
import LogOrderContext from '@/pages/logExplorer/components/LogOrderContext';
import LogOrderMeta, { omitLogOrderKeys, withoutLogOrderFields } from '@/pages/logExplorer/components/LogOrderContext/LogOrderMeta';
import { getLogOrderAnchor } from '@/pages/logExplorer/components/LogOrderContext/utils';
import type { QueryRequest } from '@/components/AiQueryDock/usePendingQuery';
import { Field } from '../../types';
import { getOptionsFromLocalstorage, setOptionsToLocalstorage } from '../../utils/optionsLocalstorage';
import buildDorisLogsQueryRequest from '../../utils/logsQueryRequest';
import filteredFields from '../../utils/filteredFields';
import getValidIndexName from '../../utils/getValidIndexName';
import resolveNestedHighlightRanges from '../../utils/resolveNestedHighlightRanges';
import resolveTextSelectionField from '../../utils/resolveTextSelectionField';
import { scrollToTop, getIsAtBottom } from '../../utils/tableElementMethods';
import { PinIcon, UnPinIcon } from '../../SideBarNav/FieldsSidebar/PinIcon';
import { HandleValueFilterParams } from '../../types';
import QueryBuilderFilters from './QueryBuilderFilters';
import useQuerySyntaxError from './useQuerySyntaxError';
import { bindDorisLogAnalysisRows, captureDorisLogAnalysisRequest, useDorisLogAnalysisViewerProps } from 'plus:/parcels/DorisLogAnalysis';

// @ts-ignore
import DownloadModal from '@/pages/logExplorer/components/LogsViewer/components/HistogramDownloadModal';

interface Props {
  tableSelector: {
    antd: string;
    rgd: string;
  };
  indexData: Field[];
  rangeRef: React.MutableRefObject<
    | {
        from: number;
        to: number;
      }
    | undefined
  >;
  snapRangeRef: React.MutableRefObject<{
    from?: number;
    to?: number;
  }>;
  organizeFields: string[];
  setOrganizeFields: (value: string[]) => void;
  handleValueFilter: HandleValueFilterParams;
  setExecuteLoading: (loading: boolean) => void;
  /** Whoever asked for this run, told what it returned. */
  queryRequest?: QueryRequest;
  executeQuery: () => void;

  stackByField?: string;
  setStackByField: (field?: string) => void;
  defaultSearchField?: string;
}

/** Connect doris log queries to shared results, stacking and pagination controls. */
export default function index(props: Props) {
  const { t } = useTranslation(NAME_SPACE);

  const form = Form.useFormInstance();
  const refreshFlag = Form.useWatch('refreshFlag');
  const queryRequestOptions = useQuerySyntaxError(refreshFlag);
  // Keep the request-capture boundary used by enterprise row/toolbar AI integration.
  const getDorisLogsQuery = (data: Parameters<typeof queryDorisLogs>[0]) => queryDorisLogs(data, queryRequestOptions);
  const datasourceValue = Form.useWatch('datasourceValue');
  const queryValues = Form.useWatch('query');
  const queryStrRef = useRef<string>('');
  const {
    tableSelector,
    indexData,
    rangeRef,
    snapRangeRef,
    organizeFields,
    setOrganizeFields,
    handleValueFilter,
    setExecuteLoading,
    queryRequest,
    executeQuery,
    stackByField,
    setStackByField,
    defaultSearchField,
  } = props;

  const [options, setOptions] = useLogOptionsWithTopNumber(NG_QUERY_LOGS_OPTIONS_CACHE_KEY, getOptionsFromLocalstorage);
  const pageLoadMode = options.pageLoadMode || 'pagination';
  const appendRef = useRef<boolean>(false); // 是否是滚动加载更多日志
  const [serviceParams, setServiceParams, getServiceParams] = useGetState<{
    current: number;
    pageSize: number;
    reverse: boolean;
    refreshFlag: string | undefined;
  }>({
    current: 1,
    pageSize: DEFAULT_LOGS_PAGE_SIZE,
    reverse: true,
    refreshFlag: undefined,
  });
  const updateOptions = (newOptions, reload?: boolean) => {
    const mergedOptions = {
      ...options,
      ...newOptions,
    };
    setOptions(mergedOptions);
    setOptionsToLocalstorage(NG_QUERY_LOGS_OPTIONS_CACHE_KEY, mergedOptions);
    // flattenDepth 需随视图保存,同步写入表单隐藏字段
    form.setFieldsValue({
      query: {
        flattenDepth: mergedOptions.flattenDepth,
      },
    });
    // 只有在修改了 pageLoadMode 时才重置分页参数
    if (reload) {
      setServiceParams({
        ...serviceParams,
        pageSize: DEFAULT_LOGS_PAGE_SIZE,
        current: 1,
        refreshFlag: _.uniqueId('refreshFlag_'), // 避免其他参数没变时不触发刷新
      });
    }
  };

  // 视图恢复时 form 中的 flattenDepth 即时最新,同步回 options(不触发重查,重查由 refreshFlag 自身触发)
  useEffect(() => {
    if (typeof queryValues?.flattenDepth === 'number' && queryValues.flattenDepth !== options.flattenDepth) {
      setOptions({
        ...options,
        flattenDepth: queryValues.flattenDepth,
      });
    }
  }, [queryValues?.flattenDepth, options.flattenDepth]);

  // 分页时的时间范围不变
  const fixedRangeRef = useRef<boolean>(false);
  const loadTimeRef = useRef<number | null>(null);

  type HighlightMap = Record<string, string[]>;

  const service = () => {
    const queryValues = form.getFieldValue('query'); // 实时获取最新的查询条件
    // 优先 form(视图恢复时 form 即时最新),其次 options,最后默认值
    const flattenDepth = typeof queryValues?.flattenDepth === 'number' ? queryValues.flattenDepth : options.flattenDepth ?? DEFAULT_FLATTEN_DEPTH;
    if (refreshFlag && datasourceValue && queryValues?.database && queryValues?.table && queryValues?.time_field && queryValues.range) {
      const range = parseRange(queryValues.range);
      let timeParams =
        fixedRangeRef.current === false
          ? {
              from: moment(range.start).valueOf(),
              to: moment(range.end).valueOf(),
            }
          : rangeRef.current!;
      if (snapRangeRef.current && snapRangeRef.current.from && snapRangeRef.current.to) {
        timeParams = snapRangeRef.current as { from: number; to: number };
      }
      rangeRef.current = timeParams;
      // 滚动加载下一页时带上最后一行的排序值：表支持原文顺序时后端按它翻页，跨页不乱序也不用从头扫
      const lastRaw = data?.list?.[data.list.length - 1]?.___raw___;
      const lastAnchor = appendRef.current && lastRaw && typeof lastRaw === 'object' ? getLogOrderAnchor(lastRaw, queryValues.time_field) : undefined;
      const queryStart = Date.now();
      const reqData = buildDorisLogsQueryRequest({
        cate: DatasourceCateEnum.doris,
        datasourceId: datasourceValue,
        database: queryValues.database,
        table: queryValues.table,
        timeField: queryValues.time_field,
        query: queryValues.query,
        queryBuilderFilter: queryValues.query_builder_filter,
        range: timeParams,
        lines: serviceParams.pageSize,
        offset: (serviceParams.current - 1) * serviceParams.pageSize,
        reverse: serviceParams.reverse,
        defaultField: defaultSearchField,
        searchAfter: lastAnchor,
      });
      queryStrRef.current = JSON.stringify(reqData);
      const logAnalysisSnapshot = IS_ENT ? captureDorisLogAnalysisRequest(reqData) : undefined;
      return getDorisLogsQuery(reqData)
        .then((res) => {
          if (fixedRangeRef.current === false) {
            loadTimeRef.current = Date.now() - queryStart;
          }
          const newLogs = _.map(res.list, (item) => {
            if (flattenDepth === 0) {
              // 不 parse、不拍平,行数据 = 原始字段值(剔除内部高亮字段,与 depth>0 的 ___raw___ 语义一致)
              const rawItem = _.omit(item, [HIGHLIGHT_FIELD]);
              return {
                ...rawItem,
                ___raw___: rawItem,
                ___id___: _.uniqueId('log_id_'),
              };
            }
            const normalizedItem = normalizeLogStructures(_.omit(item, [HIGHLIGHT_FIELD]));
            return {
              // 层级语义:flattenDepth = N 表示嵌套 JSON 展开 N 层,对应 flatten 的 maxDepth = N + 1
              ...(flatten(normalizedItem, { maxDepth: flattenDepth + 1 }) || {}),
              ___raw___: normalizedItem,
              ___id___: _.uniqueId('log_id_'),
            };
          });
          if (IS_ENT) bindDorisLogAnalysisRows(newLogs, logAnalysisSnapshot);
          if (!queryRequest?.signal.aborted) queryRequest?.complete({ empty: newLogs.length === 0, count: res.total ?? newLogs.length });
          if (appendRef.current) {
            appendRef.current = false;
            const nextHighlights: HighlightMap[] = _.map(res.list, (item) => item[HIGHLIGHT_FIELD] || {});
            return {
              list: _.concat(data?.list, newLogs),
              total: res.total,
              hash: _.uniqueId('logs_'),
              colWidths: calcColWidthByData(newLogs, data?.colWidths),
              highlights: _.concat(data?.highlights || [], nextHighlights),
              paginationSupported: res.pagination_supported,
            };
          } else {
            if (pageLoadMode === 'infiniteScroll') {
              scrollToTop(tableSelector.antd, tableSelector.rgd);
            }
            appendRef.current = false;
            const nextHighlights: HighlightMap[] = _.map(res.list, (item) => item[HIGHLIGHT_FIELD] || {});
            return {
              list: newLogs,
              total: res.total,
              hash: _.uniqueId('logs_'),
              colWidths: calcColWidthByData(newLogs),
              highlights: nextHighlights,
              paginationSupported: res.pagination_supported,
            };
          }
        })
        .catch((error) => {
          if (!queryRequest?.signal.aborted) {
            const message = String(error?.message ?? error);
            // An empty window comes back as an error, "no data"; to whoever asked for the run it is a result.
            queryRequest?.complete(/no data/i.test(message) ? { empty: true, count: 0 } : error instanceof Error ? error : new Error(message));
          }
          loadTimeRef.current = null;
          return {
            list: [],
            total: 0,
            hash: _.uniqueId('logs_'),
          };
        })
        .finally(() => {
          fixedRangeRef.current = false;
        });
    }
    return Promise.resolve({
      list: [],
      total: 0,
      hash: _.uniqueId('logs_'),
    });
  };

  const {
    data,
    loading,
    run: fetchLogs,
    mutate: setData,
  } = useRequest<
    {
      list: { [index: string]: string }[];
      total: number;
      hash: string;
      colWidths?: { [key: string]: number };
      highlights?: HighlightMap[];
      paginationSupported?: boolean;
    },
    any
  >(service, {
    refreshDeps: [JSON.stringify(serviceParams)],
  });

  const logAnalysisViewerProps = useDorisLogAnalysisViewerProps({
    enabled: IS_ENT,
    logs: data?.list || [],
    loading,
    total: data?.total,
    lineOffset: pageLoadMode === 'infiniteScroll' ? 0 : serviceParams.pageSize * (serviceParams.current - 1),
    loadMode: pageLoadMode,
  });

  const histogramService = () => {
    const queryValues = form.getFieldValue('query'); // 实时获取最新的查询条件
    if (refreshFlag && datasourceValue && queryValues && queryValues.database && queryValues.table && queryValues.time_field && queryValues.range) {
      const range = parseRange(queryValues.range);
      return getDorisHistogram(
        {
          cate: DatasourceCateEnum.doris,
          datasource_id: datasourceValue,
          query: [
            {
              database: queryValues.database,
              table: queryValues.table,
              time_field: queryValues.time_field,
              from: moment(range.start).valueOf(),
              to: moment(range.end).valueOf(),
              query: queryValues.query,
              query_builder_filter: queryValues.query_builder_filter,
              group_by: stackByField,
              default_field: defaultSearchField,
            },
          ],
        },
        queryRequestOptions,
      )
        .then((res) => {
          return {
            data: _.map(res, (item) => {
              return {
                id: _.uniqueId('series_'),
                ref: '',
                name: item.ref,
                metric: {},
                data: item.values,
              };
            }),
            hash: _.uniqueId('histogram_'),
          };
        })
        .catch(() => {
          return {
            data: [],
            hash: _.uniqueId('histogram_'),
          };
        });
    } else {
      return Promise.resolve({
        data: [],
        hash: _.uniqueId('histogram_'),
      });
    }
  };

  const {
    data: histogramData,
    loading: histogramLoading,
    mutate: setHistogramData,
  } = useRequest<
    {
      data: any[];
      hash: string;
    },
    any
  >(histogramService, {
    refreshDeps: [refreshFlag, stackByField],
  });

  useEffect(() => {
    if (refreshFlag) {
      const currentServiceParams = getServiceParams();
      if (currentServiceParams.current !== 1) {
        setServiceParams((prev) => ({
          ...prev,
          current: 1,
        }));
      } else {
        fetchLogs();
      }
    }
  }, [refreshFlag]);

  const currentFieldConfig = useFieldConfig(
    {
      cate: DatasourceCateEnum.doris,
      datasource_id: form.getFieldValue('datasourceValue'),
      resource: { doris_resource: { database: queryValues?.database, table: queryValues?.table } },
    },
    refreshFlag,
  );

  useEffect(() => {
    setExecuteLoading(loading || histogramLoading);
  }, [loading, histogramLoading]);

  const renderOrderContext = (raw: Record<string, any> | undefined, variant: 'button' | 'icon') => (
    <LogOrderContext
      variant={variant}
      log={raw}
      orderSupported={data?.paginationSupported}
      timeField={queryValues?.time_field}
      organizeFields={organizeFields}
      fetchPage={(req) =>
        getDorisContextLogs({
          cate: DatasourceCateEnum.doris,
          datasource_id: datasourceValue,
          query: [{ ...req, database: queryValues?.database, table: queryValues?.table, time_field: queryValues?.time_field }],
        })
      }
    />
  );

  return (
    <>
      {(!refreshFlag || (_.isEmpty(data?.list) && _.isEmpty(histogramData?.data))) && (
        <QueryBuilderFilters indexData={indexData} snapRangeRef={snapRangeRef} executeQuery={executeQuery} />
      )}
      {refreshFlag ? (
        <>
          {!_.isEmpty(data?.list) || !_.isEmpty(histogramData?.data) ? (
            <LogsViewer
              showTopNSettings
              histogramFilters={<QueryBuilderFilters indexData={indexData} snapRangeRef={snapRangeRef} executeQuery={executeQuery} />}
              logClusting={{
                enabled: true,
                queryStrRef,
                logTotal: data?.total || 0,
                cate: DatasourceCateEnum.doris,
                datasourceValue: datasourceValue,
                fieldCacheKey: queryValues?.database + queryValues?.table,
              }}
              enableLogTextSelectMenu
              timeField={queryValues?.time_field}
              drilldownContext={{
                cate: DatasourceCateEnum.doris,
                datasource_id: datasourceValue,
                resource: {
                  doris_resource: {
                    database: queryValues?.database,
                    table: queryValues?.table,
                    time_field: queryValues?.time_field,
                  },
                },
                query: queryValues?.query,
              }}
              histogramLoading={histogramLoading}
              histogram={histogramData?.data || []}
              histogramHash={histogramData?.hash}
              loading={loading}
              logs={data?.list || []}
              highlights={data?.highlights || []}
              logsHash={data?.hash}
              fields={_.map(indexData, 'field')}
              options={options}
              organizeFields={organizeFields}
              setOrganizeFields={setOrganizeFields}
              filterFields={(fieldKeys) => {
                return filteredFields(omitLogOrderKeys(fieldKeys), organizeFields);
              }}
              supportsStacking
              histogramAddonBeforeRender={
                stackByField ? (
                  <Popover
                    content={
                      <Space>
                        <span>{t('query.stack_group_by_tip')} :</span>
                        <span>{stackByField}</span>
                        <Tooltip title={t('query.stack_tip_unpin')}>
                          <Button
                            icon={<UnPinIcon />}
                            size='small'
                            type='text'
                            onClick={() => {
                              setStackByField?.(undefined);
                            }}
                          />
                        </Tooltip>
                      </Space>
                    }
                  >
                    <Button size='small' type='text'>
                      <Space>
                        {stackByField}
                        <PinIcon
                          className='text-[12px]'
                          style={{
                            color: 'var(--fc-primary-color)',
                          }}
                        />
                      </Space>
                    </Button>
                  </Popover>
                ) : undefined
              }
              renderHistogramAddonAfterRender={(toggleNode) => {
                if (data) {
                  return (
                    <Space className='n9e-log-histogram-meta-content' size={6} wrap>
                      {rangeRef.current && (
                        <>
                          {moment(rangeRef.current.from).format('YYYY-MM-DD HH:mm:ss.SSS')} ~ {moment(rangeRef.current.to).format('YYYY-MM-DD HH:mm:ss.SSS')}
                        </>
                      )}
                      {toggleNode}
                      {IS_PLUS && (
                        <DownloadModal
                          marginLeft={0}
                          queryData={{ ...form.getFieldsValue(), mode: 'query', total: data?.total }}
                          effectiveRange={
                            snapRangeRef.current?.from && snapRangeRef.current?.to
                              ? {
                                  start: moment(snapRangeRef.current.from),
                                  end: moment(snapRangeRef.current.to),
                                }
                              : undefined
                          }
                        />
                      )}
                    </Space>
                  );
                }
                return toggleNode;
              }}
              stacked={!!stackByField} // only for histogram
              colWidths={data?.colWidths}
              tableColumnsWidthCacheKey={`${QUERY_LOGS_TABLE_COLUMNS_WIDTH_CACHE_KEY}${JSON.stringify({
                datasourceValue,
                database: queryValues?.database,
                table: queryValues?.table,
                indexData: _.sortBy(indexData, 'field'),
              })}`}
              optionsExtraRender={
                <Space>
                  {loadTimeRef.current !== null && (
                    <Space size={4}>
                      <span>{t('query.duration')} :</span>
                      <span>{loadTimeRef.current} ms</span>
                    </Space>
                  )}
                  {pageLoadMode === 'pagination' ? (
                    <Pagination
                      showQuickJumper
                      size='small'
                      total={data?.total}
                      current={serviceParams.current}
                      pageSize={serviceParams.pageSize}
                      onChange={(current, pageSize) => {
                        fixedRangeRef.current = true;
                        setServiceParams((prev) => ({
                          ...prev,
                          current,
                          pageSize,
                        }));
                      }}
                      showTotal={(total) => {
                        return (
                          <Space>
                            <span>{t('query.count')} :</span>
                            <span>{total}</span>
                          </Space>
                        );
                      }}
                    />
                  ) : (
                    <Space size={4}>
                      <span>{t('query.count')} :</span>
                      <span>{data?.total}</span>
                    </Space>
                  )}
                </Space>
              }
              showPageLoadMode
              showFlattenSettings
              onOptionsChange={updateOptions}
              onAddToQuery={handleValueFilter}
              onRangeChange={(range) => {
                const query = form.getFieldValue('query') || {};
                snapRangeRef.current = {
                  from: undefined,
                  to: undefined,
                };
                form.setFieldsValue({
                  query: {
                    ...query,
                    range,
                  },
                });
                executeQuery();
              }}
              onLogRequestParamsChange={(params) => {
                // 这里只更新 serviceParams 从而只刷新日志数据，不刷新直方图
                // 点击直方图某个柱子时设置时间范围
                if (params.from && params.to) {
                  snapRangeRef.current = {
                    from: params.from * 1000,
                    to: params.to * 1000,
                  };
                  setServiceParams((prev) => ({
                    ...prev,
                    current: 1,
                    refreshFlag: _.uniqueId('refreshFlag_'), // 避免其他参数没变时不触发刷新
                  }));
                }
                // 点击表格时间列排序时设置顺序
                if (params.reverse !== undefined) {
                  setServiceParams((prev) => ({
                    ...prev,
                    current: 1,
                    reverse: params.reverse,
                  }));
                }
              }}
              onScrollCapture={() => {
                if (loading || pageLoadMode !== 'infiniteScroll') return;
                const isAtBottom = getIsAtBottom(tableSelector.antd, tableSelector.rgd);
                if (isAtBottom) {
                  // 滚动到底后加载下一页
                  const currentServiceParams = getServiceParams();
                  if (data && data.list.length < data.total) {
                    appendRef.current = true;
                    fixedRangeRef.current = true;
                    setServiceParams((prev) => ({
                      ...prev,
                      current: currentServiceParams.current + 1,
                    }));
                  }
                }
              }}
              linesColumnFormat={(val) => {
                if (pageLoadMode === 'infiniteScroll') return val;
                return serviceParams.pageSize * (serviceParams.current - 1) + val;
              }}
              // state context
              fieldConfig={currentFieldConfig}
              indexData={indexData}
              getAddToQueryInfo={(params) => {
                const indexName = getValidIndexName(params);
                return { isIndex: !!indexName, indexName };
              }}
              resolveTextSelectionField={resolveTextSelectionField}
              resolveNestedHighlightRanges={resolveNestedHighlightRanges}
              range={queryValues?.range}
              {...logAnalysisViewerProps}
              logViewerFilterFields={withoutLogOrderFields}
              logViewerRenderCustomTagsArea={(log) => <LogOrderMeta log={log} />}
              logViewerExtraRender={(log) => (
                // 企业版的 AI 分析按钮自带 Space（inline-flex），并排的按钮要放进同一个 Space 才能垂直对齐
                <Space>
                  {(logAnalysisViewerProps as { logViewerExtraRender?: (log: Record<string, any>) => React.ReactNode }).logViewerExtraRender?.(log)}
                  {renderOrderContext(log?.___raw___, 'button')}
                </Space>
              )}
              rowPrefixRender={(row) => (
                <>
                  {renderOrderContext(row?.___raw___, 'icon')}
                  {(logAnalysisViewerProps as { rowPrefixRender?: (row: Record<string, any>) => React.ReactNode }).rowPrefixRender?.(row)}
                </>
              )}
            />
          ) : loading || histogramLoading ? (
            <div className='flex justify-center'>
              <Empty
                className='ant-empty-normal'
                image='/image/img_executing.svg'
                description={t(`${logExplorerNS}:loading`)}
                imageStyle={{
                  height: 80,
                }}
              />
            </div>
          ) : (
            <div className='flex justify-center'>
              <Empty
                className='ant-empty-normal'
                image='/image/img_empty.svg'
                description={t(`${logExplorerNS}:no_data`)}
                imageStyle={{
                  height: 80,
                }}
              />
            </div>
          )}
        </>
      ) : (
        <div className='flex justify-center'>
          <Empty
            className='ant-empty-normal'
            image='/image/img_execute.svg'
            description={
              <Trans
                ns={logExplorerNS}
                i18nKey='before_query'
                components={{
                  b: (
                    <a
                      onClick={() => {
                        setData({
                          list: [],
                          total: 0,
                          hash: _.uniqueId('logs_'),
                        });
                        setHistogramData({
                          data: [],
                          hash: _.uniqueId('histogram_'),
                        });
                        executeQuery();
                      }}
                    />
                  ),
                }}
              />
            }
            imageStyle={{
              height: 80,
            }}
          />
        </div>
      )}
    </>
  );
}
