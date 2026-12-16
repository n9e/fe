import type { ColumnType } from 'antd/lib/table';
import type { ResizableHeaderCellProps } from './ResizableHeaderCell';
import { getResizableColumns } from './columnResize';

const name = { dataIndex: 'name' };
const action = { key: 'operate', fixed: 'right', width: 128 } as const;

it('only adds a spacer when visible resized columns leave no flexible column', () => {
  const resize = (columns: ColumnType<any>[], widths: Record<string, number>) => getResizableColumns(columns, { widths, onChange: jest.fn() });
  expect(resize([name, action], {})[0].width).toBeUndefined();
  expect(resize([name, action], { hidden: 120 })).toHaveLength(2);
  expect(resize([{ ...name, width: 160 }, action], {})).toHaveLength(2);
  expect(resize([name, { dataIndex: 'tags' }, action], { name: 120 })).toHaveLength(3);

  const columns = resize([name, action], { name: 120 });
  expect(columns[0].width).toBe(120);
  expect(columns[1].className).toBe('fc-table-column-spacer');
  expect(columns[1].onHeaderCell).toBeUndefined();
  expect(columns[2]).toBe(action);
});

it('preserves cell properties and other column widths when resetting a single column', () => {
  const onChange = jest.fn();
  const [column] = getResizableColumns([{ ...name, onHeaderCell: () => ({ title: 'Name' }), onCell: () => ({ style: { color: 'red' } }) }], {
    widths: { name: 120, tags: 180 },
    onChange,
  });
  const header = column.onHeaderCell?.(name) as ResizableHeaderCellProps;
  expect(header).toMatchObject({ title: 'Name', style: { minWidth: 120, maxWidth: 120 } });
  expect(column.onCell?.({})?.style).toEqual({ color: 'red', minWidth: 120, maxWidth: 120 });
  header.onWidthChange?.(undefined);
  expect(onChange).toHaveBeenCalledWith({ name: undefined, tags: 180 });
});
