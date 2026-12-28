import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Col, Form } from 'antd';
import { useInterval } from 'ahooks';
import { useTranslation } from 'react-i18next';
import _ from 'lodash';

import AutoRefresh from '@/components/TimeRangePicker/AutoRefresh';
import { FullscreenContext } from '../FullscreenButton/context';
import { NAME_SPACE } from '../../constants';

interface Tick {
  submission: string;
  id: string;
  keepScroll: boolean;
}

function useRefreshState(active: boolean, enabled: boolean) {
  const [seconds, setSeconds] = useState(0);
  const [tick, setTick] = useState<Tick>();
  const consumedScrollTick = useRef<string>();
  const [edited, setEdited] = useState<string>();
  const [clustering, setClustering] = useState(false);
  const [fullscreen, setFullscreen] = useState<HTMLDivElement | null>(null);
  return useMemo(
    () => ({ active, enabled, seconds, setSeconds, tick, setTick, consumedScrollTick, edited, setEdited, clustering, setClustering, fullscreen, setFullscreen }),
    [active, enabled, seconds, tick, edited, clustering, fullscreen],
  );
}

const RefreshContext = createContext<ReturnType<typeof useRefreshState> | null>(null);

export function LogRefreshProvider({ active, enabled, children }: { active: boolean; enabled: boolean; children: React.ReactNode }) {
  const state = useRefreshState(active, enabled);
  return <RefreshContext.Provider value={state}>{children}</RefreshContext.Provider>;
}

export function FullscreenRefreshSlot() {
  const refresh = useContext(RefreshContext);
  const fullscreen = useContext(FullscreenContext);
  return refresh?.enabled && fullscreen?.viewModalVisible ? <div ref={refresh.setFullscreen} /> : null;
}

// Only results observe ticks. A manual submission still drives the editor, sidebar and query history.
export function useLogRefreshQuery(clustering = false) {
  const form = Form.useFormInstance();
  const submission = Form.useWatch('refreshFlag', form);
  const refresh = useContext(RefreshContext);
  const tick = refresh?.tick && refresh.tick.submission === submission ? refresh.tick : undefined;
  const refreshFlag = tick?.id ?? submission;

  // The query owns the selected mode even when empty results unmount LogsViewer.
  const setClustering = refresh?.setClustering;
  const setSeconds = refresh?.setSeconds;
  useLayoutEffect(() => {
    if (!clustering || !setClustering || !setSeconds) return;
    setSeconds(0);
    setClustering(true);
    return () => setClustering(false);
  }, [clustering, setClustering, setSeconds]);

  // Sorting and histogram clicks reload the same submission. Only the poll's own request keeps its position.
  function consumeKeepScroll() {
    if (!refresh || !tick?.keepScroll || refresh.consumedScrollTick.current === tick.id) return false;
    refresh.consumedScrollTick.current = tick.id;
    return true;
  }

  // Polling reloads page one, so stop on both page and page-size changes.
  function onPageChange() {
    if (refresh?.seconds) refresh.setSeconds(0);
  }

  return { submission, refreshFlag, consumeKeepScroll, onPageChange };
}

export function useLogLoadMore(moreKey: string | false | undefined, loading: boolean, atBottom: () => boolean, loadMore: () => void) {
  const refresh = useContext(RefreshContext);
  const form = Form.useFormInstance();
  const [appending, setAppending] = useState<string>();

  // Keep the footer until the virtual list has measured the new rows. Otherwise
  // the shrinking scroll area jumps and can immediately request a second page.
  useEffect(() => {
    if (!appending || appending === moreKey) return;
    const frame = requestAnimationFrame(() => setAppending(undefined));
    return () => cancelAnimationFrame(frame);
  }, [appending, moreKey]);

  if (!moreKey && !appending) return {};
  if (refresh?.enabled && (refresh.seconds || appending)) {
    return {
      resultsFooter: (
        <PauseAndLoadMore
          disabled={!!appending || loading || refresh.edited === form.getFieldValue('refreshFlag')}
          onClick={() => {
            if (!moreKey) return;
            setAppending(moreKey);
            refresh.setSeconds(0);
            loadMore();
          }}
        />
      ),
    };
  }
  return {
    onScrollCapture: () => {
      if (!loading && atBottom()) loadMore();
    },
  };
}

function PauseAndLoadMore({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  const { t } = useTranslation(NAME_SPACE);
  return (
    <div className='flex justify-center py-3'>
      <Button size='small' disabled={disabled} onClick={onClick}>
        {t('refresh.pauseMore')}
      </Button>
    </div>
  );
}

interface Props {
  before?: React.ReactNode;
  loading: boolean;
  snapRangeRef: React.RefObject<{ from?: number }>;
  builderDirty?: boolean;
}

export default function LogRefresh(props: Props) {
  const state = useContext(RefreshContext);
  if (!state?.enabled) return props.before ? <Col flex='none'>{props.before}</Col> : null;
  return <Control {...props} state={state} />;
}

// Compare only request inputs. Column selection, cursor movement and display settings do not pause polling.
function inputKey(query: any) {
  if (!query) return '';
  const { syntax, range, index, index_pattern, date_field, database, table, time_field, sql, filters, query_builder_filter } = query;
  return JSON.stringify([
    syntax,
    range,
    index,
    index_pattern,
    date_field,
    database,
    table,
    time_field,
    syntax === 'sql' ? sql : [query.query, filters, query_builder_filter, query.defaultSearchField],
  ]);
}

function Control({ state, before, loading, snapRangeRef, builderDirty }: Props & { state: ReturnType<typeof useRefreshState> }) {
  const { t } = useTranslation(NAME_SPACE);
  const { active, seconds, setSeconds, setTick, edited, setEdited, fullscreen } = state;
  const form = Form.useFormInstance();
  const submission = Form.useWatch('refreshFlag', form);
  const datasource = Form.useWatch('datasourceValue', form);
  const query = Form.useWatch('query', form);
  const [visible, setVisible] = useState(!document.hidden);
  const key = inputKey(form.getFieldValue('query'));
  // Capture the baseline with the submission, including when the query changes in the same render.
  const [submitted, setSubmitted] = useState({ submission, key });
  if (submitted.submission !== submission) setSubmitted({ submission, key });
  const dirty = !!submission && (edited === submission || submitted.key !== key || builderDirty);
  const fixed = query?.range?.end !== 'now' || snapRangeRef.current?.from != null;
  const missingValueKey = query?.syntax === 'sql' && query.sqlVizType === 'timeseries' && !query.keys?.valueKey?.length;
  const canRun = active && visible && !!datasource && !!submission && !dirty && !fixed && !state.clustering && !missingValueKey;

  useEffect(() => {
    if (dirty) setEdited(submission);
  }, [dirty, submission, setEdited]);

  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      setSeconds(0);
    };
  }, [setSeconds]);

  useEffect(() => {
    setSeconds(0);
  }, [datasource, query?.syntax, setSeconds]);

  useEffect(() => {
    if (fixed && submission && !dirty) setSeconds(0);
  }, [fixed, submission, dirty, setSeconds]);

  function refresh(keepScroll: boolean) {
    if (document.hidden || loading || !canRun || snapRangeRef.current?.from != null) return;
    if (form.getFieldValue('refreshFlag') !== submission || inputKey(form.getFieldValue('query')) !== submitted.key) return;
    setTick({ submission, id: _.uniqueId('logRefresh_'), keepScroll });
  }

  // Settings mode only selects the interval. The query button owns manual execution and loading feedback.
  const poll = () => refresh(true);
  useInterval(poll, canRun && !loading && seconds > 0 ? seconds * 1000 : undefined);

  function getIntervalHint() {
    if (state.clustering) return t('refresh.clustering');
    if (missingValueKey) return t('refresh.valueRequired');
    if (dirty) return t('refresh.draft');
    if (!submission) return t('refresh.initial');
    if (fixed) return t('refresh.fixed');
  }
  const control = (
    <AutoRefresh
      mode='settings'
      before={fullscreen ? undefined : before}
      disabled={!canRun}
      intervalTooltip={getIntervalHint()}
      intervalSeconds={seconds}
      onIntervalSecondsChange={(next) => {
        if (next && !seconds) refresh(false);
        setSeconds(next);
      }}
      onRefresh={poll}
    />
  );
  return fullscreen ? createPortal(control, fullscreen) : <Col flex='none'>{control}</Col>;
}
