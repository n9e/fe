import React from 'react';
import { Button, Form, Input, FormInstance } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import { FormListFieldData } from 'antd/lib/form/FormList';
import { useTranslation } from 'react-i18next';

import { AddressCard, FieldGrid } from '@/pages/datasource/components/FormLayout';
import { NAME_SPACE } from '@/plugins/mysql/constants';

import { mysqlLikePlaceholder } from './config';
import './style.less';

interface IProps {
  form: FormInstance;
  field: FormListFieldData;
  fields: FormListFieldData[];
  remove: (name: number) => void;
  type: string;
}

export default function Shard(props: IProps) {
  const { t } = useTranslation();
  const { form, field, fields, remove, type } = props;
  const namePrefix = ['settings', `${type}.shards`];
  const { key, name, ...restField } = field;

  return (
    <div key={key} className='datasource-shard'>
      <AddressCard>
        <div className='datasource-list-row'>
          <Form.Item
            label={t(`${NAME_SPACE}:datasource.shards.addr`)}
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
                    return Promise.reject(new Error(t(`${NAME_SPACE}:datasource.shards.addr_tip`)));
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
          label={t(`${NAME_SPACE}:datasource.shards.user`)}
          {...restField}
          name={[name, `${type}.user`]}
          rules={[
            {
              required: true,
            },
          ]}
        >
          <Input placeholder={t(`${NAME_SPACE}:datasource.shards.user`)} />
        </Form.Item>

        <Form.Item
          label={t(`${NAME_SPACE}:datasource.shards.password`)}
          {...restField}
          name={[name, `${type}.password`]}
          rules={[
            {
              required: true,
            },
          ]}
        >
          <Input.Password
            visibilityToggle={false}
            placeholder={t(`${NAME_SPACE}:datasource.shards.password`)}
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
      <div className='second-color'>{t(`${NAME_SPACE}:datasource.shards.help`)}</div>
    </div>
  );
}
