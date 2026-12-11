import React, { useContext } from 'react';
import { Form, Input, Space, Tooltip, InputNumber } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';

import { NS } from '../../constants';

// Where integrations are created when no Flashduty console address is configured.
const DEFAULT_CONSOLE = 'https://console.flashcat.cloud';

export default function Flashduty() {
  const { t } = useTranslation(NS);
  const names = ['request_config', 'flashduty_request_config'];
  const request_type = Form.useWatch('request_type');
  const isRequired = request_type === 'flashduty';
  const { oncallAddress } = useContext(CommonStateContext);
  const integrationCreateUrl = `${(oncallAddress || DEFAULT_CONSOLE).replace(/\/+$/, '')}/settings/source/alert/add/n9e`;

  return (
    <div
      style={{
        display: request_type === 'flashduty' ? 'block' : 'none',
      }}
    >
      <Form.Item
        label={
          <Space size={4}>
            {t('flashduty_request_config.integration_url')}
            <Tooltip
              className='n9e-ant-from-item-tooltip'
              overlayClassName='ant-tooltip-max-width-600'
              title={t('flashduty_request_config.integration_url_tip', { url: integrationCreateUrl })}
            >
              <QuestionCircleOutlined />
            </Tooltip>
          </Space>
        }
        name={[...names, 'integration_url']}
        rules={[{ required: isRequired }]}
      >
        <Input />
      </Form.Item>
      <Form.Item label={t('flashduty_request_config.proxy')} tooltip={t('flashduty_request_config.proxy_tip')} name={[...names, 'proxy']}>
        <Input />
      </Form.Item>
      <Form.Item label={t('flashduty_request_config.timeout')} name={[...names, 'timeout']}>
        <InputNumber min={0} className='w-full' />
      </Form.Item>
      <Form.Item label={t('flashduty_request_config.retry_times')} name={[...names, 'retry_times']}>
        <InputNumber min={1} className='w-full' />
      </Form.Item>
    </div>
  );
}
