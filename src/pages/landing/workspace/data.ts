import _ from 'lodash';

export interface WorkspaceAlert {
  id: number;
  rule_name: string;
  severity: number;
  target_ident?: string;
  trigger_time: number;
}

export interface WorkspaceDashboard {
  id: number;
  name: string;
  ident?: string;
  update_at: number;
}

export const ALERT_SEVERITIES = [1, 2, 3] as const;
export const TOP_ALERT_LIMIT = 5;
export const DASHBOARD_SHORTCUT_LIMIT = 6;
/** Same threshold the host list uses for a green "up" status (TargetUp=2): a heartbeat within 60s */
export const HOST_ONLINE_WINDOW_SECONDS = 60;

/**
 * The home page shows the live workspace once the instance has data: a host reporting, or a dashboard.
 * Dashboards count on their own so a Prometheus-only setup without Categraf still gets the workspace.
 * An empty instance keeps the introduction page and its setup checklist.
 */
export function isWorkspaceMode(hostTotal: number | null, dashboardTotal: number | null): boolean {
  return (hostTotal ?? 0) > 0 || (dashboardTotal ?? 0) > 0;
}

/**
 * Highest severity first. The backend only sorts by trigger_time desc, so each severity is fetched
 * separately (newest first) and the lists are concatenated in severity order.
 */
export function pickTopAlerts(listsBySeverity: WorkspaceAlert[][], limit = TOP_ALERT_LIMIT): WorkspaceAlert[] {
  return _.take(_.flatten(listsBySeverity), limit);
}

/** The backend keeps no favorites or visit counts for dashboards, so the shortcuts are the most recently updated */
export function pickRecentDashboards(list: WorkspaceDashboard[], limit = DASHBOARD_SHORTCUT_LIMIT): WorkspaceDashboard[] {
  return _.take(_.orderBy(list, ['update_at'], ['desc']), limit);
}

export function dashboardPath(board: Pick<WorkspaceDashboard, 'id' | 'ident'>): string {
  return `/dashboards/${board.ident || board.id}`;
}
