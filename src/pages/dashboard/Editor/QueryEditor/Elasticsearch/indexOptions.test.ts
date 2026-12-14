import type { IVariable } from '@/pages/dashboard/Variables/types';
import { getIndexSelectOptions } from './indexOptions';

function query(name: string, cate: string, query_type?: string): IVariable {
  return { name, type: 'query', definition: '', datasource: { cate }, query: query_type ? { query_type } : undefined };
}

const index = query('log_index', 'elasticsearch', 'index');
const pattern = query('log_pattern', 'elasticsearch', 'index_pattern');
const variables: IVariable[] = [
  index,
  pattern,
  query('other_source', 'prometheus', 'index'),
  query('old_raw', 'elasticsearch'),
  query('raw', 'elasticsearch', 'raw'),
  query('search_pattern', 'opensearch', 'index_pattern'),
  { name: 'env', type: 'custom', definition: '', datasource: { cate: '' } },
];
const labels = { variables: '变量', items: '索引' };
const references = (...names: string[]) => names.map((name) => ({ label: '${' + name + ':csv}', value: '${' + name + ':csv}' }));

it('lists index variables above literal indices and excludes index-pattern query variables', () => {
  const items = [{ label: 'app-2026', value: 'app-2026' }];
  expect(getIndexSelectOptions(items, variables, 'index', labels)).toEqual([
    { label: '变量', options: references('log_index', 'env') },
    { label: '索引', options: items },
  ]);
});

it('shows pattern variables before saved patterns and retains their numeric IDs', () => {
  const items = [{ label: 'logs-*', value: 12 }];
  expect(getIndexSelectOptions(items, variables, 'index_pattern', { ...labels, items: '索引模式' })).toEqual([
    { label: '变量', options: references('log_pattern', 'search_pattern', 'env') },
    { label: '索引模式', options: items },
  ]);
});

it('filters both kinds of options and omits empty groups', () => {
  const items = [{ label: 'Archive-*', value: 'Archive-*' }];
  expect(getIndexSelectOptions(items, variables, 'index', labels, 'LOG_IN')).toEqual([{ label: '变量', options: references('log_index') }]);
  expect(getIndexSelectOptions(items, variables, 'index', labels, 'pattern')).toEqual([]);
  expect(getIndexSelectOptions(items, variables, 'index', labels, 'ARCHIVE')).toEqual(items);
  expect(getIndexSelectOptions(items, variables, 'index', labels, 'missing')).toEqual([]);
  expect(getIndexSelectOptions(items, [], 'index', labels)).toEqual(items);
});
