import React from 'react';
import { AutoComplete, Form, Input } from 'antd';
import { useRequest } from 'ahooks';
import { useTranslation } from 'react-i18next';

import { useGlobalState } from '@/pages/dashboard/globalState';
import { getLogFields } from './logOptions';
import { multiValueExample, type LogDatasource } from './logQuery';

interface Props {
  cate: LogDatasource;
  datasourceId?: number;
}

export default function LogVariableQuery({ cate, datasourceId = 0 }: Props) {
  const [range] = useGlobalState('range');
  const { t } = useTranslation('dashboard');
  const datasourceReady = Number.isFinite(datasourceId) && datasourceId > 0;
  const { data, error } = useRequest(() => getLogFields(cate, datasourceId, range), {
    ready: datasourceReady && Boolean(range),
    refreshDeps: [cate, datasourceId, range],
  });

  return (
    <>
      <Form.Item
        label={t(cate === 'loki' ? 'loki:builder.label' : 'victorialogs:builder.field')}
        name={['query', 'field']}
        // 数据源变量暂未解析时仍保留表单字段，避免 preserve={false} 清掉查询草稿。
        rules={datasourceReady ? [{ required: true, whitespace: true }] : [{ validator: () => Promise.reject(new Error(t('common:datasource.id_required'))) }]}
        extra={error?.message}
      >
        <AutoComplete allowClear options={data} filterOption={(input, option) => String(option?.value).toLowerCase().includes(input.toLowerCase())} />
      </Form.Item>
      <Form.Item
        label={t('query.title')}
        name={['query', 'query']}
        extra={
          <span>
            {t('var.multi')} <code>{multiValueExample[cate]}</code>
          </span>
        }
      >
        <Input.TextArea autoSize={{ minRows: 1, maxRows: 6 }} placeholder={cate === 'loki' ? '{job="api"}' : '*'} />
      </Form.Item>
    </>
  );
}
