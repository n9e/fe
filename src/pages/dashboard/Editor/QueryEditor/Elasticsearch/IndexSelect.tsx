import React, { useState, useEffect } from 'react';
import { Form, AutoComplete } from 'antd';
import type { FormListFieldData } from 'antd/lib/form/FormList';
import _ from 'lodash';
import { useTranslation, Trans } from 'react-i18next';
import { getIndices } from '@/services/warning';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import { getIndexSelectOptions } from './indexOptions';

interface IProps {
  prefixField?: FormListFieldData;
  prefixName?: string[] | number[];
  cate: string;
  datasourceValue?: number;
  variables?: IVariable[];
  name?: string | string[]; // 可自定义 name 或者 [...prefixName, 'query', 'index']
}

export default function IndexSelect({ prefixField = {} as FormListFieldData, prefixName = [], cate, datasourceValue, name, variables = [] }: IProps) {
  const [indices, setIndices] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const { t } = useTranslation('datasource');
  const restPrefixField = _.omit(prefixField, 'key');

  useEffect(() => {
    let active = true;
    setIndices([]);
    if (datasourceValue) {
      getIndices(datasourceValue).then((names) => {
        if (active) setIndices(names);
      });
    }
    return () => {
      active = false;
    };
  }, [cate, datasourceValue]);

  return (
    <Form.Item
      label={t('datasource:es.index')}
      tooltip={<Trans ns='datasource' i18nKey='datasource:es.index_tip' components={{ 1: <br /> }} />}
      {...restPrefixField}
      name={name || [...prefixName, 'query', 'index']}
      rules={[
        {
          required: true,
          message: t('datasource:es.index_msg'),
        },
      ]}
      validateTrigger='onBlur'
    >
      <AutoComplete
        options={getIndexSelectOptions(
          indices.map((index) => ({ label: index, value: index })),
          variables,
          'index',
          { variables: t('dashboard:var.vars'), items: t('datasource:es.index') },
          search,
        )}
        onSearch={setSearch}
        onSelect={() => setSearch('')}
        onBlur={() => setSearch('')}
      />
    </Form.Item>
  );
}
