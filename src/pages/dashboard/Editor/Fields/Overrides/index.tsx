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
import { Form, Space, Select, Row, Col, InputNumber } from 'antd';
import { PlusCircleOutlined, MinusCircleOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { Panel } from '../../Components/Collapse';
import Thresholds from '../Thresholds';
import ValueMappings from '../ValueMappings';
import StandardOptions from '../StandardOptions';
import { useGlobalState } from '../../../globalState';
import CellOptions from '../../Options/TableNG/CellOptions';
import { defaultThreshold } from '../../../Renderer/registry/defaults';
import { ITarget } from '../../../types';

interface Props {
  targets: ITarget[];
  matcherNames?: string[];
  defaultMatcherId?: string;
  overrideOptions?: string[];
  activeOptions?: string[];
  showMinMax?: boolean;
}

export function OverrideHeader({ name, showIndex }: { name: number; showIndex: boolean }) {
  const { t } = useTranslation('dashboard');
  const matcherId = Form.useWatch(['overrides', name, 'matcher', 'id']);
  const matcherValue = Form.useWatch(['overrides', name, 'matcher', 'value']);
  const matcherLabel =
    matcherId === 'byFrameRefID' ? t('panel.overrides.matcher.byFrameRefID.option') : matcherId === 'byName' ? t('panel.overrides.matcher.byName.option') : undefined;
  const matcherText = matcherLabel && matcherValue ? `${matcherLabel}: ${matcherValue}` : undefined;

  return (
    <span>
      {t('panel.overrides.title')}
      {showIndex && ` ${name + 1}`}
      {matcherText && <span style={{ marginLeft: 6, color: 'var(--fc-text-4)', fontWeight: 'normal' }}>· {matcherText}</span>}
    </span>
  );
}

export default function index({ targets, matcherNames = ['byFrameRefID', 'byName'], defaultMatcherId = 'byFrameRefID', overrideOptions, activeOptions, showMinMax }: Props) {
  const { t } = useTranslation('dashboard');
  const [tableFields] = useGlobalState('tableFields');
  const namePrefix = ['overrides'];

  return (
    <Form.List name={namePrefix}>
      {(fields, { add, remove }) =>
        fields.map(({ key, name, ...restField }) => {
          return (
            <Panel
              isActive={false}
              key={key}
              isInner
              header={<OverrideHeader name={name} showIndex={fields.length > 1} />}
              extra={
                <Space>
                  <PlusCircleOutlined
                    onClick={() => {
                      add({
                        matcher: {
                          id: defaultMatcherId,
                        },
                      });
                    }}
                  />
                  {fields.length > 1 && (
                    <MinusCircleOutlined
                      onClick={() => {
                        remove(name);
                      }}
                    />
                  )}
                </Space>
              }
            >
              <Row gutter={10}>
                <Col span={12}>
                  <Form.Item
                    label={t('panel.overrides.matcher.id')}
                    tooltip={t('panel.overrides.matcher.id_tip')}
                    {...restField}
                    name={[name, 'matcher', 'id']}
                    initialValue={defaultMatcherId}
                  >
                    <Select
                      allowClear
                      options={_.filter(
                        [
                          {
                            label: t('panel.overrides.matcher.byFrameRefID.option'),
                            value: 'byFrameRefID',
                          },
                          {
                            label: t('panel.overrides.matcher.byName.option'),
                            value: 'byName',
                          },
                        ],
                        (item) => {
                          return _.includes(matcherNames, item.value);
                        },
                      )}
                    ></Select>
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item shouldUpdate noStyle>
                    {({ getFieldValue }) => {
                      const matcherID = getFieldValue([...namePrefix, name, 'matcher', 'id']);
                      if (matcherID === 'byFrameRefID') {
                        return (
                          <Form.Item label={t('panel.overrides.matcher.byFrameRefID.name')} {...restField} name={[name, 'matcher', 'value']}>
                            <Select allowClear>
                              {_.map(targets, (target) => {
                                return (
                                  <Select.Option key={target.refId} value={target.refId}>
                                    {target.refId}
                                  </Select.Option>
                                );
                              })}
                            </Select>
                          </Form.Item>
                        );
                      }
                      if (matcherID === 'byName') {
                        return (
                          <Form.Item label={t('panel.overrides.matcher.byName.name')} {...restField} name={[name, 'matcher', 'value']}>
                            <Select
                              allowClear
                              options={_.map(tableFields, (item) => {
                                return {
                                  label: item,
                                  value: item,
                                };
                              })}
                            />
                          </Form.Item>
                        );
                      }
                    }}
                  </Form.Item>
                </Col>
              </Row>
              {_.includes(overrideOptions, 'custom.width') && (
                <Form.Item label={t('panel.overrides.columnWidth')} {...restField} name={[name, 'properties', 'width']}>
                  <InputNumber min={100} placeholder={t('panel.auto')} style={{ width: '100%' }} />
                </Form.Item>
              )}
              {_.includes(overrideOptions, 'custom.cellOptions') && (
                <Panel header={t('panel.custom.title')} isActive={_.includes(activeOptions, 'custom.cellOptions')}>
                  <CellOptions prefixNamePath={namePrefix} namePath={[name, 'properties', 'cellOptions']} hideWrapText />
                </Panel>
              )}
              {_.includes(overrideOptions, 'thresholds') && (
                <Thresholds
                  preNamePrefix={namePrefix}
                  namePrefix={[name, 'properties']}
                  showMode={_.includes(overrideOptions, 'thresholds_showMode')}
                  showStyle={_.includes(overrideOptions, 'thresholds_showStyle')}
                  initialValue={[defaultThreshold]}
                  isActive={_.includes(activeOptions, 'thresholds')}
                />
              )}
              <ValueMappings preNamePrefix={namePrefix} namePrefix={[name, 'properties', 'valueMappings']} isActive={_.includes(activeOptions, 'valueMappings')} />
              <StandardOptions
                preNamePrefix={namePrefix}
                namePrefix={[name, 'properties', 'standardOptions']}
                showMinMax={showMinMax}
                isActive={_.includes(activeOptions, 'standardOptions')}
              />
            </Panel>
          );
        })
      }
    </Form.List>
  );
}
