import { DatasourceCateEnum, IS_PLUS } from '@/utils/constant';
import { LOGS_OPTIONS_CACHE_KEY as esOptions } from '@/plugins/elasticsearch/constants';
import { NG_QUERY_LOGS_OPTIONS_CACHE_KEY as dorisOptions } from '@/plugins/doris/constants';
import { NG_QUERY_LOGS_OPTIONS_CACHE_KEY as ckOptions } from '@/plugins/clickHouse/constants';
import { LOGS_OPTIONS_CACHE_KEY as lokiOptions } from '@/plugins/loki/ExplorerNG/constants';
import { LOGS_OPTIONS_CACHE_KEY as vlogsOptions } from '@/plugins/victorialogs/ExplorerNG/constants';
import { getOptionsFromLocalstorage, setOptionsToLocalstorage } from '@/plugins/elasticsearch/ExplorerNG/utils/optionsLocalstorage';
import { setOrganizeFieldsToLocalstorage as setESFields } from '@/plugins/elasticsearch/ExplorerNG/utils/organizeFieldsLocalstorage';
import { setOrganizeFieldsToLocalstorage as setDorisFields } from '@/plugins/doris/ExplorerNG/utils/organizeFieldsLocalstorage';
import { setOrganizeFieldsToLocalstorage as setCKFields } from '@/plugins/clickHouse/ExplorerNG/utils/organizeFieldsLocalstorage';

import type { OptionsType } from '../components/LogsViewer/types';
import getPlusDisplayCache from 'plus:/parcels/LogExplorer/displayCache';

interface QueryValues {
  datasourceCate: string;
  datasourceValue: number;
  query: Record<string, unknown>;
}

export interface DisplayCache {
  optionsKey?: string;
  supportsClustering?: boolean;
  // 未指定时由插件的 setFields 自行从查询条件中取缓存键。
  fieldScope?: 'index' | 'table' | 'options';
  setFields?: (resource: { datasourceValue: number } & Record<string, unknown>, fields: string[]) => void;
}

const esCache: DisplayCache = { optionsKey: esOptions, fieldScope: 'index', setFields: setESFields, supportsClustering: IS_PLUS };
const caches: Record<string, DisplayCache> = {
  [DatasourceCateEnum.elasticsearch]: esCache,
  [DatasourceCateEnum.opensearch]: esCache,
  [DatasourceCateEnum.doris]: { optionsKey: dorisOptions, fieldScope: 'table', setFields: setDorisFields, supportsClustering: true },
  [DatasourceCateEnum.ck]: { optionsKey: ckOptions, fieldScope: 'table', setFields: setCKFields },
  [DatasourceCateEnum.loki]: { optionsKey: lokiOptions, fieldScope: 'options' },
  [DatasourceCateEnum.victorialogs]: { optionsKey: vlogsOptions, fieldScope: 'options' },
};

export interface LogDisplay {
  logMode?: OptionsType['logMode'];
  organizeFields: string[];
}

// 在结果面板读取缓存之前恢复。只改链接涉及的值，沿用各插件的缓存键及清空选列逻辑。
export function restoreShareDisplay(values: QueryValues, display?: LogDisplay, refreshFlag?: string) {
  const { datasourceCate: cate, datasourceValue, query } = values;
  if (!display || !query) return;

  const { organizeFields } = display;
  // Loki 和 VictoriaLogs 的指标结果不支持选列。
  if (query.mode === 'metric' && (cate === DatasourceCateEnum.loki || cate === DatasourceCateEnum.victorialogs)) return;

  // 观测云按 DQL 判断实际模式，切回日志后表单仍可能保留 metric。
  // SQL 和指标表格没有选列缓存，只对链接触发的这次表格查询生效。
  if (query.syntax === 'sql' || (query.mode === 'metric' && cate !== DatasourceCateEnum.guance)) {
    if (!refreshFlag || query.sqlVizType === 'timeseries' || query.submode === 'timeSeries') return;
    const pattern = query.mode === 'index-patterns' && !query.index ? { indexPattern: query.index_pattern, sql: query.sql } : undefined;
    return { initialTableFields: { refreshFlag, fields: organizeFields, ...pattern } };
  }

  const cache = caches[cate] ?? getPlusDisplayCache(cate);
  if (!cache) return;
  const { optionsKey, fieldScope, setFields, supportsClustering } = cache;
  try {
    if (optionsKey && (display.logMode || fieldScope === 'options')) {
      const options = getOptionsFromLocalstorage(optionsKey);
      if (display.logMode) options.logMode = display.logMode === 'clustering' && !supportsClustering ? 'origin' : display.logMode;
      if (fieldScope === 'options') options.organizeFields = organizeFields;
      setOptionsToLocalstorage(optionsKey, options);
    }

    // 索引模式下先恢复格式，等 index_pattern 解析出真实索引名后再写选列。
    if (fieldScope === 'index' && (typeof query.index !== 'string' || !query.index)) {
      if (query.mode !== 'index-patterns' || !query.index_pattern) return;
      return { initialIndexFields: { indexPattern: query.index_pattern, fields: organizeFields } };
    }
    if (fieldScope === 'table' && (typeof query.database !== 'string' || !query.database || typeof query.table !== 'string' || !query.table)) return;
    setFields?.({ ...query, datasourceValue }, organizeFields);
  } catch (error) {
    // 缓存不可用时仍允许打开分享查询。
    console.warn(error);
  }
}
