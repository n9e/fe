import React, { useContext, useEffect, useRef } from 'react';
import { AutoComplete, Col, Form, Input, Row, Select, Space, Tooltip } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import DocumentDrawer from '@/components/DocumentDrawer';
import UsageDocs from '@/components/UsageDocs';
import IndexSelect from '@/pages/dashboard/Editor/QueryEditor/Elasticsearch/IndexSelect';
import { getFullFields } from '@/pages/explorer/Elasticsearch/services';
import { replaceDatasourceVariables } from '@/pages/dashboard/Variables/utils/replaceTemplateVariables';
import type { IVariable } from '@/pages/dashboard/Variables/types';

const queryTypePath = ['query', 'query_type'];

export default function VariableQuerybuilder({ variables }: { variables?: IVariable[] }) {
  const { t } = useTranslation('dashboard');
  const { datasourceList } = useContext(CommonStateContext);
  const form = Form.useFormInstance();
  const queryType = Form.useWatch(queryTypePath, form) ?? form.getFieldValue(queryTypePath) ?? 'raw';
  const datasourceValue = Form.useWatch(['datasource', 'value']);
  const datasourceId = replaceDatasourceVariables(datasourceValue, { datasourceList, variables });
  const rawDraft = useRef<Pick<IVariable, 'definition' | 'config'>>();
  useEffect(() => {
    rawDraft.current = undefined;
  }, [datasourceId]);

  return (
    <>
      <Form.Item label={t('elasticsearch:query.type')} name={queryTypePath} initialValue='raw' getValueProps={(value) => ({ value: value ?? 'raw' })}>
        <Select
          options={[
            { value: 'raw', label: t('log_explorer:mode.raw_logs') },
            { value: 'index', label: t('datasource:es.index') },
            { value: 'index_pattern', label: t('datasource:es.indexPattern') },
          ]}
          onChange={(value) => {
            if (queryType === 'raw') {
              rawDraft.current = form.getFieldsValue(['definition', ['config', 'index'], ['config', 'date_field']]);
            } else if (value === 'raw' && rawDraft.current) {
              form.setFieldsValue(rawDraft.current);
            }
          }}
        />
      </Form.Item>
      {queryType === 'raw' && <RawLogQuery datasourceValue={datasourceId} />}
    </>
  );
}

function RawLogQuery({ datasourceValue }: { datasourceValue?: number }) {
  const { t, i18n } = useTranslation('dashboard');
  const { darkMode } = useContext(CommonStateContext);
  const form = Form.useFormInstance();
  const indexValue = Form.useWatch(['config', 'index']);
  const { data, run, cancel } = useRequest(getFullFields, {
    manual: true,
    debounceWait: 500,
    onSuccess: ({ fields }) => {
      const dateField = fields.find((field) => field.name === '@timestamp') ?? fields[0];
      if (dateField && !form.getFieldValue(['config', 'date_field'])) {
        form.setFields([{ name: ['config', 'date_field'], value: dateField.name }]);
      }
    },
  });

  useEffect(() => {
    if (datasourceValue && indexValue) run(datasourceValue, indexValue, { type: 'date' });
    return cancel;
  }, [datasourceValue, indexValue, run, cancel]);

  return (
    <>
      <Row gutter={16}>
        <Col span={12}>
          <IndexSelect name={['config', 'index']} cate='elasticsearch' datasourceValue={datasourceValue} />
        </Col>
        <Col span={12}>
          <Form.Item label={t('datasource:es.date_field')} name={['config', 'date_field']} rules={[{ required: true, message: t('datasource:es.date_field_msg') }]}>
            <AutoComplete dropdownMatchSelectWidth={false} showSearch options={data?.fields.map(({ name }) => ({ value: name }))} />
          </Form.Item>
        </Col>
      </Row>
      <Form.Item
        label={
          <Space size={4}>
            {t('var.definition')}
            <UsageDocs>
              <Tooltip title={t('common:click_to_view_doc')}>
                <QuestionCircleOutlined
                  onClick={() => {
                    DocumentDrawer({
                      language: i18n.language,
                      darkMode,
                      title: t('var.definition'),
                      documentPath: '/n9e-docs/dashboards/variables/query/elasticsearch',
                    });
                  }}
                />
              </Tooltip>
            </UsageDocs>
          </Space>
        }
        name='definition'
        rules={[
          { required: true, message: t('var.definition_msg1') },
          {
            async validator(_, value) {
              if (value) {
                try {
                  JSON.parse(value);
                } catch {
                  throw new Error(t('var.definition_msg2'));
                }
              }
            },
          },
        ]}
      >
        <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
      </Form.Item>
    </>
  );
}
