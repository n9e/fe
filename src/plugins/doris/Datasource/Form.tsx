import React, { useRef } from 'react';
import { Form, Input, InputNumber, Row, Col } from 'antd';
import { useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection, AddressCard, FieldGrid } from '@/pages/datasource/components/FormLayout';
import TrimInput from '@/components/TrimInput';
import urlNoSpacesRule from '@/pages/datasource/utils/urlNoSpacesRule';
import DeploymentModeSection, { useDeploymentMode } from '@/pages/datasource/components/items/DeploymentMode';
import EdgeQuerySwitch from '@/pages/datasource/components/items/EdgeQuerySwitch';
import { centerAddressValidation, internalAddressValidation, normalizeDeploymentValues } from '@/pages/datasource/utils/deploymentMode';
import Name from '@/pages/datasource/components/items/Name';
import Description from '@/pages/datasource/components/items/Description';
import Footer from '@/pages/datasource/components/items/Footer';
import Cluster from '@/pages/datasource/components/items/Cluster';

interface Props {
  action: string; // 'add' | 'edit';
  data: any;
  onFinish: (values: any) => void;
  submitLoading: boolean;
}

export default function Doris(props: Props) {
  const { t } = useTranslation('datasourceManage');
  const { data, onFinish, submitLoading } = props;
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();
  const { mode, queryViaEdge, initialValues } = useDeploymentMode(form, 'doris', data);
  const type = 'doris';
  const prefixName = ['settings'];

  return (
    <DatasourceForm form={form} onFinish={(values) => onFinish(normalizeDeploymentValues('doris', values))} initialValues={initialValues}>
      <Name />
      <DeploymentModeSection form={form} type='doris' />
      <FormSection title='FE node'>
        {mode === 'edge' && <EdgeQuerySwitch form={form} />}
        {!queryViaEdge && (
          <AddressCard>
            <Form.Item label={t('form.doris_center_addr')} name={['settings', 'doris.addr']} {...centerAddressValidation()}>
              <TrimInput placeholder='localhost:9030' />
            </Form.Item>
          </AddressCard>
        )}
        {mode === 'edge' && (
          <AddressCard tone='internal'>
            <Form.Item
              label={t('form.doris_internal_addr')}
              name={['settings', 'doris.internal_addr']}
              {...internalAddressValidation(t('form.edge_address_required'), [urlNoSpacesRule()])}
            >
              <TrimInput placeholder='10.0.0.10:9030' />
            </Form.Item>
          </AddressCard>
        )}
      </FormSection>
      <FormSection title={t('form.auth')}>
        <FieldGrid>
          <Form.Item label={t('form.username')} name={['settings', 'doris.user']}>
            <Input autoComplete='off' />
          </Form.Item>

          <Form.Item label={t('form.password')} name={['settings', 'doris.password']}>
            <Input.Password autoComplete='new-password' />
          </Form.Item>
        </FieldGrid>
      </FormSection>
      <FormSection title={t('common:advanced_settings')} collapsible>
        <Row className='datasource-responsive-row' gutter={10}>
          <Col span={12}>
            <Form.Item
              label={t(`datasource:datasource.timeout_ms`)}
              name={[...prefixName, `${type}.timeout`]}
              rules={[
                {
                  type: 'number',
                  min: 0,
                },
              ]}
              initialValue={100000}
            >
              <InputNumber
                style={{
                  width: '100%',
                }}
                controls={false}
                placeholder='100000'
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={t(`datasource:datasource.max_query_rows`)}
              name={[...prefixName, `${type}.max_query_rows`]}
              rules={[
                { required: true },
                {
                  type: 'number',
                  min: 0,
                },
              ]}
              initialValue={500}
            >
              <InputNumber
                style={{
                  width: '100%',
                }}
                controls={false}
              />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item
              label={t(`datasource:datasource.max_idle_conns`)}
              name={[...prefixName, `${type}.max_idle_conns`]}
              rules={[
                {
                  type: 'number',
                  min: 0,
                },
              ]}
            >
              <InputNumber
                style={{
                  width: '100%',
                }}
                controls={false}
                placeholder='10'
              />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item
              label={t(`datasource:datasource.max_open_conns`)}
              name={[...prefixName, `${type}.max_open_conns`]}
              rules={[
                {
                  type: 'number',
                  min: 0,
                },
              ]}
            >
              <InputNumber
                style={{
                  width: '100%',
                }}
                controls={false}
                placeholder='100'
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={t(`datasource:datasource.conn_max_lifetime`)}
              name={[...prefixName, `${type}.conn_max_lifetime`]}
              rules={[
                {
                  type: 'number',
                  min: 0,
                },
              ]}
            >
              <InputNumber
                style={{
                  width: '100%',
                }}
                controls={false}
                placeholder='14400'
              />
            </Form.Item>
          </Col>
        </Row>
      </FormSection>
      <Cluster form={form} clusterRef={clusterRef} edgeMode={mode === 'edge'} requireValidCluster={queryViaEdge} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} disableTestAndSave={queryViaEdge} />
    </DatasourceForm>
  );
}
