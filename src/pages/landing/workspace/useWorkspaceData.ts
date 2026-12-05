import { useCallback, useEffect, useRef, useState } from 'react';

import { getMonObjectList } from '@/services/targets';
import { getBusiGroupsDashboards } from '@/services/dashboardV2';
import { getEvents } from '@/pages/event/services';

import { ALERT_SEVERITIES, HOST_ONLINE_WINDOW_SECONDS, TOP_ALERT_LIMIT, WorkspaceAlert, WorkspaceDashboard, pickTopAlerts } from './data';

/** Every number here is rendered in place ("—" on failure); no global toast, no 403 page takeover */
const SILENT = { silence: true };

/** null means unknown: the request failed, or the user may not call it */
export interface WorkspaceOverview {
  hostTotal: number | null;
  hostOnline: number | null;
  dashboards: WorkspaceDashboard[] | null;
}

export interface WorkspaceAlerts {
  /** Active alert count per severity, in ALERT_SEVERITIES order */
  counts: number[];
  total: number;
  top: WorkspaceAlert[];
}

export interface WorkspaceData {
  /** undefined until the first load finishes; decides which page form to show */
  overview?: WorkspaceOverview;
  /** undefined while loading, null when it failed */
  alerts?: WorkspaceAlerts | null;
  refreshing: boolean;
  updatedAt?: number;
  refresh: () => void;
}

function countHosts(params: Record<string, unknown>): Promise<number | null> {
  return getMonObjectList({ p: 1, limit: 1, ...params }, SILENT).then(
    (res) => res?.dat?.total ?? 0,
    () => null,
  );
}

function loadOverview(canViewDashboards: boolean): Promise<WorkspaceOverview> {
  // GET /busi-groups/boards needs the /dashboards permission; skip it rather than collect a 403
  const dashboardsP: Promise<WorkspaceDashboard[] | null> = canViewDashboards
    ? getBusiGroupsDashboards(undefined, SILENT).then(
        (list) => (list as WorkspaceDashboard[]) ?? [],
        () => null,
      )
    : Promise.resolve(null);
  // A negative downtime selects hosts whose last heartbeat is within that many seconds
  return Promise.all([countHosts({}), countHosts({ downtime: -HOST_ONLINE_WINDOW_SECONDS }), dashboardsP]).then(([hostTotal, hostOnline, dashboards]) => ({
    hostTotal,
    hostOnline,
    dashboards,
  }));
}

function loadAlerts(): Promise<WorkspaceAlerts | null> {
  return Promise.all(
    ALERT_SEVERITIES.map((severity) =>
      getEvents({ p: 1, limit: TOP_ALERT_LIMIT, severity }, SILENT).then((res) => ({
        total: (res?.dat?.total as number) ?? 0,
        list: (res?.dat?.list as WorkspaceAlert[]) ?? [],
      })),
    ),
  ).then(
    (results) => {
      const counts = results.map((item) => item.total);
      return {
        counts,
        total: counts.reduce((sum, count) => sum + count, 0),
        top: pickTopAlerts(results.map((item) => item.list)),
      };
    },
    () => null,
  );
}

/**
 * Live status for the home page workspace. Loaded once on entry and on manual refresh; no polling.
 * The overview (hosts + dashboards) and the alerts load in parallel and settle independently, so a
 * slow alert query never holds back the choice of page form.
 */
export default function useWorkspaceData(canViewDashboards: boolean): WorkspaceData {
  const [overview, setOverview] = useState<WorkspaceOverview>();
  const [alerts, setAlerts] = useState<WorkspaceAlerts | null>();
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number>();
  // Results of an older round (or after unmount) are dropped
  const roundRef = useRef(0);

  const load = useCallback(() => {
    roundRef.current += 1;
    const round = roundRef.current;
    const isCurrent = () => roundRef.current === round;
    setRefreshing(true);
    const overviewP = loadOverview(canViewDashboards).then((next) => {
      if (isCurrent()) setOverview(next);
    });
    const alertsP = loadAlerts().then((next) => {
      if (isCurrent()) setAlerts(next);
    });
    Promise.all([overviewP, alertsP]).then(() => {
      if (!isCurrent()) return;
      setRefreshing(false);
      setUpdatedAt(Date.now());
    });
  }, [canViewDashboards]);

  useEffect(() => {
    load();
    return () => {
      roundRef.current += 1;
    };
  }, [load]);

  return { overview, alerts, refreshing, updatedAt, refresh: load };
}
