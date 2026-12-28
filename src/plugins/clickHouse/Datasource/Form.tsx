import React, { useRef } from 'react';
import { Button, Form, Row, Col, Input, InputNumber, Radio, Switch, Space } from 'antd';
import { PlusOutlined, MinusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection, AddressCard, FieldGrid } from '@/pages/datasource/components/FormLayout';
import TrimInput from '@/components/TrimInput';
import urlNoSpacesRule from '@/pages/datasource/utils/urlNoSpacesRule';
import Name from '@/pages/datasource/components/items/Name';
import Footer from '@/pages/datasource/components/items/Footer';
import Cluster from '@/pages/datasource/components/items/Cluster';
import Description from '@/pages/datasource/components/items/Description';

export default function FormCpt({ action, data, onFinish, submitLoading }: any) {
  const { t } = useTranslation('datasourceManage');
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();
  const names = ['settings'];
  const type = 'ck';

  // 监听 protocol 变化：非 http 时清空 skip_ssl，切回 http 时确保有默认值
  const protocol: string = Form.useWatch([...names, `${type}.protocol`], form);
  const secureConnection: boolean = Form.useWatch([...names, `${type}.secure_connection`], form);

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        onFinish(values, clusterRef.current);
      }}
      initialValues={data}
    >
      <Name />
      <FormSection title={t('endpoint_title')}>
        <Form.Item name={[...names, `${type}.is_encrypt`]} initialValue={false} hidden>
          <div />
        </Form.Item>
        {/* 全局协议选择：HTTP / Native */}
        <Form.Item
          label={t('form.protocol')}
          name={[...names, `${type}.protocol`]}
          initialValue={action === 'add' ? 'native' : undefined}
          rules={[
            {
              required: true,
            },
          ]}
        >
          <Radio.Group
            value={protocol}
            options={[
              { label: 'Native', value: 'native' },
              { label: 'HTTP', value: 'http' },
            ]}
          ></Radio.Group>
        </Form.Item>
        <AddressCard>
          <Form.List name={[...names, `${type}.nodes`]} initialValue={['']}>
            {(fields, { add, remove }) => (
              <>
                <Space size={4}>
                  Nodes
                  <Button size='small' type='text' icon={<PlusOutlined />} aria-label={t('common:btn.add') + ' Nodes'} onClick={() => add()} />
                </Space>
                {fields.map(({ key, ...field }) => (
                  <div className='datasource-list-row' key={key}>
                    <Form.Item
                      {...field}
                      name={[field.name]}
                      rules={[
                        {
                          required: true,
                          message: t('form.url_required_msg'),
                        },
                        urlNoSpacesRule(),
                        () => ({
                          validator(_, value) {
                            if (!value) return Promise.resolve();
                            if (/^https?:\/\//i.test(value)) {
                              return Promise.reject(new Error(t('form.url_no_http_msg') || ''));
                            }
                            return Promise.resolve();
                          },
                        }),
                      ]}
                    >
                      <TrimInput placeholder='localhost:9200' className='w-full' />
                    </Form.Item>
                    {fields.length > 1 && <Button type='text' icon={<MinusOutlined />} aria-label={t('common:btn.delete') + ' Nodes'} onClick={() => remove(field.name)} />}
                  </div>
                ))}
              </>
            )}
          </Form.List>
        </AddressCard>
      </FormSection>
      <FormSection title={t('auth.name')}>
        <Row gutter={16} align='middle' justify='start'>
          <Col>
            <Form.Item label={t('form.secure_connection')} name={[...names, `${type}.secure_connection`]} valuePropName='checked' initialValue={false}>
              <Switch size='small' />
            </Form.Item>
          </Col>

          <Col>
            {secureConnection && (
              <Form.Item label={t('form.skip_ssl_verify')} name={[...names, `${type}.skip_ssl_verify`]} valuePropName='checked' initialValue={false}>
                <Switch size='small' />
              </Form.Item>
            )}
          </Col>
        </Row>

        <FieldGrid>
          <Form.Item label={t('form.username')} name={[...names, `${type}.user`]}>
            <Input autoComplete='off' className='w-full' />
          </Form.Item>

          <Form.Item label={t('form.password')} name={[...names, `${type}.password`]}>
            <Input.Password autoComplete='new-password' className='w-full' />
          </Form.Item>
        </FieldGrid>
      </FormSection>
      <FormSection title={t('common:advanced_settings')} collapsible>
        <Row className='datasource-responsive-row' gutter={10}>
          <Col span={12}>
            <Form.Item
              label={t(`datasource:datasource.timeout_ms`)}
              name={[...names, `${type}.timeout`]}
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
              name={[...names, `${type}.max_query_rows`]}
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
          {protocol === 'native' && (
            <>
              <Col span={6}>
                <Form.Item
                  label={t(`datasource:datasource.max_idle_conns`)}
                  name={[...names, `${type}.max_idle_conns`]}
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
                  name={[...names, `${type}.max_open_conns`]}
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
                  name={[...names, `${type}.conn_max_lifetime`]}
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
            </>
          )}
        </Row>
      </FormSection>
      <Cluster form={form} clusterRef={clusterRef} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} />
    </DatasourceForm>
  );
}
