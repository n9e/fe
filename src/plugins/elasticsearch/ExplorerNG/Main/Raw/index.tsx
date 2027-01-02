import React, { useEffect, useRef, useMemo, useCallback } from 'react';
import { Form, Space, Pagination, Empty, Popover, InputNumber, Select, Alert, Button } from 'antd';
import { useTranslation, Trans } from 'react-i18next';
import _ from 'lodash';
import moment from 'moment';
import { useRequest } from 'ahooks';
import purify from 'dompurify';

import { DatasourceCateEnum, IS_PLUS } from '@/utils/constant';
import { useLogRefreshQuery, useLogLoadMore } from '@/pages/logExplorer/components/LogRefresh';
import { parseRange } from '@/components/TimeRangePicker';
import { NAME_SPACE as logExplorerNS } from '@/pages/logExplorer/constants';
import { useLogAnalysis } from 'plus:/parcels/LogAnalysis';
import { useLogOptionsWithTopNumber } from '@/pages/logExplorer/utils/useFieldTopNumber';
import LogsViewer from '@/pages/logExplorer/components/LogsViewer';
import calcColWidthByData from '@/pages/logExplorer/components/LogsViewer/utils/calcColWidthByData';
import useFieldConfig from '@/pages/logExplorer/components/RenderValue/useFieldConfig';
import { getDateTokenDisplayValue } from '@/pages/logExplorer/components/LogsViewer/components/LogFieldValue/tokenValue';

import { NAME_SPACE, LOGS_OPTIONS_CACHE_KEY, DEFAULT_LOGS_PAGE_SIZE, LOGS_TABLE_COLUMNS_WIDTH_CACHE_KEY } from '../../../constants';
import { getLogsQuery, getHistogram, getESContextLogs, getFullFields } from '../../../services';
import LogOrderContext from '@/pages/logExplorer/components/LogOrderContext';
import LogOrderMeta, { omitLogOrderKeys, withoutLogOrderFields } from '@/pages/logExplorer/components/LogOrderContext/LogOrderMeta';
import { esLogOrderSearchSortFields, esLogOrderStreamField, LOG_SEQ_FIELD, LOG_STREAM_ID_FIELD } from '@/pages/logExplorer/components/LogOrderContext/utils';
import dslBuilder from '../../../utils/dslBuilder';
import { getHighlightHtml } from '../../../utils/highlight';
import { Field, Interval } from '../../types';
import { getOptionsFromLocalstorage, setOptionsToLocalstorage } from '../../utils/optionsLocalstorage';
import { getIsAtBottom, scrollToTop } from '../../utils/tableElementMethods';
import filteredFields, { filterOutBuiltinFields } from '../../utils/filteredFields';
import { HandleValueFilterParams } from '../../types';

// @ts-ignore
import DownloadModal from '@/pages/logExplorer/components/LogsViewer/components/HistogramDownloadModal';

const MAX_RESULT_WINDOW = 10000; // ES 默认最大返回 10000 条数据，超过需要设置 index.max_result_window

export function getFields(logs, DateField) {
  const fields: string[] = [];
  _.forEach(logs, (log) => {
    _.forEach(log, (_val, key) => {
      if (fields.indexOf(key) === -1 && key !== DateField) {
        fields.push(key);
      }
    });
  });
  return _.sortBy(fields);
}

interface Props {
  isOpenSearch?: boolean;
  histogramFilters?: React.ReactNode;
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
  executeQuery: () => void;

  interval?: Interval;
  setInterval: React.Dispatch<React.SetStateAction<Interval | undefined>>;
  intervalFixedRef: React.MutableRefObject<boolean>;

  serviceParams: {
    current: number;
    pageSize: number;
    reverse: boolean;
    refreshFlag: string | undefined;
  };
  setServiceParams: React.Dispatch<
    React.SetStateAction<{
      current: number;
      pageSize: number;
      reverse: boolean;
      refreshFlag: string | undefined;
    }>
  >;
  getServiceParams: () => {
    current: number;
    pageSize: number;
    reverse: boolean;
    refreshFlag: string | undefined;
  };
}

/** Connect elasticsearch raw results to shared scrolling and histogram controls. */
export default function index(props: Props) {
  const { t } = useTranslation(NAME_SPACE);
  const queryStrRef = useRef<string>('');
  const {
    histogramFilters,
    tableSelector,
    indexData,
    rangeRef,
    snapRangeRef,
    organizeFields,
    setOrganizeFields,
    handleValueFilter,
    setExecuteLoading,
    executeQuery,
    interval,
    setInterval,
    intervalFixedRef,
    serviceParams,
    setServiceParams,
    getServiceParams,
  } = props;

  const form = Form.useFormInstance();
  const [options, setOptions] = useLogOptionsWithTopNumber(LOGS_OPTIONS_CACHE_KEY, getOptionsFromLocalstorage);
  const { refreshFlag, onPageChange, submission, consumeKeepScroll } = useLogRefreshQuery(IS_PLUS && options.logMode === 'clustering');
  const datasourceValue = Form.useWatch('datasourceValue');
  const queryValues = Form.useWatch('query');

  const requestId = useMemo(() => _.uniqueId('requestId_'), []);

  const pageLoadMode = options.pageLoadMode || 'pagination';
  const appendRef = useRef<boolean>(false);

  const updateOptions = (newOptions, reload?: boolean) => {
    const mergedOptions = {
      ...options,
      ...newOptions,
    };
    setOptions(mergedOptions);
    setOptionsToLocalstorage(LOGS_OPTIONS_CACHE_KEY, mergedOptions);
    // 只有在修改了 pageLoadMode 时才重置分页参数
    if (reload) {
      appendRef.current = false;
      setServiceParams({
        ...serviceParams,
        pageSize: DEFAULT_LOGS_PAGE_SIZE,
        current: 1,
        refreshFlag: _.uniqueId('refreshFlag_'), // 避免其他参数没变时不触发刷新
      });
    }
  };

  // 分页时的时间范围不变
  const fixedRangeRef = useRef<boolean>(false);
  const loadTimeRef = useRef<number | null>(null);

  const queryFieldsRef = useRef<{ key: string; fields: Promise<Field[]> }>();
  const streamFieldRef = useRef(LOG_STREAM_ID_FIELD);
  const analysis = useLogAnalysis(props.isOpenSearch ? 'opensearch' : 'elasticsearch', datasourceValue, refreshFlag);
  const service = async () => {
    const keepScroll = consumeKeepScroll();
    const queryValues = form.getFieldValue('query'); // 实时获取最新的查询条件
    if (refreshFlag && datasourceValue && queryValues.range) {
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

      const fieldsKey = JSON.stringify([submission, datasourceValue, queryValues.index, queryValues.allow_hide_system_indices, queryValues.cross_cluster_enabled]);
      let queryFields: Field[];
      try {
        // Pin metadata before page one so automatic queries and later pages use the same sort.
        if (queryFieldsRef.current?.key !== fieldsKey) {
          queryFieldsRef.current = {
            key: fieldsKey,
            fields: getFullFields(datasourceValue, queryValues.index, {
              type: 'date',
              allowHideSystemIndices: !!queryValues.allow_hide_system_indices,
              crossClusterEnabled: queryValues.cross_cluster_enabled === 1,
            }).then((res) => res.allFields),
          };
        }
        const fieldsRequest = queryFieldsRef.current;
        queryFields = await fieldsRequest.fields;
        if (queryFieldsRef.current !== fieldsRequest) {
          return { list: [], total: 0, hash: _.uniqueId('logs_'), fields: [], highlights: [] };
        }
        streamFieldRef.current = esLogOrderStreamField(queryFields);
      } catch (error) {
        if (queryFieldsRef.current?.key === fieldsKey) queryFieldsRef.current = undefined;
        throw error;
      }

      let requestBody;
      try {
        requestBody = dslBuilder({
          start: timeParams.from,
          end: timeParams.to,
          index: queryValues.index,
          date_field: queryValues.date_field,
          filters: queryValues.filters,
          syntax: queryValues.syntax,
          query_string: queryValues.query,
          kuery: queryValues.query,
          from: (serviceParams.current - 1) * serviceParams.pageSize,
          limit: serviceParams.pageSize,
          // 时间相同时按文件流和序号排，同一文件的日志跨页也保持原文顺序
          sorter: _.map(esLogOrderSearchSortFields(queryFields, queryValues.date_field), (field) => ({
            field,
            order: serviceParams.reverse ? 'desc' : 'asc',
            unmappedType: field === LOG_STREAM_ID_FIELD || field.endsWith('.keyword') ? 'keyword' : field === LOG_SEQ_FIELD ? 'long' : 'date',
          })),
          _source: true,
          shouldHighlight: true,
        });
      } catch (e: any) {
        loadTimeRef.current = null;
        return Promise.resolve({
          list: [],
          total: 0,
          hash: _.uniqueId('logs_'),
          fields: [],
          highlights: [],
        });
      }

      queryStrRef.current = requestBody;

      const queryStart = Date.now();
      const bind = analysis.capture({
        body: requestBody,
        ...timeParams,
        time_field: queryValues.date_field,
        syntax: queryValues.syntax,
        expression: queryValues.query,
        filters: queryValues.filters,
        index_pattern: queryValues.index_pattern,
      });
      return getLogsQuery(datasourceValue, requestBody, requestId)
        .then((res) => {
          if (fixedRangeRef.current === false) {
            loadTimeRef.current = Date.now() - queryStart;
          }
          const newData = _.map(res.list, (item) => {
            const log = (item._source ?? {}) as {
              [index: string]: string;
            };
            return {
              ...log,
              __n9e_raw_n9e__: log as any,
              __n9e_id_n9e__: _.uniqueId('log_id_'),
            };
          });
          const nextHighlights = _.map(res.list, (item) => item.highlight || {});
          bind?.(newData);
          if (appendRef.current) {
            appendRef.current = false;
            const mergedList = _.concat(data?.list || [], newData);
            const mergedHighlights = _.concat(data?.highlights || [], nextHighlights);
            return {
              list: mergedList,
              total: res.total,
              hash: _.uniqueId('logs_'),
              colWidths: calcColWidthByData(newData, data?.colWidths),
              fields: omitLogOrderKeys(filterOutBuiltinFields(getFields(mergedList, queryValues.date_field))),
              highlights: mergedHighlights,
            };
          }
          if (!keepScroll && pageLoadMode === 'infiniteScroll') {
            scrollToTop(tableSelector.antd, tableSelector.rgd);
          }
          appendRef.current = false;
          return {
            list: newData,
            total: res.total,
            hash: _.uniqueId('logs_'),
            colWidths: calcColWidthByData(newData),
            fields: omitLogOrderKeys(filterOutBuiltinFields(getFields(newData, queryValues.date_field))),
            highlights: nextHighlights,
          };
        })
        .catch((e: any) => {
          loadTimeRef.current = null;
          appendRef.current = false;
          return {
            list: [],
            total: 0,
            hash: _.uniqueId('logs_'),
            fields: [],
            highlights: [],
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
      fields: [],
      highlights: [],
    });
  };

  const {
    data,
    loading,
    error: metadataError,
    run: fetchLogs,
    mutate: setData,
  } = useRequest<
    {
      list: { [index: string]: string }[];
      total: number;
      hash: string;
      colWidths?: { [key: string]: number };
      fields: string[]; // 日志内容的所有不重复字段名
      highlights: {
        [key: string]: string[];
      }[];
    },
    any
  >(service, {
    refreshDeps: [JSON.stringify(serviceParams)],
  });
  const total = Math.min(data?.total ?? 0, MAX_RESULT_WINDOW);

  const histogramService = () => {
    const queryValues = form.getFieldValue('query'); // 实时获取最新的查询条件
    if (refreshFlag && datasourceValue && queryValues && queryValues.index && queryValues.date_field && queryValues.range) {
      const range = parseRange(queryValues.range);
      return getHistogram({
        datasourceValue: datasourceValue,
        query: {
          index: queryValues.index,
          syntax: queryValues.syntax,
          date_field: queryValues.date_field,
          query: queryValues.query,
        },
        start: moment(range.start).valueOf(),
        end: moment(range.end).valueOf(),
        interval: interval?.value || 60,
        intervalUnit: interval?.unit || 'second',
        filters: queryValues.filters,
      })
        .then((res) => {
          return {
            data: res,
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
    refreshDeps: [refreshFlag, interval?.unit, interval?.value],
  });

  useEffect(() => {
    if (refreshFlag) {
      appendRef.current = false;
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
      cate: DatasourceCateEnum.elasticsearch,
      indexPatternId: queryValues?.index_pattern,
      datasource_id: form.getFieldValue('datasourceValue'),
      resource: { es_resource: { index: queryValues?.index } },
    },
    queryValues?.index_pattern + queryValues?.index,
  );

  useEffect(() => {
    setExecuteLoading(loading || histogramLoading);
  }, [loading, histogramLoading]);

  // P0-1: 稳定引用。避免插件每次重渲（如查询输入框敲字）导致 LogsViewer/Context value 重建，
  // 进而打穿 Raw/Table 的 memo。query 字符串参与 drilldownContext 是必要的（建链接要用），
  // 其余与输入无关的部分保持稳定。
  const drilldownContext = useMemo(
    () => ({
      cate: DatasourceCateEnum.elasticsearch,
      datasource_id: datasourceValue,
      resource: { es_resource: { index: queryValues?.index, date_field: queryValues?.date_field } },
      query: queryValues?.query,
    }),
    [datasourceValue, queryValues?.index, queryValues?.date_field, queryValues?.query],
  );

  const handleFilterFields = useCallback(
    (fieldKeys: string[]) => {
      return filteredFields(omitLogOrderKeys(fieldKeys), organizeFields);
    },
    [organizeFields],
  );

  const handleTimeFieldColumnFormat = useCallback(
    (val: string | number) => {
      if (!queryValues?.date_field) return val as string;
      if (queryValues?.index_pattern) {
        return getDateTokenDisplayValue({
          value: val,
          fieldValue: val,
          name: queryValues.date_field,
          fieldConfig: currentFieldConfig,
        });
      }
      const parsedTime = moment(val);
      if (parsedTime.isValid()) {
        return parsedTime.format('YYYY-MM-DD HH:mm:ss.SSS');
      }
      return val as string;
    },
    [queryValues?.date_field, queryValues?.index_pattern, currentFieldConfig],
  );

  const handleLinesColumnFormat = useCallback(
    (val: number) => {
      if (pageLoadMode === 'infiniteScroll') return val;
      return serviceParams.pageSize * (serviceParams.current - 1) + val;
    },
    [pageLoadMode, serviceParams],
  );

  const handleAdjustFieldValue = useCallback((formatedValue: string, highlightValue?: string[]) => {
    if (highlightValue) {
      return <span dangerouslySetInnerHTML={{ __html: purify.sanitize(getHighlightHtml(formatedValue, highlightValue)) }} />;
    }
    return formatedValue;
  }, []);

  const renderOrderContext = useCallback(
    (raw: Record<string, any> | undefined, variant: 'button' | 'icon') => (
      <LogOrderContext
        variant={variant}
        log={raw}
        timeField={queryValues?.date_field}
        organizeFields={organizeFields}
        formatTime={(time) => String(moment(time).valueOf())}
        fetchPage={(req) =>
          getESContextLogs({
            cate: DatasourceCateEnum.elasticsearch,
            datasource_id: datasourceValue,
            query: [{ ...req, index: queryValues?.index, time_field: queryValues?.date_field, stream_field: streamFieldRef.current }],
          })
        }
      />
    ),
    [datasourceValue, organizeFields, queryValues?.date_field, queryValues?.index],
  );

  const loadMoreProps = useLogLoadMore(
    pageLoadMode === 'infiniteScroll' && !!data && data.list.length < total && data.hash,
    loading,
    () => getIsAtBottom(tableSelector.antd, tableSelector.rgd),
    () => {
      appendRef.current = true;
      fixedRangeRef.current = true;
      setServiceParams((prev) => ({ ...prev, current: prev.current + 1 }));
    },
  );

  const ai = analysis.viewerProps({ logs: data?.list || [], loading, loaded: pageLoadMode === 'infiniteScroll', total: data?.total });

  return (
    <>
      {(!refreshFlag || (_.isEmpty(data?.list) && _.isEmpty(histogramData?.data))) && histogramFilters}
      {metadataError ? (
        <Alert
          type='error'
          showIcon
          message={t('metadata_load_failed')}
          action={
            <Button size='small' loading={loading} onClick={() => fetchLogs()}>
              {t('metadata_retry')}
            </Button>
          }
        />
      ) : refreshFlag ? (
        <>
          {!_.isEmpty(data?.list) || !_.isEmpty(histogramData?.data) ? (
            <LogsViewer
              {...ai}
              histogramFilters={histogramFilters}
              // state context
              fieldConfig={currentFieldConfig}
              indexData={indexData}
              range={queryValues?.range}
              drilldownContext={drilldownContext}
              // props
              id_key='__n9e_id_n9e__'
              raw_key='__n9e_raw_n9e__'
              logViewerFilterFields={withoutLogOrderFields}
              logViewerRenderCustomTagsArea={(log) => <LogOrderMeta log={log} />}
              logViewerExtraRender={
                IS_PLUS
                  ? (log) => (
                      <Space>
                        {ai.logViewerExtraRender?.(log)}
                        {renderOrderContext(log?.__n9e_raw_n9e__, 'button')}
                      </Space>
                    )
                  : undefined
              }
              rowPrefixRender={IS_PLUS ? (row) => renderOrderContext(row?.__n9e_raw_n9e__, 'icon') : undefined}
              showExistsAction
              timeField={queryValues?.date_field}
              histogramLoading={histogramLoading}
              histogram={histogramData?.data || []}
              histogramHash={histogramData?.hash}
              loading={loading}
              logs={data?.list || []}
              highlights={data?.highlights || []}
              logsHash={data?.hash}
              fields={data?.fields || []}
              showTopNSettings
              showPageLoadMode
              options={options}
              timeColumnWidth={240}
              organizeFields={organizeFields}
              setOrganizeFields={setOrganizeFields}
              filterFields={handleFilterFields}
              renderHistogramAddonAfterRender={(toggleNode) => {
                if (data) {
                  return (
                    <Space className='n9e-log-histogram-meta-content' size={6} wrap>
                      {rangeRef.current && (
                        <>
                          {moment(rangeRef.current?.from).format('YYYY-MM-DD HH:mm:ss.SSS')} ~ {moment(rangeRef.current?.to).format('YYYY-MM-DD HH:mm:ss.SSS')}
                        </>
                      )}
                      {IS_PLUS && (
                        <Popover
                          trigger='click'
                          content={
                            <Space>
                              <InputNumber
                                value={interval?.value}
                                min={1}
                                onBlur={(e) => {
                                  const val = _.toNumber(e.target.value);
                                  if (val > 0) {
                                    intervalFixedRef.current = true;
                                    const newInterval = {
                                      ...(interval || {}),
                                      value: val,
                                    } as Interval;
                                    setInterval(newInterval);
                                  }
                                }}
                                onPressEnter={(e: any) => {
                                  const val = _.toNumber(e.target.value);
                                  if (val > 0) {
                                    intervalFixedRef.current = true;
                                    const newInterval = {
                                      ...(interval || {}),
                                      value: val,
                                    } as Interval;
                                    setInterval(newInterval);
                                  }
                                }}
                              />
                              <Select
                                style={{ width: 80 }}
                                value={interval?.unit}
                                onChange={(val) => {
                                  intervalFixedRef.current = true;
                                  const newInterval = {
                                    ...(interval || {}),
                                    unit: val,
                                  } as Interval;
                                  setInterval(newInterval);
                                }}
                                options={[
                                  {
                                    label: t('common:time.second'),
                                    value: 'second',
                                  },
                                  {
                                    label: t('common:time.minute'),
                                    value: 'min',
                                  },
                                  {
                                    label: t('common:time.hour'),
                                    value: 'hour',
                                  },
                                  {
                                    label: t('common:time.day'),
                                    value: 'day',
                                  },
                                ]}
                              />
                            </Space>
                          }
                        >
                          <a>{t('query.interval_label')}</a>
                        </Popover>
                      )}
                      {toggleNode}
                      {IS_PLUS && (
                        <DownloadModal
                          marginLeft={0}
                          queryData={{ ...form.getFieldsValue(), total: data?.total }}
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
              colWidths={data?.colWidths}
              tableColumnsWidthCacheKey={`${LOGS_TABLE_COLUMNS_WIDTH_CACHE_KEY}${JSON.stringify({
                datasourceValue,
                index: queryValues?.index,
                indexData: _.sortBy(indexData, 'field'),
              })}`}
              optionsExtraRender={
                <Space>
                  {loadTimeRef.current !== null && (
                    <Space size={4}>
                      <span>{t(`${logExplorerNS}:logs.duration`)} :</span>
                      <span>{loadTimeRef.current} ms</span>
                    </Space>
                  )}
                  {pageLoadMode === 'pagination' ? (
                    <Pagination
                      size='small'
                      total={total}
                      current={serviceParams.current}
                      pageSize={serviceParams.pageSize}
                      onChange={(current, pageSize) => {
                        onPageChange();
                        appendRef.current = false;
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
                            <span>{t(`${logExplorerNS}:logs.count`)} :</span>
                            <span>{total}</span>
                          </Space>
                        );
                      }}
                    />
                  ) : (
                    <Space size={4}>
                      <span>{t(`${logExplorerNS}:logs.count`)} :</span>
                      <span>{total}</span>
                    </Space>
                  )}
                </Space>
              }
              onOptionsChange={updateOptions}
              {...loadMoreProps}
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
              timeFieldColumnFormat={handleTimeFieldColumnFormat}
              linesColumnFormat={handleLinesColumnFormat}
              adjustFieldValue={handleAdjustFieldValue}
              logClusting={{
                enabled: IS_PLUS,
                queryStrRef,
                logTotal: data?.total || 0,
                cate: DatasourceCateEnum.elasticsearch,
                datasourceValue,
                fieldCacheKey: queryValues.index,
              }}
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
                          fields: [],
                          highlights: [],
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
