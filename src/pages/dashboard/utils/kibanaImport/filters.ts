import { embedded, fields, record } from './parse';
import type { Fields } from './parse';
import type { ControlBinding } from './sql';

export type FilterLanguage = 'lucene' | 'kql';
export interface FilterClause {
  language: FilterLanguage | 'both';
  query: string;
}

export class KibanaPanelError extends Error {
  constructor(
    public readonly reason: 'filter' | 'query' | 'missingView' | 'missingBinding' | 'metric' | 'dimension' | 'timeShift' | 'timeRange' | 'runtimeField' | 'panelType',
    public readonly detail = '',
  ) {
    super(detail || reason);
  }
}

function join(clauses: string[], operator: 'AND' | 'OR'): string {
  return clauses.length <= 1 ? clauses.join('') : clauses.map((clause) => `(${clause})`).join(` ${operator} `);
}

function fieldName(field: unknown): string {
  if (typeof field !== 'string' || !/^[\w@.-]+$/.test(field)) throw new KibanaPanelError('filter', String(field ?? 'field'));
  return field;
}

function literal(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) return String(value);
  throw new KibanaPanelError('filter', 'literal');
}

function asClause(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function dslToKql(value: unknown): string {
  const query = fields(value);
  const kinds = Object.keys(query).filter((key) => key !== '$state' && key !== 'meta');
  if (kinds.length !== 1) throw new KibanaPanelError('filter', kinds.join(', ') || 'empty filter');
  const [kind] = kinds;
  const body = fields(query[kind]);
  if (kind === 'exists' && Object.keys(body).length === 1) return `${fieldName(body.field)}:*`;
  if (kind === 'match_all' && record(query[kind]) && Object.keys(body).length === 0) return '';
  if (kind === 'bool') {
    if (Object.keys(body).some((key) => !['filter', 'must', 'should', 'must_not', 'minimum_should_match'].includes(key))) {
      throw new KibanaPanelError('filter', 'bool');
    }
    const must = [...asClause(body.filter), ...asClause(body.must)];
    const optional = asClause(body.should).map(dslToKql);
    const rejected = asClause(body.must_not).map(dslToKql);
    const minimum = body.minimum_should_match === undefined ? (must.length ? 0 : Number(optional.length > 0)) : Number(body.minimum_should_match);
    if ((minimum !== 0 && minimum !== 1) || (minimum === 1 && (!optional.length || optional.some((clause) => !clause))) || rejected.some((clause) => !clause)) {
      throw new KibanaPanelError('filter', 'bool');
    }
    return join([...must.map(dslToKql).filter(Boolean), ...(minimum === 1 ? [join(optional, 'OR')] : []), ...rejected.map((clause) => `NOT (${clause})`)], 'AND');
  }
  const entries = Object.entries(body);
  if (entries.length !== 1) throw new KibanaPanelError('filter', kind);
  const [[key, arg]] = entries;
  const field = fieldName(key);
  if (kind === 'match_phrase') {
    const operand = record(arg);
    if (operand && (Object.keys(operand).length !== 1 || !('query' in operand))) throw new KibanaPanelError('filter', kind);
    return `${field}:${literal(operand ? operand.query : arg)}`;
  }
  if (kind === 'range') {
    const operators: Record<string, string> = { gt: '>', gte: '>=', lt: '<', lte: '<=' };
    const bounds = Object.entries(fields(arg));
    if (bounds.length && bounds.every(([key]) => Object.prototype.hasOwnProperty.call(operators, key))) {
      return join(
        bounds.map(([key, val]) => `${field} ${operators[key]} ${literal(val)}`),
        'AND',
      );
    }
  }
  throw new KibanaPanelError('filter', kind);
}

export function readQuery(value: unknown): FilterClause[] {
  if (value === undefined || value === null || value === '') return [];
  if (typeof value === 'string') {
    return value.trim() ? [{ language: 'kql', query: value.trim() }] : [];
  }
  const source = record(value);
  if (!source || source.esql || (source.language && source.language !== 'kuery' && source.language !== 'kql' && source.language !== 'lucene')) {
    throw new KibanaPanelError('query', String(source?.language ?? 'ES|QL'));
  }
  if (typeof source.query === 'string') {
    return source.query.trim() ? [{ query: source.query.trim(), language: source.language === 'lucene' ? 'lucene' : 'kql' }] : [];
  }
  if (Object.keys(source).length) throw new KibanaPanelError('query', 'saved query');
  return [];
}

export function readFilters(value: unknown): FilterClause[] {
  return asClause(value).flatMap((item) => {
    const filter = fields(item);
    const meta = fields(filter.meta);
    if (meta.disabled === true) return [];
    let query = dslToKql(filter.query ?? filter);
    const language = /^[\w@.-]+:\*$/.test(query) ? 'both' : 'kql';
    if (!query && meta.negate === true) throw new KibanaPanelError('filter', 'negated match_all');
    if (meta.negate === true) query = `NOT (${query})`;
    return query ? [{ language, query }] : [];
  });
}

export function searchSource(attrs: Fields): Fields {
  return embedded(fields(attrs.kibanaSavedObjectMeta).searchSourceJSON);
}

export function readSourceFilters(source: Fields): FilterClause[] {
  return [...readQuery(source.query), ...readFilters(source.filter)];
}

export function combineFilters(clauses: FilterClause[]): { filter: string; filter_language: FilterLanguage } {
  const languages = new Set(clauses.map(({ language }) => language).filter((language) => language !== 'both'));
  if (languages.size > 1) throw new KibanaPanelError('filter', 'KQL / Lucene');
  return {
    filter: join(
      clauses.map(({ query }) => query),
      'AND',
    ),
    filter_language: languages.has('lucene') ? 'lucene' : 'kql',
  };
}

const SIMPLE_KQL_TERM = /^([\w@.-]+)\s*:\s*(\*|"(?:[^"\\]|\\["\\])*"|[\p{L}\p{N}_]+)$/u;
const luceneField = (field: string) => field.replace(/-/g, '\\-');

function asLuceneClause({ language, query }: FilterClause): string | undefined {
  if (language !== 'kql') return query;
  if (query === '*' || query === '*:*') return '*:*';
  const term = SIMPLE_KQL_TERM.exec(query);
  if (!term || /^(AND|OR|NOT|NULL)$/i.test(term[2])) return;
  return `${luceneField(term[1])}:${term[2]}`;
}

export function seriesFilterWithControls(clauses: FilterClause[], controls: ControlBinding[]): { filter: string; filter_language: FilterLanguage } | undefined {
  const filters: string[] = [];
  for (const clause of clauses) {
    const filter = asLuceneClause(clause);
    if (filter === undefined) return;
    filters.push(filter);
  }
  for (const { field, variable } of controls) {
    // Lucene uses OR by default. The match-none clause keeps the group valid after clearing the variable.
    filters.push(`${luceneField(field)}:(\${${variable}:lucene} (NOT *:*))`);
  }
  return { filter: join(filters, 'AND'), filter_language: 'lucene' };
}
