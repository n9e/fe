import _ from 'lodash';
import { getSerieName } from '@/pages/dashboard/Renderer/datasource/utils';

function getBucketInterval(target: { interval?: string | number }) {
  if (typeof target.interval === 'number') return target.interval;
  const interval = Number.parseFloat(target.interval || '');
  return Number.isFinite(interval) && interval > 0 ? interval : undefined;
}

function processAggregations(aggregations: any[], seriesList: any[], metric: { [index: string]: string }, target, queryCount: number) {
  const prefixName = queryCount > 1 ? `${target.index} ` : '';
  const bucketInterval = getBucketInterval(target);
  let aggId;
  const metricObj = _.cloneDeep(metric);
  for (aggId in aggregations) {
    const buckets = aggregations[aggId].buckets;
    if (!buckets) continue; // A terms bucket can also contain a scalar metric used only for sorting.
    if (aggId === 'date') {
      const subAggs = _.omit(buckets[0], ['key', 'key_as_string', 'doc_count']);
      if (hasCountFunc(target)) {
        seriesList.push({
          metric: {
            ...metricObj,
            __name__: `${prefixName}count`,
          },
          data: [],
          bucketInterval,
        });
      }
      _.forEach(subAggs, (_subAgg, subAggId) => {
        if (subAggId.indexOf('percentiles') === 0) {
          const percentilesField = subAggId.split(' ')[1];
          const percentiles = _subAgg.values;
          _.forEach(percentiles, (_percentileValue, percentileKey) => {
            seriesList.push({
              metric: {
                ...metricObj,
                __name__: `${prefixName}p${percentileKey} ${percentilesField}`,
              },
              data: [],
              bucketInterval,
            });
          });
        } else {
          seriesList.push({
            metric: {
              ...metricObj,
              __name__: `${prefixName}${subAggId}`,
            },
            data: [],
            bucketInterval,
          });
        }
      });
    }
    _.forEach(buckets, (bucket) => {
      const { key, doc_count } = bucket;
      const subAggs = _.omit(bucket, ['key', 'key_as_string', 'doc_count']) as any[];
      if (aggId === 'date') {
        _.forEach(subAggs, (subAgg, subAggId: string) => {
          if (subAggId.indexOf('percentiles') === 0) {
            const percentilesField = subAggId.split(' ')[1];
            const percentiles = subAgg.values;
            _.forEach(percentiles, (percentileValue, percentileKey) => {
              const series = _.find(seriesList, (s) =>
                _.isEqual(s.metric, {
                  ...metric,
                  __name__: `${prefixName}p${percentileKey} ${percentilesField}`,
                }),
              );
              if (series) {
                series.data.push([key / 1000, percentileValue]);
              }
            });
          } else {
            const { value } = subAgg;
            const series = _.find(seriesList, (s) =>
              _.isEqual(s.metric, {
                ...metric,
                __name__: `${prefixName}${subAggId}`,
              }),
            );
            if (series) {
              series.data.push([key / 1000, value]);
            }
          }
        });
        if (hasCountFunc(target)) {
          const series = _.find(seriesList, (s) =>
            _.isEqual(s.metric, {
              ...metric,
              __name__: `${prefixName}count`,
            }),
          );
          if (series) {
            series.data.push([key / 1000, doc_count]);
          }
        }
      } else {
        metric[aggId] = key;
        processAggregations(subAggs, seriesList, metric, target, queryCount);
      }
    });
  }
}

function hasCountFunc(target: { values: { func: string }[] }) {
  return _.some(target?.values, (m) => m.func === 'count');
}

export function processResponseToSeries(responses: any[], params: any[]) {
  const seriesList: any[] = [];
  _.forEach(responses, (response, idx: number) => {
    const { aggregations } = response;
    processAggregations(aggregations, seriesList, {}, params[idx], params.length);
  });
  return _.map(seriesList, (item) => {
    return {
      ...item,
      name: getSerieName(item.metric),
    };
  });
}
