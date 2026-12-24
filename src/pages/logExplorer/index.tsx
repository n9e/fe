import React, { useState, useContext, useEffect, useCallback, useRef } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import queryString from 'query-string';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';

import { CommonStateContext, type ICommonState } from '@/App';
import { useExplorerDatasources } from '@/components/ExplorerDatasourceGuide';
import { IS_ENT } from '@/utils/constant';
import { getDefaultDatasourceValue } from '@/utils';
import PageLayout from '@/components/pageLayout';

import { DEFAULT_DATASOURCE_CATE, NAME_SPACE } from './constants';
import { getLocalItems, setLocalItems } from './utils/getLocalItems';
import { getLocalActiveKey, setLocalActiveKey } from './utils/getLocalActiveKey';
import getFormValuesBySearchParams, { parseDatasourceId } from './utils/getFormValuesBySearchParams';
import getDefaultDatasourceCate from './utils/getDefaultDatasourceCate';
import Header from './Header';
import { GuidanceProvider } from './components/Guidance';
import Explorer from './Explorer';
import type { LogExplorerTabItem } from './types';
import type { LogDisplay } from './utils/restoreShareDisplay';

type TabItem = LogExplorerTabItem & {
  sharedDisplay?: LogDisplay;
};

/** P2 方案A：LRU 保活容量（最近 N 个页签保活挂载，其余卸载） */
const LRU_CAPACITY = 5;

/**
 * 单个页签的 Explorer 容器。
 * P2-1: defaultFormValuesControl 的回调用 useCallback 按 tabKey 稳定引用，
 * 避免每次父组件重渲都重建闭包；持久化走父级共享的防抖写入器（读最新 items），
 * 且仅在 formValues 真正变化时触发。
 */
function TabExplorer({
  item,
  itemIndex,
  active,
  setItems,
  persistItems,
}: {
  item: TabItem;
  itemIndex: number;
  active: boolean;
  setItems: React.Dispatch<React.SetStateAction<TabItem[]>>;
  /** 触发一次防抖持久化（写入的是最新 items） */
  persistItems: () => void;
}) {
  const setIsInited = useCallback(() => {
    setItems((prev) =>
      _.map(prev, (i) =>
        i.key === item.key
          ? {
              ...i,
              isInited: true,
              // 首次恢复（新增页签首次激活）后清除 isNewTab：
              // 新增页签首次激活仍跳过自动查询（恢复 effect 此时读到 isNewTab=true），
              // 之后被 LRU 换出再切回时 isNewTab=false → 正常自动查询，避免“切换标签不自动查询”。
              isNewTab: false,
              sharedDisplay: undefined,
            }
          : i,
      ),
    );
  }, [setItems, item.key]);

  const setDefaultFormValues = useCallback(
    (newValues: any) => {
      setItems((prev) => {
        const newItems = _.map(prev, (i) => (i.key === item.key ? { ...i, isInited: true, formValues: newValues } : i));
        // 仅在 formValues 真正变化时写 localStorage，避免每次 setItems 都全量序列化
        const prevItem = _.find(prev, { key: item.key });
        if (!_.isEqual(prevItem?.formValues, newValues)) {
          persistItems();
        }
        return newItems;
      });
    },
    [setItems, item.key, persistItems],
  );

  const setSelectedViewId = useCallback(
    (selectedViewId: number | undefined) => {
      setItems((prev) => {
        if (_.find(prev, { key: item.key })?.selectedViewId === selectedViewId) return prev;
        persistItems();
        return prev.map((i) => (i.key === item.key ? { ...i, selectedViewId } : i));
      });
    },
    [setItems, item.key, persistItems],
  );

  // P2 方案A：页签切走时由 Explorer 调用，快照当前表单值（含未执行的修改）
  const handleSnapshot = useCallback(
    (formValues: any) => {
      setItems((prev) => {
        const prevItem = _.find(prev, { key: item.key });
        if (_.isEqual(prevItem?.formValues, formValues)) {
          return prev;
        }
        const newItems = _.map(prev, (i) => (i.key === item.key ? { ...i, formValues } : i));
        persistItems();
        return newItems;
      });
    },
    [setItems, item.key, persistItems],
  );

  return (
    <Explorer
      active={active}
      tabKey={item.key}
      tabIndex={itemIndex}
      sharedDisplay={item.sharedDisplay}
      defaultFormValuesControl={{
        selectedViewId: item.selectedViewId,
        setSelectedViewId,
        isInited: item?.isInited,
        setIsInited,
        defaultFormValues: item?.formValues,
        setDefaultFormValues,
        onSnapshot: handleSnapshot,
        isNewTab: item?.isNewTab,
      }}
    />
  );
}

/** Manage query tabs, saved-view selection and per-account help coordination. */
export function EmbeddedLogExplorer({ initialParams }: { initialParams: Record<string, string> }) {
  const { datasources, guide } = useExplorerDatasources('logging');
  if (guide) return <>{guide}</>;
  return <LogExplorerTabs datasourceList={datasources} initialParams={initialParams} />;
}

function LogExplorerTabs({ datasourceList, initialParams }: { datasourceList: ICommonState['datasourceList']; initialParams?: Record<string, string> }) {
  const { groupedDatasourceList, profile } = useContext(CommonStateContext);
  const location = useLocation();
  const history = useHistory();
  const params = initialParams ?? queryString.parse(location.search);

  useEffect(() => {
    // mouted 后清空掉所有参数，这里是多 tabs 的设计，url search 只在外部链接进入时生效一次
    if (!initialParams) history.replace({ pathname: location.pathname });
  }, []);

  const paramDatasourceCate = typeof params.data_source_name === 'string' ? params.data_source_name : undefined;
  const useParamDatasource = paramDatasourceCate && datasourceList.some((source) => source.plugin_type === paramDatasourceCate);
  const defaultDatasourceCate = useParamDatasource ? paramDatasourceCate : getDefaultDatasourceCate(datasourceList, DEFAULT_DATASOURCE_CATE) ?? datasourceList[0].plugin_type;
  const paramDatasourceValue = useParamDatasource ? parseDatasourceId(params.data_source_id) : undefined;
  const defaultDatasourceValue = paramDatasourceValue ?? getDefaultDatasourceValue(defaultDatasourceCate, groupedDatasourceList);

  // Embedded queries belong to the host. Never read or overwrite standalone drafts.
  const [items, setItems] = useState<TabItem[]>(() =>
    initialParams
      ? [{ key: 'initial', name: 'Query 1', isInited: false, formValues: getFormValuesBySearchParams(initialParams) }]
      : getLocalItems(params, { datasourceCate: defaultDatasourceCate, datasourceValue: defaultDatasourceValue }),
  );
  const [activeKey, setActiveKey] = useState<string>(() => (initialParams ? items[0].key : getLocalActiveKey(params, items)));

  useEffect(() => {
    // 包括不带展示参数的旧链接，刷新仍应打开目标查询，不重放旧快照里的选列。
    if (!initialParams && getFormValuesBySearchParams(params)) {
      setLocalItems(items);
      setLocalActiveKey(activeKey);
    }
  }, []);

  // P2-1: 共享的防抖持久化器，写入时读取最新的 itemsRef，
  // 避免防抖快照与 Header 关闭/重命名页签时的同步直写相互覆盖。
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const persistItemsRef = useRef<ReturnType<typeof _.debounce> | null>(null);
  if (!persistItemsRef.current) {
    persistItemsRef.current = _.debounce(() => {
      if (!initialParams) setLocalItems(itemsRef.current);
    }, 300);
  }
  const persistItems = useCallback(() => {
    persistItemsRef.current?.();
  }, []);
  useEffect(() => {
    const flush = () => persistItemsRef.current?.flush();
    // A browser refresh does not run React's unmount cleanup.
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  // ---- P2 方案A：LRU 保活（容量 LRU_CAPACITY），超出容量的页签卸载，切回时基于 formValues 恢复并自动重查 ----
  const [recentKeys, setRecentKeys] = useState<string[]>(() => _.map(items, 'key'));
  const prevActiveKeyRef = useRef(activeKey);

  // items 增删时同步 recentKeys（新增补到队尾，关闭的移除）
  useEffect(() => {
    setRecentKeys((prev) => {
      const itemKeys = _.map(items, 'key');
      const next = _.filter(prev, (k) => _.includes(itemKeys, k));
      _.forEach(itemKeys, (k) => {
        if (!_.includes(next, k)) next.push(k);
      });
      return _.isEqual(next, prev) ? prev : next;
    });
  }, [items]);

  // activeKey 变化：把激活页签提到最近使用的最前
  useEffect(() => {
    if (prevActiveKeyRef.current === activeKey) return;
    prevActiveKeyRef.current = activeKey;
    setRecentKeys((prev) => [activeKey, ..._.without(prev, activeKey)]);
  }, [activeKey]);

  // LRU 淘汰：超出容量的页签标记 isInited=false，切回时走恢复链路自动重查（刷新/切回均自动查询）
  useEffect(() => {
    if (recentKeys.length <= LRU_CAPACITY) return;
    const evicted = recentKeys.slice(LRU_CAPACITY);
    setItems((prev) => {
      const needUpdate = _.some(prev, (i) => _.includes(evicted, i.key) && i.isInited !== false);
      if (!needUpdate) return prev;
      return _.map(prev, (i) => (_.includes(evicted, i.key) ? { ...i, isInited: false } : i));
    });
  }, [recentKeys]);

  // 只挂载最近 LRU_CAPACITY 个页签（激活页签始终保活）
  const mountedKeys = new Set(recentKeys.slice(0, LRU_CAPACITY));
  mountedKeys.add(activeKey);

  const header = (
    <Header
      initialParams={initialParams}
      items={items}
      setItems={setItems}
      activeKey={activeKey}
      setActiveKey={setActiveKey}
      defaultDatasourceCate={defaultDatasourceCate}
      defaultDatasourceValue={defaultDatasourceValue}
    />
  );
  const content = (
    <GuidanceProvider userKey={String(profile?.id ?? 'anonymous')}>
      <div className='n9e n9e-log-explorer-page'>
        {_.map(items, (item, itemIndex) => {
          // P2 方案A：不在 LRU 保活范围内的页签直接卸载（切回时基于 formValues 恢复重查）
          if (!mountedKeys.has(item.key)) {
            return null;
          }
          return (
            <div
              key={item.key}
              className={initialParams ? 'log-explorer-embedded-panel h-full w-full best-looking-scroll' : 'h-full w-full'}
              style={{ display: item.key === activeKey ? 'block' : 'none' }}
            >
              <TabExplorer item={item} itemIndex={itemIndex} active={item.key === activeKey} setItems={setItems} persistItems={persistItems} />
            </div>
          );
        })}
      </div>
    </GuidanceProvider>
  );
  if (initialParams)
    return (
      <>
        {header}
        {content}
      </>
    );
  return (
    <PageLayout title={header} doc={IS_ENT ? '/docs/content/flashcat/log/discover/what-is-log-discover/' : undefined}>
      {content}
    </PageLayout>
  );
}

export default function LogExplorerPage() {
  const { t } = useTranslation(NAME_SPACE);
  const { datasources, guide } = useExplorerDatasources('logging');
  if (guide) {
    return (
      <PageLayout
        title={t('title')}
        doc={IS_ENT ? '/docs/content/flashcat/log/discover/what-is-log-discover/' : 'https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/quickstart/ad-hoc/'}
      >
        {guide}
      </PageLayout>
    );
  }
  return <LogExplorerTabs datasourceList={datasources} />;
}
