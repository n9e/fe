import React from 'react';
import { Button, Form, Input, Space } from 'antd';
import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { FieldGrid } from '../FormLayout';

export default function Headers({ name = ['http', 'headers'] }: { name?: string[] }) {
  const { t } = useTranslation('datasourceManage');
  return (
    <Form.List name={name}>
      {(fields, { add, remove }) => (
        <>
          <Space size={4}>
            {t('form.headers')}
            <Button
              className='datasource-list-action'
              size='small'
              type='text'
              icon={<PlusOutlined />}
              aria-label={t('common:btn.add') + ' ' + t('form.headers')}
              onClick={() => add()}
            />
          </Space>
          {fields.map(({ key, name }) => (
            <div className='datasource-header-row' key={key}>
              <FieldGrid>
                <Form.Item label='Header' name={[name, 'key']}>
                  <Input placeholder='X-Custom-Header' />
                </Form.Item>
                <Form.Item label='Value' name={[name, 'value']}>
                  <Input placeholder='Header Value' />
                </Form.Item>
              </FieldGrid>
              <Button
                className='datasource-list-action'
                type='text'
                icon={<MinusOutlined />}
                aria-label={t('common:btn.delete') + ' ' + t('form.headers')}
                onClick={() => remove(name)}
              />
            </div>
          ))}
        </>
      )}
    </Form.List>
  );
}
