import React, { useState, useContext, useEffect } from 'react';
import { Button, Input, message, Modal, Space, Switch, Tag, Tooltip, Select } from 'antd';
import { ExclamationCircleOutlined, SearchOutlined } from '@ant-design/icons';
import { ColumnsType } from 'antd/lib/table';
import { Link, useHistory, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import _ from 'lodash';

import useRowMutation from '@/components/EnhancedTable/useRowMutation';
import { deleteSubscribes, editSubscribe } from '@/services/subscribe';
import { subscribeItem } from '@/store/warningInterface/subscribe';
import RuleViewSelect, { RuleViewGroup } from '@/pages/warning/components/RuleViewSelect';
import RefreshIcon from '@/components/RefreshIcon';
import { CommonStateContext } from '@/App';
import { priorityColor } from '@/utils/constant';
import { DatasourceSelectV3 } from '@/components/DatasourceSelect';
import { getAlertSeverityName } from '@/utils/alertSeverity';
import { strategyStatus } from '@/store/warningInterface';
import Tags from '@/components/TableTags/Tags';
import EmptyGuide from '@/components/EmptyGuide';
import DocumentDrawer from '@/components/DocumentDrawer';
import { allCates, getCateDisplayLabel } from '@/components/AdvancedWrap/utils';
import EnhancedTable, { getEnabledStatusColumn } from '@/components/EnhancedTable';
import { updateByColumn, dateColumn } from '@/components/EnhancedTable/columns';
import TableColumnSelect, { getDefaultColumnsConfigs, setDefaultColumnsConfigs, buildColumnOptions } from '@/components/TableColumnSelect';
import usePagination from '@/components/usePagination';
import { NS as notificationRulesNS, PERM as notificationRulesPerm } from '@/pages/notificationRules/constants';
import { getItems as getNotificationRules, RuleItem as NotificationRuleItem } from '@/pages/notificationRules/services';
import { useIsAuthorized } from '@/components/AuthorizationWrapper';

import { defaultColumnsConfigs, LOCAL_STORAGE_KEY, DOC_URL } from './constants';
import { getPageFromSearch, setPageInSearch, removePageFromSearch } from '@/utils/urlPage';
import ScenarioList from './components/ScenarioList';
import './locale';
import './index.less';
import UsageDocs from '@/components/UsageDocs';

export { default as Add } from './add';
export { default as Edit } from './edit';

interface Filter {
  query?: string;
  datasourceIds?: number[];
  disabled?: 0 | 1;
}

export const FILTER_SESSION_STORAGE_KEY = 'alert-subscribes-filter';

const { confirm } = Modal;

interface Props {
  hideBusinessGroupColumn?: boolean;
  readonly?: boolean;
  /** 当前上下文能否新建订阅规则，决定空状态引导里是否给出新建入口 */
  canCreate?: boolean;
  headerExtra?: React.ReactNode;
  data: subscribeItem[];
  loading: boolean;
  setRefreshFlag: (flag: string) => void;
  onStatusChange?: (ids: React.Key[], disabled: 0 | 1) => void;
  linkTarget?: string;
  gids?: string;
  groupSwitchCount?: number;
  viewGroup?: RuleViewGroup;
}

const Subscribe = (props: Props) => {
  const { t, i18n } = useTranslation('alertSubscribes');
  const history = useHistory();
  const location = useLocation();
  const { datasourceList, datasourceCateOptions, busiGroups, darkMode } = useContext(CommonStateContext);
  const { hideBusinessGroupColumn, readonly, canCreate, headerExtra, data, loading, setRefreshFlag, linkTarget, gids, groupSwitchCount } = props;
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => getDefaultColumnsConfigs(defaultColumnsConfigs, LOCAL_STORAGE_KEY));
  const columnOptions = buildColumnOptions(defaultColumnsConfigs, t);
  let defaultFilter = {} as Filter;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(FILTER_SESSION_STORAGE_KEY) || '{}');
    defaultFilter = saved;
  } catch (e) {
    console.error(e);
  }
  const defaultPage = getPageFromSearch(location.search);
  const [query, setQuery] = useState<string>(defaultFilter.query ?? '');
  const [datasourceIds, setDatasourceIds] = useState<number[] | undefined>(defaultFilter.datasourceIds);
  const [filterDisabled, setFilterDisabled] = useState<0 | 1 | undefined>(defaultFilter.disabled);
  const [current, setCurrent] = useState<number>(defaultPage);
  const saveState = (patch: Record<string, any>) => {
    const prev = JSON.parse(window.sessionStorage.getItem(FILTER_SESSION_STORAGE_KEY) || '{}');
    window.sessionStorage.setItem(FILTER_SESSION_STORAGE_KEY, JSON.stringify({ ...prev, ...patch }));
  };
  // 切换业务组时清除 URL 里的页码，回到第一页（父组件在业务组选择源头递增计数触发，不依赖 gids 变化时序）
  useEffect(() => {
    if (groupSwitchCount) {
      setCurrent(1);
      history.replace({ pathname: location.pathname, search: removePageFromSearch(location.search) });
    }
  }, [groupSwitchCount]);
  const [notificationRules, setNotificationRules] = useState<NotificationRuleItem[]>();
  const notificationRulesAuthorized = useIsAuthorized([notificationRulesPerm]);

  const { run: runMutation, pendingIds } = useRowMutation();
  const columns: ColumnsType = _.concat(
    [
      {
        title: t('note'),
        dataIndex: 'note',
        render: (data, record: any) => {
          const groupName = _.find(busiGroups, { id: record.group_id })?.name;
          return (
            <div className='flex flex-col gap-0.5'>
              <Link
                to={{
                  pathname: `/alert-subscribes/edit/${record.id}`,
                  search: `?page=${current}`,
                  state: record,
                }}
                target={linkTarget}
              >
                {data}
              </Link>
              {!hideBusinessGroupColumn && groupName && <span className='text-soft text-xs'>{groupName}</span>}
            </div>
          );
        },
      },
    ] as any,
    [
      {
        title: t('common:datasource.id'),
        dataIndex: 'datasource_ids',
        render(value, record: any) {
          if (!value) return '-';
          const cate = _.find(allCates, { value: record.cate });
          const cateLabel = record.cate === 'host' ? 'Host' : getCateDisplayLabel(cate, i18n.language);
          let logoSrc = cate?.logo;
          if (record.cate === 'host') {
            logoSrc = '/image/logos/host.png';
          }
          return (
            <Space>
              {logoSrc && (
                <Tooltip title={cateLabel}>
                  <img alt={record.cate} src={logoSrc} height={18} />
                </Tooltip>
              )}
              <Tags
                type='outline'
                maxWidth={180}
                data={_.compact(
                  _.map(value, (item) => {
                    if (item === 0) return '$all';
                    const name = _.find(datasourceList, { id: item })?.name;
                    if (!name) return '';
                    return name;
                  }),
                )}
              />
            </Space>
          );
        },
      },
      {
        title: t('severities'),
        dataIndex: 'severities',
        render: (data) => {
          return (
            <Tags
              type='fill'
              borderRadius={6}
              data={data}
              getLabel={(severity) => `S${severity}`}
              getTooltipTitle={(severity) => (typeof severity === 'number' ? getAlertSeverityName(severity) : undefined)}
              bgColor={(severity) => {
                const level = Number(severity);
                const bgColorMap: Record<number, string> = { 1: 'var(--fc-red-3)', 2: 'var(--fc-orange-3)', 3: 'var(--fc-yellow-3)' };
                return bgColorMap[level] || 'var(--fc-gray-3)';
              }}
              fontColor={(severity) => {
                const level = Number(severity);
                const fontColorMap: Record<number, string> = { 1: 'var(--fc-red-11)', 2: 'var(--fc-orange-11)', 3: 'var(--fc-yellow-11)' };
                return fontColorMap[level] || 'var(--fc-gray-11)';
              }}
            />
          );
        },
      },
      {
        title: t('rule_name'),
        dataIndex: 'rule_names',
        render: (data) => {
          if (!data) return '-';
          return _.join(data, ', ');
        },
      },
      {
        title: t('group.key.label'),
        dataIndex: 'busi_groups',
        render: (text: any) => {
          if (!text) return '-';
          return (
            <Tags
              type='outline'
              maxWidth={180}
              data={_.compact(_.map(text, (tag) => (tag ? `${tag.func} ${_.includes(['in', 'not in'], tag.func) ? tag.value.split(' ').join(', ') : tag.value}` : '')))}
            />
          );
        },
      },
      {
        title: t('tags'),
        dataIndex: 'tags',
        render: (text: any) => {
          return (
            <Tags
              type='outline'
              maxWidth={180}
              data={_.compact(_.map(text, (tag) => (tag ? `${tag.key} ${tag.func} ${_.includes(['in', 'not in'], tag.func) ? tag.value.split(' ').join(', ') : tag.value}` : '')))}
            />
          );
        },
      },
      {
        title: t('user_groups'),
        dataIndex: 'user_groups',
        render: (data) => {
          return <Tags type='outline' maxWidth={180} data={_.map(data, 'name')} />;
        },
      },
      {
        title: t('notify_rule_ids'),
        dataIndex: 'notify_rule_ids',
        render: (data) => {
          return (
            <Tags<number>
              type='outline'
              maxWidth={180}
              data={data}
              getKey={(id) => id}
              getLabel={(id) => _.find(notificationRules, { id })?.name || _.toString(id)}
              onTagClick={(id) => window.open(`/${notificationRulesNS}/edit/${id}`, '_blank')}
            />
          );
        },
      },
      {
        title: t('redefine_severity'),
        dataIndex: 'new_severity',
        render: (text: number, record: subscribeItem) => {
          if (record.redefine_severity === 1) {
            return (
              <Tag key={text} color={priorityColor[text - 1]}>
                S{text}
              </Tag>
            );
          }
          return '-';
        },
      },
      dateColumn({ title: t('common:table.update_at'), dataIndex: 'update_at', unix: true, sortable: true, defaultSortOrder: 'descend' }),
      updateByColumn({ title: t('common:table.update_by'), dataIndex: 'update_by', nickname: 'update_by_nickname' }),
    ],
    readonly
      ? [
          {
            ...getEnabledStatusColumn({
              title: t('common:table.enabled'),
              dataIndex: 'disabled',
              enabledText: t('filter_disabled.0'),
              disabledText: t('filter_disabled.1'),
              enabledValue: 0,
              disabledValue: 1,
            }),
            width: 80,
            render: (status) => {
              return (
                <Tag className='mr-0' color={status === strategyStatus.Enable ? 'success' : 'error'}>
                  {status === strategyStatus.Enable ? t('common:enabling') : t('common:disabling')}
                </Tag>
              );
            },
          },
        ]
      : [
          {
            ...getEnabledStatusColumn({
              title: t('common:table.enabled'),
              dataIndex: 'disabled',
              enabledText: t('filter_disabled.0'),
              disabledText: t('filter_disabled.1'),
              enabledValue: 0,
              disabledValue: 1,
            }),
            width: 80,
            render: (disabled, record: any) => (
              <Switch
                loading={pendingIds.has(record.id)}
                checked={disabled === strategyStatus.Enable}
                size='small'
                onChange={() => {
                  runMutation([record.id], () =>
                    editSubscribe(
                      [
                        {
                          ..._.omit(record, ['create_at', 'create_by', 'update_at', 'update_by']),
                          disabled: disabled === 0 ? 1 : 0,
                        },
                      ],
                      record.group_id,
                    ).then(() => {
                      props.onStatusChange?.([record.id], disabled === 0 ? 1 : 0);
                    }),
                  );
                }}
              />
            ),
          },
        ],
  );
  const pagination = usePagination({ pageSizeLocalstorageKey: 'alert-subscribes-table-pagesize' });

  const filterData = () => {
    const res = _.filter(data, (item: subscribeItem) => {
      const tagFind = item?.tags?.find((tag) => {
        return tag.key.indexOf(query) > -1 || tag.value.indexOf(query) > -1 || tag.func.indexOf(query) > -1;
      });
      const groupFind = item?.user_groups?.find((item) => {
        return item?.name?.indexOf(query) > -1;
      });
      const rulesFind = _.find(item?.rule_names, (rule) => {
        return _.includes(rule, query);
      });
      return (
        (item?.note?.indexOf(query) > -1 || !!tagFind || !!groupFind || !!rulesFind) &&
        (_.some(item.datasource_ids, (id) => {
          if (id === 0) return true;
          return _.includes(datasourceIds, id);
        }) ||
          datasourceIds?.length === 0 ||
          !datasourceIds) &&
        (filterDisabled === undefined || item.disabled === filterDisabled)
      );
    });
    return res;
  };

  const refreshList = () => {
    setRefreshFlag(_.uniqueId('refresh_'));
  };

  // GET /notify-rules 后端带 perm("/notification-rules")，无权限时不发这个注定 403 的请求，
  // 通知规则列回退到展示 id
  useEffect(() => {
    if (!notificationRulesAuthorized) return;
    getNotificationRules()
      .then((res) => {
        setNotificationRules(res);
      })
      .catch((error) => {
        console.error(error);
        setNotificationRules([]);
      });
  }, [notificationRulesAuthorized]);

  return (
    <>
      <div className={readonly ? 'flex justify-between' : 'flex items-start justify-between gap-3'}>
        <Space wrap={!readonly} size={readonly ? undefined : 8} className={readonly ? undefined : 'min-w-0 flex-1'}>
          <RefreshIcon
            onClick={() => {
              refreshList();
            }}
          />
          {props.viewGroup && (
            <RuleViewSelect
              page='/alert-subscribes'
              group={props.viewGroup}
              filters={{ keyword: query, datasourceIds, disabled: filterDisabled }}
              onApply={({ keyword = '', datasourceIds, disabled }) => {
                setQuery(keyword);
                setDatasourceIds(datasourceIds);
                setFilterDisabled(disabled);
                setCurrent(1);
                saveState({ query: keyword, datasourceIds, disabled });
              }}
            />
          )}
          <DatasourceSelectV3
            style={{ width: 100 }}
            filterKey='alertRule'
            mode='multiple'
            maxTagCount='responsive'
            placeholder={t('common:datasource.name')}
            datasourceCateList={datasourceCateOptions}
            value={datasourceIds}
            onChange={(val) => {
              setDatasourceIds(val);
              setCurrent(1);
              saveState({ datasourceIds: val });
              history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1) });
            }}
            onClear={() => {
              setDatasourceIds(undefined);
              setCurrent(1);
              saveState({ datasourceIds: undefined });
              history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1) });
            }}
          />
          <Input
            style={{ minWidth: 400 }}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCurrent(1);
              saveState({ query: e.target.value });
              history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1) });
            }}
            prefix={<SearchOutlined />}
            placeholder={t('search_placeholder')}
          />
          <Select
            allowClear
            placeholder={t('filter_disabled.placeholder')}
            options={[
              { label: t('filter_disabled.0'), value: 0 },
              { label: t('filter_disabled.1'), value: 1 },
            ]}
            value={filterDisabled}
            onChange={(val) => {
              setFilterDisabled(val);
              setCurrent(1);
              saveState({ disabled: val });
              history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1) });
            }}
          />
        </Space>
        <Space className='shrink-0'>
          {headerExtra}
          <TableColumnSelect
            options={columnOptions}
            value={visibleColumns}
            onChange={(vals) => {
              setVisibleColumns(vals);
              setDefaultColumnsConfigs(vals, LOCAL_STORAGE_KEY);
            }}
            sortable={false}
            showAll
            buttonText={readonly ? undefined : ''}
            buttonSize='middle'
          />
        </Space>
      </div>
      <EnhancedTable
        className='mt-2'
        size='small'
        rowKey='id'
        tableLayout='auto'
        scroll={{ x: 'max-content' }}
        pagination={{ ...pagination, current }}
        onChange={(pag) => {
          setCurrent(pag.current || 1);
          history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, pag.current || 1) });
        }}
        loading={loading}
        // 仅在「确实一条订阅都没有」时展示引导；搜索命中为空时回退到默认空态，避免误导
        locale={
          !readonly && data.length === 0
            ? {
                emptyText: (
                  <EmptyGuide
                    title={t('empty_guide.title')}
                    descriptionClassName='max-w-[620px]'
                    description={
                      <>
                        <div className='mb-1'>{t('scenario_tips.title')}</div>
                        <ScenarioList />
                      </>
                    }
                    actions={
                      <>
                        {canCreate && (
                          <Button type='primary' onClick={() => history.push('/alert-subscribes/add')}>
                            {t('common:btn.add')}
                          </Button>
                        )}
                        <UsageDocs>
                          <a
                            onClick={() => {
                              DocumentDrawer({
                                language: i18n.language,
                                darkMode,
                                title: t('common:page_help'),
                                type: 'iframe',
                                documentPath: DOC_URL,
                              });
                            }}
                          >
                            {t('empty_guide.doc')}
                          </a>
                        </UsageDocs>
                      </>
                    }
                  />
                ),
              }
            : undefined
        }
        dataSource={filterData()}
        columns={columns.filter((col) => {
          if (!('dataIndex' in col)) return true;
          if (col.dataIndex === 'operator') return true;
          return visibleColumns.includes(col.dataIndex as string);
        })}
        rowActions={
          readonly
            ? undefined
            : (record: subscribeItem) => ({
                inline: [
                  {
                    key: 'edit',
                    icon: 'edit',
                    text: t('common:btn.edit'),
                    onClick: () => history.push({ pathname: `/alert-subscribes/edit/${record.id}`, search: `?page=${current}` }),
                  },
                  {
                    key: 'clone',
                    icon: 'copy',
                    text: t('common:btn.clone'),
                    onClick: () => history.push({ pathname: `/alert-subscribes/edit/${record.id}`, search: `mode=clone&page=${current}` }),
                  },
                  {
                    key: 'delete',
                    icon: 'delete',
                    text: t('common:btn.delete'),
                    danger: true,
                    disabled: record.disabled === 0,
                    tooltip: record.disabled === 0 ? t('common:delete_disable_first') : undefined,
                    onClick: () => {
                      confirm({
                        title: t('common:confirm.delete_with_name', { name: record.note?.trim() || `#${record.id}` }),
                        icon: <ExclamationCircleOutlined />,
                        onOk: () => {
                          deleteSubscribes({ ids: [record.id] }, record.group_id).then((res) => {
                            refreshList();
                            if (res.err) {
                              message.success(res.err);
                            } else {
                              message.success(t('common:success.delete'));
                            }
                          });
                        },
                        onCancel() {},
                      });
                    },
                  },
                ],
              })
        }
        actionColumn={{ title: t('common:table.operations'), width: 100 }}
      />
    </>
  );
};

export default Subscribe;
