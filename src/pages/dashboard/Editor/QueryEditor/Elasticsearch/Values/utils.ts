import type { ESFieldCapabilities } from '@/pages/explorer/Elasticsearch/services';
import type { ElasticsearchSelectOption } from '../types';

const numericTypes = new Set(['byte', 'short', 'integer', 'long', 'unsigned_long', 'half_float', 'float', 'double', 'scaled_float']);
const cardinalityTypes = new Set([
  ...numericTypes,
  'keyword',
  'constant_keyword',
  'wildcard',
  'text',
  'string',
  'boolean',
  'date',
  'date_nanos',
  'ip',
  'geo_point',
  'integer_range',
  'float_range',
  'long_range',
  'double_range',
  'date_range',
  'ip_range',
  'version',
  'murmur3',
  'flattened',
]);

export function buildESValueFieldOptions(fields: ESFieldCapabilities) {
  const numericOptions: ElasticsearchSelectOption[] = [];
  const distinctCountOptions: ElasticsearchSelectOption[] = [];
  const nonNumericFields = new Set<string>();

  // Field caps lists real multi-fields separately and reports eligibility across all matching indices.
  for (const name of Object.keys(fields).sort()) {
    const capabilities = Object.values(fields[name]);
    if (!capabilities.length || capabilities.some((field) => field.metadata_field)) continue;
    const aggregatable = capabilities.every((field) => field.aggregatable);
    if (aggregatable && capabilities.every(({ type }) => numericTypes.has(type) || type === 'histogram')) {
      numericOptions.push({ value: name });
    } else {
      nonNumericFields.add(name);
    }
    if (aggregatable && capabilities.every(({ type }) => cardinalityTypes.has(type))) {
      distinctCountOptions.push({ value: name });
    }
  }
  return { numericOptions, distinctCountOptions, nonNumericFields };
}
