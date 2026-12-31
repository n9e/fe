import React, { useContext, useState, useEffect } from 'react';
import { Space, Select, Input, Button, Tooltip, Tag, Modal, Switch, message } from 'antd';
import { ColumnType } from 'antd/lib/table';
import { SearchOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDebounceFn } from 'ahooks';
import _ from 'lodash';
import { Link, useHistory, useLocation } from 'react-router-dom';

import useRowMutation from '@/components/EnhancedTable/useRowMutation';
import { CommonStateContext } from '@/App';
import ListPage, { NoMatch } from '@/components/ListPage';
import { useCanAccessFiremap } from '@/components/FiremapAccess';
import CopyableText from '@/components/CopyableText';
import IconFont from '@/components/IconFont';
import { IS_ENT, IS_PLUS } from '@/utils/constant';
import { openAuditHistory } from '@/utils/auditLink';
import { updateAlertRules, deleteStrategy } from '@/services/warning';
import { allCates, getCateDisplayLabel } from '@/components/AdvancedWrap/utils';
import RuleViewSelect, { RuleViewGroup } from '@/pages/warning/components/RuleViewSelect';
import { DatasourceSelectV3 } from '@/components/DatasourceSelect';
import useVisibleColumns from '@/components/TableColumnSelect/useVisibleColumns';
import TableColumnSelect, { buildColumnOptions } from '@/components/TableColumnSelect';
import usePagination from '@/components/usePagination';
import Tags from '@/components/TableTags/Tags';
import EnhancedTable, { getEnabledStatusColumn, type ColumnWidths } from '@/components/EnhancedTable';
import { dateColumn, updateByColumn } from '@/components/EnhancedTable/columns';
import localeCompare from '@/pages/dashboard/Renderer/utils/localeCompare';
import { getItems as getNotificationRules, RuleItem as NotificationRuleItem } from '@/pages/notificationRules/services';
import { NS as notificationRulesNS } from '@/pages/notificationRules/constants';
import { AlertRuleType, AlertRuleStatus } from '@/pages/alertRules/types';
import { defaultColumnsConfigs, LOCAL_STORAGE_KEY, FILTER_SESSION_STORAGE_KEY } from '@/pages/alertRules/List/constants';
import EventsDrawer, { Props as EventsDrawerProps } from '@/pages/alertRules/List/EventsDrawer';
import EvalRecordsDrawer, { Props as EvalRecordsDrawerProps } from '@/pages/alertRules/List/EvalRecordsDrawer';
import { getNorthstarBusinessWorkspaceMapping, type NorthstarBusinessWorkspace } from '@/pages/alertRules/List/services';
import { getNorthstarRuleName, getProductRuleLink, isProductRule, matchSearch, matchTriggerType, TRIGGER_TYPE_OPTIONS, TriggerType } from '@/pages/alertRules/List/utils';
import { getPageFromSearch, setPageInSearch, removePageFromSearch } from '@/utils/urlPage';
import { getAlertSeverityName, getCompactAlertSeverityName } from '@/utils/alertSeverity';

interface Filter {
  cate?: string;
  datasourceIds?: number[];
  search?: string;
  prod?: string;
  severities?: number[];
  disabled?: 0 | 1;
  triggerType?: TriggerType;
  firing?: boolean;
}

const isFiring = (rule: AlertRuleType<any>) => rule.cur_event_count > 0;

const includesProm = (datasourceList: any[], ids?: number[]) => {
  return _.some(ids, (id) => {
    return _.some(datasourceList, (item) => {
      if (item.id === id) return item.plugin_type === 'prometheus';
    });
  });
};

interface Props {
  hideBusinessGroupColumn?: boolean;
  showRowSelection?: boolean;
  readonly?: boolean;
  headerExtra?: React.ReactElement;
  /** `undefined` until the rules of the current group are known. */
  data?: AlertRuleType<any>[];
  loading: boolean;
  error?: Error;
  setRefreshFlag?: (flag: string) => void;
  onStatusChange?: (ids: React.Key[], disabled: 0 | 1) => void;
  linkTarget?: string;
  emptyGuide?: React.ReactNode;
  gids?: string;
  groupSwitchCount?: number;
  viewGroup?: RuleViewGroup;
}

export default function AlertRules(props: Props) {
  const { t, i18n } = useTranslation('alertRules');
  const { busiGroups, datasourceList, datasourceCateOptions, feats, perms } = useContext(CommonStateContext);
  const canViewAudits = IS_PLUS && (perms?.includes('/system/audits') ?? false);
  const canAccessFiremap = useCanAccessFiremap();
  const { hideBusinessGroupColumn, showRowSelection, readonly, headerExtra, data, loading, error, setRefreshFlag, linkTarget, emptyGuide, gids, groupSwitchCount } = props;
  const { run: runMutation, pendingIds } = useRowMutation();
  const history = useHistory();
  const location = useLocation();
  let defaultFilter = {} as Filter;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(FILTER_SESSION_STORAGE_KEY) || '{}');
    // 告警中筛选只能在指标条上取消，没有指标条的内嵌列表不沿用
    defaultFilter = props.viewGroup ? saved : { ...saved, firing: undefined };
  } catch (e) {
    console.error(e);
  }
  const defaultPage = getPageFromSearch(location.search);
  const [filter, setFilter] = useState<Filter>(defaultFilter);
  const [current, setCurrent] = useState<number>(defaultPage);
  const updateFilters = (newFilter: Filter) => {
    setFilter(newFilter);
    setCurrent(1);
    window.sessionStorage.setItem(FILTER_SESSION_STORAGE_KEY, JSON.stringify(newFilter));
  };
  const handleFilterChange = (newFilter: Filter) => {
    updateFilters(newFilter);
    history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, 1) });
  };
  // 新增/编辑/批量操作保存成功后，记录的更新时间会变化，按更新时间倒序的列表会把刚操作的记录排到第一页，
  // 因此保存后需要把页码重置为 1，避免停留在旧页码看不到刚操作的记录
  const resetPaging = () => {
    setCurrent(1);
    clearSelection();
    history.replace({ pathname: location.pathname, search: removePageFromSearch(location.search) });
  };
  // 切换业务组时重置到第一页（父组件在业务组选择源头递增计数触发，不依赖 gids 变化时序）
  useEffect(() => {
    if (groupSwitchCount) {
      resetPaging();
    }
  }, [groupSwitchCount]);
  const [queryValue, setQueryValue] = useState<string | undefined>(defaultFilter.search);
  const [selectRowKeys, setSelectRowKeys] = useState<React.Key[]>([]);
  const [selectedRows, setSelectedRows] = useState<AlertRuleType<any>[]>([]);
  const updateStatus = (ids: React.Key[], disabled: 0 | 1) => {
    props.onStatusChange?.(ids, disabled);
    setSelectedRows((rows) => rows.map((row) => (ids.includes(row.id) ? { ...row, disabled } : row)));
  };
  const clearSelection = () => {
    setSelectRowKeys([]);
    setSelectedRows([]);
  };
  const columnsState = useVisibleColumns(defaultColumnsConfigs, LOCAL_STORAGE_KEY);
  const { visibleColumns, setVisibleColumns } = columnsState;
  const [columnWidths, setColumnWidths] = useState<ColumnWidths>({});
  const pagination = usePagination({ PAGESIZE_KEY: 'alert-rules-pagesize' });
  const [eventsDrawerProps, setEventsDrawerProps] = useState<EventsDrawerProps>({
    visible: false,
    onClose: () => {
      setEventsDrawerProps({
        ...eventsDrawerProps,
        visible: false,
      });
    },
  });
  const [notificationRules, setNotificationRules] = useState<NotificationRuleItem[]>();
  // 北极星业务线 → 空间映射，用于拼北极星规则详情链接；非企业版保持空数组
  const [northstarWorkspaceMapping, setNorthstarWorkspaceMapping] = useState<NorthstarBusinessWorkspace[]>([]);
  const [evalRecordsDrawerProps, setEvalRecordsDrawerProps] = useState<EvalRecordsDrawerProps>({
    visible: false,
    onClose: () => {
      setEvalRecordsDrawerProps((prev) => ({
        ...prev,
        visible: false,
      }));
    },
  });
  const columns: ColumnType<AlertRuleType<any>>[] = _.concat(
    [
      {
        title: (
          <Space>
            {t('table.status')}
            <Tooltip title={t('table.status_tip')}>
              <InfoCircleOutlined />
            </Tooltip>
          </Space>
        ),
        dataIndex: 'cur_event_count',
        width: 110,
        sorter: (a, b) => {
          return localeCompare(a.cur_event_count, b.cur_event_count);
        },
        render: (_val, record) => {
          const openEvents = () => setEventsDrawerProps({ ...eventsDrawerProps, visible: true, title: record.name, rid: record.id });
          // 颜色只留给需要处理的规则，无告警用普通文字
          if (!isFiring(record)) {
            return (
              <Button type='text' size='small' className='px-0 text-hint' onClick={openEvents}>
                {t('status_normal')}
              </Button>
            );
          }
          return (
            <Tags
              type='fill'
              borderRadius={6}
              bgColor='var(--fc-red-3)'
              fontColor='var(--fc-red-11)'
              icon={<TriangleAlert size={14} />}
              onTagClick={openEvents}
              data={[`${t('status_triggered')} ${record.cur_event_count}`]}
            />
          );
        },
      },
    ],
    [
      {
        title: 'ID',
        dataIndex: 'id',
        render: (_value, record) => <CopyableText value={record.id} showValueTooltip={false} />,
      },
      {
        title: t('table.name'),
        dataIndex: 'name',
        sorter: (a, b) => {
          return localeCompare(a.name, b.name);
        },
        render: (_value, record) => {
          const groupName = !hideBusinessGroupColumn ? _.find(busiGroups, { id: record.group_id })?.name : undefined;
          // 北极星规则名称形如 northstar/<业务线 ID>/<真实规则名>，列表里只展示真实规则名
          const displayName = record.prod === 'northstar' ? getNorthstarRuleName(record.name) ?? record.name : record.name;
          // 灭火图 / 北极星规则不走通用编辑表单，名称直接跳回对应产品页面；缺少空间信息或无产品权限时降级为纯文本
          const { path: productRulePath, missingSpace } = getProductRuleLink(record, northstarWorkspaceMapping);
          const canOpenProductRule = record.prod !== 'firemap' || canAccessFiremap;
          const editLink = { pathname: `/alert-rules/edit/${record.id}`, search: `?page=${current}` };
          const nameLink = isProductRule(record) ? canOpenProductRule && productRulePath : editLink;

          return (
            <div className='flex flex-col gap-0.5'>
              <CopyableText className='self-start' value={displayName} showValueTooltip={false}>
                {nameLink ? (
                  <Link className='table-text block whitespace-normal' to={nameLink} target={linkTarget}>
                    {displayName}
                  </Link>
                ) : (
                  <Tooltip title={missingSpace ? t('product_rule_missing_space_tip') : undefined}>
                    <span className='table-text block whitespace-normal'>{displayName}</span>
                  </Tooltip>
                )}
              </CopyableText>
              {groupName && <span className='text-soft text-xs'>{groupName}</span>}
            </div>
          );
        },
      },
      {
        title: t('table.severity'),
        dataIndex: 'severities',
        render: (data, record) => {
          // 灭火图 / 北极星规则没有有效告警级别（后端返回 0），这类规则不展示级别
          if (isProductRule(record)) return null;
          return (
            <Tags
              type='fill'
              borderRadius={6}
              data={_.sortBy(data)}
              getLabel={(severity) => `S${severity}`}
              getTooltipTitle={(severity) => (typeof severity === 'number' ? getAlertSeverityName(severity) : undefined)}
              bgColor={(severity) => {
                const level = Number(severity);
                const bgColorMap: Record<number, string> = {
                  1: 'var(--fc-red-3)',
                  2: 'var(--fc-orange-3)',
                  3: 'var(--fc-yellow-3)',
                };
                return bgColorMap[level] || 'var(--fc-gray-3)';
              }}
              fontColor={(severity) => {
                const level = Number(severity);
                const fontColorMap: Record<number, string> = {
                  1: 'var(--fc-red-11)',
                  2: 'var(--fc-orange-11)',
                  3: 'var(--fc-yellow-11)',
                };
                return fontColorMap[level] || 'var(--fc-gray-11)';
              }}
            />
          );
        },
      },
      {
        title: t('table.datasource_ids'),
        dataIndex: 'datasource_ids',
        render(value, record) {
          // 灭火图 / 北极星规则不按数据源归类，数据源列展示产品类型（icon + 名称）
          if (isProductRule(record)) {
            return (
              <Space>
                <IconFont type={record.prod === 'firemap' ? 'icon-nav_firemaps_light' : 'icon-nav_polaris_light'} style={{ fontSize: 16 }} />
                <span>{t(`AlertHisEvents:rule_prod.${record.prod}`)}</span>
              </Space>
            );
          }
          const cate = _.find(allCates, { value: record.cate });
          // 不需要数据源的类型（如商业版 AI 应用）没有数据源，展示类型（icon + 名称）
          if (cate?.datasourceless) {
            return (
              <Space>
                {cate.logo && <img alt={record.cate} src={cate.logo} height={18} />}
                <span>{getCateDisplayLabel(cate, i18n.language)}</span>
              </Space>
            );
          }
          if (!value) return null;
          const cateLabel = record.cate === 'host' ? 'Host' : getCateDisplayLabel(cate, i18n.language);
          let logoSrc = cate?.logo;
          if (record.cate === 'host') {
            logoSrc = '/image/logos/host.png';
          }
          return (
            <div className='flex items-center gap-2'>
              {logoSrc && (
                <Tooltip title={cateLabel}>
                  <img className='shrink-0' alt={record.cate} src={logoSrc} height={18} />
                </Tooltip>
              )}
              <Tags
                type='outline'
                maxWidth={columnWidths.datasource_ids ?? 180}
                data={_.compact(
                  _.map(value, (item) => {
                    if (item === 0) return '$all';
                    const name = _.find(datasourceList, { id: item })?.name;
                    if (!name) return '';
                    return name;
                  }),
                )}
              />
            </div>
          );
        },
      },
      {
        title: t('table.append_tags'),
        dataIndex: 'append_tags',
        render(value) {
          return <Tags type='outline' maxWidth={columnWidths.append_tags ?? 360} data={value} />;
        },
      },
      {
        title: t('table.notify_groups_obj'),
        dataIndex: 'notify_groups_obj',
        render: (data) => {
          return <Tags type='outline' maxWidth={columnWidths.notify_groups_obj ?? 360} data={_.map(data, (user) => user.nickname || user.username || user.name)} />;
        },
      },
      {
        title: t('table.notify_rule_ids'),
        dataIndex: 'notify_rule_ids',
        render: (data) => {
          return (
            <Tags<number>
              type='outline'
              maxWidth={columnWidths.notify_rule_ids ?? 360}
              data={data}
              getKey={(id) => id}
              getLabel={(id) => _.find(notificationRules, { id })?.name || _.toString(id)}
              onTagClick={(id) => {
                const finded = _.find(notificationRules, { id });
                if (finded) {
                  window.open(`/${notificationRulesNS}/edit/${id}`, '_blank');
                } else {
                  message.warning(t('notify_rule_not_found'));
                }
              }}
            />
          );
        },
      },
      dateColumn({
        title: t('common:table.update_at'),
        dataIndex: 'update_at',
        unix: true,
        sortable: true,
        defaultSortOrder: 'descend',
        multiline: columnWidths.update_at ? 'auto' : false,
      }),
      updateByColumn({ title: t('common:table.update_by'), dataIndex: 'update_by', nickname: 'update_by_nickname' }),
    ],
    readonly
      ? [
          {
            ...getEnabledStatusColumn({
              title: t('table.disabled'),
              dataIndex: 'disabled',
              enabledText: t('filter_disabled.0'),
              disabledText: t('filter_disabled.1'),
              enabledValue: 0,
              disabledValue: 1,
            }),
            width: 80,
            render: (status) => {
              return (
                <Tag className='mr-0' color={status === AlertRuleStatus.Enable ? 'success' : 'error'}>
                  {status === AlertRuleStatus.Enable ? t('common:enabling') : t('common:disabling')}
                </Tag>
              );
            },
          },
        ]
      : ([
          {
            ...getEnabledStatusColumn({
              title: t('table.disabled'),
              dataIndex: 'disabled',
              enabledText: t('filter_disabled.0'),
              disabledText: t('filter_disabled.1'),
              enabledValue: 0,
              disabledValue: 1,
            }),
            width: 80,
            render: (disabled, record) => {
              // 灭火图 / 北极星规则的启停由其产品维护，通用列表只展示当前状态
              const productRule = isProductRule(record);
              return (
                <Tooltip title={productRule ? t('product_rule_readonly_tip') : undefined}>
                  <span className='inline-flex align-middle'>
                    <Switch
                      loading={pendingIds.has(record.id)}
                      checked={disabled === AlertRuleStatus.Enable}
                      size='small'
                      disabled={productRule}
                      onChange={() => {
                        const { id, disabled } = record;
                        runMutation([id], () =>
                          updateAlertRules(
                            {
                              ids: [id],
                              fields: {
                                disabled: !disabled ? 1 : 0,
                              },
                            },
                            record.group_id,
                          ).then(() => {
                            updateStatus([id], disabled ? 0 : 1);
                          }),
                        );
                      }}
                    />
                  </span>
                </Tooltip>
              );
            },
          },
        ] as any),
  );
  const { run: searchChange, cancel: cancelSearch } = useDebounceFn(
    (search) => {
      const newFilter = { ...filter, search };
      handleFilterChange(newFilter);
    },
    {
      wait: 500,
    },
  );
  const filtered = !!filter.search || !!filter.datasourceIds?.length || !!filter.severities?.length || filter.disabled !== undefined || !!filter.triggerType || !!filter.firing;
  const clearFilters = () => {
    cancelSearch();
    setQueryValue('');
    // prod 没有对应的筛选控件，保持原值
    handleFilterChange({ prod: filter.prod });
  };
  const blank = data?.length === 0;
  // 创建引导只在确实没有规则时展示；筛选无结果时说明是筛选造成的，避免误导为「尚未创建规则」
  const emptyText = data?.length === 0 ? emptyGuide : filtered && !loading ? <NoMatch onClear={clearFilters} /> : undefined;
  const filterData = () => {
    return _.filter(data, (item) => {
      const { datasourceIds, search, prod, severities, triggerType } = filter;
      const datasourceIdsWithoutHost = _.filter(datasourceIds, (id) => id !== -999);
      return (
        matchSearch(item, search) &&
        ((prod && prod === item.prod) || !prod) &&
        (!severities?.length || (!isProductRule(item) && (!item.severities || item.severities.some((severity) => severities.includes(severity))))) &&
        (_.some(item.datasource_ids, (id) => {
          if (includesProm(datasourceList, datasourceIdsWithoutHost) && id === 0) return true;
          return _.includes(datasourceIdsWithoutHost, id);
        }) ||
          // 没有选择数据源时显示全部
          datasourceIds?.length === 0 ||
          !datasourceIds ||
          // 如果数据源值包含 host (-999) 则以 prod 判断
          (_.includes(datasourceIds, -999) && item.prod === 'host')) &&
        (filter.disabled === undefined || item.disabled === filter.disabled) &&
        (!filter.firing || isFiring(item)) &&
        matchTriggerType(item, triggerType)
      );
    });
  };
  const fetchData = () => {
    if (setRefreshFlag) {
      setRefreshFlag(_.uniqueId('refresh_'));
    }
  };

  const failure = error && !loading ? { stale: !!data, message: error.message } : undefined;

  useEffect(() => {
    getNotificationRules().then((res) => {
      setNotificationRules(res);
    });
  }, []);

  useEffect(() => {
    // 只有企业版存在北极星业务线 → 空间映射；开源版不请求，保持空数组
    if (!IS_ENT) return;
    getNorthstarBusinessWorkspaceMapping()
      .then((mapping) => {
        setNorthstarWorkspaceMapping(Array.isArray(mapping) ? mapping : []);
      })
      .catch(() => {
        setNorthstarWorkspaceMapping([]);
      });
  }, []);

  return (
    <>
      {props.viewGroup && (
        <RuleViewSelect
          columns={columnsState}
          page='/alert-rules'
          group={props.viewGroup}
          filters={{
            keyword: queryValue ?? '',
            datasourceIds: filter.datasourceIds,
            disabled: filter.disabled,
            severities: filter.severities,
            triggerType: filter.triggerType,
            firing: filter.firing,
          }}
          onApply={({ keyword, ...values }) => {
            cancelSearch();
            setQueryValue(keyword ?? '');
            updateFilters({ ...values, search: keyword ?? '' });
            clearSelection();
          }}
        />
      )}
      <ListPage
        blank={blank}
        failure={failure}
        onRefresh={fetchData}
        metrics={
          props.viewGroup && [
            { key: 'total', label: t('metrics.total'), value: data?.length },
            {
              key: 'firing',
              label: t('metrics.firing'),
              value: data?.filter(isFiring).length,
              tone: 'danger',
              active: filter.firing,
              onClick: () => handleFilterChange({ ...filter, firing: filter.firing ? undefined : true }),
            },
            {
              key: 'disabled',
              label: t('metrics.disabled'),
              value: data?.filter((rule) => rule.disabled === 1).length,
              active: filter.disabled === 1,
              onClick: () => handleFilterChange({ ...filter, disabled: filter.disabled === 1 ? undefined : 1 }),
            },
          ]
        }
        onClearFilters={filtered ? clearFilters : undefined}
        filters={
          <>
            <Input
              placeholder={t('search_placeholder')}
              style={{ width: 220 }}
              value={queryValue}
              onChange={(e) => {
                setQueryValue(e.target.value);
                searchChange(e.target.value);
              }}
              prefix={<SearchOutlined />}
            />
            <DatasourceSelectV3
              style={{ width: 100 }}
              filterKey='alertRule'
              showHost
              mode='multiple'
              maxTagCount='responsive'
              placeholder={t('common:datasource.name')}
              datasourceCateList={datasourceCateOptions}
              value={filter.datasourceIds}
              onChange={(val) => {
                const newFilter = {
                  ...filter,
                  datasourceIds: val,
                };
                handleFilterChange(newFilter);
              }}
              onClear={() => {
                handleFilterChange({
                  ...filter,
                  datasourceIds: undefined,
                });
              }}
            />
            <Select
              mode='multiple'
              placeholder={t('severity')}
              optionFilterProp='children'
              style={{ minWidth: 120 }}
              value={filter.severities}
              onChange={(val) => {
                const newFilter = {
                  ...filter,
                  severities: val,
                };
                handleFilterChange(newFilter);
              }}
              dropdownMatchSelectWidth={false}
            >
              <Select.Option value={1}>{getCompactAlertSeverityName(1)}</Select.Option>
              <Select.Option value={2}>{getCompactAlertSeverityName(2)}</Select.Option>
              <Select.Option value={3}>{getCompactAlertSeverityName(3)}</Select.Option>
            </Select>
            <Select
              allowClear
              placeholder={t('filter_disabled.placeholder')}
              options={[
                {
                  label: t('filter_disabled.0'),
                  value: 0,
                },
                {
                  label: t('filter_disabled.1'),
                  value: 1,
                },
              ]}
              value={filter.disabled}
              onChange={(val) => {
                const newFilter = {
                  ...filter,
                  disabled: val,
                };
                handleFilterChange(newFilter);
              }}
            />
            <Select
              allowClear
              placeholder={t('filter_trigger_type.placeholder')}
              style={{ minWidth: 112 }}
              options={TRIGGER_TYPE_OPTIONS.filter((opt) => opt.value !== 'anomaly' || feats?.fcBrain === true).map((opt) => ({
                label: t(`filter_trigger_type.${opt.value}`),
                value: opt.value,
              }))}
              value={filter.triggerType}
              onChange={(val) => {
                const newFilter = {
                  ...filter,
                  triggerType: val,
                };
                handleFilterChange(newFilter);
              }}
            />
          </>
        }
        actions={
          <>
            {headerExtra &&
              React.cloneElement(headerExtra, {
                selectRowKeys,
                selectedRows,
                runMutation,
                pendingIds,
                getList: fetchData,
                onStatusChange: updateStatus,
                clearSelection,
              })}
            <TableColumnSelect
              options={buildColumnOptions(defaultColumnsConfigs, t)}
              value={visibleColumns}
              onChange={setVisibleColumns}
              sortable={false}
              showAll
              buttonText={readonly ? undefined : ''}
              buttonSize='middle'
            />
          </>
        }
      >
        <EnhancedTable
          size='small'
          rowKey='id'
          tableLayout='auto'
          scroll={{ x: 'max-content' }}
          showSorterTooltip={false}
          pagination={{ ...pagination, current }}
          onChange={(pag) => {
            setCurrent(pag.current || 1);
            history.replace({ pathname: location.pathname, search: setPageInSearch(location.search, pag.current || 1) });
          }}
          loading={loading}
          dataSource={filterData()}
          locale={emptyText ? { emptyText } : undefined}
          rowSelection={
            showRowSelection
              ? {
                  selectedRowKeys: selectedRows.map((item) => item.id),
                  onChange: (selectedRowKeys: React.Key[], selectedRows: AlertRuleType<any>[]) => {
                    setSelectRowKeys(selectedRowKeys);
                    setSelectedRows(selectedRows);
                  },
                  // 灭火图 / 北极星规则不参与批量修改、批量删除等操作
                  getCheckboxProps: (record) => ({
                    disabled: isProductRule(record),
                  }),
                }
              : undefined
          }
          columns={columns.filter((col) => {
            if (col.dataIndex === 'operator') return true;
            return visibleColumns.includes(col.dataIndex as string);
          })}
          columnResize={readonly ? undefined : { widths: columnWidths, onChange: setColumnWidths }}
          rowActions={
            readonly
              ? undefined
              : (record: any) => {
                  const anomalyEnabled = _.get(record, ['rule_config', 'anomaly_trigger', 'enable']);
                  // 灭火图 / 北极星规则的修改、执行记录、克隆、删除都在各自产品里完成，列表只读
                  const productRule = isProductRule(record);
                  const productRuleTooltip = productRule ? t('product_rule_readonly_tip') : undefined;
                  return {
                    inline: _.compact([
                      {
                        key: 'clone',
                        icon: 'copy',
                        text: t('common:btn.clone'),
                        disabled: productRule,
                        tooltip: productRuleTooltip,
                        onClick: () => {
                          window.open(`/alert-rules/edit/${record.id}?mode=clone`, '_blank');
                        },
                      },
                      {
                        key: 'eval_records',
                        icon: 'history',
                        text: t('eval_records.btn'),
                        disabled: productRule,
                        tooltip: productRuleTooltip,
                        onClick: () => {
                          setEvalRecordsDrawerProps((prev) => ({
                            ...prev,
                            visible: true,
                            title: record.name,
                            rid: record.id,
                          }));
                        },
                      },
                      !productRule && record.cate === 'prometheus' && anomalyEnabled === true
                        ? {
                            key: 'brain',
                            icon: 'ai',
                            text: t('brain_result_btn'),
                            onClick: () => {
                              window.open(`/alert-rules/brain/${record.id}`, '_self');
                            },
                          }
                        : undefined,
                      {
                        key: 'delete',
                        icon: 'delete',
                        text: t('common:btn.delete'),
                        danger: true,
                        disabled: productRule || record.disabled === 0,
                        tooltip: productRule ? productRuleTooltip : record.disabled === 0 ? t('common:delete_disable_first') : undefined,
                        onClick: () => {
                          Modal.confirm({
                            title: t('common:confirm.delete_with_name', { name: record.name?.trim() || `#${record.id}` }),
                            onOk: () => {
                              deleteStrategy([record.id], record.group_id).then(() => {
                                message.success(t('common:success.delete'));
                                fetchData();
                              });
                            },
                            onCancel() {},
                          });
                        },
                      },
                    ]) as any,
                    menu: canViewAudits
                      ? [
                          {
                            key: 'audit',
                            icon: 'view' as const,
                            text: t('common:btn.view_operation_history'),
                            collapsed: true,
                            onClick: () => openAuditHistory('alert_rule', record.id),
                          },
                        ]
                      : [],
                  };
                }
          }
          actionColumn={{ title: t('common:table.operations'), width: 64 }}
        />
      </ListPage>
      <EventsDrawer {...eventsDrawerProps} />
      <EvalRecordsDrawer {...evalRecordsDrawerProps} />
    </>
  );
}
