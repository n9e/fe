/**
 * 各数据源的查询方法
 */

import type { IVariable, QueryOptionInput } from '@/pages/dashboard/Variables/types';
import { DatasourceCateEnum } from '@/utils/constant';
import type { IRawTimeRange } from '@/components/TimeRangePicker';
import type { JsonValue } from '@/pages/dashboard/types';
import { getLogOptions } from '@/plugins/shared/Dashboard/LogQuery/logOptions';
import prometheus from '@/plugins/prometheus/Dashboard/variableDatasource';
import elasticsearch from '@/plugins/elasticsearch/Dashboard/variableDatasource';
import clickHouse from '@/plugins/clickHouse/Dashboard/VariableDatasource';

// @ts-ignore
import variableDatasourcePro from 'plus:/parcels/Dashboard/variableDatasource';

export type VariableDatasourceQuery = Record<string, JsonValue | IRawTimeRange | IVariable['config'] | undefined>;

export interface Props<QueryType = VariableDatasourceQuery> {
  datasourceCate: string;
  datasourceValue: number;
  datasourceList: import('../types').DashboardDatasource[];
  query: QueryType;
  variableContext?: {
    variables: IVariable[];
    query: VariableDatasourceQuery;
  };
}

export default async function datasource(props: Props): Promise<QueryOptionInput[]> {
  const { datasourceCate } = props;
  if (datasourceCate === DatasourceCateEnum.prometheus) {
    return prometheus(props);
  }
  if (datasourceCate === DatasourceCateEnum.elasticsearch) {
    return elasticsearch(props);
  }
  if (datasourceCate === DatasourceCateEnum.ck) {
    return clickHouse(props);
  }
  if (datasourceCate === 'loki' || datasourceCate === 'victorialogs') {
    return getLogOptions(datasourceCate, props);
  }
  return await variableDatasourcePro(props);
}
