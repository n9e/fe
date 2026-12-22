import React, { useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Form, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';
import queryString from 'query-string';

import { CommonStateContext } from '@/App';
import { getCleanBusinessGroupIds, getSelectedBusinessGroupKey } from '@/components/BusinessGroup/utils';
import ViewSelect, { ModalState } from '@/components/ViewSelect';
import type { TriggerType } from '@/pages/alertRules/List/utils';

export const RuleViewTarget = React.createContext<HTMLDivElement | null | undefined>(undefined);

export interface RuleViewGroup {
  gids?: string;
  setGids: (ids: string) => void;
  localeKey: string;
}

interface Filters {
  keyword?: string;
  datasourceIds?: number[];
  disabled?: 0 | 1;
  severities?: number[];
  triggerType?: TriggerType;
}

interface RuleView {
  businessGroupKey: string;
  filters: Filters;
}

interface Props {
  page: '/alert-rules' | '/alert-mutes' | '/alert-subscribes';
  group: RuleViewGroup;
  filters: Filters;
  onApply: (filters: Filters) => void;
}

export default function RuleViewSelect({ page, group, filters, onApply }: Props) {
  const { t } = useTranslation('viewSelect');
  const history = useHistory();
  const { businessGroup, businessGroupOnChange, busiGroups, datasourceList, datasourceCateOptions, isPlus } = useContext(CommonStateContext);
  const [selected, setSelected] = useState<number>();
  const [search, setSearch] = useState<{ searchText: string; publicCate?: number }>({ searchText: '' });
  const [modal, setModal] = useState<ModalState>({ visible: false });
  const businessGroupKey = group.gids === '-2' ? 'group,-2' : getSelectedBusinessGroupKey(group.gids, businessGroup.key) || 'group,-2';
  // 与服务端 JSON 一致，未设置的字段不参与修改标记的比较。
  const current: RuleView = { businessGroupKey, filters: Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined)) };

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
    const hasGroup = key === 'group,-2' || (ids && ids.split(',').every((id) => groupIds.has(id)));
    const sources = view.filters?.datasourceIds;
    const hasSources = sources == null || (Array.isArray(sources) && sources.every((id) => sourceIds.has(id)));
    if (!view.filters || !hasGroup || !hasSources) {
      message.warning(t('rule_view_unavailable'));
      return false;
    }
    return true;
  };

  const apply = (view: RuleView) => {
    const { pathname, search, hash } = history.location;
    const params = queryString.parse(search);
    delete params.page;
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
    onApply(view.filters ?? {});
  };

  // 筛选状态由列表维护，视图入口挂在不会随业务组折叠而卸载的工具栏。
  const target = useContext(RuleViewTarget);
  const control = (
    <div className={target ? 'w-full' : 'w-[140px]'}>
      <Form component={false}>
        <ViewSelect<RuleView>
          page={page}
          value={selected}
          onChange={setSelected}
          filters={search}
          setFilters={setSearch}
          modalState={modal}
          setModalState={setModal}
          validateSelection
          getFilterValues={() => current}
          oldFilterValues={current}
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
