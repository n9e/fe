import React, { useState, useEffect, useRef } from 'react';
import { Form, Row, Col, Input, Select, AutoComplete } from 'antd';
import type { SelectProps } from 'antd';
import type { FormListFieldData } from 'antd/lib/form/FormList';
import { PlusCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { getFieldCapabilities } from '@/pages/explorer/Elasticsearch/services';
import InputGroupWithFormItem from '@/components/InputGroupWithFormItem';
import { generateQueryNameByIndex } from '@/components/QueryName/utils';
import { buildESValueFieldOptions } from './utils';

interface IProps {
  prefixField?: FormListFieldData;
  prefixFields?: string[]; // 前缀字段名
  prefixNameField?: string[] | number[]; // 列表字段名
  datasourceValue: number;
  index: string;
  valueRefVisible?: boolean;
}

const numericFunctions = ['avg', 'sum', 'max', 'min', 'p90', 'p95', 'p99'];
const functions = ['count', 'distinct_count', ...numericFunctions, 'rawData'];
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

function MetricFunctionSelect({ fieldPath, nonNumericFields, onChange, ...props }: SelectProps<string> & { fieldPath: (string | number)[]; nonNumericFields?: Set<string> }) {
  const form = Form.useFormInstance();
  const fieldToCheck = useRef<string>();
  useEffect(() => {
    const field = fieldToCheck.current;
    if (!field || !nonNumericFields) return;
    fieldToCheck.current = undefined;
    // The user may have edited the field while its capabilities were loading.
    if (nonNumericFields.has(field) && form.getFieldValue(fieldPath) === field) {
      form.setFields([{ name: fieldPath, value: undefined }]);
    }
  }, [form, fieldPath, nonNumericFields, props.value]);

  return (
    <Select
      {...props}
      style={{ width: '100%' }}
      onChange={(func, option) => {
        fieldToCheck.current = numericFunctions.includes(func) ? form.getFieldValue(fieldPath) : undefined;
        onChange?.(func, option);
      }}
    >
      {functions.map((func) => (
        <Select.Option key={func} value={func}>
          {functionsLabelMap[func]}
        </Select.Option>
      ))}
    </Select>
  );
}

export default function index({ prefixField = {} as FormListFieldData, prefixFields = [], prefixNameField = [], datasourceValue, index, valueRefVisible = true }: IProps) {
  const { t } = useTranslation('datasource');
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<ReturnType<typeof buildESValueFieldOptions>>();
  const restPrefixField = _.omit(prefixField, 'key');

  useEffect(() => {
    setOptions(undefined);
    if (!datasourceValue || !index) return;
    let active = true;
    const timer = setTimeout(() => {
      getFieldCapabilities(datasourceValue, index)
        .then((fields) => {
          if (!active) return;
          setOptions(buildESValueFieldOptions(fields));
        })
        .catch(() => {
          if (active) setOptions(undefined);
        });
    }, 500);
    return () => {
      active = false;
      clearTimeout(timer);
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
                                  <MetricFunctionSelect
                                    fieldPath={[...prefixFields, ...prefixNameField, 'query', 'values', field.name, 'field']}
                                    nonNumericFields={options?.nonNumericFields}
                                    onChange={(val) => {
                                      setSearch('');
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
                                  />
                                </Form.Item>
                              </Input.Group>
                            </Col>
                            {func !== 'count' && func !== 'rawData' && (
                              <Col span={12}>
                                <InputGroupWithFormItem label='Field key' labelWidth={80}>
                                  <Form.Item {...restField} name={[field.name, 'field']} rules={[{ required: true, message: t('dashboard:query.es.field_key_msg') }]}>
                                    <AutoComplete
                                      options={_.filter(func === 'distinct_count' ? options?.distinctCountOptions : options?.numericOptions, (item) => {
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
