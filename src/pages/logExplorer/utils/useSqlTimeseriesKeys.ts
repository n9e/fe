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

function getOptions(
  datasourceCate: string,
  query: SqlFields,
  metadata?: BuilderKeys,
  { fallback, includeOutputNames }: { fallback?: TimeseriesKeys; includeOutputNames?: boolean } = {},
) {
  const isES = datasourceCate === DatasourceCateEnum.elasticsearch || datasourceCate === DatasourceCateEnum.opensearch;
  const parsed = query.sql
    ? parseSqlTimeseriesKeys(query.sql, {
        includeOutputNames,
        dialect: datasourceCate === DatasourceCateEnum.doris ? 'doris' : 'clickhouse',
        preserveDottedFields: isES,
        timeField: isES ? query.date_field : query.time_field,
      })
    : undefined;
  return {
    outputNames: parsed?.outputNames,
    value: metadata?.value_key ?? (parsed?.value.length ? parsed.value : fallback?.valueKey || []),
    label: metadata?.label_key ?? (parsed?.label.length ? parsed.label : fallback?.labelKey || []),
  };
}

// 仅在表格切换到时序图时校验，直接恢复视图不改写保存的字段。
export function useSwitchToSqlTimeseries(workspace: SqlTimeseriesWorkspace) {
  const form = Form.useFormInstance();
  return () => {
    const query = form.getFieldValue('query') ?? {};
    const keys: TimeseriesKeys = query.keys ?? {};
    const { value, label, outputNames } = getOptions(form.getFieldValue('datasourceCate'), workspace.assistEnabled ? {} : query, workspace.preview?.metadata, {
      includeOutputNames: true,
    });
    const valueKey = keys.valueKey?.filter((name) => !outputNames || outputNames.has(name)) ?? [];
    const labelKey = keys.labelKey?.filter((name) => !outputNames || outputNames.has(name)) ?? [];
    if (!valueKey.length) {
      const firstValue = value.find((name) => !labelKey.includes(name));
      if (firstValue) valueKey.push(firstValue);
    }
    if (!labelKey.length) {
      const firstLabel = label.find((name) => !valueKey.includes(name));
      if (firstLabel) labelKey.push(firstLabel);
    }
    form.setFieldsValue({ query: { sqlVizType: 'timeseries', keys: { valueKey, labelKey } } });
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
    () => getOptions(datasourceCate, { sql: manualSql, date_field: dateField, time_field: timeField }, metadata, { fallback }),
    [datasourceCate, manualSql, dateField, timeField, metadata, fallback],
  );
  return children(options);
}
