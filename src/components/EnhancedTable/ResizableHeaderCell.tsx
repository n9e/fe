import React, { forwardRef, useState } from 'react';
import './ResizableHeaderCell.less';

export interface ResizableHeaderCellProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  component?: React.ElementType;
  onWidthChange?: (width: number | undefined) => void;
  minWidth?: number;
}

interface Drag {
  pointerId: number;
  startX: number;
  startWidth: number;
  offset: number;
}

const ResizableHeaderCell = forwardRef<HTMLTableCellElement, ResizableHeaderCellProps>(({ component: Cell = 'th', children, onWidthChange, minWidth = 100, ...props }, ref) => {
  const [drag, setDrag] = useState<Drag>();

  // 读取的是自动布局后的实际宽度，拖动时只移动参考线，松手后才更新列宽。
  const start = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 || drag) return;
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    // 自定义表头可能在单元格与手柄之间包一层内容容器。
    const cell = handle.closest('th, [role="columnheader"]') ?? handle.parentElement;
    if (!cell) return;
    const startWidth = cell.getBoundingClientRect().width;
    handle.setPointerCapture(event.pointerId);
    setDrag({ pointerId: event.pointerId, startX: event.clientX, startWidth, offset: 0 });
  };

  const resize = (event: React.PointerEvent<HTMLSpanElement>, finished: boolean) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    // 原先比最小值窄的列不能在按下或向左拖时突然变宽。
    const minimum = Math.min(minWidth, drag.startWidth);
    const width = Math.max(minimum, drag.startWidth + event.clientX - drag.startX);
    if (finished) {
      setDrag(undefined);
      if (Math.round(width) !== Math.round(drag.startWidth)) onWidthChange?.(Math.round(width));
    } else {
      setDrag({ ...drag, offset: width - drag.startWidth });
    }
  };

  const handle = onWidthChange && (
    <span
      aria-hidden
      className='fc-table-resize-handle'
      style={drag && { transform: `translateX(${drag.offset}px)` }}
      onPointerDown={start}
      onPointerMove={(event) => resize(event, false)}
      onPointerUp={(event) => resize(event, true)}
      onPointerCancel={() => setDrag(undefined)}
      onLostPointerCapture={() => setDrag(undefined)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onWidthChange(undefined);
      }}
    />
  );
  // 保留 rc-table 传入的子节点顺序，在末尾追加手柄。
  const childArgs = Array.isArray(children) ? children : [children];
  return React.createElement(Cell, { ...props, ref }, ...childArgs, handle);
});
ResizableHeaderCell.displayName = 'ResizableHeaderCell';

export default ResizableHeaderCell;
