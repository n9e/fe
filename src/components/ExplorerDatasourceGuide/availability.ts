import type { Cate } from '@/components/AdvancedWrap/utils';
import { IS_PLUS } from '@/utils/constant';

export type ExplorerType = 'metric' | 'logging' | 'prometheus';
export type ExplorerCategory = Pick<Cate, 'value' | 'type' | 'graphPro'>;

export function supportsExplorer(pluginType: string | undefined, type: ExplorerType, categories: ExplorerCategory[], isPlus = IS_PLUS) {
  if (type === 'prometheus' && pluginType !== 'prometheus') return false;
  const category = categories.find((item) => item.value === pluginType);
  return !!category?.type?.includes(type === 'prometheus' ? 'metric' : type) && (!category.graphPro || isPlus);
}

export function filterExplorerDatasources<T extends { plugin_type?: string }>(list: T[], type: ExplorerType, categories: ExplorerCategory[], isPlus = IS_PLUS) {
  return list.filter((source) => supportsExplorer(source.plugin_type, type, categories, isPlus));
}
