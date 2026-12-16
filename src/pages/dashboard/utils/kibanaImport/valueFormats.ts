import type { IStandardOptions } from '@/pages/dashboard/types';

import { fields, text } from './parse';

export type MetricValueFormat = Required<Pick<IStandardOptions, 'unit'>> & Pick<IStandardOptions, 'decimals' | 'dateFormat'>;

const numeralUnits = new Map([
  ['%', 'percentUnit'],
  ['a', 'short'],
  ['b', 'bytesIEC'],
  ['bb', 'bytesIEC'],
  ['bd', 'bytesSI'],
  ['bitb', 'bitsIEC'],
  ['bitd', 'bitsSI'],
]);

const durationSymbols = new Map([
  ['picoseconds', 'ps'],
  ['nanoseconds', 'ns'],
  ['microseconds', 'µs'],
  ['milliseconds', 'ms'],
  ['seconds', 's'],
  ['minutes', 'min'],
  ['hours', 'h'],
  ['days', 'd'],
  ['weeks', 'wk'],
  ['months', 'mo'],
  ['years', 'yr'],
]);

type Warn = (detail: string) => void;

function precision(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10 ? value : undefined;
}

function suffixUnit(value: string): string | undefined {
  if (!/^[\p{L}\p{N}%°µ·²³/ _-]{1,32}$/u.test(value) || !/[\p{L}%°µ]/u.test(value)) return;
  return value === '%' ? 'percent' : value;
}

function numeralFormat(pattern: string): MetricValueFormat | undefined {
  const match = /^0(?:,0)?(?:(?:\.|\[\.\])([0\[\]]+))?\s*(\S.*)?$/.exec(pattern);
  if (!match) return;
  const suffix = match[2] ?? '';
  const unit = suffix ? numeralUnits.get(suffix) ?? suffixUnit(suffix) : 'none';
  const decimals = precision((match[1] ?? '').replace(/[\[\]]/g, '').length);
  if (!unit) return;
  return { unit, ...(decimals === undefined ? {} : { decimals }) };
}

function durationUnit(params: Record<string, unknown>, warn: Warn): string {
  const input = text(params.fromUnit ?? params.inputFormat) || 'seconds';
  const output = text(params.toUnit ?? params.outputFormat);
  const symbol = durationSymbols.get(input);
  if (!symbol) {
    warn('Kibana duration unit: ' + input);
    return 'none';
  }
  if (output === 'humanize' && (input === 'seconds' || input === 'milliseconds')) {
    return input === 'seconds' ? 'humantimeSeconds' : 'humantimeMilliseconds';
  }
  if (output && output.slice(2).toLowerCase() !== input) warn('Kibana duration output: ' + output);
  return params.showSuffix === false ? 'none' : symbol;
}

export function kibanaValueFormat(value: unknown, warn: Warn): MetricValueFormat | undefined {
  const format = typeof value === 'string' ? { id: value } : fields(value);
  const id = text(format.id);
  if (!id) return;

  const params = fields(format.params);
  const pattern = text(params.pattern).trim();
  const fromPattern = pattern ? numeralFormat(pattern) : undefined;
  if (pattern && !fromPattern) warn('Kibana numeral pattern: ' + pattern.slice(0, 60));

  let unit = fromPattern?.unit;
  if (!unit) {
    switch (id) {
      case 'number':
        unit = params.compact === true ? 'short' : 'none';
        break;
      case 'percent':
        unit = 'percentUnit';
        break;
      case 'bytes':
        unit = 'bytesIEC';
        break;
      case 'bits':
        unit = 'bitsSI';
        break;
      case 'duration':
        unit = durationUnit(params, warn);
        break;
      case 'custom':
        unit = 'none';
        break;
      default:
        warn('Kibana value format: ' + id);
        unit = 'none';
    }
  }

  const suffix = text(params.suffix).trim();
  if (suffix) {
    const customUnit = suffixUnit(suffix);
    if (unit === 'none' && customUnit) unit = customUnit;
    else warn('Kibana unit and suffix: ' + id);
  }

  const decimals = precision(params.decimals ?? params.outputPrecision) ?? fromPattern?.decimals;
  return { unit, ...(decimals === undefined ? {} : { decimals }) };
}

export function tsvbValueFormat(formatter: unknown, template: unknown, warn: Warn): MetricValueFormat | undefined {
  const format = kibanaValueFormat(formatter, warn);
  const suffix = /^\s*\{\{\s*value\s*\}\}\s*(.+)$/.exec(text(template))?.[1].trim();
  if (!suffix) return format;
  const unit = suffixUnit(suffix);
  if (!unit) return format;
  if (format && format.unit !== 'none') {
    warn('TSVB unit and suffix: ' + text(formatter));
    return format;
  }
  return { ...format, unit };
}
