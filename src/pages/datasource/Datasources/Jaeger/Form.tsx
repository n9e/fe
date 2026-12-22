import React from 'react';
import { Form, Select } from 'antd';
import { useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection } from '@/pages/datasource/components/FormLayout';
import Name from '../../components/items/Name';
import HTTP from '../../components/items/HTTP';
import BasicAuth from '../../components/items/BasicAuth';
import SkipTLSVerify from '../../components/items/SkipTLSVerify';
import Headers from '../../components/items/Headers';
import Description from '../../components/items/Description';
import Footer from '../../components/items/Footer';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const { t } = useTranslation('datasourceManage');
  const [form] = Form.useForm();

  return (
    <DatasourceForm form={form} onFinish={onFinish} initialValues={data}>
      <Name />
      <HTTP placeholder='http://localhost:16686' />
      <FormSection title={t('form.auth')}>
        <BasicAuth />
        <SkipTLSVerify />
        <Headers />
      </FormSection>
      <FormSection title={t('form.other')}>
        <Form.Item label={t('form.jaeger.version')} name={['settings', 'version']} rules={[]} initialValue='v3'>
          <Select options={[{ lebel: 'v3', value: 'v3' }]}></Select>
        </Form.Item>
      </FormSection>
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} />
    </DatasourceForm>
  );
}
