jest.mock('lodash', () => {
  const lodash = jest.requireActual('lodash');
  return {
    __esModule: true,
    default: lodash,
    ...lodash,
  };
});

jest.mock(
  '@/utils/constant',
  () => ({
    __esModule: true,
    DatasourceCateEnum: {
      prometheus: 'prometheus',
      elasticsearch: 'elasticsearch',
    },
  }),
  { virtual: true },
);

jest.mock(
  '@/components/TimeRangePicker',
  () => ({
    __esModule: true,
    parseRange: jest.fn(),
  }),
  { virtual: true },
);

jest.mock(
  '@/pages/dashboard/utils',
  () => ({
    __esModule: true,
    getDefaultStepByTime: jest.fn(),
  }),
  { virtual: true },
);

const getGlobalStateMock = jest.fn((key: string) => {
  if (key === 'variablesWithOptions') {
    return [
      {
        name: 'db',
        type: 'datasource',
        definition: 'prometheus',
        defaultValue: '',
        datasource: {
          cate: 'prometheus',
        },
        value: undefined,
      },
      {
        name: 'ident',
        type: 'query',
        definition: 'label_values(cpu_usage_idle, ident)',
        defaultValue: '1',
        datasource: {
          cate: 'prometheus',
          value: '${db}',
        },
        value: undefined,
      },
    ];
  }

  if (key === 'range') {
    return undefined;
  }

  return undefined;
});

jest.mock(
  '@/pages/dashboard/globalState',
  () => ({
    __esModule: true,
    getGlobalState: (key: string) => getGlobalStateMock(key),
  }),
  { virtual: true },
);

import replaceTemplateVariables from '../replaceTemplateVariables';
import moment from 'moment';
import { parseRange } from '@/components/TimeRangePicker';

describe('replaceTemplateVariables', () => {
  beforeEach(() => {
    getGlobalStateMock.mockClear();
  });

  test('formats local dates with milliseconds while preserving ISO dates and timestamps', () => {
    const start = moment.utc('2026-12-01T00:30:00.007Z');
    const end = moment.utc('2026-12-01T01:45:00.123Z');
    jest.mocked(parseRange).mockReturnValue({ start, end });
    // Native local date getters provide an independent expectation in each test timezone.
    const localDate = (date: Date) => {
      const pad = (value: number, width = 2) => String(value).padStart(width, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(
        date.getMilliseconds(),
        3,
      )}`;
    };
    expect(
      replaceTemplateVariables('${__from_date_local} / ${__to_date_local} / ${__from_date_local} / $host / ${__from_date_iso} / ${__to_date_iso} / ${__from} / ${__to}', {
        range: { start: start.valueOf(), end: end.valueOf() },
        scopedVars: { host: { value: 'web-1' } },
      }),
    ).toBe(
      `${localDate(start.toDate())} / ${localDate(end.toDate())} / ${localDate(
        start.toDate(),
      )} / web-1 / ${start.toISOString()} / ${end.toISOString()} / ${start.valueOf()} / ${end.valueOf()}`,
    );
  });

  test('uses the latest resolved global range for local date variables', () => {
    const start = moment([2026, 11, 1, 8, 0, 0, 9]);
    const end = moment([2026, 11, 1, 9, 0, 0, 123]);
    const prompt = '${__from_date_local} - ${__to_date_local}';
    const range = { start: 'now-1h', end: 'now' };
    getGlobalStateMock.mockImplementationOnce(() => []).mockImplementationOnce(() => range);
    jest.mocked(parseRange).mockReturnValueOnce({ start, end });
    expect(replaceTemplateVariables(prompt)).toBe('2026-12-01 08:00:00.009 - 2026-12-01 09:00:00.123');
    expect(parseRange).toHaveBeenLastCalledWith(range);

    const nextRange = { start: 'now-2h', end: 'now' };
    getGlobalStateMock.mockImplementationOnce(() => []).mockImplementationOnce(() => nextRange);
    jest.mocked(parseRange).mockReturnValueOnce({ start: start.clone().subtract(1, 'hour'), end });
    expect(replaceTemplateVariables(prompt)).toBe('2026-12-01 07:00:00.009 - 2026-12-01 09:00:00.123');
    expect(parseRange).toHaveBeenLastCalledWith(nextRange);
  });

  test('preserves local date placeholders when no time range is available', () => {
    const prompt = '${__from_date_local} - ${__to_date_local}';
    expect(replaceTemplateVariables(prompt)).toBe(prompt);
  });

  test('should interpolate empty query variable as empty string in text content', () => {
    expect(replaceTemplateVariables('ident: $ident ')).toBe('ident:  ');
  });

  test('should interpolate empty query variable as empty string in prometheus expr', () => {
    expect(replaceTemplateVariables('cpu_usage_idle{ident="$ident"}')).toBe('cpu_usage_idle{ident=""}');
  });

  test('should interpolate empty datasource variable as empty string', () => {
    expect(replaceTemplateVariables('${db}')).toBe('');
  });

  test('should support { value } shaped scopedVars', () => {
    expect(
      replaceTemplateVariables('host=$host', {
        scopedVars: { host: { value: 'api-1' } },
      }),
    ).toBe('host=api-1');
  });

  test('should support flat scopedVars values including undefined without crashing', () => {
    expect(
      replaceTemplateVariables('/x?name=${__field.name}&value=${__field.value}', {
        scopedVars: {
          '__field.name': 'cpu',
          '__field.value': undefined,
        },
      } as unknown as { scopedVars: Record<string, { value?: string }> }),
    ).toBe('/x?name=cpu&value=');
  });
});
