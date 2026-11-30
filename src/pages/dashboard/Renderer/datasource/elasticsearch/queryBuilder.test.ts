/**
 * @jest-environment jsdom
 */
import { getSeriesQuery } from './queryBuilder';

describe('getSeriesQuery', () => {
  it('maps distinct_count to ES cardinality aggregation', () => {
    const query = getSeriesQuery(
      {
        index: 'logs-*',
        date_field: '@timestamp',
        start: 1000,
        end: 2000,
        interval: '60s',
        values: [{ func: 'distinct_count', field: 'user_id.keyword' }],
      } as any,
      'fixed_interval',
    );

    expect(query.aggs.date.aggs).toEqual({
      'distinct_count user_id.keyword': {
        cardinality: {
          field: 'user_id.keyword',
        },
      },
    });
  });
});
