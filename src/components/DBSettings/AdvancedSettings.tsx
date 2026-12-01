import React from 'react';
import { Col, Form, InputNumber, Row } from 'antd';
import type { FormListFieldData } from 'antd/lib/form/FormList';
import { useTranslation } from 'react-i18next';

import { FormSection } from '@/pages/datasource/components/FormLayout';
import { NAME_SPACE } from '@/plugins/mysql/constants';

interface Props {
  type: string;
  fields: FormListFieldData[];
}

const nonNegativeNumber = { type: 'number', min: 0 } as const;

export default function AdvancedSettings({ type, fields }: Props) {
  const { t } = useTranslation(NAME_SPACE);
  return (
    <>
      {fields.map(({ key, name, ...field }) => (
        <FormSection
          key={key}
          title={t('common:advanced_settings')}
          collapsible
          extra={
            fields.length > 1 && (
              <Form.Item noStyle shouldUpdate>
                {({ getFieldValue }) => (
                  <span className='second-color truncate'>
                    {getFieldValue(['settings', `${type}.shards`, name, `${type}.addr`]) || `${t('datasource.shards.addr')} ${name + 1}`}
                  </span>
                )}
              </Form.Item>
            )
          }
        >
          <Row className='datasource-responsive-row' gutter={10}>
            <Col span={12}>
              <Form.Item {...field} label={t('datasource.timeout')} name={[name, `${type}.timeout`]} rules={[nonNegativeNumber]} initialValue={60}>
                <InputNumber style={{ width: '100%' }} controls={false} placeholder='60' />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                {...field}
                label={t('datasource.max_query_rows')}
                name={[name, `${type}.max_query_rows`]}
                rules={[{ required: true }, nonNegativeNumber]}
                initialValue={500}
              >
                <InputNumber style={{ width: '100%' }} controls={false} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item {...field} label={t('datasource.max_idle_conns')} name={[name, `${type}.max_idle_conns`]} rules={[nonNegativeNumber]}>
                <InputNumber style={{ width: '100%' }} controls={false} placeholder='10' />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item {...field} label={t('datasource.max_open_conns')} name={[name, `${type}.max_open_conns`]} rules={[nonNegativeNumber]}>
                <InputNumber style={{ width: '100%' }} controls={false} placeholder='100' />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item {...field} label={t('datasource.conn_max_lifetime')} name={[name, `${type}.conn_max_lifetime`]} rules={[nonNegativeNumber]}>
                <InputNumber style={{ width: '100%' }} controls={false} placeholder='14400' />
              </Form.Item>
            </Col>
          </Row>
        </FormSection>
      ))}
    </>
  );
}
