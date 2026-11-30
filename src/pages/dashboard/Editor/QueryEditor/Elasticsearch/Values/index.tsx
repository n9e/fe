import React, { useState, useEffect, useRef } from 'react';
import { Form, Row, Col, Input, Select, AutoComplete } from 'antd';
import type { FormListFieldData } from 'antd/lib/form/FormList';
import { PlusCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { useDebounceFn } from 'ahooks';
import { getFullFields } from '@/pages/explorer/Elasticsearch/services';
import InputGroupWithFormItem from '@/components/InputGroupWithFormItem';
import { generateQueryName, generateQueryNameByIndex } from '@/components/QueryName/utils';
import type { ElasticsearchSelectOption } from '../types';
import { buildESValueFieldOptions } from './utils';

interface IProps {
  prefixField?: FormListFieldData;
  prefixFields?: string[]; // 前缀字段名
  prefixNameField?: string[] | number[]; // 列表字段名
  datasourceValue: number;
  index: string;
  valueRefVisible?: boolean;
}

const functions = ['count', 'distinct_count', 'avg', 'sum', 'max', 'min', 'p90', 'p95', 'p99', 'rawData'];
const functionsLabelMap = {
  count: 'count',
  distinct_count: 'distinct_count',
  avg: 'avg',
  sum: 'sum',
  max: 'max',
  min: 'min',
  p90: 'p90',
  p95: 'p95',
  p99: 'p99',
  rawData: 'raw data',
};

export default function index({ prefixField = {} as FormListFieldData, prefixFields = [], prefixNameField = [], datasourceValue, index, valueRefVisible = true }: IProps) {
  const { t } = useTranslation('datasource');
  const [search, setSearch] = useState('');
  const [fieldsOptions, setFieldsOptions] = useState<ElasticsearchSelectOption[]>([]);
  const [allFieldsOptions, setAllFieldsOptions] = useState<ElasticsearchSelectOption[]>([]);
  const requestIdRef = useRef(0);
  const restPrefixField = _.omit(prefixField, 'key');
  const { run, cancel } = useDebounceFn(
    () => {
      const currentRequestId = ++requestIdRef.current;
      getFullFields(datasourceValue, index, {
        includeSubFields: true,
      })
        .then((res) => {
          if (currentRequestId !== requestIdRef.current) return;
          const { numericOptions, distinctCountOptions } = buildESValueFieldOptions(res.allFields);
          setFieldsOptions(numericOptions);
          setAllFieldsOptions(distinctCountOptions);
        })
        .catch(() => {
          if (currentRequestId !== requestIdRef.current) return;
          setFieldsOptions([]);
          setAllFieldsOptions([]);
        });
    },
    {
      wait: 500,
    },
  );

  useEffect(() => {
    if (datasourceValue && index) {
      run();
    } else {
      requestIdRef.current += 1;
      cancel();
      setFieldsOptions([]);
      setAllFieldsOptions([]);
    }
    return () => {
      requestIdRef.current += 1;
      cancel();
    };
  }, [datasourceValue, index]);

  return (
    <Form.List {...restPrefixField} name={[...prefixNameField, 'query', 'values']} initialValue={[{ func: 'count' }]}>
      {(fields, { add, remove }) => (
        <div>
          <Form.Item
            shouldUpdate={(prevValues, curValues) => {
              const preQueryValues = _.get(prevValues, [...prefixFields, ...prefixNameField, 'query', 'values']);
              const curQueryValues = _.get(curValues, [...prefixFields, ...prefixNameField, 'query', 'values']);
              return !_.isEqual(preQueryValues, curQueryValues);
            }}
            noStyle
          >
            {({ getFieldValue }) => {
              const targetQueryValues = getFieldValue([...prefixFields, ...prefixNameField, 'query', 'values']);
              // 当提取日志原文时不可再添加 func
              if (_.get(targetQueryValues, [0, 'func']) === 'rawData') {
                return <div style={{ marginBottom: 8 }}>{t('datasource:es.value')}</div>;
              }
              return (
                <div style={{ marginBottom: 8 }}>
                  {t('datasource:es.value')}{' '}
                  <PlusCircleOutlined
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      add({
                        ref: generateQueryNameByIndex(fields.length),
                        func: functions[0],
                        field: undefined,
                      });
                    }}
                  />
                </div>
              );
            }}
          </Form.Item>

          {fields.map((field, index) => {
            const restField = _.omit(field, 'key');
            return (
              <div key={field.key} style={{ marginBottom: 0 }}>
                <Form.Item {...restField} name={[field.name, 'ref']} hidden>
                  <input type='hidden' />
                </Form.Item>
                <Form.Item shouldUpdate noStyle>
                  {({ getFieldValue, setFields }) => {
                    const func = getFieldValue([...prefixFields, ...prefixNameField, 'query', 'values', field.name, 'func']);
                    return (
                      <Row gutter={10}>
                        <Col flex='auto'>
                          <Row gutter={10}>
                            <Col span={func === 'count' ? 24 : 12}>
                              <Input.Group>
                                {valueRefVisible && <span className='ant-input-group-addon'>{generateQueryNameByIndex(index)}</span>}
                                <Form.Item {...restField} name={[field.name, 'func']}>
                                  <Select
                                    style={{ width: '100%' }}
                                    onChange={(val) => {
                                      if (val === 'rawData') {
                                        setFields([
                                          {
                                            name: [...prefixFields, ...prefixNameField, 'query', 'values'],
                                            value: [
                                              {
                                                func: 'rawData',
                                              },
                                            ],
                                          },
                                          {
                                            name: [...prefixFields, ...prefixNameField, 'query', 'limit'],
                                            value: 100,
                                          },
                                        ]);
                                      }
                                    }}
                                  >
                                    {functions.map((func) => (
                                      <Select.Option key={func} value={func}>
                                        {functionsLabelMap[func]}
                                      </Select.Option>
                                    ))}
                                  </Select>
                                </Form.Item>
                              </Input.Group>
                            </Col>
                            {func !== 'count' && func !== 'rawData' && (
                              <Col span={12}>
                                <InputGroupWithFormItem label='Field key' labelWidth={80}>
                                  <Form.Item {...restField} name={[field.name, 'field']} rules={[{ required: true, message: t('dashboard:query.es.field_key_msg') }]}>
                                    <AutoComplete
                                      options={_.filter(func === 'distinct_count' ? allFieldsOptions : fieldsOptions, (item) => {
                                        if (search) {
                                          return item.value.includes(search);
                                        }
                                        return true;
                                      })}
                                      style={{ width: '100%' }}
                                      onSearch={setSearch}
                                    />
                                  </Form.Item>
                                </InputGroupWithFormItem>
                              </Col>
                            )}
                          </Row>
                        </Col>
                        {fields.length > 1 && (
                          <Col flex='40px'>
                            <div
                              style={{
                                height: 30,
                                display: 'flex',
                                alignItems: 'center',
                                cursor: 'pointer',
                              }}
                              onClick={() => {
                                remove(field.name);
                              }}
                            >
                              <MinusCircleOutlined />
                            </div>
                          </Col>
                        )}
                      </Row>
                    );
                  }}
                </Form.Item>
              </div>
            );
          })}
        </div>
      )}
    </Form.List>
  );
}
