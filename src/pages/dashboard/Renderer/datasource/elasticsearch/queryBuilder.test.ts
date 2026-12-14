/**
 * @jest-environment jsdom
 */
import { getSeriesQuery } from './queryBuilder';
import { processResponseToSeries } from './processResponse';
import type { ElasticsearchQuery } from './types';

describe('getSeriesQuery', () => {
  const target: ElasticsearchQuery = {
    index: 'logs-*',
    date_field: '@timestamp',
    filter: '',
    start: 1000,
    end: 2000,
    interval: '60s',
    group_by: [],
    values: [{ func: 'distinct_count', field: 'user_id.keyword' }],
  };

  it('maps distinct_count to ES cardinality aggregation', () => {
    const query = getSeriesQuery(target, 'fixed_interval');

    expect(query.aggs.date.aggs).toEqual({
      'distinct_count user_id.keyword': {
        cardinality: {
          field: 'user_id.keyword',
        },
      },
    });
  });

  it.each(['user_id', 'user_id.keyword'])('sorts terms using a direct cardinality metric and plots only the time buckets for %s', (field) => {
    const seriesName = `distinct_count ${field}`;
    const sorted = { ...target, values: [{ func: 'distinct_count', field }], group_by: [{ cate: 'terms', field: 'service', order_by: seriesName, order: 'asc' }] };
    const terms = getSeriesQuery(sorted, 'fixed_interval').aggs.service;
    const [sortKey] = Object.keys(terms.terms.order);
    expect(terms.terms.order).toEqual({ [sortKey]: 'asc' });
    expect(sortKey).not.toMatch(/[.>\[\]]/);
    expect(terms.aggs[sortKey]).toEqual({ cardinality: { field } });
    expect(terms.aggs.date.aggs[seriesName]).toEqual({ cardinality: { field } });

    const bucket = {
      key: 'pay',
      doc_count: 3,
      [sortKey]: { value: 2 },
      date: {
        buckets: [
          { key: 60000, doc_count: 2, [seriesName]: { value: 2 } },
          { key: 120000, doc_count: 1, [seriesName]: { value: 1 } },
        ],
      },
    };
    expect(processResponseToSeries([{ aggregations: { service: { buckets: [bucket] } } }], [sorted])).toEqual([
      expect.objectContaining({
        metric: { __name__: seriesName, service: 'pay' },
        data: [
          [60, 2],
          [120, 1],
        ],
      }),
    ]);
  });

  it('keeps nested group fields separate from sorting metrics and leaves ordinary term ordering alone', () => {
    const request = {
      ...target,
      group_by: [
        { cate: 'terms', field: 'service', order_by: 'distinct_count user_id.keyword' },
        { cate: 'terms', field: 'order_metric', order_by: '_count' },
      ],
    };
    const service = getSeriesQuery(request, 'fixed_interval').aggs.service;
    const [sortKey] = Object.keys(service.terms.order);
    expect(service.aggs[sortKey]).toEqual({ cardinality: { field: 'user_id.keyword' } });
    expect(service.aggs.order_metric.terms.order).toEqual({ _count: 'desc' });
    expect(Object.keys(service.aggs.order_metric.aggs)).toEqual(['date']);
  });
});
