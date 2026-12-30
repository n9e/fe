import { DASHBOARD_VERSION } from '@/pages/dashboard/constants';
import type { IDashboardConfig, IGridPos, IPanel } from '@/pages/dashboard/types';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import { extractDependencies } from '@/pages/dashboard/Variables/utils/variableDependencies';

import { KibanaPanelError, readSourceFilters, searchSource } from './filters';
import type { FilterClause } from './filters';
import { convertInputControls, convertPanel, timeRange } from './panels';
import type { IndexBinding, KibanaIssue } from './panels';
import { list, panelTitle, text } from './parse';
import type { KibanaExport, KibanaPanel } from './parse';

export { KibanaFileError, MAX_KIBANA_EXPORT_BYTES, parseKibanaExport } from './parse';
export type { KibanaExport } from './parse';
export type { IndexBinding } from './panels';

export interface KibanaImportDraft {
  id: string;
  name: string;
  note: string;
  tags: string;
  configs: IDashboardConfig;
  panelCount: number;
  savedRange?: IPanel['queryOptionsTime'];
  issues: KibanaIssue[];
}

// Kibana's 20px grid row and 8px gap advance one layout row by 28px.
const KIBANA_GRID_ROW_PITCH = 28;
// Nightingale advances by a 40px grid row and a 10px margin.
const N9E_GRID_ROW_PITCH = 50;
const rowPosition = (value: number) => Math.round((value * KIBANA_GRID_ROW_PITCH) / N9E_GRID_ROW_PITCH);

function layout(panel: KibanaPanel, position: number, previous: IPanel[]): IGridPos {
  const int = (key: string, fallback: number) => {
    const value = panel.grid[key];
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? Math.min(value, 10000) : fallback;
  };
  const left = Math.min(int('x', 0), 47);
  const right = Math.min(left + Math.max(1, int('w', 24)), 48);
  const x = Math.min(23, Math.round(left / 2));
  const w = Math.max(1, Math.min(24 - x, Math.round(right / 2) - x));
  const top = int('y', position * 8);
  let y = rowPosition(top);
  const h = Math.max(1, rowPosition(top + Math.max(1, int('h', 8))) - y);
  for (;;) {
    const collisions = previous.map((item) => item.layout).filter((grid) => x < grid.x + grid.w && grid.x < x + w && y < grid.y + grid.h && grid.y < y + h);
    if (!collisions.length) return { x, y, w, h, i: panel.id };
    y = Math.max(...collisions.map((grid) => grid.y + grid.h));
  }
}

interface SharedVariableLabels {
  datasource: string;
  index: (view: string) => string;
}

const variableReference = (name: string) => '$' + '{' + name + '}';

// Both formats emit the custom All value verbatim. This evaluates to NULL in SQL and matches every document in Lucene.
const LUCENE_CONTROL_ALL_VALUE = "NULLIF(' OR *:* OR ', ' OR *:* OR ')";

export function convertKibanaExport(
  source: KibanaExport,
  datasourceId: number | undefined,
  bindings: ReadonlyMap<string, IndexBinding>,
  labels?: SharedVariableLabels,
): KibanaImportDraft[] {
  const views = new Map(source.views.map((view) => [view.id, view]));
  const datasourceVariable = {
    type: 'datasource',
    name: 'kibana_es_datasource',
    label: labels?.datasource ?? 'Elasticsearch',
    defaultValue: datasourceId,
    definition: 'elasticsearch',
    datasource: { cate: 'elasticsearch' },
  } satisfies IVariable;
  const datasourceReference = variableReference(datasourceVariable.name);
  const indexVariablesByTarget = new Map<string, IVariable>();
  const indexReferences = new Map<string, string>();
  source.views.forEach((view, index) => {
    const indexExpression = bindings
      .get(view.id)
      ?.index.split(',')
      .map((part) => part.trim())
      .join(',');
    if (!indexExpression) return;
    const existing = indexVariablesByTarget.get(indexExpression);
    if (existing) {
      existing.label = labels?.index(indexExpression) ?? indexExpression;
      indexReferences.set(view.id, variableReference(existing.name));
      return;
    }
    const name = 'kibana_index_' + (index + 1);
    indexVariablesByTarget.set(indexExpression, {
      type: 'query',
      name,
      label: labels?.index(view.name) ?? view.name,
      defaultValue: indexExpression,
      definition: '',
      datasource: { cate: 'elasticsearch', value: datasourceReference },
      query: { query_type: 'index' },
    });
    indexReferences.set(view.id, variableReference(name));
  });
  const indexVariables = Array.from(indexVariablesByTarget.values());
  return source.dashboards.map(({ object, panels, invalidLayout }) => {
    const issues: KibanaIssue[] = [];
    const output: IPanel[] = [];
    const attrs = object.attributes;
    let dashboardFilters: FilterClause[] | undefined;
    const getDashboardFilters = () => (dashboardFilters ??= readSourceFilters(searchSource(attrs)));
    const name = text(attrs.title) || object.id;
    let savedRange: KibanaImportDraft['savedRange'];
    const tags = list(attrs.tags).flatMap((tag) => (typeof tag === 'string' ? [tag] : []));
    if (invalidLayout) issues.push({ panel: '', reason: 'layout', detail: '', action: 'degraded' });
    try {
      if (attrs.timeRestore === true) savedRange = timeRange({ from: attrs.timeFrom, to: attrs.timeTo });
    } catch {
      issues.push({ panel: '', reason: 'timeRange', detail: '', action: 'degraded' });
    }

    const controlGroups: { label: string; candidates: IVariable[]; followsTimeRange: boolean }[] = [];
    const usedNames = new Set([datasourceVariable.name, ...indexVariables.map(({ name }) => name)]);
    const usedVariables = new Set<string>();
    const luceneVariables = new Set<string>();
    const controlPanels = new Set<string>();
    const controls = new Map<string, Array<{ field: string; variable: string }>>();
    const shared = { datasourceId, bindings, views, getDashboardFilters, datasourceReference, indexReferences, controls };
    for (const panel of panels) {
      const label = panelTitle(panel);
      const warn = (reason: KibanaIssue['reason'], detail: string, action: KibanaIssue['action'] = 'degraded') => issues.push({ panel: label, reason, detail, action });
      try {
        const group = convertInputControls(panel, { ...shared, warn }, usedNames);
        if (!group) continue;
        controlPanels.add(panel.id);
        controlGroups.push({ label, candidates: group.definitions.map(({ variable }) => variable), followsTimeRange: group.followsTimeRange });
        for (const { variable, viewId, field } of group.definitions) {
          usedNames.add(variable.name);
          controls.set(viewId, [...(controls.get(viewId) ?? []), { field, variable: variable.name }]);
        }
      } catch (error) {
        if (!(error instanceof KibanaPanelError)) continue;
        controlPanels.add(panel.id);
        warn(error.reason, error.detail, 'dropped');
      }
    }

    panels.forEach((panel, position) => {
      if (controlPanels.has(panel.id)) return;
      const label = panelTitle(panel);
      if (panel.missingReference) {
        issues.push({ panel: label, reason: 'missingObject', detail: `${panel.missingReference.type}/${panel.missingReference.id}`, action: 'dropped' });
        return;
      }
      const panelIssues: Pick<KibanaIssue, 'reason' | 'detail'>[] = [];
      const warn = (reason: KibanaIssue['reason'], detail: string) => panelIssues.push({ reason, detail });
      let imported = false;
      try {
        const content = convertPanel(panel, { ...shared, warn });
        if (!content) {
          if (!panelIssues.length) warn('metric', 'no convertible query');
          return;
        }
        output.push({ ...content, id: panel.id, layout: layout(panel, position, output) });
        imported = true;
        for (const target of content.targets) {
          const indexOrSQL = target.query?.sql ?? target.query?.index;
          if (typeof indexOrSQL === 'string') extractDependencies(indexOrSQL).forEach((name) => usedVariables.add(name));
          if (target.query?.filter_language === 'lucene' && typeof target.query.filter === 'string') {
            for (const name of extractDependencies(target.query.filter)) {
              usedVariables.add(name);
              luceneVariables.add(name);
            }
          }
        }
      } catch (error) {
        if (error instanceof KibanaPanelError) warn(error.reason, error.detail);
        else warn('invalidPanel', '');
      } finally {
        for (const issue of panelIssues) issues.push({ panel: label, ...issue, action: imported ? 'degraded' : 'dropped' });
      }
    });
    const variables = controlGroups.flatMap(({ label, candidates, followsTimeRange }) => {
      const imported = candidates.filter(({ name }) => usedVariables.has(name));
      const omitted = candidates.filter(({ name }) => !usedVariables.has(name));
      if (imported.length) {
        issues.push({ panel: label, reason: 'controlVariables', detail: imported.map(({ label }) => label).join(' / '), action: 'converted' });
        issues.push({ panel: label, reason: 'controlIndex', detail: '', action: 'degraded' });
        if (!followsTimeRange) issues.push({ panel: label, reason: 'controlTimeRange', detail: '', action: 'degraded' });
      }
      if (omitted.length) {
        issues.push({ panel: label, reason: 'controlUnused', detail: omitted.map(({ label }) => label).join(' / '), action: imported.length ? 'degraded' : 'dropped' });
      }
      return imported.map((variable) => (luceneVariables.has(variable.name) ? { ...variable, allValue: LUCENE_CONTROL_ALL_VALUE } : variable));
    });
    const usedIndexVariables = indexVariables.filter(({ name }) => usedVariables.has(name));
    for (const { defaultValue, label } of usedIndexVariables) {
      if (defaultValue && /[*?,]/.test(defaultValue)) issues.push({ panel: '', reason: 'indexOptions', detail: `${label} · ${defaultValue}`, action: 'degraded' });
    }
    const uniqueIssues = [...new Map(issues.map((issue) => [JSON.stringify(issue), issue])).values()];
    const sharedVariables = [...(output.some(({ targets }) => targets.length) || variables.length ? [datasourceVariable] : []), ...usedIndexVariables];
    return {
      id: object.id,
      name,
      note: text(attrs.description),
      panelCount: panels.length,
      savedRange,
      issues: uniqueIssues,
      configs: { version: DASHBOARD_VERSION, links: [], var: [...sharedVariables, ...variables], graphTooltip: 'default', graphZoom: 'default', panels: output },
      tags: tags.join(' '),
    };
  });
}
