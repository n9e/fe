import { allCates } from '@/components/AdvancedWrap/utils';
import { filterExplorerDatasources, supportsExplorer, ExplorerCategory } from '@/components/ExplorerDatasourceGuide/availability';
import { IS_PLUS } from '@/utils/constant';

interface DatasourceItem {
  plugin_type?: string;
  [key: string]: any;
}

export function isLogExplorerDatasourceCateSupported(cate?: string, cates: ExplorerCategory[] = allCates, isPlus = IS_PLUS) {
  return supportsExplorer(cate, 'logging', cates, isPlus);
}

export function filterLogExplorerDatasourceList<T extends DatasourceItem>(list: T[], cates: ExplorerCategory[] = allCates, isPlus = IS_PLUS) {
  return filterExplorerDatasources(list, 'logging', cates, isPlus);
}
