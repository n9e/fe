import { useMemo, type ReactElement } from 'react';
import { Form } from 'antd';

import { DatasourceCateEnum } from '@/utils/constant';

import type { QueryWorkspaceController } from '../components/QueryWorkspace/types';
import parseSqlTimeseriesKeys, { isLabelCandidate } from './parseSqlTimeseriesKeys';

interface BuilderKeys {
  value_key: string[];
  label_key?: string[];
}

export interface TimeseriesKeys {
  valueKey?: string[];
  labelKey?: string[];
}

// 统计值模式通常只返回 value_key。用本次请求的分组补齐预览和表单共用的元数据。
export function withTableLabels<T extends BuilderKeys & { mode: string }>(metadata: T, groupBy: string[], timeField?: string): T {
  if (metadata.mode !== 'table' || metadata.label_key?.length) return metadata;
  // 仅分组时，后端可能已把分组列作为值字段返回。重复用作标签会覆盖值字段。
  const values = new Set(metadata.value_key);
  return { ...metadata, label_key: (groupBy || []).filter((name) => !values.has(name) && isLabelCandidate(name, timeField)) };
}

export type SqlTimeseriesWorkspace = Pick<QueryWorkspaceController<BuilderKeys>, 'assistEnabled' | 'preview'>;

interface SqlFields {
  sql?: string;
  date_field?: string;
  time_field?: string;
}

function getOptions(datasourceCate: string, query: SqlFields, metadata?: BuilderKeys, fallback?: TimeseriesKeys) {
  const isES = datasourceCate === DatasourceCateEnum.elasticsearch || datasourceCate === DatasourceCateEnum.opensearch;
  const parsed = query.sql
    ? parseSqlTimeseriesKeys(query.sql, {
        dialect: datasourceCate === DatasourceCateEnum.doris ? 'doris' : 'clickhouse',
        preserveDottedFields: isES,
        timeField: isES ? query.date_field : query.time_field,
      })
    : undefined;
  return {
    value: metadata?.value_key ?? (parsed?.value.length ? parsed.value : fallback?.valueKey || []),
    label: metadata?.label_key ?? (parsed?.label.length ? parsed.label : fallback?.labelKey || []),
  };
}

// 只在用户点击表格中的时序图按钮时补空项，恢复视图时不改写保存的字段。
export function useSwitchToSqlTimeseries(workspace: SqlTimeseriesWorkspace) {
  const form = Form.useFormInstance();
  return () => {
    const query = form.getFieldValue('query') ?? {};
    const { keys } = query;
    const { value, label } = getOptions(form.getFieldValue('datasourceCate'), workspace.assistEnabled ? {} : query, workspace.preview?.metadata);
    const defaults: TimeseriesKeys = {};
    if (!keys?.valueKey?.length) {
      const firstValue = value.find((name) => !keys?.labelKey?.includes(name));
      if (firstValue) defaults.valueKey = [firstValue];
    }
    if (!keys?.labelKey?.length) {
      const selectedValues = defaults.valueKey ?? keys?.valueKey;
      const firstLabel = label.find((name) => !selectedValues?.includes(name));
      if (firstLabel) defaults.labelKey = [firstLabel];
    }
    form.setFieldsValue({ query: { sqlVizType: 'timeseries', keys: defaults } });
  };
}

// 仅挂载时序图时订阅 SQL，避免每次输入都重新渲染主界面和隐藏的 Builder。
export function SqlTimeseriesKeys({
  workspace,
  fallback,
  children,
}: {
  workspace: SqlTimeseriesWorkspace;
  fallback?: TimeseriesKeys;
  children: (keys: ReturnType<typeof getOptions>) => ReactElement;
}) {
  const datasourceCate = Form.useWatch('datasourceCate');
  const sql = Form.useWatch(['query', 'sql']);
  const dateField = Form.useWatch(['query', 'date_field']);
  const timeField = Form.useWatch(['query', 'time_field']);
  const manualSql = workspace.assistEnabled ? undefined : sql;
  const metadata = workspace.preview?.metadata;
  const options = useMemo(
    () => getOptions(datasourceCate, { sql: manualSql, date_field: dateField, time_field: timeField }, metadata, fallback),
    [datasourceCate, manualSql, dateField, timeField, metadata, fallback],
  );
  return children(options);
}
