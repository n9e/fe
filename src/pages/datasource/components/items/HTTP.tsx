import React from 'react';
import { Form, InputNumber } from 'antd';
import type { FormItemProps } from 'antd';
import { useTranslation } from 'react-i18next';

import TrimInput from '@/components/TrimInput';
import urlNoSpacesRule from '../../utils/urlNoSpacesRule';
import { AddressCard, FormSection } from '../FormLayout';

interface AddressProps {
  label?: string;
  validation?: Pick<FormItemProps, 'rules' | 'dependencies'>;
  placeholder?: string;
  children?: React.ReactNode;
}

export function HTTPAddress({ label = 'URL', validation, placeholder = 'http://localhost:9090', children }: AddressProps) {
  return (
    <AddressCard>
      <Form.Item label={label} name={['http', 'url']} rules={[{ required: true }, urlNoSpacesRule()]} {...validation}>
        <TrimInput placeholder={placeholder} />
      </Form.Item>
      {children}
    </AddressCard>
  );
}

export default function HTTP({ children, placeholder }: { children?: React.ReactNode; placeholder?: string }) {
  const { t } = useTranslation('datasourceManage');
  return (
    <FormSection title='HTTP'>
      {children ?? <HTTPAddress placeholder={placeholder} />}
      <Form.Item label={t('form.timeout')} name={['http', 'timeout']} rules={[{ type: 'number', min: 0 }]} initialValue={10000}>
        <InputNumber style={{ width: '100%' }} controls={false} />
      </Form.Item>
    </FormSection>
  );
}
