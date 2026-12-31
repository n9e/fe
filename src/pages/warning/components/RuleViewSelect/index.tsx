import React, { useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Form, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';
import queryString from 'query-string';

import { CommonStateContext } from '@/App';
import { BusinessGroupSearchContext } from '@/components/BusinessGroup/search';
import { getCleanBusinessGroupIds, getSelectedBusinessGroupKey } from '@/components/BusinessGroup/utils';
import type useVisibleColumns from '@/components/TableColumnSelect/useVisibleColumns';
import ViewSelect, { ModalState } from '@/components/ViewSelect';
import type { TriggerType } from '@/pages/alertRules/List/utils';

export const RuleViewTarget = React.createContext<HTMLDivElement | null | undefined>(undefined);

export interface RuleViewGroup {
  gids?: string;
  setGids: (ids: string) => void;
  localeKey: string;
}

interface Filters {
  publicGroupIds?: number[];
  keyword?: string;
  datasourceIds?: number[];
  disabled?: 0 | 1;
  severities?: number[];
  triggerType?: TriggerType;
  firing?: boolean;
}

interface RuleView {
  businessGroupKey: string;
  businessGroupSearch?: string;
  visibleColumns?: string[];
  filters: Filters;
}

interface Props {
  page: '/alert-rules' | '/alert-mutes' | '/alert-subscribes' | '/dashboards';
  columns?: ReturnType<typeof useVisibleColumns>;
  /** 未传表示没有公开仪表盘权限，空数组表示已加载但没有可选业务组。 */
  publicGroups?: { id: number }[] | 'loading' | 'failed';
  group: RuleViewGroup;
  filters: Filters;
  onApply: (filters: Filters) => void;
}

export default function RuleViewSelect({ page, group, filters, onApply, publicGroups, columns }: Props) {
  const { t } = useTranslation('viewSelect');
  const history = useHistory();
  const { businessGroup, businessGroupOnChange, busiGroups, datasourceList, datasourceCateOptions, isPlus } = useContext(CommonStateContext);
  const [selected, setSelected] = useState<number>();
  const [legacyColumns, setLegacyColumns] = useState<string[]>();
  const [search, setSearch] = useState<{ searchText: string; publicCate?: number }>({ searchText: '' });
  const [modal, setModal] = useState<ModalState>({ visible: false });
  const groupSearch = useContext(BusinessGroupSearchContext);
  const businessGroupKey = group.gids === '-2' || group.gids === '-1' ? `group,${group.gids}` : getSelectedBusinessGroupKey(group.gids, businessGroup.key) || 'group,-2';
  // 与服务端 JSON 一致，未设置的字段不参与修改标记的比较。
  const current: RuleView = {
    businessGroupKey,
    ...(columns && { visibleColumns: columns.visibleColumns }),
    ...(groupSearch && { businessGroupSearch: groupSearch.value }),
    filters: Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined)),
  };

  const groupIds = useMemo(() => new Set(busiGroups.map((item) => String(item.id))), [busiGroups]);
  const sourceIds = useMemo(() => {
    const categories = new Set(datasourceCateOptions.filter((item) => item.alertRule && (isPlus || !item.alertPro)).map((item) => item.value));
    const allowed = datasourceList.filter((item) => categories.has(item.plugin_type));
    const ids = new Set(allowed.map((item) => item.id));
    // 告警规则的数据源下拉还支持 Host 虚拟选项。
    if (page === '/alert-rules') ids.add(-999);
    return ids;
  }, [page, datasourceList, datasourceCateOptions, isPlus]);

  const canApply = (view: RuleView) => {
    const key = view.businessGroupKey;
    const ids = typeof key === 'string' && getCleanBusinessGroupIds(key);
    const publicIds = view.filters?.publicGroupIds;
    const isPublic = key === 'group,-1';
    const validPublicIds = isPublic ? Array.isArray(publicIds) && publicIds.every((id) => Number.isInteger(id)) : publicIds === undefined;
    if (
      !view.filters ||
      typeof view.filters !== 'object' ||
      Array.isArray(view.filters) ||
      (view.filters.keyword !== undefined && typeof view.filters.keyword !== 'string') ||
      (view.businessGroupSearch !== undefined && typeof view.businessGroupSearch !== 'string') ||
      !validPublicIds
    ) {
      message.warning(t('invalid_view_filters'));
      return false;
    }
    if (isPublic && publicIds?.length) {
      if (publicGroups === 'loading') {
        message.info(t('public_groups_loading'));
        return false;
      }
      if (publicGroups === 'failed') {
        message.warning(t('public_groups_failed'));
        return false;
      }
    }
    const hasGroup = isPublic
      ? page === '/dashboards' && publicGroups !== undefined && publicIds?.every((id) => Array.isArray(publicGroups) && publicGroups.some((group) => group.id === id))
      : key === 'group,-2' || (ids && ids.split(',').every((id) => groupIds.has(id)));
    const sources = view.filters?.datasourceIds;
    const hasSources = sources == null || (Array.isArray(sources) && sources.every((id) => sourceIds.has(id)));
    if (!hasGroup || !hasSources) {
      message.warning(t('rule_view_unavailable'));
      return false;
    }
    return true;
  };

  const apply = (view: RuleView) => {
    const { pathname, search, hash } = history.location;
    const params = queryString.parse(search);
    delete params[page === '/dashboards' ? '__page' : 'page'];
    if (view.businessGroupKey && columns) {
      const saved = columns.resolveViewColumns(view.visibleColumns);
      columns.setViewColumns(saved);
      // 旧视图不覆盖本地列，用选择时的本地值判断后续手动修改。
      setLegacyColumns(saved === undefined ? columns.localColumns : undefined);
    }
    groupSearch?.onChange(view.businessGroupSearch ?? '');
    // 清空选择时 ViewSelect 传入空对象，只清筛选，不切换业务组。
    if (view.businessGroupKey) {
      const key = view.businessGroupKey;
      const ids = getCleanBusinessGroupIds(key)!;
      businessGroupOnChange(key);
      group.setGids(ids);
      localStorage.setItem(group.localeKey, ids);
      delete params['preset-filter'];
      params.ids = ids;
      params.isLeaf = String(!key.startsWith('group,'));
    }
    history.replace({ pathname, search: queryString.stringify(params), hash });
    onApply(view.filters ?? (page === '/dashboards' && group.gids === '-1' ? { publicGroupIds: [] } : {}));
  };

  // 筛选状态由列表维护，视图入口挂在不会随业务组折叠而卸载的工具栏。
  const target = useContext(RuleViewTarget);
  const control = (
    <div className={target ? 'w-full' : 'w-[140px]'}>
      <Form component={false}>
        <ViewSelect<RuleView>
          page={page}
          value={selected}
          onChange={(id) => {
            setSelected(id);
            // 删除选中视图或失去访问权限也会清除选择，但不会调用 onSelect。
            if (id === undefined) {
              columns?.setViewColumns(undefined);
              setLegacyColumns(undefined);
            }
          }}
          filters={search}
          setFilters={setSearch}
          modalState={modal}
          setModalState={setModal}
          validateSelection
          getFilterValues={() => current}
          oldFilterValues={current}
          normalizeForComparison={({ businessGroupKey, businessGroupSearch = '', filters, visibleColumns }) => ({
            businessGroupKey,
            ...(groupSearch && { businessGroupSearch }),
            filters,
            ...(columns && { visibleColumns: columns.resolveViewColumns(visibleColumns) ?? legacyColumns ?? columns.localColumns }),
          })}
          beforeSelect={canApply}
          onSelect={apply}
          renderOptionExtra={() => null}
        />
      </Form>
    </div>
  );
  if (target === undefined) return control;
  return target && createPortal(control, target);
}
