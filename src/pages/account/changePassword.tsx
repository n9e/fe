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
import React, { useContext } from 'react';
import { CommonStateContext } from '@/App';
import { Form, Input, Button, message } from 'antd';
import { getRSAConfig, UpdatePwd } from '@/services/login';
import { useTranslation } from 'react-i18next';
import { rsaEncryptPassword } from '@/utils/rsa';
import PasswordPolicyHint from '@/pages/siteSettings/PasswordPolicyHint';
import { refreshPasswordPolicyHints } from '@/pages/siteSettings/passwordPolicy';

export default function ChangePassword() {
  const { t } = useTranslation('account');
  const [form] = Form.useForm();
  const { profile } = useContext(CommonStateContext);

  const modifyPassword = async ({ oldpass, newpass }: { oldpass: string; newpass: string }) => {
    try {
      const subject = String(profile.id);
      const [old, next] = await Promise.all([getRSAConfig('change-old', subject), getRSAConfig('change-new', subject)]);
      const authOldpass = old.dat.OpenRSA ? rsaEncryptPassword(oldpass, old.dat) : oldpass;
      const authNewpass = next.dat.OpenRSA ? rsaEncryptPassword(newpass, next.dat) : newpass;
      if (!authOldpass || !authNewpass) {
        message.error(t('siteInfo:passwordPolicy.encryptionFailed'));
        return;
      }
      await UpdatePwd(authOldpass, authNewpass);
      form.resetFields();
      message.success(t('password.changeSuccess'));
    } catch {
      refreshPasswordPolicyHints();
    }
  };

  return (
    <Form form={form} layout='vertical' requiredMark={true} onFinish={modifyPassword}>
      <Form.Item
        label={<span>{t('password.old')}:</span>}
        required
        name='oldpass'
        rules={[
          {
            required: true,
            message: t('password.oldMsg'),
          },
        ]}
      >
        <Input placeholder={t('password.oldMsg')} type='password' autoComplete='current-password' />
      </Form.Item>
      <Form.Item
        label={<span>{t('password.new')}:</span>}
        required
        name='newpass'
        extra={<PasswordPolicyHint />}
        hasFeedback
        validateTrigger='onChange'
        rules={[
          {
            required: true,
            message: t('password.newMsg'),
          },
        ]}
      >
        <Input placeholder={t('password.newMsg')} type='password' autoComplete='new-password' />
      </Form.Item>
      <Form.Item
        label={<span>{t('password.confirm')}: </span>}
        required
        name='newpassagain'
        dependencies={['newpass']}
        hasFeedback
        validateTrigger='onChange'
        rules={[
          {
            required: true,
            message: t('password.confirmMsg'),
          },
          ({ getFieldValue }) => ({
            validator(_, value) {
              if (!value || getFieldValue('newpass') === value) {
                return Promise.resolve();
              }
              return Promise.reject(new Error(t('password.notMatch')));
            },
          }),
        ]}
      >
        <Input placeholder={t('password.confirmMsg')} type='password' autoComplete='new-password' />
      </Form.Item>

      <Form.Item>
        <Button type='primary' htmlType='submit'>
          {t('save')}
        </Button>
      </Form.Item>
    </Form>
  );
}
