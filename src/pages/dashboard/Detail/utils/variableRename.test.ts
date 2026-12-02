import { createDashboardConfig } from '../../test/fixtures/dashboardConfig';
import type { IVariable } from '../../Variables/types';
import { prepareVariableRename } from './variableRename';

describe('prepareVariableRename', () => {
  it('updates persisted config and returns the same rewritten panels for immediate rendering', () => {
    const config = createDashboardConfig([{ name: 'Panel for $old', targets: [{ refId: 'A', expr: 'metric{host="${old}"}' }] }], [{ name: 'old', definition: 'one,two' }]);
    const variables: IVariable[] = [
      {
        name: 'renamed',
        type: 'custom',
        definition: 'one,two,three',
        value: 'one',
        options: [{ label: 'one', value: 'one' }],
        datasource: { cate: 'prometheus' },
      },
    ];

    const result = prepareVariableRename(config, 'old', 'renamed', variables);

    expect(result.changes).toHaveLength(2);
    expect(result.configs.var).toEqual([{ name: 'renamed', type: 'custom', definition: 'one,two,three', datasource: { cate: 'prometheus' } }]);
    expect(result.configs.panels?.[0].name).toBe('Panel for $renamed');
    expect(result.configs.panels?.[0].targets?.[0].expr).toBe('metric{host="${renamed}"}');
    expect(result.panels?.[0].name).toBe('Panel for $renamed');
    expect(result.panels?.[0].targets?.[0].expr).toBe('metric{host="${renamed}"}');
    expect(config.panels?.[0].name).toBe('Panel for $old');
    expect(config.panels?.[0].targets?.[0].expr).toBe('metric{host="${old}"}');
  });

  it('returns no runtime panel state when the config has no panels', () => {
    const { panels, ...legacyConfig } = createDashboardConfig();
    const result = prepareVariableRename(legacyConfig, 'old', 'renamed', []);

    expect(result.panels).toBeUndefined();
    expect(result.configs).not.toHaveProperty('panels');
  });

  it('rebuilds repeated panel instances using the renamed variable', () => {
    const config = createDashboardConfig(
      [
        {
          id: 'row-1',
          name: 'Row',
          type: 'row',
          repeat: 'old',
          layout: { i: 'row-1', x: 0, y: 0, w: 24, h: 1 },
        },
        {
          id: 'panel-1',
          name: 'Panel',
          targets: [{ refId: 'A', expr: 'metric{host="$old"}' }],
          layout: { i: 'panel-1', x: 0, y: 1, w: 12, h: 4 },
        },
      ],
      [{ name: 'old', definition: 'one,two' }],
    );
    const variables: IVariable[] = [
      {
        name: 'renamed',
        type: 'custom',
        definition: 'one,two',
        value: ['one', 'two'],
        datasource: { cate: 'prometheus' },
      },
    ];

    const result = prepareVariableRename(config, 'old', 'renamed', variables);

    expect(result.panels).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'panel-1__row_repeat_1',
          targets: [expect.objectContaining({ expr: 'metric{host="$renamed"}' })],
          scopedVars: expect.objectContaining({ renamed: { value: 'two' } }),
        }),
      ]),
    );
  });
});
