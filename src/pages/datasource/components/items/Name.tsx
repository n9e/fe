import React from 'react';
import { Form } from 'antd';
import { useTranslation } from 'react-i18next';

import TrimInput from '@/components/TrimInput';
import { IS_PLUS } from '@/utils/constant';

import { FormSection } from '../FormLayout';

export default function Name() {
  const { t } = useTranslation('datasourceManage');
  return (
    <FormSection title={t('name')}>
      <Form.Item label={t('form.name')} name='name' rules={[{ required: true }, { min: 3, message: t('form.name_msg2') }]}>
        <TrimInput />
      </Form.Item>
      {IS_PLUS && (
        <Form.Item label={t('form.identifier')} name='identifier'>
          <TrimInput />
        </Form.Item>
      )}
    </FormSection>
  );
}
