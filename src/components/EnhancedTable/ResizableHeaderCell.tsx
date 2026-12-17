import React, { forwardRef, useLayoutEffect, useState } from 'react';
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
}

const ResizableHeaderCell = forwardRef<HTMLTableCellElement, ResizableHeaderCellProps>(({ component: Cell = 'th', children, onWidthChange, minWidth = 100, ...props }, ref) => {
  const [drag, setDrag] = useState<Drag>();
  const [offset, setOffset] = useState(0);

  // 读取的是自动布局后的实际宽度，拖动时只移动参考线，松手后才更新列宽。
  const start = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 || (drag && drag.pointerId !== event.pointerId)) return;
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    // 自定义表头可能在单元格与手柄之间包一层内容容器。
    const cell = handle.closest('th, [role="columnheader"]') ?? handle.parentElement;
    if (!cell) return;
    const startWidth = cell.getBoundingClientRect().width;
    handle.setPointerCapture?.(event.pointerId);
    setOffset(0);
    setDrag({ pointerId: event.pointerId, startX: event.clientX, startWidth });
  };

  useLayoutEffect(() => {
    if (!drag) return;
    // 在捕获阶段接收表体等区域的事件，避免松手时被其他控件拦截。
    const resize = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      // 原先比最小值窄的列不能在按下或向左拖时突然变宽。
      const minimum = Math.min(minWidth, drag.startWidth);
      const width = Math.max(minimum, drag.startWidth + event.clientX - drag.startX);
      if (event.type === 'pointerup') {
        setDrag(undefined);
        if (Math.round(width) !== Math.round(drag.startWidth)) onWidthChange?.(Math.round(width));
      } else {
        setOffset(width - drag.startWidth);
      }
    };
    const cancel = () => setDrag(undefined);
    const onCancel = (event: PointerEvent) => {
      if (event.pointerId === drag.pointerId) cancel();
    };
    window.addEventListener('pointermove', resize, true);
    window.addEventListener('pointerup', resize, true);
    window.addEventListener('pointercancel', onCancel, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointermove', resize, true);
      window.removeEventListener('pointerup', resize, true);
      window.removeEventListener('pointercancel', onCancel, true);
      window.removeEventListener('blur', cancel);
    };
  }, [drag, minWidth, onWidthChange]);

  const handle = onWidthChange && (
    <span
      aria-hidden
      className='fc-table-resize-handle'
      style={drag && ({ '--fc-resize-offset': `${offset}px` } as React.CSSProperties)}
      onPointerDown={start}
      onLostPointerCapture={(event) => {
        if (event.pointerId === drag?.pointerId) setDrag(undefined);
      }}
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
