import React, { createContext, useEffect, useRef } from 'react';
import moment from 'moment';
import type { History } from 'history';
import type { IRawTimeRange } from '@/components/TimeRangePicker/types';
import { adjustURL } from '@/pages/embeddedDashboards/utils';

export const IFRAME_VIEW_URL_MESSAGE_TYPE = 'fc:dashboard-view-url-change';

const SYNCED_VIEW_META_KEYS = new Set(['orgId', 'panelId', 'timezone']);
const DETAIL_ONLY_SEARCH_KEYS = new Set([
  '__page',
  '__public__',
  '__show_header',
  '__show_variables',
  '__readonly',
  '__disable_fullscreen_exit',
  '__variable_value_fixed',
  '__datasourceValue',
  '__uuid__',
]);
const OUTER_TIME_SEARCH_KEYS = new Set(['__from', '__to']);
const INNER_TIME_SEARCH_KEYS = new Set(['from', 'to']);
const GRAFANA_DATE_MATH_RE = /^now(?:[+-]\d+[smhdwMyQ]|[+-][smhdwMyQ]|\/1?[smhdwMyQ])*$/;
const GRAFANA_EMBED_PATH_RE = /(?:^|\/)(?:d|d-solo)(?:\/|$)/;
const GRAFANA_SOLO_PATH_RE = /(?:^|\/)d-solo(?:\/|$)/;
const BUILTIN_TIME_TEMPLATE_RE = /^(?:\$__from|\$\{__from\}|\[\[__from\]\]|\$__to|\$\{__to\}|\[\[__to\]\])$/;
const MAX_IFRAME_MESSAGE_URL_LENGTH = 65536;

/**
 * 判断当前仪表盘是否存在已挂载且配置了有效 src 的 iframe 视图（整页 mode === 'iframe' 或当前展开渲染的 type === 'iframe' 面板）。
 * 仅在存在活动嵌入视图时才挂载 window message 监听，面板删除、行折叠或切换到纯原生看板时立即销毁监听。
 */
export function hasActiveDashboardIframe(configs?: { mode?: string; iframe_url?: unknown }, activePanels?: ReadonlyArray<{ type?: unknown; custom?: unknown }>): boolean {
  if (configs?.mode === 'iframe') {
    return typeof configs.iframe_url === 'string' && configs.iframe_url.trim().length > 0;
  }
  if (!Array.isArray(activePanels)) {
    return false;
  }
  return activePanels.some((panel) => {
    if (!panel || panel.type !== 'iframe') {
      return false;
    }
    const src = panel.custom && typeof panel.custom === 'object' ? (panel.custom as { src?: unknown }).src : undefined;
    return typeof src === 'string' && src.trim().length > 0;
  });
}

export interface DashboardIframeSyncContextValue {
  drivenRouteSearch: string;
  iframeDrivenRange: IRawTimeRange;
  iframeReloadKey: number;
  getLatestLiveSnapshot?: () => {
    search: string;
    range: IRawTimeRange;
  };
}

export const DashboardIframeSyncContext = createContext<DashboardIframeSyncContextValue | undefined>(undefined);

export function isSyncedIframeViewParam(key: string): boolean {
  return key.startsWith('var-') || SYNCED_VIEW_META_KEYS.has(key);
}

export function formatTimeRangeBound(bound: IRawTimeRange['start']): string {
  if (typeof bound === 'string' && bound.startsWith('now')) {
    return bound;
  }
  const parsed = moment.isMoment(bound) ? bound : moment(bound);
  return parsed.isValid() ? String(parsed.valueOf()) : String(bound);
}

function parseIframeTimeBound(raw: string | null): IRawTimeRange['start'] | undefined {
  const value = raw?.trim();
  if (!value) {
    return undefined;
  }
  if (GRAFANA_DATE_MATH_RE.test(value)) {
    return value;
  }
  if (/^\d+$/.test(value)) {
    const timestamp = Number(value);
    const parsed = moment(timestamp);
    return Number.isFinite(timestamp) && parsed.isValid() ? parsed : undefined;
  }
  const isoParsed = moment(value, moment.ISO_8601, true);
  if (isoParsed.isValid()) {
    return isoParsed;
  }
  return undefined;
}

function parseTimeRangeByKeys(search: string, fromKey: string, toKey: string): IRawTimeRange | undefined {
  const params = new URLSearchParams(search);
  const start = parseIframeTimeBound(params.get(fromKey));
  const end = parseIframeTimeBound(params.get(toKey));
  if (start === undefined || end === undefined) {
    return undefined;
  }
  return { start, end };
}

/**
 * 从外层 URL 查询串中的 __from / __to 解析合法时间范围。
 */
export function parseOuterTimeRangeFromSearch(search: string): IRawTimeRange | undefined {
  return parseTimeRangeByKeys(search, '__from', '__to');
}

/**
 * 从内层 Grafana URL 查询串中的 from / to 解析合法时间范围。
 */
export function parseIframeTimeRangeFromSearch(search: string): IRawTimeRange | undefined {
  return parseTimeRangeByKeys(search, 'from', 'to');
}

/**
 * 提取影响嵌套视图渲染的 URL 参数归一化签名（时间参数 + 非宿主原生变量的视图筛选参数）。
 * 对不同参数名按字典序归一化、对同名多选值保留相对顺序，避免 toggleFullscreen / Variables 等 queryString 重排键序时误触发 iframe 重载。
 */
export function getIframeRelevantSearchSignature(search: string, options: { protectedKeys?: ReadonlySet<string> } = {}): string {
  const { protectedKeys } = options;
  const params = new URLSearchParams(search);
  const grouped = new Map<string, string[]>();

  for (const [key, value] of params) {
    if (protectedKeys?.has(key) && !OUTER_TIME_SEARCH_KEYS.has(key)) {
      continue;
    }
    if (OUTER_TIME_SEARCH_KEYS.has(key) || INNER_TIME_SEARCH_KEYS.has(key) || isSyncedIframeViewParam(key)) {
      const list = grouped.get(key);
      if (list) {
        list.push(value);
      } else {
        grouped.set(key, [value]);
      }
    }
  }

  const sortedKeys = Array.from(grouped.keys()).sort();
  const canonical = new URLSearchParams();
  for (const key of sortedKeys) {
    for (const val of grouped.get(key)!) {
      canonical.append(key, val);
    }
  }
  return canonical.toString();
}

function normalizeBareKioskSearch(rawSearch: string): string {
  if (!rawSearch) return '';
  return rawSearch
    .split('&')
    .map((item) => {
      const separatorIndex = item.indexOf('=');
      const key = decodeURIComponent((separatorIndex === -1 ? item : item.slice(0, separatorIndex)).replace(/\+/g, ' '));
      return key === 'kiosk' && separatorIndex !== -1 && item.slice(separatorIndex + 1) === '' ? item.slice(0, separatorIndex) : item;
    })
    .join('&');
}

/**
 * 由外层 Flashcat 时间选择器修改时间时，统一写入外层标准参数 __from / __to，
 * 并清理非原生变量的遗留 from / to。
 */
export function replaceIframeDetailTimeSearch(currentSearch: string, range: IRawTimeRange, options: { protectedKeys?: ReadonlySet<string> } = {}): string {
  const { protectedKeys } = options;
  const currentParams = new URLSearchParams(currentSearch);
  const nextParams = new URLSearchParams();
  const startStr = formatTimeRangeBound(range.start);
  const endStr = formatTimeRangeBound(range.end);
  let insertedTime = false;

  for (const [key, value] of currentParams) {
    if (OUTER_TIME_SEARCH_KEYS.has(key)) {
      if (!insertedTime) {
        nextParams.append('__from', startStr);
        nextParams.append('__to', endStr);
        insertedTime = true;
      }
      continue;
    }
    if (INNER_TIME_SEARCH_KEYS.has(key) && !protectedKeys?.has(key)) {
      if (!insertedTime) {
        nextParams.append('__from', startStr);
        nextParams.append('__to', endStr);
        insertedTime = true;
      }
      continue;
    }
    nextParams.append(key, value);
  }

  if (!insertedTime) {
    nextParams.append('__from', startStr);
    nextParams.append('__to', endStr);
  }

  const serialized = normalizeBareKioskSearch(nextParams.toString());
  return serialized ? `?${serialized}` : '';
}

function isGrafanaSoloPath(pathOrUrl: string | undefined, baseOrigin: string): boolean {
  if (!pathOrUrl) {
    return false;
  }
  try {
    const pathname = pathOrUrl.startsWith('/') ? pathOrUrl.split('?')[0] : new URL(pathOrUrl, baseOrigin).pathname;
    return GRAFANA_SOLO_PATH_RE.test(pathname);
  } catch {
    return false;
  }
}

function extractTemplatedQueryKeys(rawTemplateSrc: string): Set<string> {
  const templatedKeys = new Set<string>();
  const qIndex = rawTemplateSrc.indexOf('?');
  if (qIndex === -1) {
    return templatedKeys;
  }
  const rawQuery = rawTemplateSrc.slice(qIndex + 1).split('#')[0];
  for (const pair of rawQuery.split('&')) {
    if (!pair) continue;
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) continue;
    const rawKey = pair.slice(0, eqIndex);
    const rawVal = pair.slice(eqIndex + 1);
    if (rawVal.includes('$') || rawVal.includes('[[')) {
      let decodedKey = rawKey;
      let decodedVal = rawVal;
      try {
        decodedKey = decodeURIComponent(rawKey);
        decodedVal = decodeURIComponent(rawVal);
      } catch {
        // 忽略非法转义，回退原始键值
      }
      if ((decodedKey === 'from' || decodedKey === 'to') && BUILTIN_TIME_TEMPLATE_RE.test(decodedVal.trim())) {
        continue;
      }
      templatedKeys.add(decodedKey);
    }
  }
  return templatedKeys;
}

/**
 * 用于 /dashboards/{id} 面板级 type="iframe" 的 Grafana 链接：
 * 在粘贴/跳转 URL 打开或用户点击外层 Flashcat 时间选择器时，将 URL 中的 var-* 与受控时间范围同步注入 Grafana iframe src；
 * 内层 postMessage 改时间/变量时不会改变 options.range 和 initialSearch，因此不会触发 iframe 重载。
 */
export function buildPanelGrafanaIframeSrc(
  resolvedSrc: string,
  options: {
    rawTemplateSrc: string;
    initialSearch: string;
    range: IRawTimeRange;
    baseOrigin?: string;
  },
): string {
  if (!resolvedSrc) {
    return resolvedSrc;
  }
  const baseOrigin = options.baseOrigin ?? (typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  try {
    const parsed = new URL(resolvedSrc, baseOrigin);
    if (!GRAFANA_EMBED_PATH_RE.test(parsed.pathname)) {
      return resolvedSrc;
    }

    const templatedKeys = extractTemplatedQueryKeys(options.rawTemplateSrc);
    const initialParams = new URLSearchParams(options.initialSearch);
    const multiVarEntries: Array<[string, string]> = [];
    const multiVarKeys = new Set<string>();

    for (const [key, value] of initialParams) {
      if (templatedKeys.has(key)) {
        continue;
      }
      if (key.startsWith('var-')) {
        multiVarKeys.add(key);
        multiVarEntries.push([key, value]);
      } else if ((key === 'orgId' || key === 'timezone') && !parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, value);
      }
    }

    for (const key of multiVarKeys) {
      parsed.searchParams.delete(key);
    }
    for (const [key, value] of multiVarEntries) {
      parsed.searchParams.append(key, value);
    }

    if (!templatedKeys.has('from')) {
      parsed.searchParams.set('from', formatTimeRangeBound(options.range.start));
    }
    if (!templatedKeys.has('to')) {
      parsed.searchParams.set('to', formatTimeRangeBound(options.range.end));
    }

    const normalized = normalizeBareKioskSearch(parsed.search.slice(1));
    parsed.search = normalized;

    if (resolvedSrc.startsWith('/')) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return resolvedSrc;
  }
}

/**
 * 仅用于 /dashboards/{id} 整页 iframe 计算 src：
 * 1. 过滤详情页专属 __page / __public__ 参数；
 * 2. 保留外层 URL 中多选同名 var-* 参数；
 * 3. 外层 URL 统一使用 __from / __to（兼容旧链接携带的 from / to），自动转换为内层 Grafana 的 from / to。
 */
export function buildDashboardDetailIframeSrc(
  url: string,
  darkMode: boolean,
  options: {
    range?: IRawTimeRange;
    preferWindowTimeParams?: boolean;
    refreshIntervalSeconds?: number;
    refreshLocalKey?: string;
    windowSearch: string;
  },
): string {
  const incomingParams = new URLSearchParams(options.windowSearch);
  const singlePassParams = new URLSearchParams();
  const multiVarEntries: Array<[string, string]> = [];
  const multiVarKeys = new Set<string>();

  const shouldPreserveWindowTime = options.preferWindowTimeParams !== false;
  const hasOuterTimeParams = incomingParams.has('__from') || incomingParams.has('__to');
  const windowOuterRange = shouldPreserveWindowTime ? parseOuterTimeRangeFromSearch(options.windowSearch) : undefined;
  const allowLegacyWindowFromTo = shouldPreserveWindowTime && !hasOuterTimeParams;

  for (const [key, value] of incomingParams) {
    if (DETAIL_ONLY_SEARCH_KEYS.has(key)) {
      continue;
    }
    if (INNER_TIME_SEARCH_KEYS.has(key) && !allowLegacyWindowFromTo) {
      continue;
    }
    if (key.startsWith('var-')) {
      multiVarKeys.add(key);
      multiVarEntries.push([key, value]);
    } else {
      singlePassParams.append(key, value);
    }
  }

  const explicitLegacyFrom = allowLegacyWindowFromTo && incomingParams.has('from') ? incomingParams.get('from') : null;
  const explicitLegacyTo = allowLegacyWindowFromTo && incomingParams.has('to') ? incomingParams.get('to') : null;
  const effectiveRange = windowOuterRange ?? (explicitLegacyFrom !== null && explicitLegacyTo !== null ? undefined : options.range);

  const baseAdjusted = adjustURL(url, darkMode, {
    ...options,
    range: effectiveRange,
    windowSearch: singlePassParams.toString() ? `?${singlePassParams.toString()}` : '',
  });

  const needsPartialTimeRestore = (explicitLegacyFrom !== null || explicitLegacyTo !== null) && effectiveRange !== undefined;
  if (multiVarEntries.length === 0 && !needsPartialTimeRestore) {
    return baseAdjusted;
  }

  try {
    const parsed = new URL(baseAdjusted);
    if (needsPartialTimeRestore) {
      if (explicitLegacyFrom !== null) {
        parsed.searchParams.set('from', explicitLegacyFrom);
      }
      if (explicitLegacyTo !== null) {
        parsed.searchParams.set('to', explicitLegacyTo);
      }
    }
    for (const key of multiVarKeys) {
      parsed.searchParams.delete(key);
    }
    for (const [key, value] of multiVarEntries) {
      parsed.searchParams.append(key, value);
    }
    const normalized = normalizeBareKioskSearch(parsed.search.slice(1));
    parsed.search = normalized;
    return parsed.toString();
  } catch {
    return baseAdjusted;
  }
}

interface ExtractedIframeMessage {
  search: string;
  pathname?: string;
}

function isExpectedMessageEnvelope(data: unknown): data is Record<string, unknown> {
  return data !== null && typeof data === 'object' && (data as Record<string, unknown>).type === IFRAME_VIEW_URL_MESSAGE_TYPE;
}

function isHttpOrHttpsProtocol(protocol: string): boolean {
  return protocol === 'http:' || protocol === 'https:';
}

function extractInnerMessage(data: unknown, senderOrigin?: string): ExtractedIframeMessage | undefined {
  if (!isExpectedMessageEnvelope(data)) {
    return undefined;
  }
  if (typeof data.pathname === 'string' && data.pathname.length > MAX_IFRAME_MESSAGE_URL_LENGTH) {
    return undefined;
  }
  const pathname = typeof data.pathname === 'string' ? data.pathname : undefined;
  if (typeof data.search === 'string') {
    if (data.search.length > MAX_IFRAME_MESSAGE_URL_LENGTH) {
      return undefined;
    }
    return { search: data.search, pathname };
  }
  if (typeof data.url === 'string') {
    if (data.url.length > MAX_IFRAME_MESSAGE_URL_LENGTH) {
      return undefined;
    }
    try {
      const hasSenderOrigin = typeof senderOrigin === 'string' && senderOrigin.length > 0 && senderOrigin !== 'null';
      const baseForUrl = hasSenderOrigin ? new URL(senderOrigin).origin : 'http://localhost';
      const parsed = new URL(data.url, baseForUrl);
      if (!isHttpOrHttpsProtocol(parsed.protocol)) {
        return undefined;
      }
      if (hasSenderOrigin && !isCompatibleIframeOrigin(parsed.origin, senderOrigin!, baseForUrl)) {
        return undefined;
      }
      return {
        search: parsed.search,
        pathname: pathname ?? parsed.pathname,
      };
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export interface MergeIframeViewSearchOptions {
  /** 宿主仪表盘自身的原生变量名集合；同名参数始终归宿主所有，不被内层 iframe 覆盖。 */
  protectedKeys?: ReadonlySet<string>;
  /** 是否忽略单图面板的 panelId（如面板级 /d-solo/ 或多 iframe 并存看板）。 */
  excludePanelId?: boolean;
  /** 多 iframe 并存模式下按发送源增量合并 var-*，仅替换当前发送源自己拥有过的 var-* 键。 */
  multiIframe?: boolean;
  /** 当前发送源上一次同步过的 var-* 键集合（仅 multiIframe 为 true 时使用）。 */
  previouslyOwnedVarKeys?: ReadonlySet<string>;
}

/**
 * 合并内层视图查询参数到外层 /dashboards/{id} URL：
 * 内层上报的 from / to 统一对齐映射为外层标准的 __from / __to，并清理非原生变量的遗留 from / to，确保外层始终只有一套 __from / __to。
 */
export function mergeIframeViewSearch(outerSearch: string, innerSearch: string, options: MergeIframeViewSearchOptions = {}): string {
  const { protectedKeys, excludePanelId = false, multiIframe = false, previouslyOwnedVarKeys } = options;
  const outerParams = new URLSearchParams(outerSearch);
  const innerParams = new URLSearchParams(innerSearch);
  const nextParams = new URLSearchParams();

  const isAllowedSyncKey = (key: string): boolean => {
    if (protectedKeys?.has(key)) {
      return false;
    }
    if (excludePanelId && key === 'panelId') {
      return false;
    }
    return isSyncedIframeViewParam(key);
  };

  const incomingSyncKeys = new Set<string>();
  for (const [key] of innerParams) {
    if (isAllowedSyncKey(key)) {
      incomingSyncKeys.add(key);
    }
  }

  const mappedInnerRange = parseIframeTimeRangeFromSearch(innerSearch);
  const canConvertLegacyOuterFromTo = !outerParams.has('__from') && !outerParams.has('__to') && !protectedKeys?.has('from') && !protectedKeys?.has('to');
  const fallbackOuterRange = mappedInnerRange === undefined && canConvertLegacyOuterFromTo ? parseIframeTimeRangeFromSearch(outerSearch) : undefined;
  const resolvedTimeRange = mappedInnerRange ?? fallbackOuterRange;
  let insertedTime = false;

  const appendResolvedTimeOnce = () => {
    if (resolvedTimeRange && !insertedTime) {
      nextParams.append('__from', formatTimeRangeBound(resolvedTimeRange.start));
      nextParams.append('__to', formatTimeRangeBound(resolvedTimeRange.end));
      insertedTime = true;
    }
  };

  for (const [key, value] of outerParams) {
    if (OUTER_TIME_SEARCH_KEYS.has(key)) {
      if (resolvedTimeRange) {
        appendResolvedTimeOnce();
      } else {
        nextParams.append(key, value);
      }
      continue;
    }
    if (INNER_TIME_SEARCH_KEYS.has(key) && !protectedKeys?.has(key)) {
      appendResolvedTimeOnce();
      continue;
    }
    if (!isAllowedSyncKey(key)) {
      nextParams.append(key, value);
      continue;
    }
    if (!multiIframe) {
      continue;
    }
    if (key.startsWith('var-')) {
      const shouldReplaceVar = incomingSyncKeys.has(key) || (previouslyOwnedVarKeys?.has(key) ?? false);
      if (!shouldReplaceVar) {
        nextParams.append(key, value);
      }
    } else if (!incomingSyncKeys.has(key)) {
      nextParams.append(key, value);
    }
  }

  appendResolvedTimeOnce();

  for (const [key, value] of innerParams) {
    if (isAllowedSyncKey(key)) {
      nextParams.append(key, value);
    }
  }

  const serialized = normalizeBareKioskSearch(nextParams.toString());
  return serialized ? `?${serialized}` : '';
}

export interface DashboardIframeCandidate {
  contentWindow: Window | null;
  src: string;
}

export interface ApplyDashboardIframeMessageOptions {
  iframes: Iterable<DashboardIframeCandidate>;
  history: Pick<History, 'location' | 'replace'>;
  baseOrigin?: string;
  /** 可选的显式受信源白名单；指定后，消息源除匹配已挂载 iframe src 外还必须命中白名单。 */
  trustedOrigins?: Iterable<string>;
  isWholePageIframe?: boolean;
  protectedKeys?: ReadonlySet<string>;
  sourceOwnedVarKeys?: WeakMap<object, Set<string>>;
  onInnerTimeRangeChange?: (range: IRawTimeRange) => void;
  onOuterSearchReplace?: (nextSearch: string) => void;
}

export function isCompatibleIframeOrigin(expectedSrc: string, actualOrigin: string, baseOrigin: string): boolean {
  if (!expectedSrc || !actualOrigin || actualOrigin === 'null' || actualOrigin.endsWith('/')) {
    return false;
  }
  try {
    const expectedUrl = new URL(expectedSrc, baseOrigin);
    const actualUrl = new URL(actualOrigin);
    const isBareActualOrigin = actualUrl.pathname === '/' && actualUrl.search === '' && actualUrl.hash === '' && actualUrl.username === '' && actualUrl.password === '';
    if (!isHttpOrHttpsProtocol(expectedUrl.protocol) || !isHttpOrHttpsProtocol(actualUrl.protocol) || !isBareActualOrigin) {
      return false;
    }
    if (expectedUrl.origin === actualUrl.origin) {
      return true;
    }
    if (expectedUrl.protocol === 'http:' && actualUrl.protocol === 'https:' && expectedUrl.hostname === actualUrl.hostname && expectedUrl.port === actualUrl.port) {
      return true;
    }
    const loopbackIpv4 = ['127', '0', '0', '1'].join('.');
    const isLoopback = (host: string) => host === 'localhost' || host === loopbackIpv4;
    if (expectedUrl.protocol === actualUrl.protocol && isLoopback(expectedUrl.hostname) && isLoopback(actualUrl.hostname) && expectedUrl.port === actualUrl.port) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function applyDashboardIframeUrlMessage(event: MessageEvent, options: ApplyDashboardIframeMessageOptions): boolean {
  if (!event.source || (typeof event.source !== 'object' && typeof event.source !== 'function')) {
    return false;
  }
  if (typeof window !== 'undefined' && event.source === window) {
    return false;
  }

  const extracted = extractInnerMessage(event.data, event.origin);
  if (extracted === undefined) {
    return false;
  }

  const currentLocation = options.history.location;
  const baseOrigin = options.baseOrigin ?? (typeof window !== 'undefined' ? window.location.origin : 'http://localhost');

  if (options.trustedOrigins) {
    const allowedOrigins = Array.from(options.trustedOrigins);
    if (!allowedOrigins.some((trusted) => isCompatibleIframeOrigin(trusted, event.origin, baseOrigin))) {
      return false;
    }
  }

  const iframeList = Array.from(options.iframes);
  let matchedFrame: DashboardIframeCandidate | undefined;

  for (const frame of iframeList) {
    if (!frame.contentWindow || frame.contentWindow !== event.source || !frame.src) {
      continue;
    }
    if (isCompatibleIframeOrigin(frame.src, event.origin, baseOrigin)) {
      matchedFrame = frame;
    }
    break;
  }

  if (!matchedFrame) {
    return false;
  }

  const isWholePageIframe = options.isWholePageIframe === true;
  const multiIframe = !isWholePageIframe && iframeList.length > 1;
  const isSoloPanel = !isWholePageIframe && (isGrafanaSoloPath(extracted.pathname, baseOrigin) || isGrafanaSoloPath(matchedFrame.src, baseOrigin));
  const excludePanelId = multiIframe || isSoloPanel;

  const sourceKey = event.source as object;
  const previouslyOwnedVarKeys = multiIframe ? options.sourceOwnedVarKeys?.get(sourceKey) : undefined;

  const nextSearch = mergeIframeViewSearch(currentLocation.search, extracted.search, {
    protectedKeys: options.protectedKeys,
    excludePanelId,
    multiIframe,
    previouslyOwnedVarKeys,
  });

  if (multiIframe && options.sourceOwnedVarKeys) {
    const nextOwnedVars = new Set<string>();
    const innerParams = new URLSearchParams(extracted.search);
    for (const [key] of innerParams) {
      if (key.startsWith('var-') && !options.protectedKeys?.has(key)) {
        nextOwnedVars.add(key);
      }
    }
    options.sourceOwnedVarKeys.set(sourceKey, nextOwnedVars);
  }

  if (options.onInnerTimeRangeChange) {
    const parsedInnerRange = parseIframeTimeRangeFromSearch(extracted.search);
    if (parsedInnerRange) {
      options.onInnerTimeRangeChange(parsedInnerRange);
    }
  }

  const normalizedCurrentSearch = currentLocation.search === '?' ? '' : currentLocation.search;
  if (nextSearch === normalizedCurrentSearch) {
    return false;
  }

  options.onOuterSearchReplace?.(nextSearch);
  options.history.replace({
    pathname: currentLocation.pathname,
    search: nextSearch,
    hash: currentLocation.hash,
  });
  return true;
}

export function useDashboardIframeUrlSync(options: {
  enabled: boolean;
  isWholePageIframe?: boolean;
  protectedKeys?: ReadonlySet<string>;
  trustedOrigins?: Iterable<string>;
  containerRef: React.RefObject<HTMLElement | null>;
  history: Pick<History, 'location' | 'replace'>;
  onInnerTimeRangeChange?: (range: IRawTimeRange) => void;
  onOuterSearchReplace?: (nextSearch: string) => void;
}): void {
  const { enabled, isWholePageIframe = false, protectedKeys, trustedOrigins, containerRef, history, onInnerTimeRangeChange, onOuterSearchReplace } = options;
  const sourceOwnedVarKeysRef = useRef<WeakMap<object, Set<string>>>(new WeakMap());
  const isWholePageIframeRef = useRef(isWholePageIframe);
  isWholePageIframeRef.current = isWholePageIframe;
  const historyRef = useRef(history);
  historyRef.current = history;
  const protectedKeysRef = useRef(protectedKeys);
  protectedKeysRef.current = protectedKeys;
  const trustedOriginsRef = useRef(trustedOrigins);
  trustedOriginsRef.current = trustedOrigins;
  const onInnerTimeRangeChangeRef = useRef(onInnerTimeRangeChange);
  onInnerTimeRangeChangeRef.current = onInnerTimeRangeChange;
  const onOuterSearchReplaceRef = useRef(onOuterSearchReplace);
  onOuterSearchReplaceRef.current = onOuterSearchReplace;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return undefined;
    }

    const handleMessage = (event: MessageEvent) => {
      if (!isExpectedMessageEnvelope(event.data) || !event.source || event.source === window) {
        return;
      }
      const container = containerRef.current;
      if (!container) {
        return;
      }
      const iframeElements = container.querySelectorAll('iframe');
      if (iframeElements.length === 0) {
        return;
      }
      const iframeNodes = Array.from(iframeElements).map((el) => ({
        contentWindow: el.contentWindow,
        src: el.getAttribute('src')?.trim() || '',
      }));

      applyDashboardIframeUrlMessage(event, {
        iframes: iframeNodes,
        history: historyRef.current,
        baseOrigin: window.location.origin,
        trustedOrigins: trustedOriginsRef.current,
        isWholePageIframe: isWholePageIframeRef.current,
        protectedKeys: protectedKeysRef.current,
        sourceOwnedVarKeys: sourceOwnedVarKeysRef.current,
        onInnerTimeRangeChange: onInnerTimeRangeChangeRef.current,
        onOuterSearchReplace: onOuterSearchReplaceRef.current,
      });
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [enabled, containerRef]);
}
