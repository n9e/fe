import React, { useRef } from 'react';
import { Form } from 'antd';
import { useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection } from '@/pages/datasource/components/FormLayout';
import Name from '../../components/items/Name';
import HTTP from '../../components/items/HTTP';
import BasicAuth from '../../components/items/BasicAuth';
import SkipTLSVerify from '../../components/items/SkipTLSVerify';
import Headers from '../../components/items/Headers';
import Description from '../../components/items/Description';
import Footer from '../../components/items/Footer';
import Cluster from '../../components/items/Cluster';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const { t } = useTranslation('datasourceManage');
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        onFinish(values, clusterRef.current);
      }}
      initialValues={{
        http: {
          url: 'http://localhost:18080',
        },
        ...data,
      }}
    >
      <Name />
      <HTTP placeholder='http://localhost:18080' />
      <FormSection title={t('form.auth')}>
        <BasicAuth />
        <SkipTLSVerify />
        <Headers />
      </FormSection>
      <Cluster form={form} clusterRef={clusterRef} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} />
    </DatasourceForm>
  );
}
