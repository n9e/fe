import React from 'react';
import { Form, InputNumber, Row, Col, Space, Button } from 'antd';
import { MinusCircleOutlined, PlusCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { AddressCard, FormSection } from '@/pages/datasource/components/FormLayout';
import TrimInput from '@/components/TrimInput';
import urlNoSpacesRule from '@/pages/datasource/utils/urlNoSpacesRule';

export default function HTTPList() {
  const { t } = useTranslation('datasourceManage');

  return (
    <FormSection title='HTTP'>
      <AddressCard>
        <Form.List name={['settings', 'os.nodes']} initialValue={['']}>
          {(fields, { add, remove }) => (
            <>
              <div className='mb-2'>
                <Space>
                  URL
                  <Button size='small' type='text' icon={<PlusCircleOutlined />} aria-label={t('common:btn.add') + ' URL'} onClick={() => add()} />
                </Space>
              </div>
              {fields.map((field) => {
                return (
                  <Form.Item key={field.key}>
                    <Row align='middle' gutter={8}>
                      <Col flex={1}>
                        <Form.Item name={[field.name]} rules={[{ required: true, message: t('form.url_required_msg') }, urlNoSpacesRule()]} noStyle>
                          <TrimInput placeholder='http://localhost:9200' />
                        </Form.Item>
                      </Col>
                      {fields.length > 1 ? (
                        <Col flex='none'>
                          <Button aria-label={t('common:btn.delete') + ' URL'} className='p-0' icon={<MinusCircleOutlined />} type='text' onClick={() => remove(field.name)} />
                        </Col>
                      ) : null}
                    </Row>
                  </Form.Item>
                );
              })}
            </>
          )}
        </Form.List>
      </AddressCard>

      <Form.Item
        label={t('form.timeout')}
        name={['settings', 'os.timeout']}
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
        />
      </Form.Item>
    </FormSection>
  );
}
