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
import React, { useEffect, useRef, useState } from 'react';
import { Form, Select, Space, Row, Col, Button, Tooltip, Modal, Table } from 'antd';
import { WarningOutlined, MinusCircleOutlined, InfoCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import _ from 'lodash';
import { Link } from 'react-router-dom';

import { getDatasourceBriefList } from '@/services/common';
import { IS_ENT } from '@/utils/constant';
import DatasourceSelectExtra from '@/pages/alertRules/Form/components/DatasourceSelectExtra';
import { DatasourceSelectV3, DatasourceItem } from '@/components/DatasourceSelect';

import { getDatasourcesByQueries } from './services';
import './style.less';

interface IProps {
  datasourceList: DatasourceItem[];
  reloadGroupedDatasourceList: () => void;
  datasourceCate?: string;
  names?: string[];
  required?: boolean;
  disabled?: boolean;
  showExtra?: boolean;
}

const getInvalidDatasourceIds = (ids: number[], fullDatasourceList: any[]) => {
  const invalid = _.filter(ids, (item) => {
    const result = _.find(fullDatasourceList, { id: item });
    if (result) {
      return !result.cluster_name;
    }
  }) as number[];

  return invalid;
};

const isEmptyExactMatchQuery = (queries: any[]) => {
  if (queries.length > 1) {
    return false;
  }

  const firstQuery = queries[0] || {};
  return firstQuery.match_type === 0 && _.isEmpty(firstQuery.values);
};

function Query({ idx, names, field, remove, invalidDatasourceIds, datasourceList, disabled, fields }) {
  const { t } = useTranslation('alertRules');
  const form = Form.useFormInstance();
  const match_type = Form.useWatch([...names, field.name, 'match_type']);

  return (
    <Row gutter={8}>
      {idx > 0 && (
        <Col flex='none'>
          <div className='n9e-alert-rule-ng-datasource-and'>{t('common:and')}</div>
        </Col>
      )}

      <Col flex='200px'>
        <Form.Item {...field} name={[field.name, 'match_type']} initialValue={0}>
          <Select
            disabled={disabled}
            options={[
              {
                label: t('common:datasource.queries.match_type_2'),
                value: 2,
              },
              {
                label: t('common:datasource.queries.match_type_0'),
                value: 0,
              },
              {
                label: (
                  <Space>
                    {t('common:datasource.queries.match_type_1')}
                    <Tooltip
                      title={
                        <Trans
                          i18nKey='common:datasource.queries.match_type_1_tip'
                          components={{
                            br: <br />,
                          }}
                        />
                      }
                    >
                      <InfoCircleOutlined />
                    </Tooltip>
                  </Space>
                ),
                value: 1,
              },
            ]}
            onChange={() => {
              const values = _.cloneDeep(form.getFieldsValue());
              _.set(values, [...names, field.name, 'values'], []);
              form.setFieldsValue(values);
            }}
          />
        </Form.Item>
      </Col>
      {match_type !== 2 && (
        <>
          <Col flex='80px'>
            <Form.Item {...field} name={[field.name, 'op']} initialValue='in'>
              <Select
                disabled={disabled}
                options={[
                  {
                    label: t('common:datasource.queries.op_in'),
                    value: 'in',
                  },
                  {
                    label: t('common:datasource.queries.op_not_in'),
                    value: 'not in',
                  },
                ]}
              />
            </Form.Item>
          </Col>
          <Col flex='auto'>
            <Form.Item
              {...field}
              name={[field.name, 'values']}
              rules={[
                {
                  required: true,
                  message: t('common:datasource.id_required'),
                },
                {
                  validator(rule, value, callback) {
                    if (_.isEmpty(invalidDatasourceIds)) {
                      callback();
                    } else {
                      callback('invalidDatasourceIds');
                    }
                  },
                  message: '', // label 右侧已经显示，这里就不显示 error msg
                },
              ]}
            >
              {match_type === 0 ? (
                <DatasourceSelectV3 datasourceList={datasourceList} disabled={disabled} mode='multiple' style={{ width: '100%' }} />
              ) : (
                <Select
                  disabled={disabled}
                  mode='tags'
                  tokenSeparators={[' ']}
                  open={false}
                  options={_.map(datasourceList, (item) => {
                    return {
                      value: item.id,
                      label: item.name,
                    };
                  })}
                  optionFilterProp='label'
                />
              )}
            </Form.Item>
          </Col>
        </>
      )}
      {fields.length > 1 && (
        <Col flex='none'>
          <MinusCircleOutlined
            className='mt-2'
            onClick={() => {
              remove(field.name);
            }}
          />
        </Col>
      )}
    </Row>
  );
}

export default function index(props: IProps) {
  const { datasourceList, reloadGroupedDatasourceList, datasourceCate, names = ['datasource_queries'], disabled, showExtra } = props;
  const { t } = useTranslation('alertRules');
  const [fullDatasourceList, setFullDatasourceList] = useState<any[]>([]);
  const [datasources, setDatasources] = useState<any[]>([]);
  const [invalidDatasourceIds, setInvalidDatasourceIds] = useState<number[]>([]);
  const form = Form.useFormInstance();
  const datasource_cate = datasourceCate || Form.useWatch(['cate']);
  const datasource_queries = Form.useWatch(names);
  const [previewModalVisible, setPreviewModalVisible] = useState(false);
  const autoDefaultCheckedCateRef = useRef<string>();
  const fetchDatasourceList = () => {
    getDatasourceBriefList().then((res) => {
      setFullDatasourceList(res);
    });
  };

  useEffect(() => {
    if (!_.isEmpty(datasource_queries)) {
      getDatasourcesByQueries({
        datasource_cate,
        datasource_queries,
      }).then((res) => {
        setDatasources(res);
        const datasourceIds = _.map(res, 'id');
        const invalidDatasourceIds = getInvalidDatasourceIds(datasourceIds, fullDatasourceList);
        setInvalidDatasourceIds(invalidDatasourceIds);
        form.setFieldsValue({
          datasource_value: _.head(datasourceIds), // 取第一个数据用于数据预览等地方
          datasource_values: datasourceIds, // 保存所有查询的数据源 id
        });
      });
    }
  }, [datasource_cate, JSON.stringify(datasource_queries), JSON.stringify(fullDatasourceList)]);

  useEffect(() => {
    if (!datasource_cate || _.isEmpty(datasourceList) || autoDefaultCheckedCateRef.current === datasource_cate) {
      return;
    }

    autoDefaultCheckedCateRef.current = datasource_cate;

    if (datasourceList.length !== 1) {
      return;
    }

    const queries = form.getFieldValue(names) || [];
    if (!isEmptyExactMatchQuery(queries)) {
      return;
    }

    const firstQuery = queries[0] || {};
    form.setFieldsValue(
      _.set({}, names, [
        {
          ...firstQuery,
          match_type: 0,
          op: firstQuery.op || 'in',
          values: [datasourceList[0].id],
        },
      ]),
    );
  }, [datasource_cate, JSON.stringify(datasourceList)]);

  useEffect(() => {
    fetchDatasourceList();
  }, []);

  return (
    <>
      <Form.List
        name={names}
        initialValue={[
          {
            match_type: 0,
            op: 'in',
            values: [],
          },
        ]}
      >
        {(fields, { add, remove }) => (
          <div>
            <div>
              <div className='flex justify-between items-center'>
                <Space>
                  <div className='ant-col ant-form-item-label'>
                    <label className='ant-form-item-required'>{t('common:datasource.queries.label')}</label>
                  </div>
                  <Space className='mb-2'>
                    <Button
                      size='small'
                      type='primary'
                      ghost
                      onClick={() => {
                        setPreviewModalVisible(true);
                      }}
                    >
                      {t('common:datasource.preview')}
                    </Button>
                    {!_.isEmpty(invalidDatasourceIds) && (
                      <span style={{ color: '#ff4d4f' }}>
                        <Tooltip
                          overlayClassName='ant-tooltip-with-link'
                          title={
                            <div>
                              {_.map(invalidDatasourceIds, (item) => {
                                const result = _.find(fullDatasourceList, { id: item });
                                if (result) {
                                  let url = `/datasources/edit/${result.plugin_type}/${result.id}`;
                                  if (IS_ENT) {
                                    const cateMap = {
                                      timeseries: 'datasource',
                                      logging: 'logsource',
                                    };
                                    url = `/settings/${cateMap[result.category]}/edit/${result.id}`;
                                    if (result.category === 'logging') {
                                      url = `/settings/${cateMap[result.category]}/edit/${result.plugin_type}/${result.id}`;
                                    }
                                  }
                                  return (
                                    <Link style={{ padding: '0 4px' }} target='_blank' to={url}>
                                      {result.name}
                                    </Link>
                                  );
                                }
                              })}
                            </div>
                          }
                        >
                          <Space>
                            <WarningOutlined />
                            <span>{t('datasourceManage:form.unassociated_clusters')}</span>
                            <a
                              onClick={(e) => {
                                e.preventDefault();
                                fetchDatasourceList();
                              }}
                            >
                              {t('invalid_datasource_reload')}
                            </a>
                          </Space>
                        </Tooltip>
                      </span>
                    )}
                  </Space>
                </Space>
                <Space className='mb-2'>
                  <Tooltip title={t('common:datasource.managePageLink')}>
                    <Button
                      size='small'
                      icon={
                        <span className='inline-flex align-middle'>
                          <ExternalLink size={14} />
                        </span>
                      }
                      href={IS_ENT ? '/settings/source/timeseries' : '/datasources'}
                      target='_blank'
                    />
                  </Tooltip>
                  <Button
                    size='small'
                    icon={
                      <span className='inline-flex align-middle'>
                        <RefreshCw size={14} />
                      </span>
                    }
                    onClick={() => {
                      reloadGroupedDatasourceList();
                    }}
                  />
                  {showExtra && <DatasourceSelectExtra size='small' />}
                </Space>
              </div>
            </div>
            {fields.map((field, index) => {
              return (
                <Query
                  key={field.name}
                  idx={index}
                  names={names}
                  field={field}
                  remove={remove}
                  invalidDatasourceIds={invalidDatasourceIds}
                  datasourceList={datasourceList}
                  disabled={disabled}
                  fields={fields}
                />
              );
            })}
            <Button
              type='dashed'
              className='w-full'
              icon={<PlusOutlined />}
              onClick={() =>
                add({
                  match_type: 0,
                  op: 'in',
                  values: [],
                })
              }
            >
              {t('form_ng.add_datasource_filter')}
            </Button>
          </div>
        )}
      </Form.List>
      <Modal
        visible={previewModalVisible}
        title={t('common:datasource.queries.preview')}
        footer={null}
        onCancel={() => {
          setPreviewModalVisible(false);
        }}
      >
        <Table
          size='small'
          pagination={false}
          rowKey='id'
          columns={[
            {
              title: 'ID',
              dataIndex: 'id',
            },
            {
              title: t('common:datasource.name'),
              dataIndex: 'name',
            },
          ]}
          dataSource={datasources}
        />
      </Modal>
    </>
  );
}
