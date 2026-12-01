import React from 'react';
import { Button, Form } from 'antd';
import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import TrimInput from '@/components/TrimInput';
import { AddressCard } from '../../components/FormLayout';
import { centerAddressValidation, internalAddressValidation } from '../../utils/deploymentMode';
import urlNoSpacesRule from '../../utils/urlNoSpacesRule';

const centerField = ['http', 'urls'];
const internalField = ['settings', 'internal_urls'];

export default function UrlList({ internal = false }: { internal?: boolean }) {
  const { t } = useTranslation('datasourceManage');
  const name = internal ? internalField : centerField;
  const label = t(internal ? 'form.internal_url' : 'form.center_url');
  const centerUrls: string[] | undefined = Form.useWatch(centerField);
  const requiredMessage = t('form.url_required_msg');
  const validation = internal ? internalAddressValidation(centerField, t('form.edge_address_required'), [urlNoSpacesRule()]) : centerAddressValidation(requiredMessage);
  // Ant Design notifies list changes and individual input changes on distinct field paths.
  const centerRows = internal ? (centerUrls ?? []).map((_, index) => [...centerField, index]) : [];
  const dependencies = [...(validation.dependencies ?? []), name, ...centerRows];

  return (
    <AddressCard tone={internal ? 'internal' : 'query'}>
      <Form.List name={name}>
        {(fields, { add, remove }) => (
          <>
            <div>{label}</div>
            {fields.map(({ key, ...field }) => (
              <div className='datasource-list-row' key={key}>
                <Form.Item {...field} dependencies={dependencies} rules={fields.length > 1 ? [{ required: true, message: requiredMessage }, urlNoSpacesRule()] : validation.rules}>
                  <TrimInput aria-label={label} placeholder={internal ? 'http://10.0.0.10:9200' : 'http://localhost:9200'} />
                </Form.Item>
                {fields.length > 1 && <Button type='text' icon={<MinusOutlined />} aria-label={`${t('common:btn.delete')} URL (${label})`} onClick={() => remove(field.name)} />}
              </div>
            ))}
            <div>
              <Button type='link' size='small' icon={<PlusOutlined />} aria-label={`${t('common:btn.add')} URL (${label})`} onClick={() => add('')}>
                {t('common:btn.add')} URL
              </Button>
            </div>
          </>
        )}
      </Form.List>
    </AddressCard>
  );
}
