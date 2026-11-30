import _ from 'lodash';
import { typeMap } from '@/pages/explorer/Elasticsearch/utils';
import type { ElasticsearchSelectOption } from '../types';

export interface ESFullField {
  name: string;
  type: string;
  fielddata?: boolean;
  fields?: Record<string, { type?: string }>;
}

const NON_AGGREGATABLE_TYPES = new Set(['nested', 'object', 'flattened', 'binary', 'dense_vector', 'geo_shape', 'completion']);

export function buildESValueFieldOptions(allFields: ESFullField[]): {
  numericOptions: ElasticsearchSelectOption[];
  distinctCountOptions: ElasticsearchSelectOption[];
} {
  const fieldsByName = new Map<string, ESFullField[]>();
  _.forEach(allFields, (field) => {
    if (!field?.name) return;
    const list = fieldsByName.get(field.name) || [];
    list.push(field);
    fieldsByName.set(field.name, list);
  });

  const numericNames: string[] = [];
  const distinctCountNames: string[] = [];

  _.forEach(allFields, (field) => {
    if (!field?.name) return;

    if (typeMap[field.type] === 'number') {
      numericNames.push(field.name);
    }

    if (NON_AGGREGATABLE_TYPES.has(field.type)) {
      return;
    }

    // `text` fields reject cardinality aggregations unless fielddata is explicitly enabled.
    if (field.type === 'text' && !field.fielddata) {
      return;
    }

    // `mappingsToFullFields` fabricates `<field>.keyword` for pure `type: "keyword"` fields
    // (rewritten to `type: "string"` without `fields.keyword`). Drop that fabricated sibling
    // so selecting it does not silently return 0, while keeping real `text.keyword` multi-fields.
    if (field.name.endsWith('.keyword')) {
      const parentName = field.name.slice(0, -'.keyword'.length);
      const parents = fieldsByName.get(parentName);
      if (parents && parents.length > 0) {
        const hasRealKeywordSubfield = parents.some((p) => Boolean(p.fields?.keyword) || p.type === 'text');
        const isPureKeywordParent = parents.some((p) => p.type === 'string' && !p.fields?.keyword);
        if (isPureKeywordParent && !hasRealKeywordSubfield) {
          return;
        }
      }
    }

    distinctCountNames.push(field.name);
  });

  return {
    numericOptions: _.map(_.sortBy(_.uniq(numericNames)), (value) => ({ value })),
    distinctCountOptions: _.map(_.sortBy(_.uniq(distinctCountNames)), (value) => ({ value })),
  };
}
