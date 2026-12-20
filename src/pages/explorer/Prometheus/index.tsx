import React, { useEffect, useState } from 'react';
import { useLocation, useHistory } from 'react-router-dom';
import queryString from 'query-string';
import moment from 'moment';
import _ from 'lodash';
import { Space, Alert } from 'antd';
import { useTranslation } from 'react-i18next';
import { CommonStateContext } from '@/App';
import { FormInstance } from 'antd/lib/form/Form';

import { SIZE } from '@/utils/constant';
import PromGraph from '@/components/PromGraphCpt';
import { TooltipPinningContext } from '@/components/UPlotChart/TooltipPinningContext';
import { IRawTimeRange, timeRangeUnix, isMathString } from '@/components/TimeRangePicker';
import { getHistoryEventsById } from '@/services/warning';

import { queryStringOptions } from '../constants';
import { metricSource } from '../metricSource';
import ProbeBanner from '../components/ProbeBanner';
import HistoricalRecords, { setLocalQueryHistory } from './HistoricalRecords';
import { usePrometheusAiDock } from './aiDock';

const LOCAL_KEY = 'n9e-query-promql-history';

type IMode = 'table' | 'graph';
interface IProps {
  headerExtra: HTMLDivElement | null;
  datasourceValue: number;
  form: FormInstance;
  panelKey?: string;
  panelIdx?: number;
  showBuiltinMetrics?: boolean;
  allowReplaceHistory?: boolean;
  promQL?: string;
  defaultUnit?: string;
  showGlobalMetrics?: boolean;
  showBuilder?: boolean;
  onChange?: (promQL?: string) => void;
  promQLInputTooltip?: string;
  graphStandardOptionsType?: 'vertical' | 'horizontal';
  defaultType?: IMode; // 受控的 mode 和 querystring (mode) 是互斥的
  onDefaultTypeChange?: (newMode: IMode) => void;
  defaultTime?: IRawTimeRange; // 受控的 time 和 allowReplaceHistory 的 querystring (start, end) 是互斥的
  /** 外部下钻时间范围（单向同步，不与 onDefaultTimeChange 形成多面板回流） */
  externalRange?: IRawTimeRange;
  onDefaultTimeChange?: (newRange: IRawTimeRange) => void;
}

export default function Prometheus(props: IProps) {
  const {
    headerExtra,
    datasourceValue,
    form,
    panelKey,
    panelIdx = 0,
    showBuiltinMetrics = true,
    allowReplaceHistory,
    promQL,
    defaultUnit,
    showGlobalMetrics,
    showBuilder,
    onChange,
    promQLInputTooltip,
    graphStandardOptionsType = 'vertical',
    defaultType,
    onDefaultTypeChange,
    defaultTime,
    externalRange,
    onDefaultTimeChange,
  } = props;
  const history = useHistory();
  const { search } = useLocation();
  const query = queryString.parse(search, queryStringOptions);
  const defaultPromQL = promQL ? promQL : typeof query.prom_ql === 'string' ? query.prom_ql : '';
  const [defaultTimeState, setDefaultTimeState] = useState<undefined | IRawTimeRange>();
  const [promql, setPromql] = useState<string>(defaultPromQL);
  // 体检落地横幅：仅 __from=ds_verify 进入且首个面板展示；用户接管（改查询/点查询）或点 × 后收起
  const [probeBannerVisible, setProbeBannerVisible] = useState<boolean>(query.__from === 'ds_verify' && panelIdx === 0);
  const ai = usePrometheusAiDock({
    datasourceValue,
    // Reaching for the assistant is taking over, the onboarding banner steps aside.
    onTakeOver: () => setProbeBannerVisible(false),
  });

  const { t } = useTranslation('explorer');
  const { datasourceList } = React.useContext(CommonStateContext);
  const [invalidEvent, setInvalidEvent] = useState(false);
  const sources = React.useRef(datasourceList);
  sources.current = datasourceList;
  const explicit = new URLSearchParams(search).has('data_source_id');
  const eventId = new URLSearchParams(search).get('__event_id');
  useEffect(() => {
    setInvalidEvent(false);
    if (!eventId || defaultPromQL || explicit) {
      setPromql(defaultPromQL);
      return;
    }
    let current = true;
    const original = form.getFieldValue?.('datasourceValue');
    const active = () => current && form.getFieldValue?.('datasourceValue') === original;
    getHistoryEventsById(Number(eventId))
      .then(({ dat }) => {
        if (!active()) return;
        if (
          dat?.cate !== 'prometheus' ||
          !dat.prom_ql?.trim() ||
          !Number.isSafeInteger(dat.datasource_id) ||
          metricSource('?data_source_id=' + dat.datasource_id, sources.current || []) !== 'prometheus'
        ) {
          setInvalidEvent(true);
          return;
        }
        form.setFieldsValue({ datasourceValue: dat.datasource_id });
        setPromql(dat.prom_ql);
      })
      .catch(() => {
        if (active()) setInvalidEvent(true);
      });
    return () => {
      current = false;
    };
  }, [eventId, defaultPromQL, form, explicit]);

  useEffect(() => {
    const initialTime = externalRange ?? defaultTime;
    if (!initialTime) {
      if (typeof query.start === 'string' && typeof query.end === 'string') {
        setDefaultTimeState({
          start: isMathString(query.start) ? query.start : moment.unix(_.toNumber(query.start)),
          end: isMathString(query.end) ? query.end : moment.unix(_.toNumber(query.end)),
        });
      }
    } else {
      setDefaultTimeState(initialTime);
    }
  }, []);

  useEffect(() => {
    if (externalRange?.start && externalRange?.end) {
      setDefaultTimeState(externalRange);
    }
  }, [externalRange]);

  if (invalidEvent) return <Alert type='warning' showIcon message={t('invalidMetricSource')} />;
  return (
    <TooltipPinningContext.Provider value={false}>
      <PromGraph
        controlRef={ai.controlRef}
        onUserContextChange={ai.onUserContextChange}
        // key={promql} // 当存在 query.__event_id 时需要异步获取 datasourceValue 和 prom_ql，这时需要强制重新渲染
        type={query.mode as IMode}
        defaultType={defaultType}
        defaultTime={defaultTimeState}
        onTimeChange={(newRange) => {
          let { start, end } = newRange;
          if (moment.isMoment(start) && moment.isMoment(end)) {
            const parsedRange = timeRangeUnix(newRange);
            start = parsedRange.start as any;
            end = parsedRange.end as any;
          }
          if (panelIdx === 0 && allowReplaceHistory) {
            history.replace({
              search: queryString.stringify({ ...query, start, end }),
            });
          }
          if (onDefaultTimeChange) {
            onDefaultTimeChange(newRange);
          }
        }}
        promQL={promql}
        datasourceValue={datasourceValue}
        graphOperates={{ enabled: true }}
        globalOperates={{ enabled: true }}
        headerExtra={headerExtra}
        executeQuery={() => {
          // 用户主动点「查询」= 已接管，体检横幅让位
          setProbeBannerVisible(false);
          form.validateFields();
        }}
        showBuiltinMetrics={showBuiltinMetrics}
        graphStandardOptionsType={graphStandardOptionsType}
        graphStandardOptionsPlacement='bottomRight'
        defaultUnit={defaultUnit}
        showGlobalMetrics={showGlobalMetrics}
        showBuilder={showBuilder}
        noticeBanner={
          <>
            {ai.dock}
            {probeBannerVisible ? (
              <ProbeBanner
                datasourceId={datasourceValue}
                onClose={() => {
                  setProbeBannerVisible(false);
                }}
              />
            ) : undefined}
          </>
        }
        onChange={(newPromQL) => {
          if (newPromQL && newPromQL !== defaultPromQL) {
            // 用户改了查询 = 已接管，体检横幅让位
            setProbeBannerVisible(false);
          }
          if (newPromQL) {
            setLocalQueryHistory(`${LOCAL_KEY}-${datasourceValue}`, newPromQL);
          }
          onChange && onChange(newPromQL);
        }}
        promQLInputTooltip={promQLInputTooltip}
        onTypeChange={(newType) => {
          if (onDefaultTypeChange) {
            onDefaultTypeChange(newType);
          }
        }}
        queryExtra={ai.trigger}
        extra={
          <Space size={SIZE}>
            <HistoricalRecords localKey={LOCAL_KEY} datasourceValue={datasourceValue} onChange={setPromql} />
          </Space>
        }
        showExportButton
      />
    </TooltipPinningContext.Provider>
  );
}
