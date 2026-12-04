import React, { useRef } from 'react';
import { Form, Input, InputNumber, Space, Switch } from 'antd';
import { useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection, AddressCard, FieldGrid } from '@/pages/datasource/components/FormLayout';
import { DatasourceCateEnum } from '@/utils/constant';
import Name from '@/pages/datasource/components/items/Name';
import Description from '@/pages/datasource/components/items/Description';
import Footer from '@/pages/datasource/components/items/Footer';
import BasicAuth from '@/pages/datasource/components/itemsNG/BasicAuth';
import Headers from '@/pages/datasource/components/itemsNG/Headers';
import Cluster from '@/pages/datasource/components/itemsNG/Cluster';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const { t } = useTranslation('datasourceManage');
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();
  const cate = DatasourceCateEnum.victorialogs;

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        onFinish(values, clusterRef.current);
      }}
      initialValues={data}
    >
      <Name />
      <FormSection title='HTTP'>
        <AddressCard>
          <Form.Item label='HTTP' name={['settings', `${cate}.addr`]}>
            <Input autoComplete='off' placeholder='http://localhost:9428/' />
          </Form.Item>
        </AddressCard>
        <FieldGrid>
          <Form.Item label={t('form.timeout')} name={['settings', `${cate}.timeout`]} initialValue={10000}>
            <InputNumber controls={false} min={0} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item label={t('form.logs_max_query_rows')} name={['settings', `${cate}.max_query_rows`]} initialValue={500}>
            <InputNumber controls={false} min={0} style={{ width: '100%' }} />
          </Form.Item>
        </FieldGrid>
      </FormSection>
      <FormSection title={t('form.auth')}>
        <BasicAuth cate={cate} />
        <Space className='mb-2'>
          <span>{t('form.skip_tls_verify')}</span>
          <Form.Item name={['settings', `${cate}.tls`, `${cate}.tls.skip_tls_verify`]} valuePropName='checked' noStyle>
            <Switch size='small' />
          </Form.Item>
        </Space>
        <Headers cate={cate} />
      </FormSection>
      <Cluster cate={cate} clusterRef={clusterRef} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} />
    </DatasourceForm>
  );
}
