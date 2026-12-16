import moment from 'moment';

export const DATETIME_ISO = 'datetimeIso';

/** Numeric inputs are Unix milliseconds. ISO dates without an offset are read as UTC. */
export function parseIsoTimestamp(value: unknown): number | undefined {
  if (typeof value === 'string') {
    const input = value.trim();
    if (!input) return undefined;
    if (!/^[-+]?\d+(?:\.\d+)?$/.test(input)) {
      const parsed = moment.utc(input, moment.ISO_8601, true);
      return parsed.isValid() ? parsed.valueOf() : undefined;
    }
    value = Number(input);
  }
  if (typeof value !== 'number') return undefined;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : undefined;
}
