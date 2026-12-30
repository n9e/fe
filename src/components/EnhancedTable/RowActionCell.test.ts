import { runRowAction, splitRowActions } from './RowActionCell';
import type { RowAction, RowActions } from './types';

describe('runRowAction', () => {
  it('stops row click propagation, closes the menu, then runs the action', () => {
    const calls: string[] = [];
    const event = {
      stopPropagation: jest.fn(() => calls.push('stopPropagation')),
    };
    const closeMenu = jest.fn(() => calls.push('closeMenu'));
    const action: RowAction = {
      onClick: jest.fn(() => calls.push('action')),
    };

    runRowAction(action, event as any, closeMenu);

    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    expect(closeMenu).toHaveBeenCalledTimes(1);
    expect(action.onClick).toHaveBeenCalledWith(event);
    expect(calls).toEqual(['stopPropagation', 'closeMenu', 'action']);
  });
});

describe('splitRowActions', () => {
  const act = (key: string, extra: Partial<RowAction> = {}): RowAction => ({ key, ...extra });
  const keys = (list: RowAction[]) => list.map((a) => a.key);

  it('surfaces the first safe action by default and keeps the rest in the kebab', () => {
    const { icons, kebab } = splitRowActions({ inline: [act('edit'), act('copy')], menu: [act('export'), act('delete', { danger: true })] });
    expect(keys(icons)).toEqual(['edit']);
    expect(keys(kebab)).toEqual(['copy', 'export', 'delete']);
  });

  it('shows a single action as an icon even when it is dangerous', () => {
    const { icons, kebab } = splitRowActions({ menu: [act('delete', { danger: true })] });
    expect(keys(icons)).toEqual(['delete']);
    expect(kebab).toEqual([]);
  });

  it('never surfaces a danger action while others are collapsed', () => {
    const { icons, kebab } = splitRowActions({ inline: [act('delete', { danger: true }), act('edit')], menu: [act('copy')] });
    expect(keys(icons)).toEqual(['edit']);
    expect(keys(kebab)).toEqual(['delete', 'copy']);
  });

  it('expands every action when the row fits a custom limit, danger last', () => {
    const actions: RowActions = { inline: [act('run')], menu: [act('delete', { danger: true }), act('edit'), act('copy')] };
    const { icons, kebab } = splitRowActions(actions, 4);
    expect(keys(icons)).toEqual(['run', 'edit', 'copy', 'delete']);
    expect(kebab).toEqual([]);
    expect(keys(splitRowActions(actions, 2).icons)).toEqual(['run', 'edit']);
  });

  it('keeps custom inline nodes in the row and pins node or collapsed menu items in the kebab', () => {
    const { icons, kebab } = splitRowActions({
      inline: [act('share', { node: 'x' })],
      menu: [act('reset', { collapsed: true }), act('bespoke', { node: 'y' }), act('edit')],
    });
    expect(keys(icons)).toEqual(['share', 'edit']);
    expect(keys(kebab)).toEqual(['reset', 'bespoke']);
  });

  it('ignores hidden actions', () => {
    const { icons, kebab } = splitRowActions({ menu: [act('edit', { visible: false }), act('copy')] });
    expect(keys(icons)).toEqual(['copy']);
    expect(kebab).toEqual([]);
  });
});
