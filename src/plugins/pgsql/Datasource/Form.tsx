import React, { useRef } from 'react';
import { Form } from 'antd';

import { DatasourceForm } from '@/pages/datasource/components/FormLayout';
import Name from '@/pages/datasource/components/items/Name';
import Description from '@/pages/datasource/components/items/Description';
import Footer from '@/pages/datasource/components/items/Footer';
import Cluster from '@/pages/datasource/components/items/Cluster';
import Conn from '@/components/DBSettings/Conn';

import { NAME_SPACE } from '../constants';
import './style.less';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        onFinish(values, clusterRef.current);
      }}
      initialValues={data}
    >
      <Name />
      <Conn type={NAME_SPACE} />
      <Cluster form={form} clusterRef={clusterRef} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} />
    </DatasourceForm>
  );
}
