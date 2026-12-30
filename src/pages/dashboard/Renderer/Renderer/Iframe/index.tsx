import React, { useContext, useRef } from 'react';
import moment from 'moment';

import type { IRawTimeRange } from '@/components/TimeRangePicker/types';
import { buildPanelGrafanaIframeSrc, DashboardIframeSyncContext } from '@/pages/dashboard/Detail/utils/iframeViewUrlSync';
import { useReplaceTemplateVariables } from '@/pages/dashboard/Variables/utils/replaceTemplateVariables';

import { IPanel, IIframeStyles } from '../../../types';
import type { CalculatedSeries } from '../../utils/getCalculatedValuesBySeries';

interface IProps {
  values: IPanel;
  series: CalculatedSeries[];
  themeMode?: 'dark';
}

const STATIC_TEMPLATE_PROBE_RANGE = {
  start: moment(0),
  end: moment(0),
};

export default function index(props: IProps) {
  const replaceTemplateVariables = useReplaceTemplateVariables();
  const iframeSyncCtx = useContext(DashboardIframeSyncContext);
  const { values } = props;
  const custom = (values.custom ?? {}) as Partial<IIframeStyles>;
  const rawSrc = custom.src ?? '';

  // 用固定纪元时间采样宿主变量变化，使内层 postMessage 仅更新全局 range 时不触发 $__from 重新取当前毫秒而重刷 iframe。
  const templateProbe = iframeSyncCtx ? replaceTemplateVariables(rawSrc, { range: STATIC_TEMPLATE_PROBE_RANGE }) : '';

  const syncedCacheRef = useRef<{
    deps: readonly [boolean, string | undefined, IRawTimeRange | undefined, number | undefined, string, string];
    content: string | undefined;
  }>();

  const nextDeps = [Boolean(iframeSyncCtx), iframeSyncCtx?.drivenRouteSearch, iframeSyncCtx?.iframeDrivenRange, iframeSyncCtx?.iframeReloadKey, rawSrc, templateProbe] as const;

  const depsUnchanged =
    syncedCacheRef.current !== undefined &&
    syncedCacheRef.current.deps.length === nextDeps.length &&
    syncedCacheRef.current.deps.every((val, idx) => Object.is(val, nextDeps[idx]));

  if (!depsUnchanged) {
    if (!iframeSyncCtx) {
      syncedCacheRef.current = { deps: nextDeps, content: undefined };
    } else {
      const liveSnapshot = iframeSyncCtx.getLatestLiveSnapshot?.();
      const activeRange = liveSnapshot?.range ?? iframeSyncCtx.iframeDrivenRange;
      const activeSearch = liveSnapshot?.search ?? iframeSyncCtx.drivenRouteSearch;
      const replacedSrc = replaceTemplateVariables(rawSrc, {
        range: activeRange,
      });
      syncedCacheRef.current = {
        deps: nextDeps,
        content: buildPanelGrafanaIframeSrc(replacedSrc, {
          rawTemplateSrc: rawSrc,
          initialSearch: activeSearch,
          range: activeRange,
        }),
      };
    }
  }

  const content = iframeSyncCtx ? syncedCacheRef.current?.content ?? '' : replaceTemplateVariables(rawSrc);

  return (
    <iframe
      key={iframeSyncCtx?.iframeReloadKey}
      src={content || undefined}
      width='100%'
      height='100%'
      style={{
        border: 'none',
      }}
    />
  );
}
