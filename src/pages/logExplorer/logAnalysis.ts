import type { ReactNode } from 'react';

export type LogSource =
  | 'doris'
  | 'ck'
  | 'elasticsearch'
  | 'opensearch'
  | 'loki'
  | 'victorialogs'
  | 'aliyun-sls'
  | 'tencent-cls'
  | 'bce-bls'
  | 'volc-tls'
  | 'huawei-lts'
  | 'cloudwatchlogs'
  | 'guance';
export type LogRow = Record<string, any>;
export interface AnalysisView {
  logs: LogRow[];
  loading: boolean;
  total?: number;
  // The visible window for sources that page a single response in the browser.
  clientOffset?: number;
  loaded?: boolean;
}

export type LogAnalysis = (
  source: LogSource,
  datasourceId: number,
  revision: unknown,
) => {
  capture: (query: Record<string, unknown>) => ((rows: LogRow[], nextCursor?: unknown) => void) | undefined;
  viewerProps: (view: AnalysisView) => {
    hideLineNumberDetailTooltip?: boolean;
    rowActionsRender?: (row: LogRow, index: number, detail: ReactNode) => ReactNode;
    logViewerExtraRender?: (row: LogRow) => ReactNode;
    resultActions?: ReactNode;
  };
};
