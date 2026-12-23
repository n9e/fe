import React from 'react';
import { Form } from 'antd';
import { useTranslation } from 'react-i18next';

import AdvancedSettings from '@/components/DBSettings/AdvancedSettings';
import { FormSection } from '@/pages/datasource/components/FormLayout';
import { NAME_SPACE } from '../../constants';

import Shard from './Shard';

interface IProps {
  type: string;
}
export default function PermissionConn(props: IProps) {
  const { t } = useTranslation(NAME_SPACE);
  const { type } = props;
  const form = Form.useFormInstance();
  const namePrefix = ['settings'];

  return (
    <Form.List name={[...namePrefix, `${type}.shards`]} initialValue={[{}]}>
      {(fields, { remove }) => (
        <>
          <FormSection title={t('datasource.shards.title')}>
            {fields.map((field) => (
              <Shard key={field.key} form={form} field={field} fields={fields} remove={remove} type={type} />
            ))}
          </FormSection>
          <AdvancedSettings type={type} fields={fields} />
        </>
      )}
    </Form.List>
  );
}
