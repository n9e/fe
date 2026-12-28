import moment from 'moment';

import { getESVariableResult } from '@/services/dashboardV2';
import { getIndices } from '@/services/warning';
import { getESIndexPatterns } from '@/pages/log/IndexPatterns/services';
import type { IndexPattern } from '@/pages/log/IndexPatterns/types';
import { IRawTimeRange, parseRange } from '@/components/TimeRangePicker';
import type { Props } from '@/pages/dashboard/Variables/datasource';
import type { IVariable, QueryOptionInput } from '@/pages/dashboard/Variables/types';

export function normalizeESQueryRequestBody(
  params: {
    find: string;
    field: string;
    query?: string;
    size?: number;
    orderBy?: string;
    order?: string;
  },
  date_field: string | undefined,
  start: number,
  end: number,
) {
  let orderBy = '_key';
  if (params?.orderBy === 'doc_count') {
    orderBy = '_count';
  }
  const body: any = {
    size: 0,
    query: {
      bool: {
        filter: [
          {
            range: {
              [date_field || '@timestamp']: {
                gte: start,
                lte: end,
                format: 'epoch_millis',
              },
            },
          },
        ],
      },
    },
    aggs: {
      A: {
        [params.find]: {
          field: `${params.field}`,
          size: params.size || 500,
          order: {
            [orderBy]: params.order || 'desc',
          },
        },
      },
    },
  };

  if (params.query && params.query !== '') {
    body.query.bool.filter = [
      ...body.query.bool.filter,
      params?.query
        ? {
            query_string: {
              analyze_wildcard: true,
              query: params?.query,
            },
          }
        : { match_all: {} },
    ];
  }

  return body;
}

interface ElasticsearchVariableQuery {
  query_type?: 'raw' | 'index' | 'index_pattern';
  range?: IRawTimeRange;
  query?: string;
  config?: IVariable['config'];
}

export default async function variableDatasource({ datasourceValue, query }: Pick<Props<ElasticsearchVariableQuery>, 'datasourceValue' | 'query'>): Promise<QueryOptionInput[]> {
  if (!datasourceValue) return [];
  if (query.query_type === 'index') return getIndices(datasourceValue);
  if (query.query_type === 'index_pattern') {
    const patterns: IndexPattern[] = await getESIndexPatterns(datasourceValue);
    return patterns.map((pattern) => pattern.name);
  }

  const { query: definition, config, range } = query;
  if (!definition || !range || !config?.index) return [];
  const parsedRange = parseRange(range);
  const start = moment(parsedRange.start).valueOf();
  const end = moment(parsedRange.end).valueOf();
  try {
    return getESVariableResult(datasourceValue, config.index, normalizeESQueryRequestBody(JSON.parse(definition.trim()), config.date_field, start, end));
  } catch (e) {
    console.warn(e);
    return [];
  }
}
