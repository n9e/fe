import { KibanaPanelError } from './filters';
import type { FilterClause } from './filters';

export interface Metric {
  func: string;
  field?: string;
  isTimestamp?: boolean;
}

export interface Group {
  cate: 'terms';
  field: string;
  size: number;
  order: 'asc' | 'desc';
  order_by: '_count' | '_key' | `_metric_${number}`;
  missing_label?: string;
}

export interface Interval {
  interval?: number;
  interval_unit?: 'second' | 'min' | 'hour';
}

export interface ControlBinding {
  field: string;
  variable: string;
}

export const PREVIOUS_HOUR_COUNT_COLUMN = '_previous_hour';

const identifier = (value: string) => `"${value.replace(/"/g, '""')}"`;
const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;
const variable = (name: string) => '$' + '{' + name + '}';
const lucene = (query: string) => `QUERY(${literal(query)}, 'analyze_wildcard=true')`;
const escapeLucene = (value: string) => value.replace(/[+!\-=\[\]{}^"~?:\\/]|&&|\|\|/g, '\\$&');

function sqlFilter({ language, query }: FilterClause): string {
  if (language === 'lucene') return lucene(query);
  if (query === '*' || query === '*:*') return '(1 = 1)';
  // Recognize complete field predicates and Boolean operators. Unrecognized KQL must not turn into a broader query.
  const tokens = /\s*(?:([()])|(NOT|AND|OR)(?=\s|[()]|$)|([\w@.-]+)\s*(:|[<>]=?)\s*("(?:[^"\\]|\\.)*"|[^\s():<>="\\()[\]{}]+))/giy;
  const result: string[] = [];
  let depth = 0;
  let operand = true;
  while (tokens.lastIndex < query.length) {
    const token = tokens.exec(query);
    if (!token) throw new KibanaPanelError('filter', query);
    const [, bracket, word, field, comparison, value] = token;
    const operator = word?.toUpperCase();
    if (operand && (bracket === '(' || operator === 'NOT')) {
      if (bracket) depth += 1;
      result.push(bracket || 'NOT');
    } else if (operand && field) {
      if (comparison === ':') {
        const term = value.startsWith('"') ? value : escapeLucene(value);
        result.push(lucene(`${escapeLucene(field)}:${term}`));
      } else if (/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) && Number.isFinite(Number(value))) {
        // Inside a negation, a missing field is the complement of a failed range test.
        const column = identifier(field);
        result.push(`(${column} IS NOT NULL AND ${column} ${comparison} ${value})`);
      } else {
        throw new KibanaPanelError('filter', query);
      }
      operand = false;
    } else if (!operand && bracket === ')' && depth > 0) {
      depth -= 1;
      result.push(bracket);
    } else if (!operand && (operator === 'AND' || operator === 'OR')) {
      operand = true;
      result.push(operator);
    } else {
      throw new KibanaPanelError('filter', query);
    }
  }
  if (operand || depth !== 0) throw new KibanaPanelError('filter', query);
  return `(${result.join(' ')})`;
}

function metricExpression(metric: Metric, timeField: string) {
  if (metric.func === 'count') return 'COUNT(*)';
  const field = metric.isTimestamp ? `CAST(${identifier(timeField)} AS LONG)` : identifier(metric.field!);
  if (metric.func === 'distinct_count') return `COUNT(DISTINCT ${field})`;
  return `${metric.func.toUpperCase()}(${field})`;
}

function dateHistogram(field: string, interval: Interval) {
  const unit = interval.interval_unit === 'hour' ? 3600000 : interval.interval_unit === 'min' ? 60000 : 1000;
  const step = interval.interval ? interval.interval * unit : variable('__interval_ms');
  if (typeof step === 'number' && !Number.isSafeInteger(step)) throw new KibanaPanelError('dimension', 'date histogram interval');
  return `HISTOGRAM(CAST(${field} AS LONG), ${step})`;
}

export function buildAggregationSQL({
  index,
  timeField,
  filters,
  controls,
  metrics,
  groups,
  interval,
  previousHourCount,
}: {
  index: string;
  timeField: string;
  filters: FilterClause[];
  controls: ControlBinding[];
  metrics: Metric[];
  groups: Group[];
  interval?: Interval;
  previousHourCount?: boolean;
}): string {
  const table = identifier(index);
  const time = identifier(timeField);
  const histogram = interval && dateHistogram(time, interval);
  const from = `CAST(${literal(variable('__from_date_iso'))} AS DATETIME)`;
  const to = `CAST(${literal(variable('__to_date_iso'))} AS DATETIME)`;
  const bounds = [`${time} >= ${from}`, `${time} <= ${to}`];
  const currentRange = bounds.join(' AND ');
  const previousRange = previousHourCount ? `${time} >= DATE_ADD('hour', -1, ${from}) AND ${time} <= DATE_ADD('hour', -1, ${to})` : undefined;
  const metricColumns = previousRange
    ? [
        `COUNT(CASE WHEN ${currentRange} THEN 1 END) AS ${identifier('_metric_0')}`,
        `CAST(COUNT(CASE WHEN ${previousRange} THEN 1 END) AS KEYWORD) AS ${identifier(PREVIOUS_HOUR_COUNT_COLUMN)}`,
      ]
    : metrics.map((metric, i) => `${metricExpression(metric, timeField)} AS ${identifier(`_metric_${i}`)}`);
  const groupExpressions = groups.map(({ field, missing_label }) => {
    const column = identifier(field);
    return missing_label === undefined ? column : `COALESCE(${column}, ${literal(missing_label)})`;
  });
  const columns = [
    ...(histogram ? [`${histogram} AS ${identifier('_time')}`] : []),
    ...groupExpressions.map((expression, i) => `${expression} AS ${identifier(groups[i].field)}`),
    ...metricColumns,
  ];
  const where = [
    ...(previousRange ? [`((${currentRange}) OR (${previousRange}))`] : bounds),
    ...filters.map(sqlFilter),
    ...controls.map(({ field, variable: name }) => {
      const selected = variable(`${name}:sqlstring`);
      return `(COALESCE(${selected}, NULL) IS NULL OR ${identifier(field)} IN (${selected}))`;
    }),
    ...groups.filter((group) => group.missing_label === undefined).map(({ field }) => `${identifier(field)} IS NOT NULL`),
  ];
  const sql = [`SELECT ${columns.join(', ')}`, `FROM ${table}`, `WHERE ${where.join('\n  AND ')}`];
  const groupBy = histogram ? [histogram, ...groupExpressions] : groupExpressions;
  if (!groupBy.length) return sql.join('\n');
  sql.push(`GROUP BY ${groupBy.join(', ')}`);
  const [first] = groups;
  const order = histogram ? [`${identifier('_time')} ASC`] : [];
  if (first) {
    const orderColumn = first.order_by === '_key' ? identifier(first.field) : first.order_by === '_count' ? 'COUNT(*)' : identifier(first.order_by);
    order.push(`${orderColumn} ${first.order.toUpperCase()}`);
  }
  sql.push(`ORDER BY ${order.join(', ')}`, `LIMIT ${histogram || groups.length > 1 ? 1000 : first.size}`);
  return sql.join('\n');
}
