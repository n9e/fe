import React from 'react';
import { useTranslation } from 'react-i18next';
import { Form, Input } from 'antd';

import { NS } from '../../constants';
import AlertScreenshotSettings from './AlertScreenshotSettings';

export default function Dingtalk() {
  const { t } = useTranslation(NS);
  const names = ['request_config', 'dingtalk_request_config'];

  return (
    <AlertScreenshotSettings documentPath='/docs/content/flashcat/tool/screenshot/dingtalkcard/'>
      <Form.Item label={t('dingtalkapp_request_config.app_key')} tooltip={t('dingtalkapp_request_config.client_id_tip')} name={[...names, 'app_key']}>
        <Input />
      </Form.Item>
      <Form.Item label={t('dingtalkapp_request_config.app_secret')} tooltip={t('dingtalkapp_request_config.client_secret_tip')} name={[...names, 'app_secret']}>
        <Input.Password />
      </Form.Item>
    </AlertScreenshotSettings>
  );
}
