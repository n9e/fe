import { dashboardPath, isWorkspaceMode, pickRecentDashboards, pickTopAlerts, WorkspaceAlert } from './data';

function alert(id: number, severity: number, triggerTime: number): WorkspaceAlert {
  return { id, severity, rule_name: `rule-${id}`, trigger_time: triggerTime };
}

describe('isWorkspaceMode', () => {
  it('stays on the introduction page for an empty instance', () => {
    expect(isWorkspaceMode(0, 0)).toBe(false);
  });

  it('treats unknown counts (failed or not permitted) as zero', () => {
    expect(isWorkspaceMode(null, null)).toBe(false);
    expect(isWorkspaceMode(null, 3)).toBe(true);
  });

  it('switches once a host reports or a dashboard exists', () => {
    expect(isWorkspaceMode(1, 0)).toBe(true);
    expect(isWorkspaceMode(0, 1)).toBe(true);
  });
});

describe('pickTopAlerts', () => {
  it('puts higher severity first even when lower severity alerts are newer', () => {
    const critical = [alert(1, 1, 100)];
    const warning = [alert(2, 2, 300), alert(3, 2, 200)];
    const info = [alert(4, 3, 400)];
    expect(pickTopAlerts([critical, warning, info]).map((item) => item.id)).toEqual([1, 2, 3, 4]);
  });

  it('caps the list', () => {
    const critical = [1, 2, 3, 4].map((id) => alert(id, 1, 100 - id));
    const warning = [5, 6, 7].map((id) => alert(id, 2, 100 - id));
    expect(pickTopAlerts([critical, warning, []], 5).map((item) => item.id)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('pickRecentDashboards', () => {
  it('orders by update time, newest first, and caps the list', () => {
    const boards = [1, 2, 3, 4].map((id) => ({ id, name: `b${id}`, update_at: id * 10 }));
    expect(pickRecentDashboards(boards, 2).map((item) => item.id)).toEqual([4, 3]);
  });
});

describe('dashboardPath', () => {
  it('prefers the ident so links stay stable across environments', () => {
    expect(dashboardPath({ id: 15, ident: 'host-metrics' })).toBe('/dashboards/host-metrics');
    expect(dashboardPath({ id: 15, ident: '' })).toBe('/dashboards/15');
  });
});
