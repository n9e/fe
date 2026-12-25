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
import React from 'react';
import { Form, Input, InputNumber, Button, Select, Row, Col } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { SIZE } from '@/utils/constant';
import { Panel } from '../../Components/Collapse';
import ColorPicker from '../../../Components/ColorPicker';
import { IThresholds } from '../../../types';

interface Props {
  hideBase?: boolean;
  preNamePrefix?: (string | number)[];
  namePrefix?: (string | number)[];
  initialValue?: IThresholds['steps'];
  showMode?: boolean;
  showStyle?: boolean;
  isActive?: boolean;
}

export default function index(props: Props) {
  const { hideBase } = props;
  const { t } = useTranslation('dashboard');
  const { preNamePrefix = [], namePrefix = ['options'], initialValue, showMode = false, showStyle = false, isActive = true } = props;

  return (
    <Panel header={t('panel.options.thresholds.title')} isActive={isActive}>
      <Row gutter={SIZE}>
        <Col span={12}>
          {showMode && (
            <Form.Item
              name={[...namePrefix, 'thresholds', 'mode']}
              label={t('panel.options.thresholds.mode.label')}
              tooltip={t('panel.options.thresholds.mode.tip')}
              initialValue='absolute'
            >
              <Select
                options={[
                  {
                    label: t('panel.options.thresholds.mode.absolute'),
                    value: 'absolute',
                  },
                  {
                    label: t('panel.options.thresholds.mode.percentage'),
                    value: 'percentage',
                  },
                ]}
              />
            </Form.Item>
          )}
        </Col>
        <Col span={12}>
          {showStyle && (
            <Form.Item name={[...namePrefix, 'thresholdsStyle', 'mode']} label={t('panel.options.thresholdsStyle.label')}>
              <Select
                options={[
                  {
                    label: t('panel.options.thresholdsStyle.off'),
                    value: 'off',
                  },
                  {
                    label: t('panel.options.thresholdsStyle.line'),
                    value: 'line',
                  },
                  {
                    label: t('panel.options.thresholdsStyle.dashed'),
                    value: 'dashed',
                  },
                  {
                    label: t('panel.options.thresholdsStyle.line+area'),
                    value: 'line+area',
                  },
                  {
                    label: t('panel.options.thresholdsStyle.dashed+area'),
                    value: 'dashed+area',
                  },
                ]}
              />
            </Form.Item>
          )}
        </Col>
      </Row>
      <Form.List name={[...namePrefix, 'thresholds', 'steps']} initialValue={initialValue}>
        {(fields, { add, remove }) => (
          <>
            <Button
              className='mb-4'
              style={{ width: '100%' }}
              onClick={() => {
                add(
                  {
                    color: 'red-9',
                    value: 0,
                    type: '', // 只是为了不让合并默认值的时候被覆盖
                  },
                  0,
                );
              }}
            >
              {t('panel.options.thresholds.btn')}
            </Button>
            {fields.map(({ key, name, ...restField }) => {
              return (
                <Form.Item key={key} shouldUpdate noStyle>
                  {({ getFieldValue }) => {
                    const type = getFieldValue([...preNamePrefix, ...namePrefix, 'thresholds', 'steps', name, 'type']);
                    const width = type === 'base' ? 'calc(100% - 32px)' : 'calc(100% - 82px)';

                    return (
                      <div
                        style={{
                          display: hideBase && type === 'base' ? 'none' : 'block',
                        }}
                      >
                        <Input.Group key={key} compact style={{ marginBottom: 5 }}>
                          <Form.Item noStyle {...restField} name={[name, 'color']}>
                            <ColorPicker builtin />
                          </Form.Item>
                          <Form.Item noStyle {...restField} name={[name, 'type']} hidden>
                            <div />
                          </Form.Item>
                          <Form.Item noStyle {...restField} name={[name, 'value']}>
                            <InputNumber style={{ width }} disabled={type === 'base'} placeholder={type === 'base' ? t('panel.options.thresholds.base') : type} />
                          </Form.Item>
                          {type === 'base' ? null : (
                            <Button
                              style={{ width: 50 }}
                              icon={<DeleteOutlined />}
                              onClick={() => {
                                remove(name);
                              }}
                            />
                          )}
                        </Input.Group>
                      </div>
                    );
                  }}
                </Form.Item>
              );
            })}
          </>
        )}
      </Form.List>
    </Panel>
  );
}
