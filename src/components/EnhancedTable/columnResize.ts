import type { ColumnType } from 'antd/lib/table';
import type { ColumnResizeConfig } from './types';

export function getResizableColumns<T>(columns: ColumnType<T>[], { widths, onChange }: ColumnResizeConfig): ColumnType<T>[] {
  let hasResizedColumn = false;
  const result = columns.map((column): ColumnType<T> => {
    const key = column.key ?? column.dataIndex;
    if (column.fixed || 'children' in column || typeof key !== 'string' || key === 'operate' || key === 'operator') return column;

    const width = widths[key];
    // auto 布局下长文本和表头都可能撑开列，仅约束手动调整过的列。
    const size = width ? { minWidth: width, maxWidth: width } : undefined;
    const next: ColumnType<T> = {
      ...column,
      onHeaderCell: (...args) => {
        const props = column.onHeaderCell?.(...args);
        return {
          ...props,
          style: size ? { ...props?.style, ...size } : props?.style,
          onWidthChange: (value: number | undefined) => onChange({ ...widths, [key]: value }),
        };
      },
    };
    if (!width) return next;

    hasResizedColumn = true;
    next.width = width;
    next.onCell = (...args) => {
      const props = column.onCell?.(...args);
      return { ...props, style: { ...props?.style, ...size } };
    };
    return next;
  });

  // 没有自动宽度列时让占位列吸收剩余空间，防止浏览器重新拉宽已缩窄的列。
  if (hasResizedColumn && result.every((column) => column.width != null)) {
    const fixedRight = result.findIndex((column) => column.fixed === 'right');
    result.splice(fixedRight === -1 ? result.length : fixedRight, 0, { key: '__fc_spacer__', className: 'fc-table-column-spacer' });
  }
  return result;
}
