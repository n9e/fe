import React, { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';
import _ from 'lodash';
import { Button, Space } from 'antd';
import { useMemoizedFn, useRequest } from 'ahooks';

import { ListImportButton } from '@/components/ListActionButtons';
import RuleAddButton from '@/pages/warning/components/RuleAddButton';
import type { RuleViewGroup } from '@/pages/warning/components/RuleViewSelect';
import useRowMutation from '@/components/EnhancedTable/useRowMutation';
import { CommonStateContext } from '@/App';
import { getBusiGroupsAlertRules } from '@/services/warning';
import EmptyGuide from '@/components/EmptyGuide';
import GuideLandingBanner from '@/pages/datasource/components/GuideLandingBanner';

import { AlertRuleType } from '../types';
import MoreOperations from './MoreOperations';
import Import from './Import';
import ListNG from './ListNG';

interface ListProps {
  gids?: string;
  groupSwitchCount?: number;
  viewGroup?: RuleViewGroup;
  initialDatasourceId?: number;
  embedded?: boolean;
}

function HeaderExtra(
  props: ListProps & {
    selectRowKeys?: React.Key[];
    runMutation?: ReturnType<typeof useRowMutation>['run'];
    pendingIds?: ReadonlySet<React.Key>;
    selectedRows?: AlertRuleType<any>[];
    getList?: () => void;
    onStatusChange?: (ids: React.Key[], disabled: 0 | 1) => void;
    clearSelection?: () => void;
  },
) {
  const { businessGroup, groupedDatasourceList, reloadGroupedDatasourceList, datasourceCateOptions } = useContext(CommonStateContext);
  const { gids, selectRowKeys = [], selectedRows = [], getList, clearSelection } = props;

  const hasPendingSelection = selectRowKeys.some((id) => props.pendingIds?.has(id));
  const bgid = businessGroup.id;
  const isLeaf = !!(businessGroup.isLeaf && bgid && gids !== '-2');
  return (
    <Space size={8}>
      <Button.Group>
        {businessGroup.isLeaf && gids !== '-2' && <RuleAddButton state={props.embedded ? { fromEmbeddedRules: true } : undefined} path={`/alert-rules/add/${businessGroup.id}`} />}
        {getList && (
          <MoreOperations
            runMutation={props.runMutation!}
            hasPendingSelection={hasPendingSelection}
            bgid={bgid}
            isLeaf={isLeaf}
            selectRowKeys={selectRowKeys}
            selectedRows={selectedRows}
            getAlertRules={getList}
            onStatusChange={props.onStatusChange}
            clearSelection={clearSelection}
          />
        )}
      </Button.Group>
      {isLeaf && bgid != null && getList && (
        <ListImportButton
          disabled={hasPendingSelection}
          onClick={() => Import({ busiId: bgid, refreshList: getList, groupedDatasourceList, reloadGroupedDatasourceList, datasourceCateOptions })}
        />
      )}
    </Space>
  );
}

export default function List(props: ListProps) {
  const { t } = useTranslation('alertRules');
  const { businessGroup, groupedDatasourceList, reloadGroupedDatasourceList, datasourceCateOptions } = useContext(CommonStateContext);
  const history = useHistory();
  const { gids, groupSwitchCount } = props;
  const [refreshFlag, setRefreshFlag] = useState<string>(_.uniqueId('refresh_'));
  const {
    data = [],
    loading,
    run: fetchData,
    cancel,
    mutate,
  } = useRequest(
    async () => {
      const ids = gids === '-2' ? undefined : gids;
      const res = await getBusiGroupsAlertRules(ids);
      return res.dat || [];
    },
    { manual: true },
  );
  const updateStatus = useMemoizedFn((ids: React.Key[], disabled: 0 | 1) => {
    cancel();
    mutate((rows) => rows?.map((row) => (ids.includes(row.id) ? { ...row, disabled } : row)));
    // A pending refresh or group change still needs its latest server result.
    if (loading) fetchData();
  });

  useEffect(() => {
    fetchData();
  }, [gids, refreshFlag]);

  // 仅在选中具体叶子业务组（有 id 且非「未归组」-2）时，才允许在组内新增 / 导入告警规则
  const canManageInGroup = !!(businessGroup.isLeaf && businessGroup.id && gids !== '-2');

  return (
    <div
      className={props.embedded ? 'alert-rules-list-container fc-border rounded-lg p-4' : 'alert-rules-list-container min-w-0 best-looking-scroll'}
      style={{ height: '100%', overflowY: 'auto' }}
    >
      {/* 从数据源引导「去创建告警规则」跳过来时接住上下文，无该标记时不渲染 */}
      <GuideLandingBanner target='alert' />
      <ListNG
        embedded={props.embedded}
        initialDatasourceId={props.initialDatasourceId}
        hideBusinessGroupColumn={businessGroup.isLeaf && gids !== '-2'}
        showRowSelection
        gids={gids}
        groupSwitchCount={groupSwitchCount}
        viewGroup={props.viewGroup}
        headerExtra={<HeaderExtra gids={gids} embedded={props.embedded} />}
        data={data}
        loading={loading}
        setRefreshFlag={setRefreshFlag}
        onStatusChange={updateStatus}
        emptyGuide={
          <EmptyGuide
            title={t('empty_guide.title')}
            description={t('empty_guide.desc')}
            actions={
              <>
                {canManageInGroup && (
                  <Button type='primary' onClick={() => history.push(`/alert-rules/add/${businessGroup.id}`, props.embedded ? { fromEmbeddedRules: true } : undefined)}>
                    {t('common:btn.add')}
                  </Button>
                )}
                {canManageInGroup ? (
                  <a
                    onClick={() =>
                      Import({
                        busiId: businessGroup.id!, // canManageInGroup 已保证非空
                        refreshList: fetchData,
                        groupedDatasourceList,
                        reloadGroupedDatasourceList,
                        datasourceCateOptions,
                      })
                    }
                  >
                    {t('empty_guide.from_template')}
                  </a>
                ) : (
                  <a onClick={() => history.push('/components')}>{t('empty_guide.from_template')}</a>
                )}
              </>
            }
          />
        }
      />
    </div>
  );
}
