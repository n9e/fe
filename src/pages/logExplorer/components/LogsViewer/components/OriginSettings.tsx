/**
 * 日志展示相关选项的组件
 * 包括：是否显示时间字段、是否折行显示、字段展示和顺序等
 */

import React from 'react';
import { useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { useTranslation } from 'react-i18next';
import { Space, Switch, Dropdown, Menu, Modal, Form, Radio, InputNumber, Tooltip, Button } from 'antd';
import _ from 'lodash';
import { SettingOutlined, EyeInvisibleOutlined } from '@ant-design/icons';

import TableColumnSelect from '@/components/TableColumnSelect';

import { DEFAULT_TOP_NUMBER, MAX_TOP_NUMBER, isValidTopNumber, normalizeTopNumber, notifyFieldTopNumberChange } from '../../../utils/useFieldTopNumber';
import { NAME_SPACE } from '../../../constants';
import { OptionsType } from '../types';

export default forwardRef(function OriginSettings(
  props: {
    options: OptionsType;
    updateOptions: (options: any, reload?: boolean) => void;
    fields: string[];
    showDateField?: boolean;
    showMoreSettings?: boolean;
    showPageLoadMode?: boolean;
    showJSONSettings?: boolean;
    showTopNSettings?: boolean;
    showFlattenSettings?: boolean;
    organizeFields?: string[];
    setOrganizeFields?: (value?: string[]) => void;
  },
  ref,
) {
  const { t } = useTranslation(NAME_SPACE);
  const { options, updateOptions, fields, showDateField, showMoreSettings, showJSONSettings, showPageLoadMode, showTopNSettings, showFlattenSettings } = props;

  const [organizeFieldsModalVisible, setOrganizeFieldsModalVisible] = useState(false);
  const [organizeFields, setOrganizeFields] = useState<string[] | undefined>(props.organizeFields);

  const [jsonSettingsModalVisible, setJsonSettingsModalVisible] = useState(false);
  const [jsonSettings, setJsonSettings] = useState({
    jsonDisplaType: options.jsonDisplaType,
    jsonExpandLevel: options.jsonExpandLevel,
  });

  const [pageLoadModeModalVisible, setPageLoadModeModalVisible] = useState(false);
  const [pageLoadMode, setPageLoadMode] = useState(options.pageLoadMode ?? 'pagination');

  const [topNSettingsModalVisible, setTopNSettingsModalVisible] = useState(false);
  const [topNumber, setTopNumber] = useState<number | null>(normalizeTopNumber(options.topNumber));

  const [flattenSettingsModalVisible, setFlattenSettingsModalVisible] = useState(false);
  const [flattenDepth, setFlattenDepth] = useState<number>(options.flattenDepth ?? 1);

  useEffect(() => {
    setJsonSettings({
      jsonDisplaType: options.jsonDisplaType,
      jsonExpandLevel: options.jsonExpandLevel,
    });
    setPageLoadMode(options.pageLoadMode || 'pagination');
    setFlattenDepth(options.flattenDepth ?? 1);
  }, [JSON.stringify(options)]);

  useEffect(() => {
    setOrganizeFields(props.organizeFields);
  }, [props.organizeFields]);

  useImperativeHandle(
    ref,
    () => {
      return {
        setOrganizeFieldsModalVisible(newVisible: boolean) {
          setOrganizeFieldsModalVisible(newVisible);
        },
      };
    },
    [],
  );

  return (
    <>
      <Space>
        {options.logMode === 'origin' && (
          <div className='flex items-center gap-1'>
            {t('logs.settings.breakLine')}{' '}
            <Switch
              size='small'
              checked={options.lineBreak === 'true'}
              onChange={(val) => {
                updateOptions({
                  lineBreak: val ? 'true' : 'false',
                });
              }}
            />
          </div>
        )}
        <div className='flex items-center gap-1'>
          {t('logs.settings.lines')}{' '}
          <Switch
            size='small'
            checked={options.lines === 'true'}
            onChange={(val) => {
              updateOptions({
                lines: val ? 'true' : 'false',
              });
            }}
          />
        </div>
        {showDateField && (
          <div className='flex items-center gap-1'>
            {t('logs.settings.time')}{' '}
            <Switch
              size='small'
              checked={options.time === 'true'}
              onChange={(val) => {
                updateOptions({
                  time: val ? 'true' : 'false',
                });
              }}
            />
          </div>
        )}
        {showMoreSettings && (
          <>
            <Dropdown
              overlay={
                <Menu
                  items={_.concat(
                    [
                      {
                        key: 'organizeFieldsBtn',
                        label: (
                          <a
                            onClick={() => {
                              setOrganizeFieldsModalVisible(true);
                            }}
                          >
                            {t('logs.settings.organizeFields.title')}
                          </a>
                        ),
                      },
                    ],
                    showJSONSettings
                      ? [
                          {
                            key: 'jsonSettingsBtn',
                            label: (
                              <a
                                onClick={() => {
                                  setJsonSettingsModalVisible(true);
                                }}
                              >
                                {t('logs.settings.jsonSettings.title')}
                              </a>
                            ),
                          },
                        ]
                      : [],
                    showPageLoadMode
                      ? [
                          {
                            key: 'pageLoadMode',
                            label: (
                              <a
                                onClick={() => {
                                  setPageLoadModeModalVisible(true);
                                }}
                              >
                                {t('logs.settings.pageLoadMode.title')}
                              </a>
                            ),
                          },
                        ]
                      : [],
                    showTopNSettings
                      ? [
                          {
                            key: 'topN',
                            label: (
                              <a
                                onClick={() => {
                                  setTopNumber(normalizeTopNumber(options.topNumber));
                                  setTopNSettingsModalVisible(true);
                                }}
                              >
                                {t('logs.settings.topNSettings.title')}
                              </a>
                            ),
                          },
                        ]
                      : [],
                    showFlattenSettings
                      ? [
                          {
                            key: 'flattenSettings',
                            label: (
                              <a
                                onClick={() => {
                                  setFlattenSettingsModalVisible(true);
                                }}
                              >
                                {t('logs.settings.flattenSettings.title')}
                              </a>
                            ),
                          },
                        ]
                      : [],
                  )}
                />
              }
              trigger={['click']}
            >
              <Button size='small' type='text' icon={<SettingOutlined />} />
            </Dropdown>
            {!_.isEmpty(organizeFields) && (
              <Tooltip title={t('logs.settings.organizeFields.tip', { fields: _.join(organizeFields, '、') })}>
                <EyeInvisibleOutlined
                  style={{
                    color: '#999',
                  }}
                />
              </Tooltip>
            )}
          </>
        )}
      </Space>
      <Modal
        title={t('logs.settings.organizeFields.title')}
        visible={organizeFieldsModalVisible}
        onOk={() => {
          props.setOrganizeFields?.(organizeFields);
          setOrganizeFieldsModalVisible(false);
        }}
        onCancel={() => {
          setOrganizeFields(props.organizeFields);
          setOrganizeFieldsModalVisible(false);
        }}
      >
        <TableColumnSelect
          options={_.map(fields, (item) => {
            return {
              label: item,
              value: item,
            };
          })}
          value={organizeFields ?? []}
          onChange={(value) => {
            setOrganizeFields(value);
          }}
          sortable
          showDropdown={false}
          maxHeight={400}
          showAll
        />
      </Modal>
      <Modal
        title={t('logs.settings.jsonSettings.title')}
        visible={jsonSettingsModalVisible}
        onOk={() => {
          updateOptions(jsonSettings);
          setJsonSettingsModalVisible(false);
        }}
        onCancel={() => {
          setJsonSettingsModalVisible(false);
        }}
      >
        <Form>
          <Form.Item label={t('logs.settings.jsonSettings.displayMode')}>
            <Radio.Group
              buttonStyle='solid'
              value={jsonSettings.jsonDisplaType}
              onChange={(e) => {
                setJsonSettings({
                  ...jsonSettings,
                  jsonDisplaType: e.target.value,
                });
              }}
            >
              <Radio value='tree'>{t('logs.settings.jsonSettings.displayMode_tree')}</Radio>
              <Radio value='string'>{t('logs.settings.jsonSettings.displayMode_string')}</Radio>
            </Radio.Group>
          </Form.Item>
          {jsonSettings.jsonDisplaType === 'tree' && (
            <Form.Item label={t('logs.settings.jsonSettings.expandLevel')}>
              <InputNumber
                min={1}
                precision={0}
                value={jsonSettings.jsonExpandLevel}
                onChange={(val) => {
                  setJsonSettings({
                    ...jsonSettings,
                    jsonExpandLevel: val,
                  });
                }}
              />
            </Form.Item>
          )}
        </Form>
      </Modal>
      <Modal
        title={t('logs.settings.pageLoadMode.title')}
        visible={pageLoadModeModalVisible}
        onOk={() => {
          updateOptions(
            {
              pageLoadMode,
            },
            true,
          );
          setPageLoadModeModalVisible(false);
        }}
        onCancel={() => {
          setPageLoadModeModalVisible(false);
        }}
      >
        <Form>
          <Form.Item>
            <Radio.Group
              buttonStyle='solid'
              value={pageLoadMode}
              onChange={(e) => {
                setPageLoadMode(e.target.value);
              }}
            >
              <Radio value='pagination'>{t('logs.settings.pageLoadMode.pagination')}</Radio>
              <Radio value='infiniteScroll'>{t('logs.settings.pageLoadMode.infiniteScroll')}</Radio>
            </Radio.Group>
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title={t('logs.settings.topNSettings.title')}
        visible={topNSettingsModalVisible}
        okButtonProps={{ disabled: !isValidTopNumber(topNumber) }}
        onOk={() => {
          if (!isValidTopNumber(topNumber)) return;
          updateOptions({ topNumber });
          notifyFieldTopNumberChange();
          setTopNSettingsModalVisible(false);
        }}
        onCancel={() => {
          setTopNumber(normalizeTopNumber(options.topNumber));
          setTopNSettingsModalVisible(false);
        }}
      >
        <Form>
          <Form.Item extra={t('logs.settings.topNSettings.extra', { max: MAX_TOP_NUMBER, defaultN: DEFAULT_TOP_NUMBER })}>
            <InputNumber<number> className='w-full' min={1} precision={0} max={MAX_TOP_NUMBER} value={topNumber} onChange={setTopNumber} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title={t('logs.settings.flattenSettings.title')}
        visible={flattenSettingsModalVisible}
        onOk={() => {
          updateOptions(
            {
              flattenDepth,
            },
            true,
          );
          setFlattenSettingsModalVisible(false);
        }}
        onCancel={() => {
          setFlattenDepth(options.flattenDepth ?? 1);
          setFlattenSettingsModalVisible(false);
        }}
      >
        <Form>
          <Form.Item label={t('logs.settings.flattenSettings.title')} extra={<span style={{ whiteSpace: 'pre-line' }}>{t('logs.settings.flattenSettings.extra')}</span>}>
            <InputNumber
              className='w-full'
              min={0}
              max={10}
              precision={0}
              value={flattenDepth}
              onChange={(val) => {
                if (typeof val === 'number') {
                  setFlattenDepth(val);
                }
              }}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
});
