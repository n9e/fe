import React from 'react';
import { Button, Form, Input, FormInstance } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import { FormListFieldData } from 'antd/lib/form/FormList';
import { useTranslation } from 'react-i18next';

import { AddressCard, FieldGrid } from '@/pages/datasource/components/FormLayout';

import { NAME_SPACE } from '../../constants';
import { mysqlLikePlaceholder } from '../config';

interface IProps {
  form: FormInstance;
  field: FormListFieldData;
  fields: FormListFieldData[];
  remove: (name: number) => void;
  type: string;
}

export default function Shard(props: IProps) {
  const { t } = useTranslation(NAME_SPACE);
  const { form, field, fields, remove, type } = props;
  const namePrefix = ['settings', `${type}.shards`];
  const { key, name, ...restField } = field;

  return (
    <div key={key} className='datasource-shard'>
      <AddressCard>
        <div className='datasource-list-row'>
          <Form.Item
            label={t('datasource.shards.addr')}
            {...restField}
            name={[name, `${type}.addr`]}
            rules={[
              {
                required: true,
              },
              () => ({
                validator(_, value) {
                  const fieldOfThisColumn = form.getFieldValue(namePrefix).map((item) => item[`${type}.addr`]);

                  if (fieldOfThisColumn.filter((item) => item === value).length > 1) {
                    return Promise.reject(new Error(t('datasource.shards.addr_tip')));
                  } else {
                    return Promise.resolve();
                  }
                },
              }),
            ]}
          >
            <Input placeholder={mysqlLikePlaceholder[type].addr} />
          </Form.Item>
          {fields.length > 1 && (
            <Button type='text' icon={<CloseOutlined />} className='datasource-shard-remove' aria-label={t('common:btn.delete')} onClick={() => remove(name)} />
          )}
        </div>
      </AddressCard>
      <FieldGrid>
        <Form.Item
          label={t('datasource.shards.user')}
          {...restField}
          name={[name, `${type}.user`]}
          rules={[
            {
              required: true,
            },
          ]}
        >
          <Input placeholder={t('datasource.shards.user')} />
        </Form.Item>

        <Form.Item
          label={t('datasource.shards.password')}
          {...restField}
          name={[name, `${type}.password`]}
          rules={[
            {
              required: true,
            },
          ]}
        >
          <Input.Password
            placeholder={t('datasource.shards.password')}
            onChange={(e) => {
              form.setFields([
                {
                  name: [...namePrefix, name, type + '.is_encrypt'],
                  value: false,
                },
              ]);
            }}
          />
        </Form.Item>
      </FieldGrid>
      <div className='second-color'>{t('datasource.shards.help')}</div>
    </div>
  );
}
