/**
 * @jest-environment jsdom
 */
import { mappingsToFullFields } from '@/pages/explorer/Elasticsearch/utils';
import { buildESValueFieldOptions } from './utils';

describe('buildESValueFieldOptions', () => {
  it('excludes text fields from numeric options and fabricated .keyword from pure keyword fields', () => {
    const mappings: any = {
      'logs-2026': {
        mappings: {
          properties: {
            latency: { type: 'long' },
            rate: { type: 'double' },
            '@timestamp': { type: 'date' },
            user_id: { type: 'keyword' },
            message: {
              type: 'text',
              fields: {
                keyword: { type: 'keyword', ignore_above: 256 },
              },
            },
            tag_with_fielddata: { type: 'text', fielddata: true },
            items: { type: 'nested' },
          },
        },
      },
    };

    const allFields = mappingsToFullFields(mappings, { includeSubFields: true });
    const { numericOptions, distinctCountOptions } = buildESValueFieldOptions(allFields);

    expect(numericOptions).toEqual([{ value: 'latency' }, { value: 'rate' }]);
    expect(distinctCountOptions).toEqual([
      { value: '@timestamp' },
      { value: 'latency' },
      { value: 'message.keyword' },
      { value: 'rate' },
      { value: 'tag_with_fielddata' },
      { value: 'user_id' },
    ]);
  });

  it('keeps .keyword when a parent field is text with keyword subfield', () => {
    const { distinctCountOptions } = buildESValueFieldOptions([
      { name: 'service', type: 'string' },
      { name: 'service', type: 'text', fields: { keyword: { type: 'keyword' } } },
      { name: 'service.keyword', type: 'keyword' },
    ]);

    expect(distinctCountOptions).toEqual([{ value: 'service' }, { value: 'service.keyword' }]);
  });
});
