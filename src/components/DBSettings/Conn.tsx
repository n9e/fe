import React from 'react';
import { Button, Form, Tooltip, Space } from 'antd';
import { PlusCircleOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { FormSection } from '@/pages/datasource/components/FormLayout';
import { NAME_SPACE } from '@/plugins/mysql/constants';

import AdvancedSettings from './AdvancedSettings';
import Shard from './Shard';
import { defaultShardValues } from './config';

interface IProps {
  type: string;
}
export default function PermissionConn(props: IProps) {
  const { t } = useTranslation();
  const { type } = props;
  const form = Form.useFormInstance();
  const namePrefix = ['settings'];
  const hasAdvancedSettings = type === 'mysql' || type === 'pgsql';

  return (
    <Form.List name={[...namePrefix, `${type}.shards`]} initialValue={[{}]}>
      {(fields, { add, remove }) => (
        <>
          <FormSection
            title={t(`${NAME_SPACE}:datasource.shards.title`)}
            extra={
              !hasAdvancedSettings && (
                <Space>
                  <Tooltip title={t(`${NAME_SPACE}:datasource.shards.title_tip`)}>
                    <InfoCircleOutlined />
                  </Tooltip>
                  <Button size='small' type='text' aria-label={t('common:btn.add')} icon={<PlusCircleOutlined />} onClick={() => add(defaultShardValues(type))} />
                </Space>
              )
            }
          >
            {fields.map((field) => (
              <Shard key={field.key} form={form} field={field} fields={fields} remove={remove} type={type} />
            ))}
          </FormSection>
          {hasAdvancedSettings && <AdvancedSettings type={type} fields={fields} />}
        </>
      )}
    </Form.List>
  );
}
