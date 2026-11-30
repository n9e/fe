import { processResponseToSeries } from './processResponse';

describe('processResponseToSeries', () => {
  it('keeps the normalized bucket interval for every ES output series', () => {
    const series = processResponseToSeries(
      [
        {
          aggregations: {
            date: {
              buckets: [
                {
                  key: 1000,
                  doc_count: 2,
                  'avg latency': { value: 12 },
                },
              ],
            },
          },
        },
      ],
      [
        {
          index: 'logs-*',
          values: [{ func: 'avg', field: 'latency' }],
          interval: '300s',
        },
      ],
    );

    expect(series).toEqual([
      expect.objectContaining({
        bucketInterval: 300,
        data: [[1, 12]],
      }),
    ]);
  });

  it('parses distinct_count cardinality aggregation values', () => {
    const series = processResponseToSeries(
      [
        {
          aggregations: {
            date: {
              buckets: [
                {
                  key: 60000,
                  doc_count: 10,
                  'distinct_count user_id.keyword': { value: 7 },
                },
              ],
            },
          },
        },
      ],
      [
        {
          index: 'logs-*',
          values: [{ func: 'distinct_count', field: 'user_id.keyword' }],
          interval: '60s',
        },
      ],
    );

    expect(series).toEqual([
      expect.objectContaining({
        name: 'distinct_count user_id.keyword',
        bucketInterval: 60,
        data: [[60, 7]],
      }),
    ]);
  });
});
