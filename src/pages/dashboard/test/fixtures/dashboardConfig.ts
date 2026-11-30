import type { IDashboardConfig, IPanel } from '../../types';

export function createDashboardConfig(panels: Partial<IPanel>[] = [], variables: IDashboardConfig['var'] = []): IDashboardConfig {
  return {
    version: '4.1.0',
    links: [],
    var: variables,
    graphTooltip: 'default',
    graphZoom: 'default',
    panels: panels.map((panel, index) => {
      const id = panel.id ?? `panel-${index + 1}`;
      return {
        id,
        name: 'Panel',
        description: '',
        type: 'timeseries',
        layout: { i: id, x: 0, y: index * 4, w: 12, h: 4 },
        targets: [],
        options: {},
        custom: {},
        overrides: [],
        ...panel,
      };
    }),
  };
}
