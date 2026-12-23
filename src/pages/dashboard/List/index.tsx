/*
 * Copyright 2022 Nightingale Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */
/**
 * 仪表盘列表页面
 */
import React, { useState, useEffect, useContext } from 'react';
import { Link, useHistory } from 'react-router-dom';
import { Button, Modal, Space, message, Tooltip } from 'antd';
import { FundViewOutlined, EditOutlined, ShareAltOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { useRequest, useUpdateEffect } from 'ahooks';
import { getPageFromSearch, setPageInSearch, removePageFromSearch } from '@/utils/urlPage';
import { useLocation } from 'react-router-dom';
import queryString from 'query-string';

import { Dashboard as DashboardType } from '@/store/dashboardInterface';
import { getBusiGroupsDashboards, getBusiGroupsPublicDashboards, cloneDashboard, removeDashboards, getDashboard, updateDashboardPublic } from '@/services/dashboardV2';
import PageLayout from '@/components/pageLayout';
import { CommonStateContext } from '@/App';
import { IS_PLUS } from '@/utils/constant';
import { openAuditHistory } from '@/utils/auditLink';
import RuleListLayout from '@/pages/warning/components/RuleViewSelect/RuleListLayout';
import RuleViewSelect from '@/pages/warning/components/RuleViewSelect';
import { getDefaultGidsInDashboard } from '@/components/BusinessGroup/BusinessGroupSideBarWithAll';
import { getDashboardCompatibleGids } from '@/components/BusinessGroup/presetFilters';
import EnhancedTable from '@/components/EnhancedTable';
import type { RowAction } from '@/components/EnhancedTable/types';
import { dateColumn, updateByColumn } from '@/components/EnhancedTable/columns';
import Tags from '@/components/TableTags/Tags';
import EllipsisText from '@/components/EllipsisText';
import usePagination from '@/components/usePagination';
import useVisibleColumns from '@/components/TableColumnSelect/useVisibleColumns';
import { buildColumnOptions } from '@/components/TableColumnSelect';
import { getBusiGroups } from '@/components/BusinessGroup';
import EmptyGuide from '@/components/EmptyGuide';

import { defaultColumnsConfigs, LOCAL_STORAGE_KEY } from './constants';
import Header from './Header';
import GuideLandingBanner from '@/pages/datasource/components/GuideLandingBanner';

import FormModal from './FormModal';
import Export from './Export';
import Import, { ModalType } from './Import';
import { exportDataStringify } from './utils';
import PublicForm from './PublicForm';
import SaveToBuiltinModal from './SaveToBuiltinModal';

import './style.less';

const N9E_GIDS_LOCALKEY = 'N9E_BOARD_NODE_ID';
const SEARCH_SESSION_STORAGE_KEY = 'n9e_dashboard_search';
const PUBLIC_SELECT_GIDS_LOCALKEY = 'N9E_PUBLIC_SELECT_GIDS';
const PAGE_SEARCH_KEY = '__page';
const getDefaultPublicSelectGids = (localKey: string) => {
  const valueStr = localStorage.getItem(localKey);
  const value = valueStr ? _.map(_.split(valueStr, ','), _.toNumber) : [];
  return value;
};

export default function index() {
  const { t } = useTranslation('dashboard');
  const { businessGroup, perms } = useContext(CommonStateContext);
  const canViewAudits = IS_PLUS && (perms?.includes('/system/audits') ?? false);
  const canSaveToBuiltin = perms?.includes('/components/add') ?? false;
  const history = useHistory();
  const location = useLocation();
  const queryParams = queryString.parse(location.search);
  const [gids, setGids] = useState<string | undefined>(() => getDashboardCompatibleGids(getDefaultGidsInDashboard(queryParams, N9E_GIDS_LOCALKEY, businessGroup)));
  const [result, setResult] = useState<{ gids?: string; refreshKey: string; rows: DashboardType[]; failed: boolean }>();
  const [selectRowKeys, setSelectRowKeys] = useState<number[]>([]);
  const [refreshKey, setRefreshKey] = useState(_.uniqueId('refreshKey_'));
  const [searchVal, setsearchVal] = useState<string>(sessionStorage.getItem(SEARCH_SESSION_STORAGE_KEY) || '');
  const [current, setCurrent] = useState<number>(() => getPageFromSearch(location.search, PAGE_SEARCH_KEY));
  const [selectedBusinessGroup, setSelectedBusinessGroup] = useState<number[] | undefined>(getDefaultPublicSelectGids(PUBLIC_SELECT_GIDS_LOCALKEY)); // 目前只有公开仪表盘会用到
  const {
    data: busiGroups = [],
    loading: groupsLoading,
    error: groupsError,
    refresh: refreshGroups,
  } = useRequest<Array<{ id: number; name: string }>, []>(() => getBusiGroups({ all: true }));
  const publicGroups = groupsLoading ? 'loading' : groupsError ? 'failed' : busiGroups;
  const pagination = usePagination({ PAGESIZE_KEY: 'dashboard-pagesize' });
  const columnsState = useVisibleColumns(defaultColumnsConfigs, LOCAL_STORAGE_KEY);
  const { visibleColumns, setVisibleColumns } = columnsState;
  const columnOptions = buildColumnOptions(defaultColumnsConfigs, t);
  const [importData, setImportData] = useState<{ visible: boolean; busiId?: number; type?: ModalType }>({ visible: false });
  const [builtinDashboard, setBuiltinDashboard] = useState<DashboardType>();

  useEffect(() => {
    if (!canSaveToBuiltin) setBuiltinDashboard(undefined);
  }, [canSaveToBuiltin]);

  const changeSearch = (value: string) => {
    setsearchVal(value);
    sessionStorage.setItem(SEARCH_SESSION_STORAGE_KEY, value);
    setCurrent(1);
  };
  const changePublicGroups = (ids: number[] = []) => {
    setSelectedBusinessGroup(ids);
    localStorage.setItem(PUBLIC_SELECT_GIDS_LOCALKEY, ids.join(','));
  };
  const handleSelectGids = (ids?: string) => {
    if (ids !== gids) changeSearch('');
    setGids(ids);
    setCurrent(1);
    setSelectRowKeys([]);
    history.replace({ pathname: history.location.pathname, search: removePageFromSearch(history.location.search, PAGE_SEARCH_KEY) });
  };

  useUpdateEffect(() => {
    // 视图和侧边栏已同步更新本地 gids，仅在外部切组时清空搜索。
    const next = getDashboardCompatibleGids(businessGroup.ids);
    if (next !== gids) handleSelectGids(next);
  }, [businessGroup.ids]);

  useEffect(() => {
    let active = true;
    setResult((previous) => (previous?.gids === gids ? previous : undefined));
    const request = gids === '-1' ? getBusiGroupsPublicDashboards() : getBusiGroupsDashboards(gids === '-2' ? undefined : gids);
    request.then(
      (rows) => {
        if (active) setResult({ gids, refreshKey, rows: rows ?? [], failed: false });
      },
      () => {
        if (!active) return;
        setSelectRowKeys([]);
        setResult({ gids, refreshKey, rows: [], failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [gids, refreshKey]);

  // 切组当次渲染就隔离上一组的行，避免用新业务组的操作处理旧数据。
  const currentResult = result?.gids === gids ? result : undefined;
  const loading = currentResult?.refreshKey !== refreshKey;
  const data = _.filter(currentResult?.rows ?? [], (item) => {
    let flag = true;
    // 公开仪表盘需要对单独的业务组选择器选择的值过滤
    if (gids === '-1' && !_.isEmpty(selectedBusinessGroup)) {
      flag = _.includes(selectedBusinessGroup, item.group_id);
    }
    if (searchVal && flag) {
      flag =
        _.includes(item.name.toLowerCase(), searchVal.toLowerCase()) ||
        _.includes(_.join(_.sortBy(_.split(item.tags.toLowerCase(), ' ')), ' '), _.join(_.sortBy(_.split(searchVal.toLowerCase(), ' ')), ' '));
    }
    return flag;
  });

  // 仅在选中具体叶子业务组（有 id，且非「全部」-1 /「未归组」-2）时，才允许在组内新建 / 导入大盘
  const canManageInGroup = !!(businessGroup.isLeaf && businessGroup.id && gids && gids !== '-1' && gids !== '-2');

  return (
    <PageLayout title={t('title')} icon={<FundViewOutlined />} doc='https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/quickstart/dashboard/'>
      <RuleListLayout
        className='flex'
        gids={gids}
        setGids={handleSelectGids}
        localeKey={N9E_GIDS_LOCALKEY}
        showPublicOption={_.includes(perms, '/public-dashboards')}
        publicOptionLabel={t('default_filter.public')}
        allOptionLabel={t('default_filter.all')}
        allOptionTooltip={t('default_filter.all_tip')}
      >
        <div className='min-w-0 best-looking-scroll dashboards-v2'>
          <RuleViewSelect
            columns={columnsState}
            page='/dashboards'
            group={{ gids, setGids, localeKey: N9E_GIDS_LOCALKEY }}
            publicGroups={perms?.includes('/public-dashboards') ? publicGroups : undefined}
            filters={{ keyword: searchVal, publicGroupIds: gids === '-1' ? selectedBusinessGroup ?? [] : undefined }}
            onApply={({ keyword, publicGroupIds }) => {
              changeSearch(keyword ?? '');
              setSelectRowKeys([]);
              if (publicGroupIds) changePublicGroups(publicGroupIds);
            }}
          />
          {/* 从数据源引导「去创建仪表盘」跳过来时接住上下文，无该标记时不渲染 */}
          <GuideLandingBanner target='dashboard' />
          <Header
            canManageInGroup={canManageInGroup}
            gids={gids}
            selectRowKeys={selectRowKeys}
            setSelectRowKeys={setSelectRowKeys}
            refreshList={() => {
              if (groupsError && !groupsLoading) refreshGroups();
              setRefreshKey(_.uniqueId('refreshKey_'));
            }}
            searchVal={searchVal}
            onSearchChange={(val) => {
              changeSearch(val);
              history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1, PAGE_SEARCH_KEY) });
            }}
            visibleColumns={visibleColumns}
            setVisibleColumns={setVisibleColumns}
            columnOptions={columnOptions}
            selectedBusinessGroup={selectedBusinessGroup}
            setSelectedBusinessGroup={changePublicGroups}
          />
          <EnhancedTable
            className='mt-2'
            loading={loading}
            dataSource={data}
            columns={(() => {
              const cols = _.concat([
                {
                  title: t('name'),
                  dataIndex: 'name',
                  className: 'name-column',
                  render: (text: string, record: DashboardType) => {
                    const hideBusinessGroupColumn = businessGroup.isLeaf && gids !== '-2' && gids !== '-1';
                    const groupName = !hideBusinessGroupColumn ? _.find(busiGroups, { id: record.group_id })?.name : undefined;
                    return (
                      <div className='flex flex-col gap-0.5'>
                        <Link
                          className='table-active-text'
                          to={{
                            pathname: `/dashboards/${record.ident || record.id}`,
                            search: gids === '-1' ? `__public__=true&__page=${current}` : `?__page=${current}`, // __public__ 用于详情页判断公开仪表盘
                          }}
                        >
                          {text}
                        </Link>
                        {groupName && <span className='text-soft text-xs'>{groupName}</span>}
                      </div>
                    );
                  },
                },
                {
                  title: t('tags'),
                  dataIndex: 'tags',
                  className: 'tags-column',
                  render: (text: string) => (
                    <Tags
                      type='outline'
                      data={_.compact(_.split(text, ' '))}
                      maxWidth={360}
                      onTagClick={(tag: string) => {
                        const queryItem = searchVal.length > 0 ? searchVal.split(' ') : [];
                        if (queryItem.includes(tag)) return;
                        setsearchVal((searchVal) => {
                          if (searchVal) {
                            sessionStorage.setItem(SEARCH_SESSION_STORAGE_KEY, searchVal + ' ' + tag);
                            return searchVal + ' ' + tag;
                          }
                          sessionStorage.setItem(SEARCH_SESSION_STORAGE_KEY, tag);
                          return tag;
                        });
                      }}
                    />
                  ),
                },
                {
                  title: t('common:table.note'),
                  dataIndex: 'note',
                  className: 'note-column',
                  ellipsis: { showTitle: false },
                  render: (text: string) => <EllipsisText text={text} />,
                },
                dateColumn({ title: t('common:table.update_at'), dataIndex: 'update_at', unix: true, sortable: true, defaultSortOrder: 'descend' }),
                updateByColumn({ title: t('common:table.update_by'), dataIndex: 'update_by', nickname: 'update_by_nickname' }),
                {
                  title: t('public.name'),
                  width: 150,
                  dataIndex: 'public',
                  className: 'published-cell',
                  render: (val: number, record: DashboardType) => {
                    let content: React.ReactNode = null;
                    if (val === 1 && record.public_cate !== undefined) {
                      if (record.public_cate === 0) {
                        content = (
                          <Tooltip
                            overlayClassName='ant-tooltip-with-link'
                            title={
                              <>
                                <div>
                                  <Link
                                    target='_blank'
                                    to={{
                                      pathname: `/dashboards/share/${record.ident || record.id}`,
                                      search: 'themeMode=dark',
                                    }}
                                  >
                                    {t('public.theme_link.dark')}
                                  </Link>
                                </div>
                                <div>
                                  <Link
                                    target='_blank'
                                    to={{
                                      pathname: `/dashboards/share/${record.ident || record.id}`,
                                      search: 'themeMode=light',
                                    }}
                                  >
                                    {t('public.theme_link.light')}
                                  </Link>
                                </div>
                              </>
                            }
                          >
                            <Link
                              target='_blank'
                              to={{
                                pathname: `/dashboards/share/${record.ident || record.id}`,
                              }}
                            >
                              <ShareAltOutlined /> {t(`public.cate.${record.public_cate}`)}
                            </Link>
                          </Tooltip>
                        );
                      } else {
                        content = t(`public.cate.${record.public_cate}`);
                      }
                    } else {
                      content = t('public.unpublic');
                    }

                    return (
                      <Space>
                        {content}
                        {gids !== '-1' && (
                          <EditOutlined
                            onClick={() => {
                              PublicForm({
                                busiGroups,
                                boardId: record.id,
                                initialValues: {
                                  public: val,
                                  public_cate: record.public_cate,
                                  bgids: record.bgids,
                                },
                                onOk: () => {
                                  setRefreshKey(_.uniqueId('refreshKey_'));
                                },
                              });
                            }}
                          />
                        )}
                      </Space>
                    );
                  },
                },
              ]);
              return cols.filter((col) => {
                if (col.dataIndex === 'operator') return true;
                return visibleColumns.includes(col.dataIndex as string);
              });
            })()}
            rowActions={(record) => ({
              inline: _.compact([
                gids !== '-1'
                  ? {
                      key: 'edit',
                      icon: 'edit',
                      text: t('common:btn.edit'),
                      onClick: () => {
                        FormModal({
                          action: 'edit',
                          initialValues: record,
                          busiId: businessGroup.id,
                          onOk: () => {
                            setRefreshKey(_.uniqueId('refreshKey_'));
                          },
                        });
                      },
                    }
                  : undefined,
                gids && gids !== '-1'
                  ? {
                      key: 'clone',
                      icon: 'copy',
                      text: t('common:btn.clone'),
                      onClick: () => {
                        Modal.confirm({
                          title: t('common:confirm.clone'),
                          onOk: async () => {
                            await cloneDashboard(record.group_id, record.id);
                            message.success(t('common:success.clone'));
                            setRefreshKey(_.uniqueId('refreshKey_'));
                          },
                          onCancel() {},
                        });
                      },
                    }
                  : undefined,
                {
                  key: 'export',
                  icon: 'open',
                  text: t('common:btn.export'),
                  onClick: async () => {
                    const exportData = await getDashboard(record.id);
                    Export({
                      data: exportDataStringify(exportData),
                    });
                  },
                },
                gids !== '-1'
                  ? {
                      key: 'delete',
                      icon: 'delete',
                      text: t('common:btn.delete'),
                      danger: true,
                      onClick: () => {
                        Modal.confirm({
                          title: t('common:confirm.delete_with_name', { name: record.name?.trim() || `#${record.id}` }),
                          onOk: async () => {
                            await removeDashboards([record.id]);
                            message.success(t('common:success.delete'));
                            setRefreshKey(_.uniqueId('refreshKey_'));
                          },
                          onCancel() {},
                        });
                      },
                    }
                  : undefined,
              ]) as RowAction[],
              menu: [
                {
                  key: 'save-builtin',
                  icon: 'dashboard',
                  text: t('save_builtin.title'),
                  collapsed: true,
                  visible: canSaveToBuiltin,
                  onClick: () => setBuiltinDashboard(record),
                },
                ...(canViewAudits
                  ? [{ key: 'audit', icon: 'view' as const, text: t('common:btn.view_operation_history'), collapsed: true, onClick: () => openAuditHistory('board', record.id) }]
                  : []),
              ],
            })}
            actionColumn={{ title: t('common:table.operations'), width: 130 }}
            rowKey='id'
            size='small'
            rowSelection={{
              selectedRowKeys: selectRowKeys,
              onChange: (selectedRowKeys: number[]) => {
                setSelectRowKeys(selectedRowKeys);
              },
            }}
            pagination={{
              ...pagination,
              current,
              onChange: (page: number) => {
                setCurrent(page);
                history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, page, PAGE_SEARCH_KEY) });
              },
            }}
            locale={{
              emptyText: loading ? null : currentResult?.failed ? (
                <span role='alert'>{t('load_failed')}</span>
              ) : (
                <EmptyGuide
                  title={t('empty_guide.title')}
                  description={t('empty_guide.desc')}
                  actions={
                    <>
                      {canManageInGroup && (
                        <Button
                          type='primary'
                          onClick={() => {
                            FormModal({
                              action: 'create',
                              busiId: businessGroup.id,
                              onOk: () => {
                                setRefreshKey(_.uniqueId('refreshKey_'));
                              },
                            });
                          }}
                        >
                          {t('common:btn.add')}
                        </Button>
                      )}
                      {canManageInGroup ? (
                        <a
                          onClick={() => {
                            setImportData({ visible: true, busiId: businessGroup.id, type: 'ImportBuiltin' });
                          }}
                        >
                          {t('empty_guide.from_template')}
                        </a>
                      ) : (
                        <Link to='/components'>{t('empty_guide.from_template')}</Link>
                      )}
                    </>
                  }
                />
              ),
            }}
          />
        </div>
      </RuleListLayout>
      {canSaveToBuiltin && builtinDashboard && <SaveToBuiltinModal key={builtinDashboard.id} dashboard={builtinDashboard} onClose={() => setBuiltinDashboard(undefined)} />}
      {importData.busiId && importData.type && (
        <Import
          visible={importData.visible}
          busiId={importData.busiId}
          type={importData.type}
          onOk={() => {
            setImportData({ ...importData, visible: false });
            setRefreshKey(_.uniqueId('refreshKey_'));
          }}
        />
      )}
    </PageLayout>
  );
}
