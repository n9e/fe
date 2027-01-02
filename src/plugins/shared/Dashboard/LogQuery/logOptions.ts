import moment from 'moment';

import { parseRange } from '@/components/TimeRangePicker/utils';
import type { IRawTimeRange } from '@/components/TimeRangePicker/types';
import { DatasourceCateEnum } from '@/utils/constant';
import { getLabelNames, getLabelValues } from '@/plugins/loki/ExplorerNG/services';
import { getFieldNames, getFieldValues } from '@/plugins/victorialogs/ExplorerNG/services';

import type { Props } from '@/pages/dashboard/Variables/datasource';
import { interpolateLogQuery, type LogDatasource } from './logQuery';

function getParams(cate: LogDatasource, datasourceId: number, range: IRawTimeRange) {
  const { start, end } = parseRange(range);
  // Loki 的标签接口使用毫秒，VictoriaLogs 的字段接口使用秒。
  const timestamp = (date: typeof start) => (cate === 'loki' ? moment(date).valueOf() : moment(date).unix());
  return { datasource_id: datasourceId, start: timestamp(start), end: timestamp(end), limit: cate === 'loki' ? 1000 : 100 };
}

export async function getLogFields(cate: LogDatasource, datasourceId: number, range?: IRawTimeRange) {
  if (!range) return [];
  const params = getParams(cate, datasourceId, range);
  const rows =
    cate === 'loki' ? await getLabelNames({ ...params, cate: DatasourceCateEnum.loki }) : await getFieldNames({ ...params, cate: DatasourceCateEnum.victorialogs, query: '*' });
  return rows.map(({ field }) => ({ value: field }));
}

export async function getLogOptions(cate: LogDatasource, { datasourceValue, query, variableContext }: Props) {
  const range = query.range as IRawTimeRange;
  const source = variableContext?.query ?? query;
  const field = typeof source.field === 'string' ? source.field.trim() : '';
  if (!field || !range) return [];

  // 预览和运行时都从原始模板开始，避免对已替换的正则重复转义。
  const template = typeof source.query === 'string' ? source.query : '';
  const filter = variableContext ? interpolateLogQuery(cate, template, { variables: variableContext.variables, range }) : template;
  if (filter === undefined || (template.trim() && !filter.trim())) return [];
  const params = getParams(cate, datasourceValue, range);
  const rows =
    cate === 'loki'
      ? await getLabelValues({ ...params, cate: DatasourceCateEnum.loki, label: field, query: filter.trim() || undefined })
      : await getFieldValues({ ...params, cate: DatasourceCateEnum.victorialogs, field, query: filter.trim() || '*' });
  // 缺少字段的日志会被统计到空字符串中。展开「全部」时不能让它匹配到无该字段的日志。
  return rows.map(({ value }) => value).filter((value) => value !== '');
}
