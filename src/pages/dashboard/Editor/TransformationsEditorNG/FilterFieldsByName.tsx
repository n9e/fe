import React, { useContext } from 'react';
import { Button, Form, Radio, Select, Space } from 'antd';
import { DeleteOutlined, InfoCircleOutlined } from '@ant-design/icons';
import type { FormListFieldData } from 'antd/lib/form/FormList';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import DocumentDrawer from '@/components/DocumentDrawer';
import UsageDocs from '@/components/UsageDocs';

import type { FilterFieldsByNameOptions } from '../../transformations/FilterByNameTransformation';
import EyeSwitch from '../Components/EyeSwitch';
import Collapse, { Panel } from '../Components/Collapse';
import useColumns from './JoinByField/useColumns';

interface Props {
  field: FormListFieldData;
  value?: FilterFieldsByNameOptions;
  onChange?: (options: FilterFieldsByNameOptions) => void;
  onClose: () => void;
}

export default function FilterFieldsByName({ field, value, onChange, onClose }: Props) {
  const { t, i18n } = useTranslation('dashboard');
  const { darkMode } = useContext(CommonStateContext);
  const { name, key, ...resetField } = field;
  const title = t('transformations.filterFieldsByName.title');
  const columns = useColumns({ fieldName: name });
  const mode = value?.exclude ? 'exclude' : 'include';
  const rawNames = value?.[mode]?.names;
  const names = Array.isArray(rawNames) ? rawNames : [];
  const options = Array.from(new Set([...columns, ...names])).map((fieldName) => ({ label: fieldName, value: fieldName }));
  const update = (nextMode: 'include' | 'exclude', nextNames: string[]) =>
    onChange?.(nextMode === 'exclude' ? { exclude: { names: nextNames } } : { include: { names: nextNames } });

  return (
    <Collapse>
      <Panel
        header={title}
        extra={
          <Space size={2}>
            <UsageDocs>
              <Button
                type='text'
                size='small'
                icon={<InfoCircleOutlined />}
                aria-label={t('common:document_link')}
                onClick={() => {
                  DocumentDrawer({
                    title,
                    documentPath: '/n9e-docs/transformations/filterFieldsByName',
                    language: i18n.language === 'zh_CN' ? 'zh_CN' : 'en_US',
                    darkMode,
                  });
                }}
              />
            </UsageDocs>
            <Form.Item {...resetField} name={[name, 'disabled']} noStyle>
              <EyeSwitch />
            </Form.Item>
            <Button type='text' size='small' aria-label={t('common:btn.delete')} icon={<DeleteOutlined />} onClick={onClose} />
          </Space>
        }
      >
        <Form.Item>
          <Radio.Group aria-label={title} value={mode} onChange={(event) => update(event.target.value, names)}>
            <Radio.Button value='include'>{t('transformations.filterFieldsByName.include')}</Radio.Button>
            <Radio.Button value='exclude'>{t('transformations.filterFieldsByName.exclude')}</Radio.Button>
          </Radio.Group>
        </Form.Item>
        <Form.Item label={t('transformations.filterFieldsByName.fields')} htmlFor={`filter-field-names-${key}`}>
          <Select
            id={`filter-field-names-${key}`}
            mode='tags'
            allowClear
            placeholder={t('transformations.filterFieldsByName.placeholder')}
            options={options}
            value={names}
            onChange={(nextNames: string[]) => update(mode, nextNames)}
          />
        </Form.Item>
      </Panel>
    </Collapse>
  );
}
