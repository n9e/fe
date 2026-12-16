/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import EnhancedTable from './EnhancedTable';
import ResizableHeaderCell from './ResizableHeaderCell';

jest.mock('@/components/TableTags/Tags', () => () => null);

function setupDrag(cell: HTMLElement, width: number) {
  const measure = jest.spyOn(cell, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
  const handle = cell.querySelector<HTMLElement>('.fc-table-resize-handle')!;
  handle.setPointerCapture = jest.fn();
  // jsdom 缺少 PointerEvent，补上本组件依赖的 pointerId。
  const pointer = (type: string, clientX: number, pointerId = 1) => fireEvent(handle, Object.assign(new MouseEvent(type, { bubbles: true, clientX }), { pointerId }));
  return { handle, measure, pointer };
}

function setup(width = 240) {
  const onWidthChange = jest.fn();
  const onSort = jest.fn();
  const { getByText } = render(
    <table>
      <thead>
        <tr>
          <ResizableHeaderCell onWidthChange={onWidthChange} onClick={onSort}>
            Name
          </ResizableHeaderCell>
          <ResizableHeaderCell>Actions</ResizableHeaderCell>
        </tr>
      </thead>
    </table>,
  );
  const cell = getByText('Name');
  return { cell, actions: getByText('Actions'), ...setupDrag(cell, width), onWidthChange, onSort };
}

it('keeps custom header cells and measures the table cell even when its contents are wrapped', () => {
  const CustomCell = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(({ children, ...props }, ref) => (
    <th {...props} ref={ref} data-custom='yes'>
      <div>{children}</div>
    </th>
  ));
  const onResize = jest.fn();
  const onSort = jest.fn();
  const { getAllByRole, getByText } = render(
    <EnhancedTable
      pagination={false}
      dataSource={[{ key: 1, name: 'Example' }]}
      columns={[
        { title: 'Name', dataIndex: 'name', sorter: true, onHeaderCell: () => ({ className: 'name-column' }) },
        { title: 'Actions', key: 'operate', fixed: 'right', width: 120 },
      ]}
      components={{ header: { cell: CustomCell } }}
      columnResize={{ widths: {}, onChange: onResize }}
      onChange={onSort}
    />,
  );
  const [name, actions] = getAllByRole('columnheader');
  expect(name.dataset.custom).toBe('yes');
  expect(name.classList.contains('name-column')).toBe(true);
  expect(actions.dataset.custom).toBe('yes');
  expect(actions.querySelector('.fc-table-resize-handle')).toBeNull();
  const { handle, pointer } = setupDrag(name, 240);
  pointer('pointerdown', 350);
  pointer('pointerup', 390);
  fireEvent.click(handle);
  expect(onResize).toHaveBeenCalledWith({ name: 280 });
  expect(onSort).not.toHaveBeenCalled();
  fireEvent.click(getByText('Name'));
  expect(onSort).toHaveBeenCalledTimes(1);
});

it('measures on demand, previews the drag and commits just the final width', () => {
  const { actions, handle, measure, pointer, onWidthChange } = setup();
  expect(actions.querySelector('.fc-table-resize-handle')).toBeNull();
  expect(measure).not.toHaveBeenCalled();
  pointer('pointerdown', 350);
  expect(handle.setPointerCapture).toHaveBeenCalledWith(1);
  pointer('pointermove', 390);
  expect(handle.style.transform).toBe('translateX(40px)');
  expect(onWidthChange).not.toHaveBeenCalled();
  pointer('pointerup', 400);
  expect(onWidthChange.mock.calls).toEqual([[290]]);
  expect(handle.style.transform).toBe('');
  expect(measure).toHaveBeenCalledTimes(1);
});

it('clamps to the minimum without expanding a narrow automatic column', () => {
  const { pointer, onWidthChange, measure } = setup();
  pointer('pointerdown', 350);
  pointer('pointerup', 100);
  expect(onWidthChange).toHaveBeenCalledWith(100);
  measure.mockReturnValue({ width: 75 } as DOMRect);
  pointer('pointerdown', 350);
  pointer('pointerup', 330);
  expect(onWidthChange).toHaveBeenCalledTimes(1);
});

it.each(['pointercancel', 'lostpointercapture'])('discards the preview on %s', (type) => {
  const { pointer, handle, onWidthChange } = setup();
  pointer('pointerdown', 350);
  pointer('pointermove', 370);
  pointer('pointerup', 390, 2);
  expect(handle.style.transform).toBe('translateX(20px)');
  pointer(type, 370);
  expect(handle.style.transform).toBe('');
  pointer('pointerup', 370);
  expect(onWidthChange).not.toHaveBeenCalled();
});

it('keeps clicks on the handle separate from sorting and resets on double-click', () => {
  const { cell, pointer, handle, onWidthChange, onSort } = setup();
  pointer('pointerdown', 350);
  pointer('pointerup', 350);
  fireEvent.click(handle);
  expect(onWidthChange).not.toHaveBeenCalled();
  fireEvent.doubleClick(handle);
  expect(onWidthChange.mock.calls).toEqual([[undefined]]);
  expect(onSort).not.toHaveBeenCalled();
  fireEvent.click(cell);
  expect(onSort).toHaveBeenCalledTimes(1);
});
