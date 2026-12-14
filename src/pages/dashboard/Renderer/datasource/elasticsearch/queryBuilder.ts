import _ from 'lodash';
import { buildESQueryFromKuery } from '@fc-components/es-query';
import { ElasticsearchQuery } from './types';

export function getLogsQuery(target: ElasticsearchQuery) {
  target = _.cloneDeep(target);
  target.syntax = target.syntax || 'lucene'; // 兼容旧数据没有 syntax 字段
  const queryObj: any = {
    size: target.limit,
    query: {
      bool: {
        filter: [
          {
            range: {
              [target.date_field]: {
                gte: target.start,
                lte: target.end,
                format: 'epoch_millis',
              },
            },
          },
        ],
      },
    },
    sort: [
      {
        [target.date_field]: {
          order: 'desc',
          unmapped_type: 'boolean',
        },
      },
    ],
    script_fields: {},
    aggs: {},
  };
  if (target.filter && target.filter !== '') {
    if (target.syntax === 'lucene') {
      queryObj.query.bool.filter = _.concat(
        queryObj.query.bool.filter,
        target.filter
          ? {
              query_string: {
                analyze_wildcard: true,
                query: target.filter,
              },
            }
          : { match_all: {} },
      );
    }
    if (target.syntax === 'kuery' && target.filter) {
      const query = buildESQueryFromKuery(target.filter);
      queryObj.query.bool.filter = _.concat(queryObj.query.bool.filter, query.filter);
    }
  }
  return queryObj;
}

export function getSeriesQuery(target: ElasticsearchQuery, intervalkey: string) {
  target = _.cloneDeep(target);
  target.values = target.values || [{ func: 'count' }];
  target.group_by = target.group_by || [{ cate: 'date_histogram' }];
  target.syntax = target.syntax || 'lucene'; // 兼容旧数据没有 syntax 字段

  if (!_.find(target.group_by, { cate: 'date_histogram' })) {
    target.group_by = [...target.group_by, { cate: 'date_histogram' }];
  }

  const queryObj: any = {
    size: 0,
    query: {
      bool: {
        filter: [
          {
            range: {
              [target.date_field]: {
                gte: target.start,
                lte: target.end,
                format: 'epoch_millis',
              },
            },
          },
        ],
      },
    },
  };

  if (target.filter && target.filter !== '') {
    if (target.syntax === 'lucene') {
      queryObj.query.bool.filter = _.concat(
        queryObj.query.bool.filter,
        target.filter
          ? {
              query_string: {
                analyze_wildcard: true,
                query: target.filter,
              },
            }
          : { match_all: {} },
      );
    }
    if (target.syntax === 'kuery' && target.filter) {
      const query = buildESQueryFromKuery(target.filter);
      queryObj.query.bool.filter = _.concat(queryObj.query.bool.filter, query.filter);
    }
  }

  let nestedAggs = queryObj;

  for (let i = 0; i < target.group_by.length; i++) {
    const aggDef = target.group_by[i];
    const esAgg: any = {};
    let aggField;

    switch (aggDef.cate) {
      case 'date_histogram': {
        aggField = 'date';
        esAgg['date_histogram'] = {
          field: target.date_field,
          min_doc_count: 0,
          extended_bounds: {
            min: target.start,
            max: target.end,
          },
          format: 'epoch_millis',
          [intervalkey]: target.interval,
        };
        break;
      }
      case 'terms': {
        aggField = aggDef.field;
        let orderBy = aggDef.order_by || '_key';
        const sortMetric = target.values.find((value) => value.func === 'distinct_count' && orderBy === `distinct_count ${value.field}`);
        if (sortMetric) {
          // terms sorts across the whole bucket. Its per-time-bucket metric is below a multi-bucket date_histogram.
          // Dots in a field name are separators in an ES order path. Keep the display name on the time series.
          if (/[.>\[\]]/.test(orderBy)) orderBy = 'order_metric';
          if (orderBy === target.group_by[i + 1]?.field) orderBy += '_';
          esAgg.aggs = { [orderBy]: { cardinality: { field: sortMetric.field } } };
        }
        esAgg['terms'] = {
          field: aggDef.field,
          size: aggDef.size || 10,
          order: {
            [orderBy]: aggDef.order || 'desc',
          },
          min_doc_count: aggDef.min_doc_count || 1,
        };
        break;
      }
    }

    nestedAggs.aggs = nestedAggs.aggs || {};
    if (aggField) {
      nestedAggs.aggs[aggField] = esAgg;
    }
    nestedAggs = esAgg;
  }

  nestedAggs.aggs ??= {};
  let metric;

  for (let i = 0; i < target.values.length; i++) {
    metric = target.values[i];
    if (metric.func === 'count') {
      continue;
    }

    const aggField: any = {};
    let metricAgg: any = {};

    metricAgg = { field: metric.field };

    _.forEach([90, 95, 99], (p) => {
      if (metric.func === `p${p}`) {
        metric.func = 'percentiles';
        metricAgg['percents'] = [p];
      }
    });

    const aggType = metric.func === 'distinct_count' ? 'cardinality' : metric.func;
    aggField[aggType] = metricAgg;
    nestedAggs.aggs[`${metric.func} ${metric.field}`] = aggField;
  }
  return queryObj;
}
