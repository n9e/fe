import { getESVariableResult } from '@/services/dashboardV2';
import { getIndices } from '@/services/warning';
import { getESIndexPatterns } from '@/pages/log/IndexPatterns/services';
import { parseRange } from '@/components/TimeRangePicker';
import variableDatasource from './variableDatasource';

jest.mock('@/services/dashboardV2', () => ({ getESVariableResult: jest.fn() }));
jest.mock('@/services/warning', () => ({ getIndices: jest.fn() }));
jest.mock('@/pages/log/IndexPatterns/services', () => ({ getESIndexPatterns: jest.fn() }));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: jest.fn() }));

describe('Elasticsearch dashboard variable options', () => {
  it.each([undefined, 'raw'] as const)('keeps the configured aggregation and time range for query type %s', async (query_type) => {
    (parseRange as jest.Mock).mockReturnValue({ start: 1000, end: 2000 });
    (getESVariableResult as jest.Mock).mockResolvedValue(['api-01']);
    const options = await variableDatasource({
      datasourceValue: 7,
      query: {
        query_type,
        config: { index: 'logs-*', date_field: 'event.time' },
        range: { start: 'now-1h', end: 'now' },
        query: '{"find":"terms","field":"host.keyword","query":"env:prod","size":10,"orderBy":"doc_count"}',
      },
    });
    expect(options).toEqual(['api-01']);
    expect(getESVariableResult).toHaveBeenCalledWith(7, 'logs-*', {
      size: 0,
      query: { bool: { filter: [{ range: { 'event.time': { gte: 1000, lte: 2000, format: 'epoch_millis' } } }, { query_string: { analyze_wildcard: true, query: 'env:prod' } }] } },
      aggs: { A: { terms: { field: 'host.keyword', size: 10, order: { _count: 'desc' } } } },
    });
  });

  it('uses @timestamp for historical configurations without a query type or date field', async () => {
    (parseRange as jest.Mock).mockReturnValue({ start: 1000, end: 2000 });
    (getESVariableResult as jest.Mock).mockResolvedValue(['api-01']);
    await expect(
      variableDatasource({ datasourceValue: 7, query: { config: { index: 'logs-*' }, range: { start: 'now-1h', end: 'now' }, query: '{"find":"terms","field":"host.keyword"}' } }),
    ).resolves.toEqual(['api-01']);
    expect(getESVariableResult).toHaveBeenCalledWith(
      7,
      'logs-*',
      expect.objectContaining({ query: { bool: { filter: [{ range: { '@timestamp': { gte: 1000, lte: 2000, format: 'epoch_millis' } } }] } } }),
    );
  });

  it('lists concrete index names without a definition or time range', async () => {
    (getIndices as jest.Mock).mockResolvedValue(['logs-01', 'metrics-02']);
    await expect(variableDatasource({ datasourceValue: 7, query: { query_type: 'index' } })).resolves.toEqual(['logs-01', 'metrics-02']);
    expect(getIndices).toHaveBeenCalledWith(7);
    expect(getESIndexPatterns).not.toHaveBeenCalled();
    expect(getESVariableResult).not.toHaveBeenCalled();
  });

  it('returns the saved pattern expressions for the selected datasource', async () => {
    (getESIndexPatterns as jest.Mock).mockResolvedValue([
      { id: 31, name: 'logs-*' },
      { id: 42, name: 'audit-*' },
    ]);
    await expect(variableDatasource({ datasourceValue: 8, query: { query_type: 'index_pattern' } })).resolves.toEqual(['logs-*', 'audit-*']);
    expect(getESIndexPatterns).toHaveBeenCalledWith(8);
    expect(getIndices).not.toHaveBeenCalled();
    expect(getESVariableResult).not.toHaveBeenCalled();
  });

  it('does not request a list across all datasources when the datasource is missing', async () => {
    await expect(variableDatasource({ datasourceValue: 0, query: { query_type: 'index_pattern' } })).resolves.toEqual([]);
    expect(getESIndexPatterns).not.toHaveBeenCalled();
  });
});
