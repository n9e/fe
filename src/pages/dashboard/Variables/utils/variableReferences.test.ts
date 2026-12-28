import { createDashboardConfig } from '../../test/fixtures/dashboardConfig';

import { countVariableReferences, renameVariableReferences } from './variableReferences';

describe('dashboard variable reference rewriting', () => {
  const configs = createDashboardConfig(
    [
      {
        name: '[[project]] overview',
        description: '${project}',
        links: [{ type: 'link', title: 'Detail', url: '/detail?project=$project', dashboards: [] }],
        targets: [
          {
            refId: 'A',
            expr: 'up{project="$project"}',
            datasource: { cate: 'prometheus', id: '${project}' },
          },
          { kind: 'expression', refId: 'B', expression: '$A + 1' },
        ],
      },
    ],
    [{ name: 'project', definition: '$project' }],
  );

  it('updates supported variable syntaxes and keeps expression ref ids unchanged', () => {
    const result = renameVariableReferences(configs, 'project', 'environment');

    expect(result.changes).toHaveLength(6);
    expect(JSON.stringify(result.configs)).toContain('environment');
    expect(result.configs.panels[0].targets[1].expression).toBe('$A + 1');
    expect(JSON.stringify(configs)).toContain('project');
  });

  it('uses the same syntax-aware traversal when checking whether deletion is safe', () => {
    expect(countVariableReferences(configs, 'project')).toBe(6);
    expect(countVariableReferences(configs, 'missing')).toBe(0);
  });

  it('counts changed configuration fields rather than individual placeholders', () => {
    const repeatedReferences = createDashboardConfig([
      {
        targets: [
          { refId: 'A', expr: 'rate(requests{project="$project"}[5m]) + ${project} + [[project]]' },
          { kind: 'expression', refId: 'B', expression: '$A + 1' },
        ],
      },
    ]);

    const result = renameVariableReferences(repeatedReferences, 'project', 'environment');

    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({
      path: 'panels[0].targets[0].expr',
      before: 'rate(requests{project="$project"}[5m]) + ${project} + [[project]]',
      after: 'rate(requests{project="$environment"}[5m]) + ${environment} + [[environment]]',
    });
    expect(result.configs.panels[0].targets[1].expression).toBe('$A + 1');
    expect(countVariableReferences(repeatedReferences, 'project')).toBe(1);
    expect(repeatedReferences.panels[0].targets[0].expr).toContain('$project');
  });

  it('does not replace longer variable names that only share a prefix', () => {
    const configsWithPrefix = createDashboardConfig([{ targets: [{ refId: 'A', expr: '$projectName + ${project_name} + [[project]]' }] }]);

    const result = renameVariableReferences(configsWithPrefix, 'project', 'environment');

    expect(result.changes).toHaveLength(1);
    expect(result.configs.panels[0].targets[0].expr).toBe('$projectName + ${project_name} + [[environment]]');
  });

  it('updates direct repeat-field references and counts them as configuration references', () => {
    const repeatedPanels = createDashboardConfig([
      { type: 'row', repeat: 'project' },
      { type: 'timeseries', repeat: 'projected' },
    ]);

    const result = renameVariableReferences(repeatedPanels, 'project', 'environment');

    expect(result.changes).toEqual([{ path: 'panels[0].repeat', before: 'project', after: 'environment' }]);
    expect(result.configs.panels[0].repeat).toBe('environment');
    expect(result.configs.panels[1].repeat).toBe('projected');
    expect(countVariableReferences(repeatedPanels, 'project')).toBe(1);
  });

  it('updates and counts formatted variable references while preserving format suffixes', () => {
    const datasource = { cate: 'elasticsearch', id: 7 };
    const formattedConfigs = createDashboardConfig([
      {
        targets: [
          {
            refId: 'A',
            datasource,
            query: {
              index_type: 'index',
              index: '${project:csv}',
              date_field: '@timestamp',
              filter: 'env:[[project:lucene]] AND host:${project:join:,} AND ignored:${project_name:csv}',
            },
          },
          { refId: 'B', datasource, query: { index_type: 'index_pattern', index_pattern: '${project:csv}' } },
        ],
      },
    ]);

    const result = renameVariableReferences(formattedConfigs, 'project', 'environment');

    expect(result.changes).toHaveLength(3);
    expect(result.configs.panels[0].targets).toMatchObject([
      { refId: 'A', query: { index: '${environment:csv}', filter: 'env:[[environment:lucene]] AND host:${environment:join:,} AND ignored:${project_name:csv}' } },
      { refId: 'B', query: { index_pattern: '${environment:csv}' } },
    ]);
    expect(countVariableReferences(formattedConfigs, 'project')).toBe(3);
  });
});
