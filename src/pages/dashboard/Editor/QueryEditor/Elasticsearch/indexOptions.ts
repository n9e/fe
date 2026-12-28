import type { DefaultOptionType } from 'antd/lib/select';
import type { IVariable } from '@/pages/dashboard/Variables/types';

export function getIndexSelectOptions(
  items: { label: string; value: string | number }[],
  variables: IVariable[],
  type: 'index' | 'index_pattern',
  labels: { variables: string; items: string },
  search = '',
): DefaultOptionType[] {
  const term = search.toLowerCase();
  const matches = (option: { label: string }) => option.label.toLowerCase().includes(term);
  const variableOptions = variables
    .filter((variable) => {
      if (['custom', 'constant', 'textbox'].includes(variable.type)) return true;
      if (variable.type !== 'query' || !['elasticsearch', 'opensearch'].includes(variable.datasource?.cate)) return false;
      return variable.query?.query_type === type;
    })
    .map(({ name }) => {
      const reference = `\${${name}:csv}`;
      return { label: reference, value: reference };
    })
    .filter(matches);
  const itemOptions = items.filter(matches);
  if (!variableOptions.length) return itemOptions;
  return [{ label: labels.variables, options: variableOptions }, ...(itemOptions.length ? [{ label: labels.items, options: itemOptions }] : [])];
}
