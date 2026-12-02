import React from 'react';
import { Form, Select } from 'antd';
import type { FormListFieldData } from 'antd/lib/form/FormList';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import type { IndexPattern } from '@/pages/log/IndexPatterns/types';
import { normalizeIndexPatternId } from '@/plugins/elasticsearch/Dashboard/indexPatternVariable';
import { getIndexSelectOptions } from './indexOptions';

interface Props {
  field: FormListFieldData;
  name?: string[]; // 订阅规则里在 field.name 和 index_pattern 之间插入的字段
  indexPatterns: IndexPattern[];
  variables: IVariable[];
}

export default function IndexPatternSelect(props: Props) {
  const { t } = useTranslation();
  const { field, name = [], indexPatterns, variables } = props;

  return (
    <Form.Item
      {..._.omit(field, 'key')}
      label={t('datasource:es.indexPatterns')}
      name={[field.name, ...name, 'index_pattern']}
      getValueProps={(value) => ({ value: normalizeIndexPatternId(value) })}
      rules={[
        {
          required: true,
          message: t('datasource:es.indexPattern_msg'),
        },
      ]}
    >
      <Select
        options={getIndexSelectOptions(
          indexPatterns.map(({ name, id }) => ({ label: name, value: id })),
          variables,
          'index_pattern',
          { variables: t('dashboard:var.vars'), items: t('datasource:es.indexPatterns') },
        )}
        dropdownMatchSelectWidth={false}
        showSearch
        optionFilterProp='label'
      />
    </Form.Item>
  );
}
