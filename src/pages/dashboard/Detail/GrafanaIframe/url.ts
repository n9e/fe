import moment from 'moment';

import type { IRawTimeRange } from '@/components/TimeRangePicker/types';
import { isValid } from '@/components/TimeRangePicker/utils';
import { adjustURL } from '@/pages/embeddedDashboards/utils';

import { isVariable } from './protocol';

const isShared = (key: string) => isVariable(key) || ['orgId', 'timezone', 'panelId'].includes(key);

function parseIframeUrl(iframeUrl: string) {
  if (!iframeUrl) return;
  try {
    return new URL(iframeUrl, window.location.href);
  } catch {
    return;
  }
}

// panelId 只用于首次定位面板。Grafana 上报后，关闭的面板不能在刷新时被配置重新打开。
export function readIframeConfig(iframeUrl: string) {
  const url = parseIframeUrl(iframeUrl);
  const defaults = new URLSearchParams();
  url?.searchParams.forEach((value, key) => {
    if (isVariable(key)) defaults.append(key, value);
  });
  const panelId = url?.searchParams.get('panelId') ?? null;
  url?.searchParams.delete('panelId');
  return { baseUrl: url?.href ?? iframeUrl, defaults, panelId };
}

function parseBound(value: string | null) {
  if (!value) return;
  if (/^-?\d+$/.test(value)) {
    const date = moment(Number(value));
    return date.isValid() ? date : undefined;
  }
  return isValid(value) ? value : undefined;
}

export function readRange(params: URLSearchParams, prefix: '' | '__' = params.has('__from') || params.has('__to') ? '__' : ''): IRawTimeRange | undefined {
  const start = parseBound(params.get(prefix + 'from'));
  const end = parseBound(params.get(prefix + 'to'));
  if (start !== undefined && end !== undefined) return { start, end };
}

export function rangeKey(range?: IRawTimeRange) {
  return range && JSON.stringify([range.start.valueOf(), range.end.valueOf()]);
}

export function writeRange(params: URLSearchParams, range: IRawTimeRange) {
  params.delete('from');
  params.delete('to');
  params.set('__from', String(range.start.valueOf()));
  params.set('__to', String(range.end.valueOf()));
}

// Stable key order, preserving the order of repeated values within a variable.
export function sharedSearch(params: URLSearchParams, defaults?: URLSearchParams, initialPanelId?: string | null) {
  const shared = new URLSearchParams();
  defaults?.forEach((value, key) => {
    if (!params.has(key)) shared.append(key, value);
  });
  if (initialPanelId != null && !params.has('panelId')) shared.set('panelId', initialPanelId);
  params.forEach((value, key) => {
    // kiosk 只从外层传入 Grafana，不接收 iframe 对它的反向修改。
    if (isShared(key) || key === 'kiosk') shared.append(key, value);
  });
  shared.sort();
  return shared.toString();
}

export function mergeGrafanaSearch(search: string, inner: URLSearchParams) {
  const outer = new URLSearchParams(search);
  // 未上报的变量沿用 URL 已有值。同名变量整组替换，包括多选和显式空值。
  for (const key of new Set(outer.keys())) {
    if (isShared(key) && (!isVariable(key) || inner.has(key))) outer.delete(key);
  }
  inner.forEach((value, key) => {
    if (isShared(key)) outer.append(key, value);
  });
  const range = readRange(inner, '');
  if (range) writeRange(outer, range);
  return outer;
}

export function buildIframeSrc(iframeUrl: string, shared: string, range: IRawTimeRange, intervalSeconds: number, darkMode: boolean) {
  const url = parseIframeUrl(iframeUrl);
  if (!url) return iframeUrl;
  const params = new URLSearchParams(shared);
  for (const key of new Set(params.keys())) url.searchParams.delete(key);
  params.forEach((value, key) => url.searchParams.append(key, value));
  return adjustURL(url.href, darkMode, { range, refreshIntervalSeconds: intervalSeconds, windowSearch: '' });
}
