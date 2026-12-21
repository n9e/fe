import React, { createContext, useContext, useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { Alert, Button, Card, Col, Form, Input, message, Row, Select, Space } from 'antd';
import { Sparkles, ChevronsUpDown, ChevronsDownUp, PanelRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useHistory, useParams, useLocation } from 'react-router-dom';
import _ from 'lodash';

import { CommonStateContext } from '@/App';
import AffixWrapper from '@/components/AffixWrapper';
import DataSourceTypeList from '@/components/DataSourceSelection/DataSourceTypeList';
import KVTagSelect, { validatorOfKVTagSelect } from '@/components/KVTagSelect';
import { allCates, getCateByValue, getCateDisplayLabel } from '@/components/AdvancedWrap/utils';
import { addStrategy, EditStrategy } from '@/services/warning';
import { scrollToFirstError } from '@/utils';
import { IS_PLUS } from '@/utils/constant';
import { getPageFromSearch } from '@/utils/urlPage';
import RouterPrompt from '@/components/RouterPrompt';

import { defaultValues } from '../Form/constants';
import { processFormValues, processInitialValues, getDefaultValuesByCate } from '../Form/utils';
import SectionCard, { SectionItem } from './components/SectionCard';
import Sidebar from './components/Sidebar';
import TestFireModal from './components/TestFireModal';
import DatasourceValueSelect from './components/DatasourceValueSelect';
import Host from './Rule/Host';
import Rule from './Rule';
import PipelineConfigsNG, { PipelineConfigsNGRef } from './PipelineConfigsNG';
import Effective from './Effective';
import Notify from './Notify';
import useScrollSync from './utils/useScrollSync';
import shouldShowAdvancedSettings from './utils/shouldShowAdvancedSettings';
import { FormNGDataProvider, useFormNGData } from './context';

import './style.less';

// @ts-ignore
import NotifyExtraNG from 'plus:/parcels/AlertRule/NotifyExtraNG';

interface IProps {
  type?: number; // 空: 新增 1:编辑 2:克隆 3:查看
  initialValues?: any;
  editable?: boolean;
  lockDatasourceType?: boolean;
  onCancel?: () => void;
  onSuccess?: () => void;
}

export const FormStateContext = createContext({
  disabled: false,
  type: undefined as number | undefined,
});

function AdvancedSettingsSection(props: {
  advancedItem?: SectionItem;
  sectionKeys: string[];
  sectionRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  expandSignal?: { key: string; ts: number } | null;
  toggleAllSignal?: { action: 'expand' | 'collapse'; ts: number } | null;
}) {
  const { notifyChannels: contactList, teams: notifyGroups } = useFormNGData();

  if (!props.advancedItem) return null;

  return (
    <NotifyExtraNG
      advancedItem={props.advancedItem}
      sectionKeys={props.sectionKeys}
      sectionRefs={props.sectionRefs}
      contactList={contactList}
      notifyGroups={notifyGroups}
      expandSignal={props.expandSignal}
      toggleAllSignal={props.toggleAllSignal}
    />
  );
}

export default function FormNG(props: IProps) {
  const { type, initialValues, editable = true, lockDatasourceType = false, onCancel, onSuccess } = props;
  const history = useHistory();
  const location = useLocation<{ fromEmbeddedRules?: boolean }>();
  const { bgid } = useParams<{ bgid: string }>();
  const { t, i18n } = useTranslation('alertRules');

  const { busiGroups, datasourceCateOptions, groupedDatasourceList, reloadGroupedDatasourceList, licenseRulesRemaining } = useContext(CommonStateContext);
  const disabled = type === 3;

  const [form] = Form.useForm();
  const prod = Form.useWatch('prod', form);
  const cate = Form.useWatch('cate', form);
  const notifyVersion = Form.useWatch('notify_version', form);
  const showAdvanced = shouldShowAdvancedSettings(notifyVersion, cate);
  const datasourceless = !!getCateByValue(cate)?.datasourceless;
  const [sidebarVisible, setSidebarVisible] = useState(() => localStorage.getItem('alert_rule_form_ng_sidebar_visible') !== 'false');

  const alertDatasourceCates = useMemo(() => {
    const filteredCates = datasourceCateOptions.filter((item) => !!item.alertRule && (item.alertPro ? IS_PLUS : true));
    const sortedCateValues = [
      'prometheus',
      'ck',
      'influxdb',
      'loki',
      'doris',
      'mysql',
      'oracle',
      'redshift',
      'pgsql',
      'victorialogs',
      'elasticsearch',
      'opensearch',
      'aliyun-sls',
      'tencent-cls',
      'volc-tls',
      'guance',
      'huawei-lts',
      'bce-bls',
      'tdengine',
      'cloudwatch',
      'cloudwatchlogs',
      'gcm',
    ];
    const sortedCates = _.sortBy(filteredCates, (item) => {
      const index = sortedCateValues.indexOf(item.value);
      return index === -1 ? 999 : index;
    });
    // datasourceCateOptions 只含已有数据源实例的类型，不需要数据源的类型（如商业版 AI 应用）从全量类型里补上
    const datasourcelessCates = allCates.filter((item) => item.datasourceless && item.alertRule && (item.alertPro ? IS_PLUS : true));

    return [
      ...sortedCates,
      ...datasourcelessCates,
      {
        value: 'host',
        label: 'Host',
        type: ['host'],
        alertRule: true,
        alertPro: false,
        logo: '/image/logos/host.png',
      },
    ];
  }, [datasourceCateOptions]);

  const alertDatasourceTypes = useMemo(
    () =>
      alertDatasourceCates.map((item) => ({
        value: item.value,
        label: getCateDisplayLabel(item, i18n.language),
        icon: <img src={item.logo} alt='' className='h-[18px] w-[18px] object-contain' />,
      })),
    [alertDatasourceCates, i18n.language],
  );

  useEffect(() => {
    localStorage.setItem('alert_rule_form_ng_sidebar_visible', String(sidebarVisible));
  }, [sidebarVisible]);

  const sections = useMemo(() => {
    const showRuleHelp = prod === 'metric' && cate === 'prometheus';
    const allSections: SectionItem[] = [
      {
        key: 'basic',
        title: t('basic_configs'),
        description: t('name_severities_appendtags'),
        tag: 'default',
        helpDoc: {
          documentPath: 'https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/alert-notify/rules/alert-rules/alert-basic-conf/',
        },
      },
      {
        key: 'datasource',
        title: t('datasource_configs'),
        description: t('datasource_configs_desc'),
        tag: 'core',
      },
      {
        key: 'rule',
        title: t('rule_configs'),
        description: t('rule_configs_desc'),
        tag: 'core',
        ...(showRuleHelp
          ? {
              helpDoc: {
                documentPath: 'https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/alert-notify/rules/alert-rules/query-data/promethues/',
              },
            }
          : {}),
      },
      {
        key: 'notify',
        title: t('notify_configs'),
        description: t('notify_configs_desc'),
        tag: 'recommended',
      },
      {
        key: 'effective',
        title: t('effective_configs'),
        description: t('effective_configs_desc'),
        tag: 'optional',
        helpDoc: {
          documentPath: 'https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/alert-notify/rules/alert-rules/effective-configuration/',
        },
      },
      {
        key: 'pipeline',
        title: t('pipeline_configuration_ng.title'),
        description: t('pipeline_configuration_ng.desc'),
        tag: 'optional',
      },
      {
        key: 'advanced',
        title: t('alertRules_extra:advanced_title'),
        description: t('alertRules_extra:advanced_title_desc'),
        tag: 'optional',
      },
    ];
    return IS_PLUS && showAdvanced ? allSections : allSections.filter((s) => s.key !== 'advanced');
  }, [i18n.language, showAdvanced, prod, cate]);
  const sectionKeys = useMemo(() => sections.map((s) => s.key), [sections]);
  const sectionMap = useMemo(() => _.keyBy(sections, 'key') as Record<string, SectionItem | undefined>, [sections]);

  // 数据源类型切换草稿（按 cate 维度保存 rule_config + 数据源配置）
  const cateDraftRef = useRef<Record<string, any>>({});
  const cateRef = useRef<string>();

  // 未保存变更检测
  const [allowedLeave, setAllowedLeave] = useState(true);
  const routerPromptRef = useRef<any>(null);
  const initialFormValuesRef = useRef<any>(null);
  const isProgrammaticUpdate = useRef(false);
  const allowNextRouteRef = useRef(false);

  const updateAllowedLeave = useCallback(
    (values?: any) => {
      if (!initialFormValuesRef.current) return;

      const currentValues = values || form.getFieldsValue(true);
      const isSameAsInitial = _.isEqual(currentValues, initialFormValuesRef.current);
      if (!isSameAsInitial) {
        allowNextRouteRef.current = false;
      }
      setAllowedLeave(isSameAsInitial);
    },
    [form],
  );

  const saveCateDraft = useCallback(
    (draftCate?: string) => {
      if (!draftCate) return;

      const currentValues = form.getFieldsValue(true);
      cateDraftRef.current[draftCate] = _.cloneDeep(_.pick(currentValues, ['rule_config', 'datasource_value', 'datasource_values', 'datasource_queries']));
    },
    [form],
  );

  const pipelineConfigsRef = React.useRef<PipelineConfigsNGRef>(null);
  const scroll = useScrollSync(sections);

  const leaveAfterSave = useCallback(() => {
    allowNextRouteRef.current = true;
    setAllowedLeave(true);
    if (onSuccess) {
      onSuccess();
      return;
    }
    // 新增/编辑保存后回列表第一页（不带 page 参数，URL 默认第一页）
    history.push('/alert-rules');
  }, [history, onSuccess]);

  const handleCheck = (values) => {
    if (values.cate === 'prometheus') {
      if (values.rule_config.checked && values.prod === 'anomaly') {
        message.warning(t('validate_metric_msg'));
        return false;
      }
    } else if (type !== 1) {
      if (licenseRulesRemaining === 0 && values.prod === 'anomaly') {
        message.error(t('smart_rule_limit_msg'));
        return false;
      }
    }
    return true;
  };

  const checkBeforeSave = (values) => {
    if (!handleCheck(values)) return false;
    return !pipelineConfigsRef.current?.checkUnsavedAndNotify();
  };

  const handleMessage = (res) => {
    if (type === 1) {
      if (res.err) {
        message.error(res.error);
      } else {
        message.success(t('common:success.modify'));
        leaveAfterSave();
      }
    } else {
      const { dat } = res;
      let errorNum = 0;
      const msg = Object.keys(dat).map((key) => {
        dat[key] && errorNum++;
        return dat[key];
      });

      if (!errorNum) {
        message.success(`${type === 2 ? t('common:success.clone') : t('common:success.add')}`);
        leaveAfterSave();
      } else {
        message.error(t(msg));
      }
    }
  };

  useEffect(() => {
    isProgrammaticUpdate.current = true;

    if (type === 1 || type === 2 || type === 3 || !_.isEmpty(initialValues)) {
      const processed = processInitialValues(initialValues);
      form.setFieldsValue(processed);

      // 初始化 cate 草稿
      if (processed?.cate) {
        cateRef.current = processed.cate;
        cateDraftRef.current[processed.cate] = _.cloneDeep(_.pick(processed, ['rule_config', 'datasource_value', 'datasource_values', 'datasource_queries']));
      }

      initialFormValuesRef.current = _.cloneDeep(processed);
    } else {
      const newValues = {
        ...defaultValues,
        group_id: Number(bgid),
      };
      if (_.find(datasourceCateOptions, { value: 'prometheus' })) {
        newValues.prod = 'metric';
        newValues.cate = 'prometheus';
      } else if (datasourceCateOptions.length) {
        newValues.prod = datasourceCateOptions[0].type[0];
        newValues.cate = datasourceCateOptions[0].value;
      } else {
        newValues.prod = 'host';
        newValues.cate = 'host';
      }
      form.setFieldsValue(newValues);
      cateRef.current = newValues.cate;
      initialFormValuesRef.current = _.cloneDeep(newValues);
    }

    isProgrammaticUpdate.current = false;
  }, [initialValues]);

  // 表单变更追踪
  const onValuesChange = useCallback(
    (_changedValues: any, allValues: any) => {
      if (isProgrammaticUpdate.current) return;

      updateAllowedLeave(allValues);
    },
    [updateAllowedLeave],
  );

  return (
    <FormStateContext.Provider
      value={{
        disabled,
        type,
      }}
    >
      <Form form={form} layout='vertical' disabled={disabled} className='h-full n9e-alert-rule-form-ng-container' onValuesChange={onValuesChange}>
        <FormNGDataProvider configuredTeams={initialValues?.notify_groups_obj}>
          <div className='flex h-full min-h-0 overflow-hidden bg-fc-50'>
            <div
              className='flex-1 min-w-0 h-full best-looking-scroll'
              ref={scroll.containerRef}
              onScroll={scroll.handleScroll}
              onWheel={scroll.handleUserScroll}
              onTouchMove={scroll.handleUserScroll}
            >
              <div className='w-full max-w-[1200px] mx-auto p-5'>
                <div className='flex items-center justify-end gap-2 mb-4'>
                  <div className='flex items-center gap-2'>
                    <Button
                      onClick={() => {
                        scroll.setSectionCollapsed((prev) => ({
                          ...prev,
                          basic: false,
                          datasource: false,
                          rule: false,
                          pipeline: true,
                          notify: true,
                          effective: true,
                          advanced: true,
                        }));
                      }}
                      className='flex items-center gap-1'
                      size='small'
                      icon={<Sparkles size={12} className='text-error' />}
                    >
                      {t('form_ng.collapse_core_only')}
                    </Button>
                    {(() => {
                      const visibleKeys = sections.map((s) => s.key);
                      const allExpanded = visibleKeys.every((k) => scroll.sectionCollapsed[k] === false);
                      return (
                        <Button
                          onClick={() => {
                            scroll.setSectionCollapsed((prev) => {
                              const anyCollapsed = visibleKeys.some((k) => prev[k] === true);
                              const next = {};
                              for (const k of visibleKeys) {
                                next[k] = anyCollapsed ? false : true;
                              }
                              return { ...prev, ...next };
                            });
                            scroll.setToggleAllSignal({ action: allExpanded ? 'collapse' : 'expand', ts: Date.now() });
                          }}
                          className='flex items-center gap-1'
                          size='small'
                          icon={allExpanded ? <ChevronsDownUp size={12} /> : <ChevronsUpDown size={12} />}
                        >
                          {allExpanded ? t('form_ng.collapse_collapse_all') : t('form_ng.collapse_expand_all')}
                        </Button>
                      );
                    })()}
                    <Button
                      onClick={() => {
                        setSidebarVisible((prev) => !prev);
                      }}
                      className='flex items-center gap-1'
                      size='small'
                      icon={<PanelRight size={12} />}
                    >
                      {sidebarVisible ? t('form_ng.collapse_sidebar') : t('form_ng.expand_sidebar')}
                    </Button>
                  </div>
                </div>
                {editable === false && <Alert type='warning' message={t('expired')} className='mb-4' />}
                <Form.Item name='disabled' hidden>
                  <div />
                </Form.Item>
                <Form.Item name='prod' hidden>
                  <div />
                </Form.Item>
                <Form.Item name='cate' hidden>
                  <div />
                </Form.Item>

                <SectionCard
                  item={sectionMap.basic!}
                  index={sectionKeys.indexOf('basic')}
                  collapsed={scroll.sectionCollapsed.basic}
                  setCollapsed={(collapsed) => scroll.setSectionCollapsed((prev) => ({ ...prev, basic: collapsed }))}
                  sectionRef={(node) => {
                    scroll.sectionRefs.current.basic = node;
                  }}
                >
                  <Row gutter={16}>
                    <Col xs={24} lg={8}>
                      <Form.Item label={t('name')} name='name' rules={[{ required: true }]}>
                        <Input placeholder={t('name_placeholder')} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} lg={8}>
                      <Form.Item label={t('group_id')} name='group_id' rules={[{ required: true }]}>
                        <Select
                          disabled
                          placeholder={t('group_id_placeholder')}
                          options={_.map(busiGroups, (item) => ({
                            label: item.name,
                            value: item.id,
                          }))}
                          showSearch
                          optionFilterProp='label'
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} lg={8}>
                      <Form.Item label={t('append_tags')} name='append_tags' rules={[validatorOfKVTagSelect]} tooltip={t('append_tags_note_tip')}>
                        <KVTagSelect />
                      </Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Form.Item label={t('note')} name='note' className='mb-0'>
                        <Input.TextArea placeholder={t('note_placeholder')} autoSize={{ minRows: 3, maxRows: 6 }} />
                      </Form.Item>
                    </Col>
                  </Row>
                </SectionCard>

                <SectionCard
                  item={sectionMap.datasource!}
                  index={sectionKeys.indexOf('datasource')}
                  collapsed={scroll.sectionCollapsed.datasource}
                  setCollapsed={(collapsed) => scroll.setSectionCollapsed((prev) => ({ ...prev, datasource: collapsed }))}
                  sectionRef={(node) => {
                    scroll.sectionRefs.current['datasource'] = node;
                  }}
                >
                  <Form.Item label={t('form_ng.cate')} name='cate' rules={[{ required: true }]}>
                    <DataSourceTypeList
                      types={alertDatasourceTypes}
                      disabled={disabled || lockDatasourceType}
                      showLabel={false}
                      onChange={(val) => {
                        const record = _.find(alertDatasourceCates, { value: val });
                        if (!record) return;
                        const { type } = record;
                        const curProd = type[0];
                        const prevCate = cateRef.current || cate;

                        // 保存当前 cate 的草稿（rule_config + 数据源配置）
                        saveCateDraft(prevCate);

                        // 构建新值
                        const newValues: Record<string, any> = getDefaultValuesByCate(curProd, val) || {};
                        newValues.datasource_values = undefined;
                        // 清理旧 cate 的数据源残留：datasource_ids 是无 UI 绑定的 Deprecated 字段，
                        // 不清会带着旧数据源 id 提交；datasource_value 是 prometheus 预览用字段
                        newValues.datasource_ids = undefined;
                        newValues.datasource_value = undefined;

                        // 如果有该 cate 的草稿，恢复
                        if (cateDraftRef.current[val]) {
                          const draft = _.cloneDeep(cateDraftRef.current[val]);
                          newValues.rule_config = draft.rule_config;
                          newValues.datasource_value = draft.datasource_value;
                          newValues.datasource_values = draft.datasource_values;
                          newValues.datasource_queries = draft.datasource_queries;
                        }

                        isProgrammaticUpdate.current = true;
                        form.setFieldsValue(newValues);
                        // setFieldsValue 对数组按索引 merge，重置用的空 values:[] 盖不掉旧值
                        //（旧 cate 选中的数据源 id 会残留），这里对 datasource_queries 强制整体替换
                        form.setFields([{ name: 'datasource_queries', value: newValues.datasource_queries }]);
                        isProgrammaticUpdate.current = false;
                        cateRef.current = val;
                        updateAllowedLeave();
                      }}
                    />
                  </Form.Item>
                  {prod !== 'host' && !datasourceless && (
                    <DatasourceValueSelect datasourceList={groupedDatasourceList[cate] || []} reloadGroupedDatasourceList={reloadGroupedDatasourceList} showExtra />
                  )}
                </SectionCard>

                <SectionCard
                  item={sectionMap.rule!}
                  index={sectionKeys.indexOf('rule')}
                  collapsed={scroll.sectionCollapsed.rule}
                  setCollapsed={(collapsed) => scroll.setSectionCollapsed((prev) => ({ ...prev, rule: collapsed }))}
                  sectionRef={(node) => {
                    scroll.sectionRefs.current['rule'] = node;
                  }}
                >
                  <Form.Item isListField={false} name={['rule_config', 'inhibit']} valuePropName='checked' noStyle hidden>
                    <div />
                  </Form.Item>
                  {prod === 'host' && <Host />}
                  {prod !== 'host' && <Rule />}
                </SectionCard>

                <Notify
                  item={sectionMap.notify!}
                  sectionKeys={sectionKeys}
                  sectionRefs={scroll.sectionRefs}
                  disabled={disabled}
                  initiallyCollapsed={type === 1 && _.isEmpty(initialValues?.notify_rule_ids)}
                  expandSignal={scroll.expandSignal}
                  toggleAllSignal={scroll.toggleAllSignal}
                />

                <Effective
                  item={sectionMap.effective!}
                  sectionKeys={sectionKeys}
                  sectionRefs={scroll.sectionRefs}
                  initialValues={initialValues ? processInitialValues(initialValues) : defaultValues}
                  expandSignal={scroll.expandSignal}
                  toggleAllSignal={scroll.toggleAllSignal}
                />

                <PipelineConfigsNG
                  item={sectionMap.pipeline!}
                  sectionKeys={sectionKeys}
                  sectionRefs={scroll.sectionRefs}
                  ref={pipelineConfigsRef}
                  initialValues={initialValues ? processInitialValues(initialValues) : defaultValues}
                  expandSignal={scroll.expandSignal}
                  toggleAllSignal={scroll.toggleAllSignal}
                />
                <AdvancedSettingsSection
                  advancedItem={sectionMap.advanced}
                  sectionKeys={sectionKeys}
                  sectionRefs={scroll.sectionRefs}
                  expandSignal={scroll.expandSignal}
                  toggleAllSignal={scroll.toggleAllSignal}
                />
              </div>
              <AffixWrapper>
                <Card size='small' className='affix-bottom-shadow max-w-[1200px] mx-auto'>
                  {!disabled && (
                    <Space>
                      <Button
                        type='primary'
                        onClick={() => {
                          form
                            .validateFields()
                            .then(async () => {
                              const values = form.getFieldsValue(true);
                              if (!checkBeforeSave(values)) return;
                              const data = processFormValues(values) as any;
                              if (type === 1) {
                                const res = await EditStrategy(data, initialValues.group_id, initialValues.id);
                                handleMessage(res);
                              } else {
                                const curBusiId = initialValues?.group_id || Number(bgid);
                                const res = await addStrategy([data], curBusiId);
                                handleMessage(res);
                              }
                            })
                            .catch((err) => {
                              console.error(err);
                              scrollToFirstError();
                            });
                        }}
                        disabled={editable === false}
                      >
                        {t('common:btn.save')}
                      </Button>
                      <TestFireModal bgid={initialValues?.group_id || Number(bgid)} buttonDisabled={editable === false} />
                      {onCancel ? (
                        <Button onClick={onCancel}>{t('common:btn.cancel')}</Button>
                      ) : (
                        <Link to={{ pathname: '/alert-rules', search: `?page=${getPageFromSearch(location.search)}` }}>
                          <Button>{t('common:btn.cancel')}</Button>
                        </Link>
                      )}
                    </Space>
                  )}
                </Card>
              </AffixWrapper>
            </div>
            {sidebarVisible && (
              <Sidebar sections={sections} activeSection={scroll.activeSection} onSectionClick={scroll.scrollToSection} datasourceList={groupedDatasourceList[cate] || []} />
            )}
          </div>
          <RouterPrompt
            ref={routerPromptRef}
            preserveLocation={location.state?.fromEmbeddedRules}
            when={!allowedLeave && !disabled}
            validator={() => allowNextRouteRef.current}
            defaultPath='/alert-rules'
            title={t('form_ng.prompt.title')}
            message={<div style={{ fontSize: 16 }}>{t('form_ng.prompt.message')}</div>}
            footer={[
              <Button key='cancel' onClick={() => routerPromptRef.current?.hidePrompt()}>
                {t('form_ng.prompt.cancelText')}
              </Button>,
              <Button key='discard' type='primary' danger onClick={() => routerPromptRef.current?.redirect()}>
                {t('form_ng.prompt.discardText')}
              </Button>,
              <Button
                key='ok'
                type='primary'
                onClick={async () => {
                  try {
                    await form.validateFields();
                    const values = form.getFieldsValue(true);
                    if (!checkBeforeSave(values)) return;
                    const data = processFormValues(values) as any;
                    let res;
                    if (type === 1) {
                      res = await EditStrategy(data, initialValues.group_id, initialValues.id);
                    } else {
                      const curBusiId = initialValues?.group_id || Number(bgid);
                      res = await addStrategy([data], curBusiId);
                    }
                    if (type === 1 && res.err) {
                      message.error(res.error);
                      return;
                    }
                    if (type !== 1) {
                      const { dat } = res;
                      let errorNum = 0;
                      const msgs = Object.keys(dat).map((key) => {
                        dat[key] && errorNum++;
                        return dat[key];
                      });
                      if (errorNum) {
                        message.error(t(msgs));
                        return;
                      }
                    }
                    setAllowedLeave(true);
                    message.success(type === 1 ? t('common:success.modify') : `${type === 2 ? t('common:success.clone') : t('common:success.add')}`);
                    routerPromptRef.current?.redirect();
                  } catch (err) {
                    console.error(err);
                    routerPromptRef.current?.hidePrompt();
                    scrollToFirstError();
                  }
                }}
              >
                {t('form_ng.prompt.okText')}
              </Button>,
            ]}
          />
        </FormNGDataProvider>
      </Form>
    </FormStateContext.Provider>
  );
}
