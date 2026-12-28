import React, { useRef } from 'react';
import { Form, Input, InputNumber, Tooltip, Space, Switch } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection, FieldGrid } from '@/pages/datasource/components/FormLayout';
import DeploymentModeSection, { useDeploymentMode } from '@/pages/datasource/components/items/DeploymentMode';
import { configuredUrls, getElasticsearchUrls, normalizeDeploymentValues } from '@/pages/datasource/utils/deploymentMode';
import EdgeQuerySwitch from '../../components/items/EdgeQuerySwitch';
import Name from '../../components/items/Name';
import HTTP from '../../components/items/HTTP';
import BasicAuth from '../../components/items/BasicAuth';
import SkipTLSVerify from '../../components/items/SkipTLSVerify';
import Headers from '../../components/items/Headers';
import Description from '../../components/items/Description';
import Footer from '../../components/items/Footer';
import Cluster from '../../components/items/Cluster';
import UrlList from './UrlList';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const { t } = useTranslation('datasourceManage');
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();
  const { mode, queryViaEdge, initialValues } = useDeploymentMode(form, 'elasticsearch', data);
  const centerUrls = getElasticsearchUrls(data?.http);
  const internalUrls = configuredUrls(data?.settings?.internal_urls);

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        onFinish(normalizeDeploymentValues('elasticsearch', values), clusterRef.current);
      }}
      initialValues={{
        ...initialValues,
        http: { ...data?.http, urls: centerUrls.length ? centerUrls : [''] },
        settings: { ...initialValues.settings, internal_urls: internalUrls.length ? internalUrls : [''] },
      }}
    >
      <Name />
      <DeploymentModeSection form={form} type='elasticsearch' />
      <HTTP>
        {mode === 'edge' && <EdgeQuerySwitch form={form} help={t('form.es_edge_query_tip')} />}
        {!queryViaEdge && <UrlList required />}
        {mode === 'edge' && <UrlList internal required={queryViaEdge} />}
      </HTTP>
      <FormSection title={t('form.auth')}>
        <BasicAuth />
        <SkipTLSVerify size='small' />
        <Headers />
      </FormSection>
      <FormSection title={t('form.other')}>
        <FieldGrid columns={3}>
          <Form.Item
            label={
              <>
                <span>{t('form.es.version')}</span>
                <Tooltip title={t(queryViaEdge ? 'form.es.version_edge_tip' : 'form.es.version_tip')}>
                  <InfoCircleOutlined className='ml-2' />
                </Tooltip>
              </>
            }
            name={['settings', 'version']}
            rules={[]}
          >
            <Input placeholder={t(queryViaEdge ? 'form.es.version_edge_placeholder' : 'form.es.version_placeholder')} />
          </Form.Item>

          <Form.Item label={t('form.es.max_shard')} name={['settings', 'max_shard']} rules={[{ type: 'number', min: 0 }]} initialValue={5}>
            <InputNumber style={{ width: '100%' }} controls={false} />
          </Form.Item>

          <Form.Item
            label={
              <>
                <span>{t('form.es.min_interval')}</span>
                <Tooltip title={t('form.es.min_interval_tip')}>
                  <InfoCircleOutlined className='ml-2' />
                </Tooltip>
              </>
            }
            name={['settings', 'min_interval']}
            rules={[{ type: 'number', min: 0 }]}
            initialValue={10}
          >
            <InputNumber style={{ width: '100%' }} controls={false} />
          </Form.Item>
        </FieldGrid>
        <Space className='mb-2'>
          <span>{t('form.es.enable_write')}</span>
          <Form.Item name={['settings', `enable_write`]} valuePropName='checked' noStyle>
            <Switch size='small' />
          </Form.Item>
        </Space>
      </FormSection>
      <Cluster form={form} clusterRef={clusterRef} edgeMode={mode === 'edge'} requireValidCluster={queryViaEdge} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} disableTestAndSave={queryViaEdge} />
    </DatasourceForm>
  );
}
