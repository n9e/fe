import _ from 'lodash';

import { DatasourceCateEnum } from '@/utils/constant';
import omitUndefinedDeep from './omitUndefinedDeep';

interface FormValue {
  datasourceCate: string;
  datasourceValue: number;
  query: {
    [index: string]: any;
  };
}

export function isESIndexPattern({ datasourceCate, query }: FormValue) {
  return (datasourceCate === DatasourceCateEnum.elasticsearch || datasourceCate === DatasourceCateEnum.opensearch) && query?.mode === 'index-patterns' && !!query.index_pattern;
}

function comparableQuery(values: FormValue) {
  // 页签快照可能额外带有展示设置，也可能省略未挂载的空图表字段。
  const ignored = ['range', 'logMode', 'organizeFields', 'flattenDepth'];
  // 这些字段由索引模式的配置补齐，分享链接只需匹配 index_pattern 和实际查询条件。
  if (isESIndexPattern(values)) ignored.push('index', 'date_field', 'cross_cluster_enabled', 'allow_hide_system_indices');
  const result: FormValue['query'] = omitUndefinedDeep(_.omit(values.query, ignored));
  if (values.datasourceCate === DatasourceCateEnum.guance && result.query === '') delete result.query;
  if (result.keys && Object.values(result.keys).every((value) => _.isEmpty(value))) delete result.keys;
  return result;
}

export default function formValuesIsInItems(
  formValues: FormValue,
  items: {
    key: string;
    isInited?: boolean;
    formValues?: FormValue;
  }[],
): boolean {
  return _.some(items, (item: any) => {
    const itemFormValues = item.formValues;
    if (itemFormValues?.datasourceCate === formValues.datasourceCate && itemFormValues?.datasourceValue === formValues.datasourceValue) {
      const cached = comparableQuery(itemFormValues);
      const incoming = comparableQuery(formValues);
      // 观测云未填写过滤条件表示查看指定索引的全部日志，索引和过滤条件都要匹配。
      if (formValues.datasourceCate === DatasourceCateEnum.guance || formValues.query.query !== undefined) {
        return _.isEqual(cached, incoming);
      }
      const optional = ['query', 'index', 'date_field'];
      return _.isEqual(_.omit(cached, optional), _.omit(incoming, optional));
    }
  });
}
