import React from 'react';
import { useTranslation } from 'react-i18next';
import { Collapse, Form, Input } from 'antd';

import { NS } from '../../constants';
import AlertScreenshotSettings from './AlertScreenshotSettings';

interface Props {
  ident: 'feishu' | 'feishucard' | 'lark' | 'larkcard';
}

export default function Feishu(props: Props) {
  const { t } = useTranslation(NS);
  const { ident } = props;
  // 后端 RequestConfig 只有 feishu_request_config 这一个字段（feishucard/larkcard 的截图上传也读它），
  // 按 ident 拼出来的 feishucard_/lark_/larkcard_request_config 后端不认识，提交上去会被直接丢掉。
  const names = ['request_config', 'feishu_request_config'];
  const isCard = ident === 'feishucard' || ident === 'larkcard';
  const isLark = ident === 'lark' || ident === 'larkcard';
  const alertShotTip = t(isLark ? 'feishuapp_request_config.lark_alert_shot_tip' : 'feishuapp_request_config.alert_shot_tip');
  const appIdTip = isCard ? t(isLark ? 'feishuapp_request_config.lark_card_app_id_tip' : 'feishuapp_request_config.card_app_id_tip') : alertShotTip;
  const appSecretTip = isCard ? t(isLark ? 'feishuapp_request_config.lark_card_app_secret_tip' : 'feishuapp_request_config.card_app_secret_tip') : alertShotTip;

  const fields = (
    <>
      <Form.Item label={isCard ? 'App ID' : t('feishuapp_request_config.app_id')} tooltip={appIdTip} name={[...names, 'app_id']}>
        <Input />
      </Form.Item>
      <Form.Item label={isCard ? 'App Secret' : t('feishuapp_request_config.app_secret')} tooltip={appSecretTip} name={[...names, 'app_secret']}>
        <Input.Password />
      </Form.Item>
    </>
  );

  if (isCard) {
    return <AlertScreenshotSettings documentPath='/docs/content/flashcat/tool/screenshot/feishucard/'>{fields}</AlertScreenshotSettings>;
  }

  return (
    <Collapse ghost className='n9e-collapse-advanced-settings'>
      <Collapse.Panel key='advanced' header={t('advanced_settings')} forceRender>
        {fields}
      </Collapse.Panel>
    </Collapse>
  );
}
