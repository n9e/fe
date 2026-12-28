import { parseJson } from '@/pages/dashboard/utils/json';

export function normalizeIndexPatternId<T>(value: T) {
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
}

export function interpolateIndexPattern(reference: string, replace: (text: string) => string): string | string[] {
  const variable = /^\$\{([^{}:]+):csv\}$/.exec(reference);
  if (variable) {
    // Preserve the boundaries between selected patterns even when a pattern name contains a comma.
    const values = parseJson(replace('${' + variable[1] + ':json}'));
    if (Array.isArray(values) && values.every((value): value is string => typeof value === 'string')) {
      return values.length > 1 ? values : values[0] ?? '';
    }
  }
  return replace(reference);
}
