import React from 'react';
import { Input, Form } from 'antd';
import { useTranslation } from 'react-i18next';

import { FormSection } from '../FormLayout';

export default function Description() {
  const { t } = useTranslation('datasourceManage');
  return (
    <FormSection title={<label htmlFor='description'>{t('form.description')}</label>}>
      <Form.Item name='description' rules={[]}>
        <Input.TextArea rows={4} showCount maxLength={500} />
      </Form.Item>
    </FormSection>
  );
}
