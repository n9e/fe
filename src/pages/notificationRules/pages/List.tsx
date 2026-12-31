import React, { useState, useEffect, useMemo } from 'react';
import { Space, Button, Switch, Modal, Input } from 'antd';
import { NotificationOutlined, SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useRequest } from 'ahooks';
import _ from 'lodash';
import { Link, useHistory, useLocation } from 'react-router-dom';

import { IS_PLUS } from '@/utils/constant';
import { CommonStateContext } from '@/App';
import { openAuditHistory } from '@/utils/auditLink';
import PageLayout from '@/components/pageLayout';
import EnhancedTable, { getEnabledStatusColumn } from '@/components/EnhancedTable';
import { updateByColumn, dateColumn } from '@/components/EnhancedTable/columns';
import Tags from '@/components/TableTags/Tags';
import EmptyGuide from '@/components/EmptyGuide';
import { ListAddButton } from '@/components/ListActionButtons';
import ListPage, { NoMatch } from '@/components/ListPage';
import { getSimplifiedItems as getNotificationChannels, ChannelItem, SIMPLIFIED_ITEMS_CACHE_KEY } from '@/pages/notificationChannels/services';
import { getTeamInfoList } from '@/services/manage';
import usePagination from '@/components/usePagination';

import { getItems, putItem, deleteItems } from '../services';
import { NS, CN, TABLE_PAGINATION_CACHE_KEY, FILTER_SESSION_STORAGE_KEY, OPTIONS_CACHE_STALE_TIME } from '../constants';
import { RuleItem } from '../types';
import { getPageFromSearch, setPageInSearch } from '@/utils/urlPage';

interface Filter {
  search?: string;
}

export default function List() {
  const { t } = useTranslation(NS);
  const { perms } = React.useContext(CommonStateContext);
  const canViewAudits = IS_PLUS && (perms?.includes('/system/audits') ?? false);
  const history = useHistory();
  const location = useLocation();
  const pagination = usePagination({ PAGESIZE_KEY: TABLE_PAGINATION_CACHE_KEY });
  const [loading, setLoading] = useState(false);
  const { runAsync: fetchChannels } = useRequest<ChannelItem[], []>(getNotificationChannels, {
    manual: true,
    cacheKey: SIMPLIFIED_ITEMS_CACHE_KEY,
    staleTime: OPTIONS_CACHE_STALE_TIME,
  });
  let defaultFilter = {} as Filter;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(FILTER_SESSION_STORAGE_KEY) || '{}');
    defaultFilter = saved;
  } catch (e) {
    console.error(e);
  }
  const defaultPage = getPageFromSearch(location.search);
  const [filter, setFilter] = useState<Filter>(defaultFilter);
  const [current, setCurrent] = useState<number>(defaultPage);
  const handleFilterChange = (newFilter: Filter) => {
    setFilter(newFilter);
    setCurrent(1);
    window.sessionStorage.setItem(FILTER_SESSION_STORAGE_KEY, JSON.stringify(newFilter));
    history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1) });
  };
  const [data, setData] = useState<RuleItem[]>();
  const [error, setError] = useState<Error>();
  const [userGroups, setUserGroups] = useState<{ id: number; name: string }[]>([]);
  const filteredData = useMemo(() => {
    return _.filter(data, (item) => {
      if (filter?.search) {
        return _.includes(item.name, filter.search);
      }
      return true;
    });
  }, [JSON.stringify(data), JSON.stringify(filter)]);
  const fetchData = () => {
    setLoading(true);
    getItems()
      .then((res) => {
        setError(undefined);
        return fetchChannels()
          .then((channels) => {
            const newData = _.map(res, (item) => {
              const notify_configs = _.map(item.notify_configs, (notify_config) => {
                const channel = _.find(channels, { id: notify_config.channel_id });
                return {
                  ...notify_config,
                  channel: channel?.name,
                };
              });
              return {
                ...item,
                notify_configs,
              };
            });
            setData(newData);
          })
          .catch(() => {
            setData(res);
          });
      })
      .catch(setError)
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchData();
    getTeamInfoList().then((res) => {
      setUserGroups(res.dat ?? []);
    });
  }, []);

  return (
    <PageLayout
      title={<Space>{t('title')}</Space>}
      icon={<NotificationOutlined />}
      doc='https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/quickstart/notify-rules/'
    >
      <div className={`n9e ${CN}`}>
        <ListPage
          blank={data?.length === 0}
          failure={error && !loading ? { stale: !!data, message: error.message } : undefined}
          onRefresh={fetchData}
          onClearFilters={filter.search ? () => handleFilterChange({}) : undefined}
          filters={
            <>
              <Input
                allowClear
                placeholder={t('common:search_placeholder')}
                style={{ width: 220 }}
                value={filter.search}
                onChange={(e) => handleFilterChange({ ...filter, search: e.target.value })}
                prefix={<SearchOutlined />}
              />
            </>
          }
          actions={<ListAddButton onClick={() => history.push(`/${NS}/add`)} />}
        >
          <EnhancedTable
            size='small'
            loading={loading}
            rowKey='id'
            dataSource={filteredData}
            // 仅在「确实一条规则都没有」时展示引导；搜索命中为空时回退到默认空态，避免误导
            locale={
              data?.length === 0
                ? {
                    emptyText: (
                      <EmptyGuide
                        title={t('empty_guide.title')}
                        description={t('empty_guide.desc')}
                        actions={
                          <>
                            <Button type='primary' onClick={() => history.push(`/${NS}/add`)}>
                              {t('common:btn.add')}
                            </Button>
                            <a onClick={() => history.push('/notification-channels')}>{t('empty_guide.config_channel')}</a>
                          </>
                        }
                      />
                    ),
                  }
                : filter.search && !loading
                ? { emptyText: <NoMatch onClear={() => handleFilterChange({})} /> }
                : undefined
            }
            pagination={{ ...pagination, current }}
            onChange={(pag) => {
              setCurrent(pag.current || 1);
              history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, pag.current || 1) });
            }}
            columns={[
              {
                title: t('common:table.name'),
                dataIndex: 'name',
                render: (val, record) => {
                  return (
                    <Link
                      to={{
                        pathname: IS_PLUS ? `/${NS}/detail/${record.id}` : `/${NS}/edit/${record.id}`,
                        search: `?page=${current}`,
                      }}
                    >
                      {val}
                    </Link>
                  );
                },
              },
              {
                title: t('notification_configuration.channel'),
                dataIndex: 'notify_configs',
                render: (val: { channel_id: number; channel?: string }[]) => {
                  const notifyConfigs = val ?? [];
                  return (
                    <Tags
                      type='outline'
                      maxWidth={180}
                      data={notifyConfigs.filter((item, index) => notifyConfigs.findIndex((candidate) => candidate.channel_id === item.channel_id) === index)}
                      getKey={(item) => item.channel_id}
                      getLabel={(item) => item.channel ?? String(item.channel_id)}
                      getTooltipTitle={(item) => (typeof item === 'string' ? undefined : item.channel ? undefined : t('channel_invalid_tip'))}
                    />
                  );
                },
              },
              {
                title: t('user_group_ids'),
                dataIndex: 'user_group_ids',
                render: (val: number[]) => {
                  return (
                    <Tags
                      type='outline'
                      maxWidth={180}
                      data={val}
                      getKey={(item) => item}
                      getLabel={(item) => {
                        const id = typeof item === 'number' ? item : Number(item);
                        return _.find(userGroups, { id })?.name ?? String(item);
                      }}
                      getTooltipTitle={(item) => {
                        const id = typeof item === 'number' ? item : Number(item);
                        return _.find(userGroups, { id })?.name ? undefined : t('user_group_id_invalid_tip');
                      }}
                    />
                  );
                },
              },
              dateColumn({ title: t('common:table.update_at'), dataIndex: 'update_at', unix: true, sortable: true, defaultSortOrder: 'descend' }),
              updateByColumn({ title: t('common:table.update_by'), dataIndex: 'update_by', nickname: 'update_by_nickname' }),
              {
                ...getEnabledStatusColumn({
                  title: t('common:table.enabled'),
                  dataIndex: 'enable',
                  enabledText: t('common:table.enabled'),
                  disabledText: t('disabled'),
                  enabledValue: true,
                  disabledValue: false,
                }),
                width: 100,
                render: (val, record) => (
                  <Switch
                    checked={val}
                    size='small'
                    onChange={(checked) => {
                      putItem({
                        ...record,
                        enable: checked,
                      }).then(() => {
                        const newData = _.map(data, (item) => {
                          if (item.id === record.id) {
                            return {
                              ...item,
                              enable: checked,
                            };
                          }
                          return item;
                        });
                        setData(newData);
                      });
                    }}
                  />
                ),
              },
            ]}
            rowActions={(record) => ({
              inline: [
                { key: 'edit', icon: 'edit', text: t('common:btn.edit'), onClick: () => history.push({ pathname: `/${NS}/edit/${record.id}`, search: `?page=${current}` }) },
                { key: 'clone', icon: 'copy', text: t('common:btn.clone'), onClick: () => window.open(`/${NS}/edit/${record.id}?mode=clone`) },
                {
                  key: 'delete',
                  icon: 'delete',
                  text: t('common:btn.delete'),
                  danger: true,
                  disabled: record.enable === true,
                  tooltip: record.enable === true ? t('common:delete_disable_first') : undefined,
                  onClick: () => {
                    Modal.confirm({
                      title: t('common:confirm.delete_with_name', { name: record.name?.trim() || `#${record.id}` }),
                      onOk: () => {
                        deleteItems([record.id]).then(() => {
                          fetchData();
                        });
                      },
                    });
                  },
                },
              ],
              menu: canViewAudits
                ? [
                    {
                      key: 'audit',
                      icon: 'view' as const,
                      text: t('common:btn.view_operation_history'),
                      collapsed: true,
                      onClick: () => openAuditHistory('notify_rule', record.id),
                    },
                  ]
                : [],
            })}
            actionColumn={{ title: t('common:table.operations'), width: 100 }}
          />
        </ListPage>
      </div>
    </PageLayout>
  );
}
