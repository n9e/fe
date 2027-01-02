import type { ReactElement } from 'react';
import type { IRawTimeRange } from '@/components/TimeRangePicker/types';

type BuilderResult<Raw, Metric> = { raw?: Raw; metric?: Metric; vizType?: 'table' | 'timeseries' };
type ApplyBuilder<Raw, Metric> = (query: string, values: BuilderResult<Raw, Metric>) => void;

/** 检索页使用浮动编辑器，仪表盘每次打开独立弹窗并传入当前查询的快照。 */
export type LogBuilderProps<Raw, Metric> = {
  visible: boolean;
  mode: 'raw' | 'metric';
  onClose: () => void;
  onExecute: ApplyBuilder<Raw, Metric>;
} & (
  | {
      embedded?: never;
      queryBuilderPinned: boolean;
      setQueryBuilderPinned: (pinned: boolean) => void;
      onPreviewQL: ApplyBuilder<Raw, Metric>;
    }
  | {
      embedded: {
        datasourceValue: number;
        range: IRawTimeRange;
        builder?: BuilderResult<Raw, Metric>;
        limit?: number;
        render: (fields: ReactElement, submit: () => void) => ReactElement;
      };
      queryBuilderPinned?: never;
      setQueryBuilderPinned?: never;
      onPreviewQL?: never;
    }
);
