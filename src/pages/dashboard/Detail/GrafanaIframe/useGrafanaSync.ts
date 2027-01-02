import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';

import type { IRawTimeRange } from '@/components/TimeRangePicker/types';

import { getVariables, GrafanaVariable, readMessage } from './protocol';
import { buildIframeSrc, mergeGrafanaSearch, rangeKey, readIframeConfig, readRange, sharedSearch, writeRange } from './url';

export interface SyncProps {
  iframeUrl: string;
  darkMode: boolean;
  dev: boolean;
  range: IRawTimeRange;
  getDefaultRange: () => IRawTimeRange;
  intervalSeconds?: number;
  refreshLocalKey: string;
  onRangeSync: (range: IRawTimeRange) => void;
  onIntervalSync: (seconds?: number) => void;
  onVariablesSync: (variables: GrafanaVariable[]) => void;
}

function readView(search: string, defaults: URLSearchParams, initialPanelId: string | null) {
  const params = new URLSearchParams(search);
  const range = readRange(params);
  const legacy = range && (params.has('from') || params.has('to'));
  const refresh = Number(params.get('__refresh'));
  const seconds = Number.isFinite(refresh) && refresh > 0 ? refresh : 0;
  return { shared: sharedSearch(params, defaults, initialPanelId), range, time: rangeKey(range), legacy, seconds: params.has('__refresh') ? seconds : undefined };
}

export default function useGrafanaSync(props: SyncProps) {
  const { iframeUrl, darkMode, dev, range, getDefaultRange, intervalSeconds, refreshLocalKey, onRangeSync, onIntervalSync, onVariablesSync } = props;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const history = useHistory();
  const { search, pathname } = useLocation();
  const { baseUrl, defaults, panelId } = useMemo(() => readIframeConfig(iframeUrl), [iframeUrl]);
  const [initialPanelId, setInitialPanelId] = useState(panelId);
  const view = useMemo(() => readView(search, defaults, initialPanelId), [search, defaults, initialPanelId]);
  const cachedInterval = Number(window.localStorage.getItem(refreshLocalKey)) || 0;
  const interval = intervalSeconds ?? view.seconds ?? cachedInterval;
  const [frame, setFrame] = useState(() => ({
    src: buildIframeSrc(baseUrl, view.shared, view.range ?? range, view.seconds ?? interval, darkMode),
    reloadKey: 0,
  }));
  // Grafana can navigate without changing the DOM src. Track its logical URL separately.
  const last = useRef<{ src: string; time?: string; seconds?: number; flag?: string }>();

  useLayoutEffect(() => {
    onVariablesSync(getVariables(new URLSearchParams(view.shared)));
  }, [view.shared, onVariablesSync]);

  useLayoutEffect(() => {
    const previous = last.current;
    // History navigation can change the URL without going through the header.
    const nextRange = view.time !== previous?.time ? view.range ?? getDefaultRange() : range;
    const refreshChanged = previous?.seconds !== view.seconds;
    const seconds = refreshChanged ? view.seconds ?? cachedInterval : interval;
    if (rangeKey(nextRange) !== rangeKey(range)) onRangeSync(nextRange);
    if (refreshChanged && view.seconds !== intervalSeconds) onIntervalSync(view.seconds);
    if (view.legacy && view.range && history.location.search === search) {
      const params = new URLSearchParams(search);
      writeRange(params, view.range);
      history.replace({ ...history.location, search: params.toString() });
    }

    const src = buildIframeSrc(baseUrl, view.shared, nextRange, seconds, darkMode);
    const manual = range.refreshFlag && range.refreshFlag !== previous?.flag;
    last.current = { src, time: view.time, seconds: view.seconds, flag: range.refreshFlag };
    if (previous && (manual || previous.src !== src)) {
      setFrame((current) => ({ src, reloadKey: current.reloadKey + Number(current.src === src) }));
    }
  }, [view, baseUrl, darkMode, range, getDefaultRange, interval, intervalSeconds, cachedInterval, history, search, onRangeSync, onIntervalSync]);

  useLayoutEffect(() => {
    function receive(event: MessageEvent<unknown>) {
      const location = history.location;
      if (location.pathname !== pathname) return;
      const inner = readMessage(event, iframeRef.current?.contentWindow, iframeUrl, dev);
      if (!inner) return;
      const merged = mergeGrafanaSearch(location.search, inner);
      const current = new URLSearchParams(location.search);
      current.sort();
      merged.sort();
      const nextSearch = merged.toString();
      const changed = current.toString() !== nextSearch;
      if (!changed && initialPanelId === null) return;

      // Acknowledge the new view before replace propagates it to the header and back.
      const src = buildIframeSrc(baseUrl, sharedSearch(merged, defaults), readRange(merged) ?? range, interval, darkMode);
      if (last.current) last.current.src = src;
      if (initialPanelId !== null) setInitialPanelId(null);
      if (changed) history.replace({ ...location, search: nextSearch });
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [history, pathname, iframeUrl, dev, range, interval, darkMode, baseUrl, defaults, initialPanelId]);

  return { iframeRef, ...frame };
}
