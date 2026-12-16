import getCalculatedValuesBySeries from './getCalculatedValuesBySeries';
import type { CalculatedSeries } from './getCalculatedValuesBySeries';

const first = '2026-12-07T11:04:04+08:00';
const last = '2026-12-07T03:04:06Z';
const series: CalculatedSeries[] = [
  {
    id: 'A',
    refId: 'A',
    metric: {},
    data: [
      [1, null],
      [2, first],
      [3, 42],
      [4, last],
      [5, null],
    ],
  },
];

test.each([
  ['firstNotNull', first],
  ['lastNotNull', last],
])('%s passes ISO strings to the date formatter and keeps numeric units on numeric values', (calc, raw) => {
  expect(getCalculatedValuesBySeries(series, calc, { unit: 'datetimeIso' })[0].stat).toBe(Date.parse(raw));
  expect(getCalculatedValuesBySeries(series, calc, { unit: 'none' })[0].stat).toBe(42);
});
