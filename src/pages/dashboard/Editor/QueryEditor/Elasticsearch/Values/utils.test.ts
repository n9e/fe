import { buildESValueFieldOptions } from './utils';

describe('buildESValueFieldOptions', () => {
  it('offers eligible real fields independently for numeric and cardinality aggregations', () => {
    const { numericOptions, distinctCountOptions } = buildESValueFieldOptions({
      latency: { long: { type: 'long', aggregatable: true } },
      rate: { double: { type: 'double', aggregatable: true } },
      '@timestamp': { date: { type: 'date', aggregatable: true } },
      user_id: { keyword: { type: 'keyword', aggregatable: true } },
      message: { text: { type: 'text', aggregatable: false } },
      'message.keyword': { keyword: { type: 'keyword', aggregatable: true } },
      tag_with_fielddata: { text: { type: 'text', aggregatable: true } },
      items: { nested: { type: 'nested', aggregatable: false } },
      location: { geo_point: { type: 'geo_point', aggregatable: true } },
      duration_histogram: { histogram: { type: 'histogram', aggregatable: true } },
      // _field_caps reports aggregatable=false for a keyword with doc_values=false.
      session_id: { keyword: { type: 'keyword', aggregatable: false } },
      _index: { keyword: { type: 'keyword', aggregatable: true, metadata_field: true } },
    });

    expect(numericOptions).toEqual([{ value: 'duration_histogram' }, { value: 'latency' }, { value: 'rate' }]);
    expect(distinctCountOptions).toEqual([
      { value: '@timestamp' },
      { value: 'latency' },
      { value: 'location' },
      { value: 'message.keyword' },
      { value: 'rate' },
      { value: 'tag_with_fielddata' },
      { value: 'user_id' },
    ]);
  });

  it.each([true, false])('keeps the real subfield when indices have different mappings (keyword first: %p)', (keywordFirst) => {
    const keyword = { keyword: { type: 'keyword', aggregatable: true, indices: ['logs-old'] } };
    const text = { text: { type: 'text', aggregatable: false, indices: ['logs-new'] } };
    const { distinctCountOptions } = buildESValueFieldOptions({
      service: keywordFirst ? { ...keyword, ...text } : { ...text, ...keyword },
      'service.keyword': { keyword: { type: 'keyword', aggregatable: true } },
    });
    expect(distinctCountOptions).toEqual([{ value: 'service.keyword' }]);
  });
});
