import React from 'react';
import { Input, Form } from 'antd';
import { useTranslation } from 'react-i18next';

import { FieldGrid } from '../FormLayout';

export default function BasicAuth() {
  const { t } = useTranslation('datasourceManage');
  return (
    <FieldGrid>
      <Form.Item label={t('form.username')} name={['auth', 'basic_auth_user']}>
        <Input autoComplete='off' />
      </Form.Item>
      <Form.Item label={t('form.password')} name={['auth', 'basic_auth_password']}>
        <Input.Password autoComplete='new-password' />
      </Form.Item>
    </FieldGrid>
  );
}
