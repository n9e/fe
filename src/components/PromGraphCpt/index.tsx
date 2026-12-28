/*
 * Copyright 2022 Nightingale Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */
/**
 * 类似 prometheus graph 的组件
 */
import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { createPortal } from 'react-dom';
import { Tabs, Button, Alert, Checkbox, Tooltip } from 'antd';
import { TooltipPlacement } from 'antd/lib/tooltip';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { IRawTimeRange, isMathString, timeRangeUnix } from '@/components/TimeRangePicker';
import type { QueryDockControl, QueryDockSnapshot } from '@/components/AiQueryDock/useQueryDockActions';
import { usePendingQuery } from '@/components/AiQueryDock/usePendingQuery';
import { QueryBoxColumn } from '@/components/QueryBoxPrefix';
import { N9E_PATHNAME } from '@/utils/constant';
import PromQLInputNG, { interpolateString, instantInterpolateString, includesVariables } from '@/components/PromQLInputNG';

import Table from './Table';
import Graph from './Graph';
import QueryStatsView, { QueryStats } from './components/QueryStatsView';
import PromQLInputNGWithTooltipWrapper from './components/PromQLInputNGWithTooltipWrapper';
import Panel from './components/Panel';
import './locale';
import './style.less';

interface IProps {
  url?: string;
  datasourceValue: number;
  contentMaxHeight?: number;
  defaultType?: 'table' | 'graph';
  type?: 'table' | 'graph';
  onTypeChange?: (type: 'table' | 'graph') => void;
  defaultTime?: IRawTimeRange | number;
  defaultRange?: IRawTimeRange;
  onTimeChange?: (time: IRawTimeRange) => void; // 用于外部控制时间范围
  promQL?: string;
  graphOperates?: {
    enabled: boolean;
  };
  globalOperates?: {
    enabled: boolean;
  };
  headerExtra?: HTMLDivElement | null;
  executeQuery?: (promQL?: string) => void;
  showBuiltinMetrics?: boolean;
  graphStandardOptionsType?: 'vertical' | 'horizontal';
  graphStandardOptionsPlacement?: TooltipPlacement;
  defaultUnit?: string;
  showGlobalMetrics?: boolean;
  showBuilder?: boolean;
  onChange?: (promQL?: string) => void;
  promQLInputTooltip?: string;
  /** Sits inside the PromQL box at its left end (e.g. the AI trigger); noticeBanner then hangs under the box, as wide as it. */
  queryExtra?: React.ReactNode;
  extra?: React.ReactElement;
  showExportButton?: boolean; // 是否显示导出按钮
  refetchOnZoom?: boolean;
  filterSeries?: (metric: Record<string, string>) => boolean;
  noticeBanner?: React.ReactNode; // 查询框与结果区之间的提示横幅（如数据源体检结论），由调用方控制显隐
  /** Embed the result panel and allow the host to trigger a refresh. */
  resultsOnly?: { refreshFlag: string };
  /**
   * Lets the page drive the query box the way a user would: write into it,
   * then press 查询. Separate steps on purpose — the assistant's cursor moves
   * between them, so what the user sees matches what happened.
   */
  controlRef?: React.MutableRefObject<PromGraphControl | null>;
  onUserContextChange?: () => void;
}

export interface PromGraphSnapshot extends QueryDockSnapshot {
  submitted?: string;
  range: IRawTimeRange;
  timestamp?: number;
  view?: 'table' | 'graph';
}

export type PromGraphControl = QueryDockControl<PromGraphSnapshot>;

const TabPane = Tabs.TabPane;

export default function index(props: IProps) {
  const { t } = useTranslation('promGraphCpt');
  const {
    url = `/api/${N9E_PATHNAME}/proxy`,
    datasourceValue,
    promQL,
    contentMaxHeight = 400,
    defaultType,
    type,
    onTypeChange,
    defaultTime,
    onTimeChange,
    graphOperates = {
      enabled: false,
    },
    globalOperates = {
      enabled: false,
    },
    headerExtra,
    executeQuery,
    showBuiltinMetrics,
    graphStandardOptionsType,
    graphStandardOptionsPlacement,
    showGlobalMetrics = true,
    showBuilder = true,
    onChange,
    promQLInputTooltip,
    queryExtra,
    extra,
    defaultRange,
    showExportButton,
    refetchOnZoom = false,
    noticeBanner,
    resultsOnly,
    controlRef,
    onUserContextChange,
  } = props;
  const [value, setValue] = useState<string | undefined>(promQL); // for promQLInput
  // What the results show. Kept apart from `value` so the box can hold an
  // expression that has not been run yet, the way it does while a user types.
  const [submitted, setSubmitted] = useState<string | undefined>(promQL);
  const filterSeries = submitted === promQL ? props.filterSeries : undefined;
  const valueRef = useRef<string | undefined>(promQL);
  const inputWrapRef = useRef<HTMLDivElement>(null);
  const queryButtonRef = useRef<HTMLElement>(null);
  const [queryStats, setQueryStats] = useState<QueryStats | null>(null);
  const [errorContent, setErrorContent] = useState('');
  const [tabActiveKey, setTabActiveKey] = useState(type || defaultType || 'table');
  const [timestamp, setTimestamp] = useState<number>(); // for table
  const [refreshFlag, setRefreshFlag] = useState(_.uniqueId('refreshFlag_')); // for table
  const [range, setRange] = useState<IRawTimeRange>({ start: 'now-1h', end: 'now' }); // for graph
  const [minStep, setMinStep] = useState<number>(); // for graph
  const [maxDataPoints, setMaxDataPoints] = useState<number>(); // for graph
  const rangeRef = useRef(range);
  const tabActiveKeyRef = useRef(tabActiveKey);
  tabActiveKeyRef.current = tabActiveKey;
  const timestampRef = useRef(timestamp);
  const submittedRef = useRef(submitted);
  const revisionRef = useRef(0);
  const modelResetTokenRef = useRef(0);
  const pending = usePendingQuery();
  const [queryPaused, setQueryPaused] = useState(false);
  const invalidate = () => {
    revisionRef.current += 1;
    onUserContextChange?.();
    pending.clear();
    setQueryPaused(false);
  };
  const updateRange = (next: IRawTimeRange) => {
    rangeRef.current = _.cloneDeep(next);
    setRange(next);
  };
  const updateTimestamp = (next?: number) => {
    timestampRef.current = next;
    setTimestamp(next);
  };
  const updateSubmitted = (next?: string) => {
    submittedRef.current = next;
    setSubmitted(next);
  };
  const externalContext = JSON.stringify({ datasourceValue, url, promQL, defaultTime, defaultRange, type });
  const previousContextRef = useRef(externalContext);
  useLayoutEffect(() => {
    if (previousContextRef.current !== externalContext) {
      previousContextRef.current = externalContext;
      invalidate();
    }
  }, [externalContext]);
  // `usePendingQuery` hands back a fresh object each render, so depend on the
  // stable callback inside it: depending on the object would abort the run in
  // flight on every render.
  const { abort: abortPending } = pending;
  useEffect(() => () => abortPending(), [abortPending]);
  const [completeEnabled, setCompleteEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [defaultUnit, setDefaultUnit] = useState<string | undefined>(props.defaultUnit);
  const [seriesFilterText, setSeriesFilterText] = useState('');
  const [relativeRange, setRelativeRange] = useState<IRawTimeRange | undefined>(() =>
    typeof defaultTime !== 'number' && defaultTime?.end && isMathString(defaultTime.end) ? defaultTime : undefined,
  );
  const preserveSeriesFilterRef = useRef(false);
  const handleQueryRequest = useCallback(() => {
    if (preserveSeriesFilterRef.current) {
      preserveSeriesFilterRef.current = false;
      return;
    }
    setSeriesFilterText('');
  }, []);

  useEffect(() => {
    if (typeof defaultTime === 'number') {
      if (tabActiveKey == 'table') {
        setRelativeRange(undefined);
        updateTimestamp(defaultTime);
      }
    } else {
      if (defaultTime?.start && defaultTime?.end) {
        const isRelativeEnd = isMathString(defaultTime.end);
        updateRange(defaultTime);
        setRelativeRange(isRelativeEnd ? defaultTime : undefined);
        updateTimestamp(isRelativeEnd ? undefined : timeRangeUnix(defaultTime).end);
        setRefreshFlag(_.uniqueId('refreshFlag_'));
      }
    }
  }, [defaultTime]);

  useEffect(() => {
    if (defaultRange?.start && defaultRange?.end) {
      updateRange(defaultRange);
    }
  }, [defaultRange]);

  useEffect(() => {
    if (type) {
      if (type !== tabActiveKey && value && datasourceValue) {
        preserveSeriesFilterRef.current = true;
      }
      setTabActiveKey(type);
    }
  }, [type]);

  useEffect(() => {
    // The caller's expression is both shown and queried: deep links, jumps from an event.
    valueRef.current = promQL;
    setValue(promQL);
    updateSubmitted(promQL);
  }, [promQL]);

  const change = (next?: string) => {
    valueRef.current = next;
    setValue(next);
  };
  const submit = () => {
    updateSubmitted(valueRef.current);
    setRefreshFlag(_.uniqueId('refreshFlag_'));
    executeQuery && executeQuery(valueRef.current);
  };

  useLayoutEffect(() => {
    if (!controlRef) return;
    controlRef.current = {
      snapshot: () => ({
        query: valueRef.current || '',
        submitted: submittedRef.current,
        range: _.cloneDeep(rangeRef.current),
        timestamp: timestampRef.current,
        view: tabActiveKey,
      }),
      revision: () => revisionRef.current,
      fill: (next, nextRange) => {
        pending.abort();
        setQueryPaused(true);
        if (next !== valueRef.current) modelResetTokenRef.current += 1;
        change(next);
        if (nextRange) {
          updateRange(nextRange);
          // The table is one instant; a window only shows on the graph.
          setTabActiveKey('graph');
          onTypeChange?.('graph');
        }
      },
      run: ({ signal } = {}) => {
        if (!valueRef.current?.trim() || !datasourceValue) return Promise.reject(new Error('A query and data source are required'));
        // Opening the run and sending it belong in one block, so the fetcher
        // gets the request and the refresh in a single render.
        const result = pending.begin(signal);
        setQueryPaused(false);
        submit();
        return result;
      },
      describeRun: () =>
        tabActiveKeyRef.current === 'graph'
          ? { unit: 'series', query_type: 'range', time_range: rangeRef.current }
          : { unit: 'series', query_type: 'instant', note: 'Evaluated at one instant; the panel time range did not apply.' },
      restore: (snapshot) => {
        pending.clear();
        setErrorContent('');
        setQueryStats(null);
        setQueryPaused(false);
        change(snapshot.query);
        updateSubmitted(snapshot.submitted);
        updateRange(_.cloneDeep(snapshot.range));
        updateTimestamp(snapshot.timestamp);
        if (snapshot.view) {
          setTabActiveKey(snapshot.view);
          onTypeChange?.(snapshot.view);
        }
        setRefreshFlag(_.uniqueId('refreshFlag_'));
      },
      // The box itself, not the whole row: the ring should not swallow the buttons or the dock.
      queryInput: () => inputWrapRef.current?.querySelector('.ant-input-affix-wrapper') ?? inputWrapRef.current,
      queryButton: () => queryButtonRef.current,
    };
    return () => {
      controlRef.current = null;
    };
  });

  const headerContainer = globalOperates.enabled ? headerExtra : null;
  const autocompleteControl = (
    <div className='prom-graph-global-operate' style={{ marginTop: headerContainer ? 5 : undefined }}>
      <Checkbox className='n9e-checkbox-padding-right-0' checked={completeEnabled} onChange={(e) => setCompleteEnabled(e.target.checked)}>
        {t('enable_autocomplete')}
      </Checkbox>
      <Tooltip title={t('autocomplete_tip')}>
        <QuestionCircleOutlined className='text-soft cursor-help' style={{ marginLeft: 4, fontSize: 12 }} />
      </Tooltip>
    </div>
  );

  return (
    <div className={`prom-graph-container${resultsOnly ? ' prom-graph-results-only' : ''}`}>
      {!resultsOnly && (headerContainer ? createPortal(autocompleteControl, headerContainer) : autocompleteControl)}
      {!resultsOnly && (
        <div className={`prom-graph-expression-input-ng${queryExtra ? ' ai-query-prom-with-dock' : ''}`} ref={inputWrapRef}>
          {/* With a dock, the buttons align to the box's top and the dock hangs under the box only. */}
          <div className={`flex gap-[8px]${queryExtra ? ' items-start' : ''}`}>
            <QueryBoxColumn className='flex min-w-0 w-full flex-col' below={queryExtra ? noticeBanner : undefined}>
              <div className='flex-shrink-1 min-w-0 w-full overflow-hidden'>
                <PromQLInputNGWithTooltipWrapper tooltip={promQLInputTooltip}>
                  <PromQLInputNG
                    prefix={queryExtra}
                    maxHeight={200}
                    enableAutocomplete={completeEnabled}
                    datasourceValue={datasourceValue}
                    showBuiltinMetrics={showBuiltinMetrics}
                    interpolateString={(query) => {
                      return interpolateString({
                        query,
                        range,
                        minStep,
                      });
                    }}
                    onMetricUnitChange={(newUnit) => {
                      setDefaultUnit(newUnit);
                    }}
                    showGlobalMetrics={showGlobalMetrics}
                    onChangeTrigger={['onBlur', 'onEnter']}
                    modelResetToken={modelResetTokenRef.current}
                    value={value}
                    onDraftChange={(next) => {
                      if (next !== valueRef.current) {
                        invalidate();
                        setQueryPaused(true);
                        change(next);
                      }
                    }}
                    onChange={(newVal) => {
                      // The user finished typing (blur or Enter): that both shows and runs it.
                      if (newVal !== valueRef.current) invalidate();
                      setQueryPaused(false);
                      change(newVal);
                      updateSubmitted(newVal);
                      onChange && onChange(newVal);
                    }}
                  />
                </PromQLInputNGWithTooltipWrapper>
              </div>
            </QueryBoxColumn>
            {extra && (
              <div className='flex-shrink-0'>
                {React.cloneElement(extra as React.ReactElement, {
                  onChange: (newValue?: string) => {
                    if (typeof newValue === 'string') {
                      invalidate();
                      change(newValue);
                      updateSubmitted(newValue);
                    }
                  },
                })}
              </div>
            )}
            <Button
              ref={queryButtonRef}
              className='flex-shrink-0'
              type='primary'
              loading={loading}
              onClick={() => {
                invalidate();
                submit();
              }}
            >
              {t('query_btn')}
            </Button>
          </div>
        </div>
      )}
      {tabActiveKey === 'table' && value && includesVariables(value) && (
        <Alert
          style={{ marginBottom: 16 }}
          message={t('table_promql_interpolate_string', {
            query: instantInterpolateString({
              query: value,
            }),
          })}
          type='info'
        />
      )}
      {/* With the AI rail, the banner hangs under the PromQL column so the spine can meet it. */}
      {noticeBanner && !queryExtra ? noticeBanner : null}
      {errorContent && <Alert style={{ marginBottom: 16 }} message={errorContent} type='error' />}
      <div style={{ minHeight: 0, height: resultsOnly ? 'auto' : '100%' }}>
        <Tabs
          destroyInactiveTabPane
          tabBarGutter={0}
          activeKey={tabActiveKey}
          onChange={(key: 'table' | 'graph') => {
            invalidate();
            if (key !== tabActiveKey && value && datasourceValue) {
              preserveSeriesFilterRef.current = true;
            }
            setTabActiveKey(key);
            onTypeChange && onTypeChange(key);
            setErrorContent('');
            setQueryStats(null);
          }}
          type='card'
          tabBarExtraContent={queryStats && <QueryStatsView {...queryStats} />}
        >
          {/* A view being switched away from lingers for the animation; the run is the active one's to answer. */}
          <TabPane tab={t('tab_table')} key='table'>
            <Table
              url={url}
              contentMaxHeight={contentMaxHeight}
              datasourceValue={datasourceValue}
              promql={submitted}
              setQueryStats={setQueryStats}
              setErrorContent={setErrorContent}
              timestamp={timestamp}
              relativeRange={relativeRange}
              setTimestamp={(next) => {
                invalidate();
                updateTimestamp(next);
              }}
              refreshFlag={resultsOnly?.refreshFlag ?? refreshFlag}
              loading={loading}
              setLoading={setLoading}
              defaultUnit={defaultUnit}
              showExportButton={showExportButton}
              seriesFilterText={seriesFilterText}
              onSeriesFilterTextChange={setSeriesFilterText}
              queryRequest={tabActiveKey === 'table' ? pending.queryRequest : undefined}
              queryPaused={queryPaused || tabActiveKey !== 'table'}
              onQueryRequest={handleQueryRequest}
            />
          </TabPane>
          <TabPane tab={t('tab_graph')} key='graph'>
            <Panel>
              <Graph
                url={url}
                contentMaxHeight={contentMaxHeight}
                datasourceValue={datasourceValue}
                promql={submitted}
                setQueryStats={setQueryStats}
                setErrorContent={setErrorContent}
                range={range}
                setRange={(newRange) => {
                  invalidate();
                  updateRange(newRange);
                  onTimeChange && onTimeChange(newRange);
                }}
                minStep={minStep}
                setMinStep={(next) => {
                  if (next !== minStep) {
                    invalidate();
                    setMinStep(next);
                  }
                }}
                maxDataPoints={maxDataPoints}
                setMaxDataPoints={(next) => {
                  if (next !== maxDataPoints) {
                    invalidate();
                    setMaxDataPoints(next);
                  }
                }}
                graphOperates={graphOperates}
                refreshFlag={resultsOnly?.refreshFlag ?? refreshFlag}
                loading={loading}
                setLoading={setLoading}
                graphStandardOptionsType={graphStandardOptionsType}
                graphStandardOptionsPlacement={graphStandardOptionsPlacement}
                defaultUnit={defaultUnit}
                refetchOnZoom={refetchOnZoom}
                filterSeries={filterSeries}
                onQueryContextChange={invalidate}
                seriesFilterText={seriesFilterText}
                onSeriesFilterTextChange={setSeriesFilterText}
                queryRequest={tabActiveKey === 'graph' ? pending.queryRequest : undefined}
                queryPaused={queryPaused || tabActiveKey !== 'graph'}
                onQueryRequest={handleQueryRequest}
              />
            </Panel>
          </TabPane>
        </Tabs>
      </div>
    </div>
  );
}
