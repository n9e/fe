import React, { useRef } from 'react';
import { Form } from 'antd';

import { DatasourceForm } from '@/pages/datasource/components/FormLayout';
import { IS_PRO } from '@/utils/constant';
import Name from '@/pages/datasource/components/items/Name';
import Description from '@/pages/datasource/components/items/Description';
import Footer from '@/pages/datasource/components/items/Footer';
import Cluster from '@/pages/datasource/components/items/Cluster';

import Conn from './components/Conn';
import './style.less';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();
  // 编辑历史数据源时保留已启用的转发，避免修改其他字段时改变查询路径。
  const existingEdgeQuery = IS_PRO && data?.settings?.use_edge === true;

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        if (existingEdgeQuery) {
          values.settings.use_edge = true;
        }
        onFinish(values, clusterRef.current);
      }}
      initialValues={data}
    >
      <Name />
      <Conn type='mysql' />
      <Cluster form={form} clusterRef={clusterRef} requireValidCluster={existingEdgeQuery} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} disableTestAndSave={existingEdgeQuery} />
    </DatasourceForm>
  );
}
