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
import React, { useState, useEffect, useContext, useRef, useCallback } from 'react';
import moment from 'moment';
import _ from 'lodash';
import { Space, InputNumber, Radio, Button, Popover, Tooltip } from 'antd';
import { LineChartOutlined, AreaChartOutlined, SettingOutlined, ShareAltOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { TooltipPlacement } from 'antd/lib/tooltip';
import { useTranslation } from 'react-i18next';

import { CommonStateContext, basePrefix } from '@/App';
import TimeRangePicker, { IRawTimeRange, parseRange } from '@/components/TimeRangePicker';
import InputGroupWithFormItem from '@/components/InputGroupWithFormItem';
import TimeSeries from './components/TimeSeries';
import type { PromSeries } from './components/TimeSeries/data';
import { interpolateString, getRealStep } from '@/components/PromQLInputNG';
import { completeBreakpoints } from '@/pages/dashboard/Renderer/datasource/utils';
import { DASHBOARD_VERSION } from '@/pages/dashboard/config';

import { getPromData, setTmpChartData } from './services';
import type { QueryRequest } from '@/components/AiQueryDock/usePendingQuery';
import { QueryStats } from './components/QueryStatsView';
import LineGraphStandardOptions from './components/GraphStandardOptions';
import { RESULT_LIMIT } from './constants';

interface IProps {
  url: string;
  datasourceValue: number;
  promql?: string;
  setQueryStats: (stats: QueryStats) => void;
  setErrorContent: (content: string) => void;
  contentMaxHeight: number;
  range: IRawTimeRange;
  setRange: (range: IRawTimeRange) => void;
  minStep?: number;
  setMinStep: (step?: number) => void;
  maxDataPoints?: number;
  setMaxDataPoints: (maxDataPoints?: number) => void;
  graphOperates: {
    enabled: boolean;
  };
  refreshFlag: string;
  loading: boolean;
  setLoading: (loading: boolean) => void;
  graphStandardOptionsType?: 'vertical' | 'horizontal';
  graphStandardOptionsPlacement?: TooltipPlacement;
  defaultUnit?: string;
  panelWidth?: number; // 用于 Graph 组件的宽度计算
  refetchOnZoom?: boolean;
  filterSeries?: (metric: Record<string, string>) => boolean;
  seriesFilterText?: string;
  onSeriesFilterTextChange?: (value: string) => void;
  onQueryRequest?: () => void;
  queryRequest?: QueryRequest;
  queryPaused?: boolean;
  onQueryContextChange?: () => void;
}

enum ChartType {
  Line = 'line',
  StackArea = 'stackArea',
}

const getSerieName = (metric: any) => {
  const metricName = metric?.__name__ || '';
  const labels = _.keys(metric)
    .filter((ml) => ml !== '__name__')
    .map((label) => {
      return `${label}="${metric[label]}"`;
    });

  return `${metricName}{${_.join(labels, ',')}}`;
};

export default function Graph(props: IProps) {
  const { t } = useTranslation('promGraphCpt');
  const { datasourceList, darkMode: appDarkMode, siteInfo } = useContext(CommonStateContext);
  const darkMode = appDarkMode || localStorage.getItem('darkMode') === 'true' || document.body.classList.contains('theme-dark');
  const {
    url,
    datasourceValue,
    promql,
    setQueryStats,
    setErrorContent,
    contentMaxHeight,
    range,
    setRange,
    minStep,
    setMinStep,
    maxDataPoints,
    setMaxDataPoints,
    graphOperates,
    refreshFlag,
    loading,
    setLoading,
    graphStandardOptionsType,
    graphStandardOptionsPlacement = 'left',
    defaultUnit,
    panelWidth,
    refetchOnZoom = false,
    filterSeries,
    seriesFilterText,
    onSeriesFilterTextChange,
    onQueryRequest,
    queryRequest,
    queryPaused,
    onQueryContextChange,
  } = props;
  const [chartId] = useState(() => _.uniqueId('prom-explorer-'));
  const [queryResult, setQueryResult] = useState<{ series: PromSeries[]; time?: IRawTimeRange }>({ series: [] });
  const [zoomRangeState, setZoomRangeState] = useState<{ range: IRawTimeRange; sourceKey: string }>();
  const [resetZoomVersion, setResetZoomVersion] = useState(0);
  const rangeKey = JSON.stringify(range);
  const zoomSourceKey = JSON.stringify({ datasourceValue, promql, range });
  const activeZoomRange = refetchOnZoom && zoomRangeState?.sourceKey === zoomSourceKey ? zoomRangeState.range : undefined;
  const effectiveRange = activeZoomRange || range;
  const effectiveRangeKey = JSON.stringify(effectiveRange);
  const [highLevelConfig, setHighLevelConfig] = useState({
    shared: false,
    sharedSortDirection: 'desc',
    legend: true,
    unit: 'sishort', // 2024-05-08 从 'default' 改为 'sishort'
    reverseColorOrder: false,
    colorDomainAuto: true,
    colorDomain: [],
    chartheight: 300,
  });
  const [chartType, setChartType] = useState<ChartType>(ChartType.Line);
  // 用 Array.isArray 收窄并固定为 string[]，避免类型取决于具体环境对 siteInfo 的声明。
  const configuredLegendColumns = siteInfo?.explorer_timeseries_legend_columns;
  const legendColumns: string[] = Array.isArray(configuredLegendColumns) && configuredLegendColumns.length > 0 ? configuredLegendColumns : ['last'];
  const lineGraphProps = {
    custom: {
      drawStyle: 'lines',
      fillOpacity: chartType === ChartType.Line ? 0 : 0.5,
      stack: chartType === ChartType.Line ? 'hidden' : 'normal',
      lineInterpolation: 'smooth',
    },
    options: {
      legend: {
        displayMode: highLevelConfig.legend ? 'table' : 'hidden',
        columns: legendColumns,
      },
      tooltip: {
        mode: highLevelConfig.shared ? 'all' : 'single',
        sort: highLevelConfig.sharedSortDirection,
      },
      standardOptions: {
        unit: highLevelConfig.unit,
      },
    },
  };

  useEffect(() => {
    if (defaultUnit) {
      setHighLevelConfig({
        ...highLevelConfig,
        unit: defaultUnit,
      });
    }
  }, [defaultUnit]);

  useEffect(() => {
    if (refetchOnZoom) {
      setZoomRangeState(undefined);
      setResetZoomVersion((v) => v + 1);
    }
  }, [refetchOnZoom, zoomSourceKey]);

  const handleZoomWithoutDefault = useCallback(
    (times?: Date[]) => {
      if (!refetchOnZoom) return;
      onQueryContextChange?.();
      if (times?.length === 2) {
        setZoomRangeState({
          range: {
            start: moment(times[0]),
            end: moment(times[1]),
          },
          sourceKey: zoomSourceKey,
        });
      } else {
        setZoomRangeState(undefined);
        setResetZoomVersion((v) => v + 1);
      }
    },
    [refetchOnZoom, zoomSourceKey, onQueryContextChange],
  );

  useEffect(() => {
    if (queryPaused || queryRequest?.signal.aborted) return;
    if (!promql) {
      setQueryResult({ series: [] });
      setLoading(false);
      return;
    }
    if (datasourceValue && promql) {
      const controller = new AbortController();
      let settled = false;
      const abort = () => {
        controller.abort();
        setLoading(false);
        if (!settled) queryRequest?.complete(new DOMException('Query stopped', 'AbortError'));
      };
      queryRequest?.signal.addEventListener('abort', abort, { once: true });
      onQueryRequest?.();
      const parsedRange = parseRange(effectiveRange);
      const start = moment(parsedRange.start).unix();
      const end = moment(parsedRange.end).unix();
      const realStep = getRealStep({
        minStep,
        maxDataPoints: maxDataPoints || panelWidth,
        fromUnix: start,
        toUnix: end,
      });
      const queryStart = Date.now();
      setLoading(true);
      getPromData(
        `${url}/${datasourceValue}/api/v1/query_range`,
        {
          query: interpolateString({
            query: promql,
            range: effectiveRange,
            minStep,
            maxDataPoints: maxDataPoints || panelWidth,
          }),
          start,
          end,
          step: realStep,
        },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          const rows = Array.isArray(res?.result) ? res.result : [];
          const result = filterSeries ? rows.filter(({ metric }) => filterSeries(metric ?? {})) : rows;
          const tooLong = result.length > RESULT_LIMIT;
          const series = _.map(result.slice(0, RESULT_LIMIT), (item) => {
            return {
              id: _.uniqueId('series_'),
              name: getSerieName(item.metric),
              metric: item.metric,
              data: completeBreakpoints(realStep, item.values),
            };
          });
          setQueryStats({
            loadTime: Date.now() - queryStart,
            resolution: realStep,
            resultSeries: series.length,
          });

          // 数据和坐标范围使用同一次请求的时间快照，相对时间刷新后也同步更新。
          setQueryResult({ series, time: { start: moment.unix(start), end: moment.unix(end) } });
          setErrorContent(tooLong ? `Warning：Fetched ${result.length} metrics, only displaying first ${RESULT_LIMIT}` : '');
          settled = true;
          // What the query returned, not how much of it is drawn.
          queryRequest?.complete({ empty: result.length === 0, count: result.length });
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          const msg = _.get(err, 'message');
          setErrorContent(`Error executing query: ${msg}`);
          settled = true;
          queryRequest?.complete(err instanceof Error ? err : new Error(String(msg || err)));
        })
        .finally(() => {
          if (controller.signal.aborted) return;
          setLoading(false);
        });
      return () => {
        queryRequest?.signal.removeEventListener('abort', abort);
        abort();
      };
    }
  }, [effectiveRangeKey, minStep, maxDataPoints, datasourceValue, promql, refreshFlag, onQueryRequest, url, queryRequest, queryPaused, filterSeries]);

  return (
    <div className='prom-graph-graph-container'>
      <div className='prom-graph-graph-controls'>
        <Space wrap>
          <TimeRangePicker value={range} onChange={setRange} dateFormat='YYYY-MM-DD HH:mm:ss' />
          <InputGroupWithFormItem
            label={
              <Space>
                {t('promGraphCpt:max_data_points')}
                <Tooltip title={t('dashboard:query.prometheus.maxDataPoints.tip_2')}>
                  <QuestionCircleOutlined className='text-soft' />
                </Tooltip>
              </Space>
            }
          >
            <InputNumber
              style={{ width: 70 }}
              placeholder={_.toString(panelWidth ?? 240)}
              min={1}
              value={maxDataPoints}
              onKeyDown={(e: any) => {
                if (e.code === 'Enter') {
                  if (e.target.value) {
                    setMaxDataPoints(_.toNumber(e.target.value));
                  } else {
                    setMaxDataPoints(undefined);
                  }
                }
              }}
              onBlur={(e) => {
                if (e.target.value) {
                  setMaxDataPoints(_.toNumber(e.target.value));
                } else {
                  setMaxDataPoints(undefined);
                }
              }}
              controls={false}
            />
          </InputGroupWithFormItem>
          <InputGroupWithFormItem
            label={
              <Space>
                {t('promGraphCpt:min_step')}
                <Tooltip title={t('dashboard:query.prometheus.minStep.tip')}>
                  <QuestionCircleOutlined className='text-soft' />
                </Tooltip>
              </Space>
            }
          >
            <InputNumber
              placeholder='15'
              style={{ width: 60 }}
              value={minStep}
              onKeyDown={(e: any) => {
                if (e.code === 'Enter') {
                  if (e.target.value) {
                    setMinStep(_.toNumber(e.target.value));
                  } else {
                    setMinStep(undefined);
                  }
                }
              }}
              onBlur={(e) => {
                if (e.target.value) {
                  setMinStep(_.toNumber(e.target.value));
                } else {
                  setMinStep(undefined);
                }
              }}
              onStep={(value) => {
                setMinStep(value);
              }}
            />
          </InputGroupWithFormItem>
          <Radio.Group
            onChange={(e) => {
              setChartType(e.target.value);
            }}
            value={chartType}
            optionType='button'
            buttonStyle='solid'
          >
            <Tooltip title={t('line_chart')}>
              <Radio.Button value={ChartType.Line} aria-label={t('line_chart')}>
                <LineChartOutlined />
              </Radio.Button>
            </Tooltip>
            <Tooltip title={t('stacked_area_chart')}>
              <Radio.Button value={ChartType.StackArea} aria-label={t('stacked_area_chart')}>
                <AreaChartOutlined />
              </Radio.Button>
            </Tooltip>
          </Radio.Group>
          {graphOperates.enabled && (
            <>
              <Tooltip title={t('share_chart')}>
                <Button
                  icon={<ShareAltOutlined />}
                  aria-label={t('share_chart')}
                  onClick={() => {
                    const dataProps = {
                      type: 'timeseries',
                      version: DASHBOARD_VERSION,
                      name: promql,
                      step: minStep,
                      range: effectiveRange,
                      ...lineGraphProps,
                      targets: [
                        {
                          expr: promql,
                        },
                      ],
                      datasourceCate: 'prometheus',
                      datasourceName: _.find(datasourceList, { id: datasourceValue })?.name,
                      datasourceValue,
                    };
                    setTmpChartData([
                      {
                        configs: JSON.stringify({
                          dataProps,
                        }),
                      },
                    ]).then((res) => {
                      const ids = res.dat;
                      window.open(basePrefix + '/chart/' + ids);
                    });
                  }}
                />
              </Tooltip>
              {graphStandardOptionsType === 'horizontal' ? (
                <LineGraphStandardOptions highLevelConfig={highLevelConfig} setHighLevelConfig={setHighLevelConfig} type={graphStandardOptionsType} />
              ) : (
                <Popover
                  placement={graphStandardOptionsPlacement}
                  content={<LineGraphStandardOptions highLevelConfig={highLevelConfig} setHighLevelConfig={setHighLevelConfig} />}
                  trigger='click'
                  autoAdjustOverflow={false}
                  getPopupContainer={() => document.body}
                >
                  <Tooltip title={t('chart_settings')}>
                    <Button icon={<SettingOutlined />} aria-label={t('chart_settings')} />
                  </Tooltip>
                </Popover>
              )}
            </>
          )}
        </Space>
      </div>
      <TimeSeries
        id={chartId}
        key={refetchOnZoom ? `${resetZoomVersion}-${zoomSourceKey}` : undefined}
        values={lineGraphProps}
        series={queryResult.series}
        time={queryResult.time || effectiveRange}
        themeMode={darkMode ? 'dark' : undefined}
        legendTableMaxHeight={contentMaxHeight - 200}
        onZoomRangeChange={refetchOnZoom ? handleZoomWithoutDefault : undefined}
        zoomed={Boolean(activeZoomRange)}
        seriesFilterText={seriesFilterText}
        onSeriesFilterTextChange={onSeriesFilterTextChange}
        filteredText={t('filtered')}
      />
    </div>
  );
}
