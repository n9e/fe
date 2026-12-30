import type { MouseEvent, ReactNode } from 'react';
import type { ColumnType, TableProps } from 'antd/lib/table';
import type { TooltipPlacement } from 'antd/lib/tooltip';
import type { ActionIconName } from './icons';

export interface RowAction {
  key?: string;
  text?: ReactNode;
  /** lucide icon shown before the text in the kebab menu */
  icon?: ActionIconName;
  onClick?: (e: MouseEvent) => void;
  disabled?: boolean;
  loading?: boolean;
  danger?: boolean;
  /** false to hide this action (e.g. by permission) */
  visible?: boolean;
  /** hover hint; shown even when the item is disabled (e.g. why delete is blocked) */
  tooltip?: ReactNode;
  /** placement of the hover hint; useful for actions close to a viewport edge */
  tooltipPlacement?: TooltipPlacement;
  /** render a custom node instead of the default button (for bespoke menu items) */
  node?: ReactNode;
  /** keep this action inside the kebab menu even when the row fits the icon limit */
  collapsed?: boolean;
}

export interface RowActions {
  /** first in line to be surfaced as icon buttons, left of the kebab */
  inline?: RowAction[];
  /** surfaced after `inline` while `actionMaxIcons` allows; kept in the kebab menu otherwise */
  menu?: RowAction[];
}

export type ColumnWidths = Partial<Record<string, number>>;

export interface ColumnResizeConfig {
  widths: ColumnWidths;
  onChange: (widths: ColumnWidths) => void;
}

export interface EnhancedTableProps<RecordType> extends TableProps<RecordType> {
  /** Opt in to resizing data columns. Only manually resized columns have a width override. */
  columnResize?: ColumnResizeConfig;
  /** declarative row actions; auto-renders a fixed-right action column */
  rowActions?: (record: RecordType, index: number) => RowActions | null | undefined;
  /** overrides for the generated action column (title / width / …) */
  actionColumn?: Partial<ColumnType<RecordType>>;
  /** compact header: tighter thead padding + smaller sort hit-area, for tables embedded inside tabs/cards */
  compactHeader?: boolean;
  /** max icon buttons per row; rows exceeding it keep kebab actions collapsed (default 1) */
  actionMaxIcons?: number;
  /** auto-inject default sorter for columns without `sorter` (default false); column `sorter` always wins */
  autoSortColumns?: boolean;
}
