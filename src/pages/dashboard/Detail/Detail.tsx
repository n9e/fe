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
import React, { useState, useRef, useEffect, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import _ from 'lodash';
import moment from 'moment';
import semver from 'semver';
import { useTranslation } from 'react-i18next';
import { useDeepCompareEffect, useInterval, useKeyPress, useLatest } from 'ahooks';
import { v4 as uuidv4 } from 'uuid';
import { useParams, useHistory, useLocation } from 'react-router-dom';
import { useBeforeunload } from 'react-beforeunload';
import queryString from 'query-string';
import { Alert, Modal, Button, Affix, message, notification, Spin } from 'antd';

import { useParamsAiAction } from '@/components/AiChat/utils/useHook';
import PageLayout from '@/components/pageLayout';
import { IRawTimeRange, parseRange, TimeRangePickerWithRefresh } from '@/components/TimeRangePicker';
import { Dashboard } from '@/store/dashboardInterface';
import { getDashboard, updateDashboard, updateDashboardConfigs, getDashboardPure, getAnnotations } from '@/services/dashboardV2';
import { getPayloadByUUID } from '@/pages/builtInComponents/services';
import { SetTmpChartData } from '@/services/metric';
import { CommonStateContext, basePrefix } from '@/App';
import MigrationModal from '@/pages/help/migrate/MigrationModal';
import RouterPrompt from '@/components/RouterPrompt';
import { adjustURL } from '@/pages/embeddedDashboards/utils';
import initializeVariablesValue from '@/pages/dashboard/Variables/utils/initializeVariablesValue';
import replaceTemplateVariables, { replaceDatasourceVariables } from '@/pages/dashboard/Variables/utils/replaceTemplateVariables';
import { countVariableReferences } from '@/pages/dashboard/Variables/utils/variableReferences';

import Variables, { IVariable } from '../Variables';
import { ILink, IDashboardConfig, DashboardAnnotation, IPanel, ITarget, JsonObject, JsonValue, ScopedVariables } from '../types';
import Panels from '../Panels';
import Title from './Title';
import { JSONParse } from '../utils';
import { getErrorMessage } from '../utils/json';
import { prepareVariableRename } from './utils/variableRename';
import Editor from '../Editor';
import { validateDashboardConfig } from '../utils/validateDashboardConfig';
import { mergePanelsToConfig, sortPanelsByGridLayout, updatePanelsInsertNewPanelToGlobal, ajustPanels, processRepeats } from '../Panels/utils';
import { DashboardMeta, DashboardRuntimeProvider, useGlobalState } from '../globalState';
import {
  scrollToLastPanel,
  getDefaultTimeRange,
  getDefaultIntervalSeconds,
  getDefaultTimezone,
  dashboardTimeCacheKey,
  dashboardTimezoneCacheKey,
  getFullscreenDisplayOptions,
  isFullscreenExitDisabled,
} from './utils';
import dashboardMigrator from './utils/dashboardMigrator';
import {
  buildDashboardDetailIframeSrc,
  DashboardIframeSyncContext,
  formatTimeRangeBound,
  getIframeRelevantSearchSignature,
  hasActiveDashboardIframe,
  parseIframeTimeRangeFromSearch,
  parseOuterTimeRangeFromSearch,
  replaceIframeDetailTimeSearch,
  useDashboardIframeUrlSync,
} from './utils/iframeViewUrlSync';
import { resolveSharedPanelDatasource } from './utils/resolveSharedPanelDatasource';
import { getEmbeddedVariables } from './utils/embeddedVariables';
import adjustInitialValues from '../Renderer/utils/adjustInitialValues';
import './style.less';

interface URLParam {
  id: string;
}

interface InlineDashboard {
  name: string;
  configs: IDashboardConfig;
}

export type EmbeddedDashboardOptions = (
  | { dashboardId: string; builtinUUID?: never; template?: never }
  | { dashboardId?: never; builtinUUID: string | number; template?: never }
  | { dashboardId?: never; builtinUUID?: never; template: InlineDashboard }
) & {
  search?: string;
  fixedVariables?: Record<string, string>;
};

interface IProps {
  /** 独立只读实例：显式指定仪表盘来源，不读取或改写宿主页面路由及普通仪表盘缓存。 */
  embedded?: EmbeddedDashboardOptions;
  /** 允许宿主工具栏承载嵌入仪表盘的标题和原生时间控件。 */
  embeddedHeaderContainer?: HTMLElement;
  isPreview?: boolean;
  isBuiltin?: boolean;
  gobackPath?: string;
  builtinParams?: string | number;
  /** 在详情页右上角操作区最左侧插入调用方专属操作。 */
  headerLeadingActions?: React.ReactNode;
  onLoaded?: (dashboard: Dashboard['configs']) => boolean;
  /** 为嵌入实例补充初始变量值，显式 URL 参数优先。 */
  getInitialVariableValues?: (variables: IVariable[]) => Record<string, string>;
  /** 向调用方通知当前实例的变量值和选项，不参与变量持久化。 */
  onVariablesChange?: (variables: IVariable[]) => void;
  /** 通知调用方初始时间及后续变化，不改变当前实例的时间管理。 */
  onRangeChange?: (range: IRawTimeRange) => void;
  /** 外部下钻时间变化时同步当前实例，保留已选择的仪表盘变量。 */
  range?: IRawTimeRange;
  hideGoBack?: boolean;
  hideGoList?: boolean;
}

interface FetchDashboardParams {
  id: string;
  template?: InlineDashboard;
  builtinParams?: IProps['builtinParams'];
}

interface DashboardUpdatePayload {
  configs: string;
  name?: string;
  ident?: string;
  tags?: string;
  note?: string;
}

interface RouterPromptHandle {
  redirect: () => void;
  hidePrompt: () => void;
}

const fetchDashboard = ({ id, builtinParams, template }: FetchDashboardParams) => {
  // Inline templates have no persisted dashboard ID. Migration must only touch this instance.
  if (template) return Promise.resolve(_.cloneDeep(template));
  if (builtinParams) {
    return getPayloadByUUID(builtinParams).then((res) => JSON.parse(res.content));
  }
  return getDashboard(id);
};
const builtinParamsToID = (params: Record<string, string | (string | null)[] | null>) => {
  const value = params.__uuid__;
  return Array.isArray(value) ? `${value[0] ?? ''}` : `${value ?? ''}`;
};

/** 递归替换面板目标中的变量，变量列表由所属仪表盘实例显式提供。 */
const replaceTargetQueryVariables = (value: JsonValue, range: IRawTimeRange, variables: IVariable[], scopedVars?: ScopedVariables): JsonValue => {
  if (typeof value === 'string') {
    return replaceTemplateVariables(value, { range, scopedVars, variables });
  }
  if (Array.isArray(value)) {
    return value.map((item) => replaceTargetQueryVariables(item, range, variables, scopedVars));
  }
  if (value && typeof value === 'object') {
    return Object.keys(value).reduce<Record<string, JsonValue>>((result, key) => {
      const nestedValue = value[key];
      if (nestedValue !== undefined) {
        result[key] = replaceTargetQueryVariables(nestedValue, range, variables, scopedVars);
      }
      return result;
    }, {});
  }
  return value;
};

function EmbeddedLayout({ children }: React.PropsWithChildren<{ customArea?: React.ReactNode }>) {
  return <>{children}</>;
}

/** 为详情、分享和嵌入入口创建独立运行时实例，防止同页仪表盘共享变量状态。 */
export default function DetailV2(props: IProps) {
  return (
    <DashboardRuntimeProvider key={props.embedded ? JSON.stringify(props.embedded) : 'page'}>
      <DetailContent {...props} />
    </DashboardRuntimeProvider>
  );
}

/** 渲染单个仪表盘详情，并协调配置、变量和面板的页面内状态。 */
function DetailContent(props: IProps) {
  const { embedded, gobackPath, headerLeadingActions, hideGoBack, hideGoList } = props;
  const isPreview = !!embedded || !!props.isPreview;
  const isBuiltin = !!embedded?.template || !!embedded?.builtinUUID || !!props.isBuiltin;
  const builtinParams = embedded?.builtinUUID ?? props.builtinParams;
  const Layout = embedded ? EmbeddedLayout : PageLayout;
  const Header = embedded ? React.Fragment : Affix;
  const { t } = useTranslation('dashboard');
  const history = useHistory();
  const location = useLocation();
  const { dashboardDefaultRangeIndex, perms, groupedDatasourceList, darkMode, datasourceList } = useContext(CommonStateContext);
  const isAuthorized = _.includes(perms, '/dashboards/put') && !isPreview;
  const [dashboardMeta, setDashboardMeta] = useGlobalState('dashboardMeta');
  const [variablesWithOptions, setVariablesWithOptions] = useGlobalState('variablesWithOptions');
  useEffect(() => {
    props.onVariablesChange?.(variablesWithOptions);
  }, [variablesWithOptions, props.onVariablesChange]);
  const [, setGlobalRange] = useGlobalState('range');
  const [, setParamsAiAction] = useParamsAiAction();
  const routeParams = useParams<URLParam>();
  const query = queryString.parse(embedded ? embedded.search || '' : location.search) as Record<string, string | string[] | null | undefined>;
  const id = embedded
    ? embedded.template
      ? 'inline'
      : embedded.dashboardId ?? String(embedded.builtinUUID)
    : isBuiltin
    ? builtinParamsToID(query as Record<string, string | (string | null)[] | null>)
    : routeParams.id;
  const fullscreenDisplayOptions = getFullscreenDisplayOptions(embedded ? {} : query);
  // 点击按钮准备进入全屏时 viewMode 尚未变成 fullscreen，此时 fullscreenDisplayOptions.disableExit 恒为 false，
  // 提示是否展示必须读原始 URL 参数，不能复用 disableExit
  const fullscreenExitDisabled = isFullscreenExitDisabled(query);
  const effectiveIsPreview = isPreview || fullscreenDisplayOptions.readonly;
  const effectiveIsAuthorized = isAuthorized && !fullscreenDisplayOptions.readonly;
  const [dashboard, setDashboard] = useState<Dashboard>({} as Dashboard);
  const [loadedRouteId, setLoadedRouteId] = useState<string>();
  const [dashboardLinks, setDashboardLinks] = useState<ILink[]>();
  const [panels, setPanels] = useState<IPanel[]>([]);
  const [annotations, setAnnotations] = useState<DashboardAnnotation[]>([]);
  const [annotationsRefreshFlag, setAnnotationsRefreshFlag] = useState<string>(_.uniqueId('annotationsRefreshFlag_'));
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const loadRequestRef = useRef(0);
  const initialVariableValuesRef = useLatest(props.getInitialVariableValues);
  const [range, setRange] = useState<IRawTimeRange>(
    props.range ?? getDefaultTimeRange(id as string, query as Record<string, string | string[] | null | undefined>, dashboardDefaultRangeIndex as number | undefined, !embedded),
  );
  const [iframeDrivenState, setIframeDrivenState] = useState<{
    id?: string;
    range: IRawTimeRange;
    search: string;
    reloadKey: number;
  }>({
    id,
    range,
    search: location.search,
    reloadKey: 0,
  });
  const latestIframeLiveRef = useRef<{ id?: string; range: IRawTimeRange; search: string }>({
    id,
    range,
    search: location.search,
  });
  if (latestIframeLiveRef.current.id !== id) {
    latestIframeLiveRef.current = {
      id,
      range,
      search: location.search,
    };
  }
  useEffect(() => {
    if (props.range) {
      const nextRange = props.range;
      const nextSearch = latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.search : location.search;
      latestIframeLiveRef.current = {
        id,
        range: nextRange,
        search: nextSearch,
      };
      setRange(nextRange);
      setIframeDrivenState((prev) => ({
        id,
        range: nextRange,
        search: prev.id === id ? prev.search : location.search,
        reloadKey: prev.reloadKey,
      }));
    }
  }, [props.range, id, location.search]);
  useEffect(() => {
    props.onRangeChange?.(range);
  }, [range, props.onRangeChange]);
  const [timezone, setTimezone] = useState<string>(getDefaultTimezone(id as string, query as Record<string, string | string[] | null | undefined>, !embedded) as string);
  const [intervalSeconds, setIntervalSeconds] = useState<number | undefined>(getDefaultIntervalSeconds(query as Record<string, string | string[] | null | undefined>));
  const [editable, setEditable] = useState(true);
  const [editorData, setEditorData] = useState({
    visible: false,
    id: '',
    initialValues: {} as IPanel,
  });
  const [migrationVisible, setMigrationVisible] = useState(false);
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);
  const [allowedLeave, setAllowedLeave] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [variablesInitialized, setVariablesInitialized] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const editModalVariablecontainerRef = useRef<HTMLDivElement>(null);
  const initialRouteSearchRef = useRef<{ id?: string; search: string }>({ id, search: location.search });
  if (initialRouteSearchRef.current.id !== id) {
    initialRouteSearchRef.current = { id, search: location.search };
  }
  const internalSyncedSearchRef = useRef<{ id?: string; search: string }>({ id, search: location.search });
  const outerRangeModifiedRef = useRef<{ id?: string; modified: boolean }>({ id, modified: false });
  if (outerRangeModifiedRef.current.id !== id) {
    outerRangeModifiedRef.current = { id, modified: false };
  }
  const nativeVariableNames = React.useMemo(() => {
    if (dashboard.configs?.mode === 'iframe') {
      return undefined;
    }
    const names = new Set<string>();
    for (const item of dashboard.configs?.var ?? []) {
      if (item?.name) {
        names.add(item.name);
      }
    }
    for (const item of variablesWithOptions ?? []) {
      if (item?.name) {
        names.add(item.name);
      }
    }
    return names;
  }, [dashboard.configs?.mode, dashboard.configs?.var, variablesWithOptions]);
  const isDetailIframeSyncEnabled = !embedded && !isPreview && !isBuiltin;
  const hasActiveIframeSyncTarget = isDetailIframeSyncEnabled && loadedRouteId === id && hasActiveDashboardIframe(dashboard.configs, panels);
  const resolvedIframeDrivenRange = iframeDrivenState.id === id ? iframeDrivenState.range : range;
  const resolvedIframeDrivenSearch = iframeDrivenState.id === id ? iframeDrivenState.search : initialRouteSearchRef.current.search;
  const iframeReloadKey = iframeDrivenState.reloadKey;
  const getLatestLiveSnapshot = useCallback(
    () => ({
      range: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : resolvedIframeDrivenRange,
      search: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.search : resolvedIframeDrivenSearch,
    }),
    [id, resolvedIframeDrivenRange, resolvedIframeDrivenSearch],
  );
  const wholePageDrivenSnapshotRef = useRef({
    id,
    darkMode,
    intervalSeconds,
    drivenState: iframeDrivenState,
    range: resolvedIframeDrivenRange,
    search: resolvedIframeDrivenSearch,
  });
  if (wholePageDrivenSnapshotRef.current.id !== id || wholePageDrivenSnapshotRef.current.drivenState !== iframeDrivenState) {
    wholePageDrivenSnapshotRef.current = {
      id,
      darkMode,
      intervalSeconds,
      drivenState: iframeDrivenState,
      range: resolvedIframeDrivenRange,
      search: resolvedIframeDrivenSearch,
    };
  } else if (wholePageDrivenSnapshotRef.current.darkMode !== darkMode || wholePageDrivenSnapshotRef.current.intervalSeconds !== intervalSeconds) {
    wholePageDrivenSnapshotRef.current = {
      id,
      darkMode,
      intervalSeconds,
      drivenState: iframeDrivenState,
      range: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : resolvedIframeDrivenRange,
      search: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.search : resolvedIframeDrivenSearch,
    };
  }
  const iframeSyncContextValue = React.useMemo(
    () =>
      isDetailIframeSyncEnabled
        ? {
            drivenRouteSearch: resolvedIframeDrivenSearch,
            iframeDrivenRange: resolvedIframeDrivenRange,
            iframeReloadKey,
            getLatestLiveSnapshot,
          }
        : undefined,
    [isDetailIframeSyncEnabled, resolvedIframeDrivenSearch, resolvedIframeDrivenRange, iframeReloadKey, getLatestLiveSnapshot],
  );
  useDashboardIframeUrlSync({
    enabled: hasActiveIframeSyncTarget,
    isWholePageIframe: dashboard.configs?.mode === 'iframe',
    protectedKeys: nativeVariableNames,
    containerRef,
    history,
    onOuterSearchReplace: (nextSearch) => {
      internalSyncedSearchRef.current = { id, search: nextSearch };
      latestIframeLiveRef.current = {
        id,
        range: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : range,
        search: nextSearch,
      };
    },
    onInnerTimeRangeChange: (innerRange) => {
      latestIframeLiveRef.current = {
        id,
        range: innerRange,
        search: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.search : history.location.search,
      };
      setRange((prev) =>
        formatTimeRangeBound(prev.start) === formatTimeRangeBound(innerRange.start) && formatTimeRangeBound(prev.end) === formatTimeRangeBound(innerRange.end) ? prev : innerRange,
      );
    },
  });
  const applyOuterDrivenRangeChange = (nextRange: IRawTimeRange) => {
    let latestSearch = history.location.search;
    if (isDetailIframeSyncEnabled) {
      latestSearch = replaceIframeDetailTimeSearch(history.location.search, nextRange, {
        protectedKeys: nativeVariableNames,
      });
      internalSyncedSearchRef.current = { id, search: latestSearch };
      const normalizedCurrentSearch = history.location.search === '?' ? '' : history.location.search;
      if (latestSearch !== normalizedCurrentSearch) {
        history.replace({
          pathname: history.location.pathname,
          search: latestSearch,
          hash: history.location.hash,
        });
      }
    } else {
      internalSyncedSearchRef.current = { id, search: latestSearch };
    }
    const prevLiveRange = latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : range;
    const prevLiveSearch = latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.search : latestSearch;
    latestIframeLiveRef.current = { id, range: nextRange, search: latestSearch };
    outerRangeModifiedRef.current = { id, modified: true };
    setIframeDrivenState((prev) => {
      const prevDrivenRange = prev.id === id ? prev.range : range;
      const prevDrivenSearch = prev.id === id ? prev.search : initialRouteSearchRef.current.search;
      const matchesPrevDriven =
        formatTimeRangeBound(prevDrivenRange.start) === formatTimeRangeBound(nextRange.start) &&
        formatTimeRangeBound(prevDrivenRange.end) === formatTimeRangeBound(nextRange.end) &&
        prevDrivenSearch === latestSearch;
      const matchesPrevLive =
        formatTimeRangeBound(prevLiveRange.start) === formatTimeRangeBound(nextRange.start) &&
        formatTimeRangeBound(prevLiveRange.end) === formatTimeRangeBound(nextRange.end) &&
        prevLiveSearch === latestSearch;
      const shouldBumpReloadKey = isDetailIframeSyncEnabled && (matchesPrevDriven || matchesPrevLive);
      return {
        id,
        range: nextRange,
        search: latestSearch,
        reloadKey: shouldBumpReloadKey ? prev.reloadKey + 1 : prev.reloadKey,
      };
    });
    setRange(nextRange);
  };
  useEffect(() => {
    if (!isDetailIframeSyncEnabled || props.range) {
      return;
    }
    const prevSynced = internalSyncedSearchRef.current;
    const idChanged = prevSynced.id !== id;
    if (!idChanged && prevSynced.search === location.search) {
      return;
    }
    const isCurrentDashboardLoaded = dashboard.id !== undefined && (String(dashboard.id) === String(id) || dashboard.ident === id);
    const activeProtectedKeys = isCurrentDashboardLoaded ? nativeVariableNames : undefined;
    const prevRelevantSignature = getIframeRelevantSearchSignature(prevSynced.search, { protectedKeys: activeProtectedKeys });
    const nextRelevantSignature = getIframeRelevantSearchSignature(location.search, { protectedKeys: activeProtectedKeys });
    internalSyncedSearchRef.current = { id, search: location.search };
    if (!idChanged && prevRelevantSignature === nextRelevantSignature) {
      latestIframeLiveRef.current = {
        id,
        range: latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : range,
        search: location.search,
      };
      return;
    }

    const urlParams = new URLSearchParams(location.search);
    const hasOuterTime = urlParams.has('__from') || urlParams.has('__to');
    const canFallbackLegacyFromTo =
      !hasOuterTime && isCurrentDashboardLoaded && (dashboard.configs?.mode === 'iframe' || (!activeProtectedKeys?.has('from') && !activeProtectedKeys?.has('to')));
    const parsedUrlRange = parseOuterTimeRangeFromSearch(location.search) ?? (canFallbackLegacyFromTo ? parseIframeTimeRangeFromSearch(location.search) : undefined);
    const nextRange =
      parsedUrlRange ??
      (idChanged
        ? getDefaultTimeRange(id as string, query as Record<string, string | string[] | null | undefined>, dashboardDefaultRangeIndex as number | undefined, !embedded)
        : undefined);

    const prevLiveRange = latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : range;
    const prevLiveSearch = latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.search : location.search;
    const fallbackLiveRange = latestIframeLiveRef.current.id === id ? latestIframeLiveRef.current.range : range;
    latestIframeLiveRef.current = {
      id,
      range: nextRange ?? fallbackLiveRange,
      search: location.search,
    };
    outerRangeModifiedRef.current = { id, modified: false };
    if (nextRange) {
      setRange((prev) =>
        formatTimeRangeBound(prev.start) === formatTimeRangeBound(nextRange.start) && formatTimeRangeBound(prev.end) === formatTimeRangeBound(nextRange.end) ? prev : nextRange,
      );
    }
    setIframeDrivenState((prev) => {
      const targetRange = nextRange ?? fallbackLiveRange;
      const matchesPrevDriven =
        prev.id === id &&
        formatTimeRangeBound(prev.range.start) === formatTimeRangeBound(targetRange.start) &&
        formatTimeRangeBound(prev.range.end) === formatTimeRangeBound(targetRange.end) &&
        prev.search === location.search;
      const matchesPrevLive =
        prev.id === id &&
        formatTimeRangeBound(prevLiveRange.start) === formatTimeRangeBound(targetRange.start) &&
        formatTimeRangeBound(prevLiveRange.end) === formatTimeRangeBound(targetRange.end) &&
        prevLiveSearch === location.search;
      const shouldBumpReloadKey = matchesPrevDriven || matchesPrevLive;
      return {
        id,
        range: targetRange,
        search: location.search,
        reloadKey: shouldBumpReloadKey ? prev.reloadKey + 1 : prev.reloadKey,
      };
    });
  }, [
    isDetailIframeSyncEnabled,
    props.range,
    id,
    location.search,
    dashboard.id,
    dashboard.ident,
    dashboard.configs?.mode,
    nativeVariableNames,
    dashboardDefaultRangeIndex,
    embedded,
  ]);
  const updateAtRef = useRef<number>();
  const configRevisionRef = useRef(0);
  const routerPromptRef = useRef<RouterPromptHandle>(null);
  const refresh = async (cbk?: () => void) => {
    const requestId = ++loadRequestRef.current;
    setLoading(true);
    setLoadError(undefined);
    return fetchDashboard({
      id,
      template: embedded?.template,
      builtinParams,
    })
      .then((res) => {
        if (requestId !== loadRequestRef.current) return;
        if (!res) throw new Error(t('load_failed'));
        const dashboardId = res.id;
        updateAtRef.current = res.update_at;
        let configs = _.isString(res.configs) ? JSONParse(res.configs) : res.configs;
        // 仪表盘迁移
        configs = dashboardMigrator(configs);
        if (embedded?.fixedVariables) {
          configs = { ...configs, var: getEmbeddedVariables(configs.var || [], embedded.fixedVariables) };
        }
        if (props.onLoaded && !props.onLoaded(configs)) {
          return;
        }
        const validationResult = validateDashboardConfig(configs);
        if (!validationResult.valid) {
          console.warn('Dashboard panels/variables config warnings:', validationResult.errors);
        }
        if (configs.mode !== 'iframe' && (!configs.version || semver.lt(configs.version, '3.0.0')) && !builtinParams && !effectiveIsPreview) {
          setMigrationVisible(true);
        }
        setDashboardMeta({
          ...(dashboardMeta || {}),
          dashboardId: _.toString(dashboardId), // TODO 为什么要转字符串？
          id: dashboardId,
          group_id: res.group_id,
          public: res.public,
          public_cate: res.public_cate,
          graphTooltip: configs.graphTooltip,
          graphZoom: configs.graphZoom,
        });
        const newDashboard = {
          ...res,
          configs,
        };
        setDashboard(newDashboard);
        setLoadedRouteId(id);
        if (!embedded && !isPreview && !isBuiltin && !outerRangeModifiedRef.current.modified && !props.range) {
          const initialParams = new URLSearchParams(initialRouteSearchRef.current.search);
          const configVarNames = new Set((configs?.var ?? []).map((item: IVariable) => item?.name).filter(Boolean));
          const allowFallbackFromTo =
            !initialParams.has('__from') && !initialParams.has('__to') && (configs?.mode === 'iframe' || (!configVarNames.has('from') && !configVarNames.has('to')));
          if (allowFallbackFromTo) {
            const initialIframeRange = parseIframeTimeRangeFromSearch(initialRouteSearchRef.current.search);
            if (initialIframeRange) {
              latestIframeLiveRef.current = {
                id,
                range: initialIframeRange,
                search: initialRouteSearchRef.current.search,
              };
              setRange(initialIframeRange);
              setIframeDrivenState((prev) => ({
                id,
                range: initialIframeRange,
                search: initialRouteSearchRef.current.search,
                reloadKey: prev.reloadKey,
              }));
            }
          }
        }

        if (configs) {
          setPanels(sortPanelsByGridLayout(ajustPanels(configs.panels)));
          // TODO: configs 中可能没有 var 属性会导致 VariableConfig 报错
          const variableConfig = configs.var
            ? configs
            : {
                ...configs,
                var: [],
              };
          const currentVariables = _.map(variableConfig.var, (item) => {
            return _.omit(item, 'options'); // 兼容性代码，去除掉已保存的 options
          }) as IVariable[];
          const getInitialVariableValues = initialVariableValuesRef.current;
          const initialValues = embedded && getInitialVariableValues ? { ...getInitialVariableValues(currentVariables), ...query } : query;
          const normalizedVariables = initializeVariablesValue(currentVariables, initialValues, {
            dashboardId,
            persistState: !embedded,
          });
          setVariablesWithOptions(normalizedVariables as unknown as IVariable<JsonObject>[]);
          // 暂时不处理 panels，等待变量初始化完成
          setVariablesInitialized(false);
          setDashboardLinks(configs.links);
          if (cbk) {
            cbk();
          }
        }
      })
      .catch((error: unknown) => {
        if (requestId === loadRequestRef.current) setLoadError(getErrorMessage(error) || t('load_failed'));
      })
      .finally(() => {
        if (requestId === loadRequestRef.current) setLoading(false);
      });
  };
  /**
   * Applies a complete dashboard config to the page-local save candidate.
   * This is deliberately side-effect free with respect to the server; only
   * saveDashboard persists the dashboard after an explicit user action.
   */
  const updateLocalDashboardConfigs = useCallback(
    (configs: IDashboardConfig, shouldConfirmLeave = true, updateData: Omit<DashboardUpdatePayload, 'configs'> = {}) => {
      configRevisionRef.current += 1;
      setHasUnsavedChanges(true);
      if (shouldConfirmLeave && isAuthorized) {
        setAllowedLeave(false);
      }
      if (configs.graphTooltip || configs.graphZoom) {
        setDashboardMeta({
          ...(dashboardMeta || {}),
          graphTooltip: configs.graphTooltip,
          graphZoom: configs.graphZoom,
        });
      }
      setDashboard((current) => ({
        ...current,
        name: updateData.name ?? current.name,
        ident: updateData.ident ?? current.ident,
        tags: updateData.tags ?? current.tags,
        note: updateData.note ?? current.note,
        configs,
      }));
    },
    [dashboardMeta, isAuthorized, setDashboardMeta],
  );

  /** Converts legacy string payloads from shared title controls into local config updates. */
  const handleUpdateDashboardConfigs = useCallback(
    (_id: number | string, updateData: DashboardUpdatePayload, shouldConfirmLeave = true) => {
      try {
        updateLocalDashboardConfigs(JSON.parse(updateData.configs) as IDashboardConfig, shouldConfirmLeave, updateData);
      } catch (error) {
        message.error(getErrorMessage(error));
      }
    },
    [updateLocalDashboardConfigs],
  );

  /** Persists the dashboard only after Save and preserves edits made while the request is in flight. */
  const saveDashboard = useCallback(async () => {
    if (!dashboard.id || !editable || saving) return;
    const revisionAtSubmit = configRevisionRef.current;
    const snapshot = dashboard;
    setSaving(true);
    try {
      const [, configResponse] = await Promise.all([
        updateDashboard(snapshot.id, {
          name: snapshot.name,
          ident: snapshot.ident,
          tags: snapshot.tags,
          note: snapshot.note,
        }),
        updateDashboardConfigs(snapshot.id, {
          configs: JSON.stringify(snapshot.configs),
        }),
      ]);
      updateAtRef.current = (configResponse as { update_at?: number }).update_at;
      message.success(t('detail.saved'));
      if (configRevisionRef.current === revisionAtSubmit) {
        setHasUnsavedChanges(false);
        setAllowedLeave(true);
      }
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }, [dashboard, editable, saving, t]);
  const handleVariableChange = (newValue: IVariable[]) => {
    const dashboardConfigs: IDashboardConfig = _.cloneDeep(dashboard.configs);
    dashboardConfigs.var = _.map(newValue, (item) => {
      return _.omit(item, ['value', 'options']); // 兼容性代码，去除掉 value, options
    });
    // 触发 dashboard configs 的更新
    updateLocalDashboardConfigs(dashboardConfigs);
    // 变量配置变更后，不需要手动调用 processRepeats
    // 因为 variablesWithOptions 的变化会自动触发 useEffect 重新处理 panels
  };

  /** Renames a variable and all saved dashboard references in the same page-local config update. */
  const handleVariableRename = (oldName: string, newName: string, newVariables: IVariable[]): IVariable[] => {
    const { configs, changes, panels: renamedPanels, variablesWithOptions: renamedVariables } = prepareVariableRename(dashboard.configs, oldName, newName, newVariables);
    updateLocalDashboardConfigs(configs);
    if (renamedPanels) setPanels(renamedPanels);
    if (changes.length > 0) {
      message.info(t('var.references_renamed', { total: changes.length }));
    }
    return renamedVariables;
  };

  // 监听变量初始化完成和变量值变化，重新处理 repeat panels
  useDeepCompareEffect(() => {
    // 只有在变量初始化完成后才处理 panels
    if (!variablesInitialized || !dashboard.configs?.panels) return;

    // 重新处理 panels（使用原始配置，而不是已处理的 panels）
    const processedPanels = processRepeats(panels, variablesWithOptions, { preserveRowState: false });
    setPanels(processedPanels);
  }, [
    variablesInitialized,
    // 监听变量的 name 和 value，不监听 options（避免 options 更新时重复处理）
    _.map(variablesWithOptions, (v) => ({ name: v.name, value: v.value })),
  ]);

  useDeepCompareEffect(() => {
    setGlobalRange(range);
  }, [range, setGlobalRange]);

  useEffect(() => {
    if (embedded || query.viewMode !== 'fullscreen') return;

    const aiChatBtn = document.querySelector<HTMLElement>('.ai-chat-btn-box');
    if (!aiChatBtn) return;

    const originalDisplay = aiChatBtn.style.display;
    aiChatBtn.style.display = 'none';

    return () => {
      aiChatBtn.style.display = originalDisplay;
    };
  }, [query.viewMode]);

  useEffect(() => {
    // 切换仪表盘时，立即清空 variablesWithOptions，避免使用上一个仪表盘的变量
    setDashboardMeta({} as DashboardMeta);
    setVariablesWithOptions([]);
    setVariablesInitialized(false);
    refresh();

    // 组件卸载时清空全局状态
    return () => {
      loadRequestRef.current += 1;
      setDashboardMeta({} as DashboardMeta);
      setVariablesWithOptions([]);
    };
  }, [id]);

  useInterval(
    () => {
      // 2024-12-27 当手动保存模式时，只有仪表盘配置被更改后（!allowedLeave）才会触发 "持续查询" 的检测
      if (import.meta.env.PROD && dashboard.id && !allowedLeave) {
        getDashboardPure(_.toString(dashboard.id)).then((res) => {
          if (updateAtRef.current && res.update_at > updateAtRef.current) {
            if (editable) setEditable(false);
          } else {
            setEditable(true);
          }
        });
      }
    },
    embedded ? undefined : 2000,
  );

  useBeforeunload(!allowedLeave && import.meta.env.PROD ? () => t('detail.prompt.message') : undefined);

  useEffect(() => {
    let stale = false;
    if (dashboard.id && !isBuiltin) {
      // 获取 annotations 数据
      const parsedRange = parseRange(range);
      getAnnotations({
        dashboard_id: dashboard.id,
        from: moment(parsedRange.start).unix(),
        to: moment(parsedRange.end).unix(),
        limit: 100,
      })
        .then((res) => {
          if (!stale) setAnnotations(res);
        })
        .catch(() => {});
    }
    return () => {
      stale = true;
    };
  }, [dashboard.id, range, annotationsRefreshFlag, isBuiltin]);

  useDeepCompareEffect(() => {
    if (embedded) return;
    // 更新全局状态
    const obj: Record<string, string[]> = {};
    _.forEach(variablesWithOptions, (item) => {
      const values = Array.isArray(item.value) ? item.value : [item.value];
      obj[item.name] = values.filter((value): value is string | number => value !== undefined && value !== null).map(String);
    });
    const parsedRange = parseRange(range);
    setParamsAiAction({
      page: 'dashboards',
      dashboard: {
        id,
        start: moment(parsedRange.start).unix(),
        end: moment(parsedRange.end).unix(),
        var: obj,
      },
    });
  }, [_.map(variablesWithOptions, (item) => _.pick(item, ['name', 'value'])), range]);

  // `hideHeader` 为历史配置字段，现在仅控制仪表盘标题的显示。
  const shouldHideIframeTitle = dashboard.configs?.mode === 'iframe' && dashboard.configs?.hideHeader === true;
  const showContentHeader =
    !fullscreenDisplayOptions.isFullscreen || fullscreenDisplayOptions.showHeader || (dashboard.configs?.mode !== 'iframe' && fullscreenDisplayOptions.showVariables);
  const showVariables = !fullscreenDisplayOptions.isFullscreen || fullscreenDisplayOptions.showVariables;
  const showVariablesOnly = fullscreenDisplayOptions.isFullscreen && !fullscreenDisplayOptions.showHeader && fullscreenDisplayOptions.showVariables;

  const toggleFullscreen = () => {
    const enteringFullscreen = !fullscreenDisplayOptions.isFullscreen;
    const newQuery = _.omit(queryString.parse(location.search), ['viewMode', 'themeMode']);
    if (enteringFullscreen) {
      newQuery.viewMode = 'fullscreen';
    }
    history.replace({
      pathname: location.pathname,
      search: queryString.stringify(newQuery),
    });
    if (enteringFullscreen && !fullscreenExitDisabled) {
      notification.info({
        key: 'dashboard_fullscreen',
        message: t('detail.fullscreen.notification.esc'),
        duration: 3,
      });
    }
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 500);
  };

  useKeyPress('esc', () => {
    if (!embedded && fullscreenDisplayOptions.isFullscreen && !fullscreenDisplayOptions.disableExit) {
      toggleFullscreen();
      notification.close('dashboard_fullscreen');
    }
  });

  if (loadError) {
    return (
      <Layout customArea={<div />}>
        <div>
          <Alert
            type='error'
            showIcon
            message={t('load_failed')}
            description={loadError === t('load_failed') ? undefined : loadError}
            action={<Button onClick={() => void refresh()}>{t('common:btn.reload')}</Button>}
          />
        </div>
      </Layout>
    );
  }

  const headerContainer = props.embeddedHeaderContainer;
  const embeddedHeader = embedded && (
    <div className={headerContainer ? 'flex items-center justify-between gap-3 min-w-0' : 'flex flex-wrap items-center justify-between gap-3 p-3'}>
      <span className={headerContainer ? 'truncate text-main' : 'font-medium'} title={dashboard.name}>
        {dashboard.name}
      </span>
      <TimeRangePickerWithRefresh
        value={range}
        onChange={setRange}
        dateFormat='YYYY-MM-DD HH:mm:ss'
        intervalSeconds={intervalSeconds}
        onIntervalSecondsChange={(value) => setIntervalSeconds(value > 0 ? value : undefined)}
        showTimezone
        timezone={timezone}
        onTimezoneChange={setTimezone}
      />
    </div>
  );

  return (
    <Layout customArea={<div />}>
      <div className={`dashboard-detail-container${embedded ? ' dashboard-detail-embedded' : ''}`}>
        <Spin spinning={loading} tip='Loading...' className='dashboard-detail-loading' />
        <div className='dashboard-detail-content scroll-container' ref={containerRef}>
          <Header {...(embedded ? {} : { target: () => containerRef.current })}>
            <div
              className='dashboard-detail-content-header-container'
              style={{
                display: showContentHeader ? 'block' : 'none',
                paddingBottom: dashboard.configs?.mode === 'iframe' || (embedded?.template && !dashboard.configs?.var?.length) ? 0 : 16,
                borderBottom: headerContainer && !dashboard.configs?.var?.length ? 'none' : undefined,
                paddingTop: showVariablesOnly ? 16 : undefined,
              }}
            >
              {embeddedHeader && (headerContainer ? createPortal(embeddedHeader, headerContainer) : embeddedHeader)}
              {!embedded && (!fullscreenDisplayOptions.isFullscreen || fullscreenDisplayOptions.showHeader) && (
                <Title
                  isPreview={effectiveIsPreview}
                  isBuiltin={isBuiltin}
                  isIframeSyncEnabled={isDetailIframeSyncEnabled}
                  headerLeadingActions={headerLeadingActions}
                  isAuthorized={effectiveIsAuthorized}
                  editable={editable && !fullscreenDisplayOptions.readonly}
                  allowedLeave={allowedLeave}
                  hasUnsavedChanges={hasUnsavedChanges}
                  saving={saving}
                  onSave={() => {
                    /** Routes the header button through the single explicit dashboard save path. */
                    void saveDashboard();
                  }}
                  gobackPath={gobackPath}
                  dashboard={dashboard}
                  dashboardLinks={dashboardLinks}
                  setDashboardLinks={setDashboardLinks}
                  handleUpdateDashboardConfigs={handleUpdateDashboardConfigs as unknown as (id: number, params: Record<string, unknown>) => void}
                  range={range}
                  setRange={(v) => {
                    applyOuterDrivenRangeChange(v);
                  }}
                  timezone={timezone}
                  setTimezone={(newTimezone) => {
                    setTimezone(newTimezone);
                    if (!embedded) window.localStorage.setItem(`${dashboardTimezoneCacheKey}_${id}`, newTimezone);
                  }}
                  intervalSeconds={intervalSeconds}
                  setIntervalSeconds={setIntervalSeconds}
                  onAddPanel={(type) => {
                    if (type === 'row') {
                      const newPanels = updatePanelsInsertNewPanelToGlobal(
                        panels,
                        {
                          type: 'row',
                          id: uuidv4(),
                          name: t('visualizations.row'),
                          collapsed: false,
                        } as IPanel,
                        'row',
                      );
                      setPanels(processRepeats(newPanels, variablesWithOptions));
                      updateLocalDashboardConfigs(mergePanelsToConfig(dashboard.configs, newPanels));
                    } else {
                      setEditorData(adjustInitialValues(type, groupedDatasourceList, panels, variablesWithOptions));
                    }
                  }}
                  onImportPanel={(panelConfig) => {
                    const newPanels = updatePanelsInsertNewPanelToGlobal(panels, { ...panelConfig, id: uuidv4() }, 'chart', false);
                    setPanels(processRepeats(newPanels, variablesWithOptions));
                    scrollToLastPanel(newPanels);
                    updateLocalDashboardConfigs(mergePanelsToConfig(dashboard.configs, newPanels));
                  }}
                  routerPromptRef={routerPromptRef as unknown as React.MutableRefObject<{ showPrompt: () => void }>}
                  hideGoBack={hideGoBack}
                  hideGoList={hideGoList}
                  hideTitle={shouldHideIframeTitle}
                  fullscreenHeaderOnly={fullscreenDisplayOptions.isFullscreen}
                  loadDashboardList={!fullscreenDisplayOptions.isFullscreen}
                  onToggleFullscreen={toggleFullscreen}
                />
              )}
              {!editable && (
                <div style={{ padding: '0px 10px', marginBottom: 8 }}>
                  <Alert type='warning' message={t('detail.expired')} />
                </div>
              )}
              {dashboard.configs?.mode !== 'iframe' && (
                <div style={{ display: showVariables ? 'block' : 'none' }}>
                  <Variables
                    persistState={!embedded}
                    editable={editable && effectiveIsAuthorized}
                    queryParams={query}
                    onChange={handleVariableChange}
                    onRename={handleVariableRename}
                    getReferenceCount={(name) => countVariableReferences(dashboard.configs, name)}
                    onInitialized={() => {
                      setVariablesInitialized(true);
                    }}
                  />
                </div>
              )}
            </div>
          </Header>
          {dashboard.configs?.mode !== 'iframe' ? (
            <DashboardIframeSyncContext.Provider value={iframeSyncContextValue}>
              <Panels
                dashboardId={id}
                isPreview={effectiveIsPreview}
                editable={editable && !embedded && !fullscreenDisplayOptions.readonly}
                panels={panels}
                setPanels={setPanels}
                dashboard={dashboard}
                annotations={annotations}
                range={range}
                setRange={(v) => {
                  applyOuterDrivenRangeChange(v);
                }}
                timezone={timezone}
                setTimezone={(newTimezone) => {
                  setTimezone(newTimezone);
                  if (!embedded) window.localStorage.setItem(`${dashboardTimezoneCacheKey}_${id}`, newTimezone);
                }}
                onShareClick={(panel) => {
                  const resolvedTargets: ITarget[] = _.map(panel.targets, (target): ITarget => {
                    if (target.kind === 'expression' || target.__mode__ === '__expr__') {
                      return target;
                    }
                    const datasourceId = target.datasource
                      ? replaceDatasourceVariables(target.datasource.id, {
                          datasourceList,
                          variables: variablesWithOptions,
                          scopedVars: panel.scopedVars,
                        })
                      : undefined;
                    return {
                      ...target,
                      datasource: target.datasource
                        ? typeof datasourceId === 'number'
                          ? {
                              ...target.datasource,
                              id: datasourceId,
                            }
                          : target.datasource
                        : target.datasource,
                      expr: target.expr
                        ? replaceTemplateVariables(target.expr, {
                            range,
                            scopedVars: panel.scopedVars,
                            variables: variablesWithOptions,
                          })
                        : target.expr,
                      query: target.query ? (replaceTargetQueryVariables(target.query, range, variablesWithOptions, panel.scopedVars) as JsonObject) : target.query,
                      queries: target.queries ? (replaceTargetQueryVariables(target.queries, range, variablesWithOptions, panel.scopedVars) as JsonObject[]) : target.queries,
                    };
                  });
                  const sharedDatasource = resolveSharedPanelDatasource(panel, resolvedTargets, datasourceList, variablesWithOptions);
                  const serielData = {
                    dataProps: {
                      ...panel,
                      // 版本属于仪表盘配置而非单个面板；临时图页据此区分旧版配置。
                      version: dashboard.configs.version,
                      targets: resolvedTargets,
                      datasourceCate: sharedDatasource.datasourceCate,
                      datasourceValue: sharedDatasource.datasourceValue,
                      datasourceName: sharedDatasource.datasourceName,
                      range,
                    },
                  };
                  SetTmpChartData([
                    {
                      configs: JSON.stringify(serielData),
                    },
                  ]).then((res) => {
                    const ids = (res as { dat: string }).dat;
                    window.open(basePrefix + '/chart/' + ids);
                  });
                }}
                onConfigChange={updateLocalDashboardConfigs}
                setAnnotationsRefreshFlag={setAnnotationsRefreshFlag}
                editModalVariablecontainerRef={editModalVariablecontainerRef}
              />
            </DashboardIframeSyncContext.Provider>
          ) : (
            <iframe
              key={iframeReloadKey}
              className='embedded-dashboards-iframe'
              src={
                isDetailIframeSyncEnabled
                  ? buildDashboardDetailIframeSrc(dashboard.configs?.iframe_url!, darkMode, {
                      range: wholePageDrivenSnapshotRef.current.range,
                      preferWindowTimeParams: !outerRangeModifiedRef.current.modified,
                      refreshIntervalSeconds: intervalSeconds,
                      refreshLocalKey: `${dashboardTimeCacheKey}_${dashboard.id}_refresh`,
                      windowSearch: wholePageDrivenSnapshotRef.current.search,
                    })
                  : adjustURL(dashboard.configs?.iframe_url!, darkMode, {
                      range,
                      refreshIntervalSeconds: embedded ? intervalSeconds ?? 0 : intervalSeconds,
                      refreshLocalKey: embedded ? undefined : `${dashboardTimeCacheKey}_${dashboard.id}_refresh`,
                      windowSearch: embedded ? embedded.search || '' : undefined,
                    })
              }
              width='100%'
              height='100%'
            />
          )}
        </div>
      </div>
      <Editor
        mode='add'
        visible={editorData.visible}
        setVisible={(visible) => {
          setEditorData({
            ...editorData,
            visible,
          });
        }}
        id={editorData.id}
        time={range}
        timezone={timezone}
        setTimezone={(newTimezone) => {
          setTimezone(newTimezone);
          if (!embedded) window.localStorage.setItem(`${dashboardTimezoneCacheKey}_${id}`, newTimezone);
        }}
        initialValues={editorData.initialValues}
        onOK={(values, mode) => {
          const newPanels = updatePanelsInsertNewPanelToGlobal(panels, values, 'chart');
          // 新增图表后也立即处理 repeat，避免等待变量变化才生效
          const processedPanels = processRepeats(newPanels, variablesWithOptions);
          setPanels(processedPanels);
          if (mode === 'add') {
            scrollToLastPanel(newPanels);
          }
          updateLocalDashboardConfigs(mergePanelsToConfig(dashboard.configs, newPanels));
        }}
        editModalVariablecontainerRef={editModalVariablecontainerRef}
      />
      {/*迁移*/}
      <Modal
        title={t('migrate.title')}
        visible={migrationVisible}
        onCancel={() => {
          setMigrationVisible(false);
        }}
        footer={[
          <Button
            key='cancel'
            danger
            onClick={() => {
              setMigrationVisible(false);
              updateLocalDashboardConfigs({
                ...dashboard.configs,
                version: '3.0.0',
              });
            }}
          >
            {t('migrate.close_and_dismiss')}
          </Button>,
          <Button
            key='batchMigrate'
            type='primary'
            ghost
            onClick={() => {
              history.push('/help/migrate');
            }}
          >
            {t('migrate.batch_migrate')}
          </Button>,
          <Button
            key='migrate'
            type='primary'
            onClick={() => {
              setMigrationVisible(false);
              setMigrationModalOpen(true);
            }}
          >
            {t('migrate.migrate_current')}
          </Button>,
        ]}
      >
        {t('migrate.desc_1')} <br />
        {t('migrate.desc_2')}
      </Modal>
      <MigrationModal
        visible={migrationModalOpen}
        setVisible={setMigrationModalOpen}
        boards={[dashboard]}
        onOk={() => {
          refresh();
        }}
      />
      <RouterPrompt
        ref={routerPromptRef}
        defaultPath='/dashboards'
        when={!allowedLeave && isAuthorized}
        title={t('detail.prompt.title')}
        message={<div style={{ fontSize: 16 }}>{t('detail.prompt.message')}</div>}
        footer={[
          <Button
            key='cancel'
            onClick={() => {
              routerPromptRef.current?.hidePrompt();
            }}
          >
            {t('detail.prompt.cancelText')}
          </Button>,
          <Button
            key='discard'
            type='primary'
            danger
            onClick={() => {
              routerPromptRef.current?.redirect();
            }}
          >
            {t('detail.prompt.discardText')}
          </Button>,
          <Button
            key='ok'
            type='primary'
            onClick={() => {
              routerPromptRef.current?.hidePrompt();
              void saveDashboard();
            }}
          >
            {t('detail.prompt.okText')}
          </Button>,
        ]}
        validator={(prompt) => {
          // 如果 pathname 不变意味着是同一个页面，不需要提示
          return location.pathname === prompt.pathname;
        }}
      />
    </Layout>
  );
}
