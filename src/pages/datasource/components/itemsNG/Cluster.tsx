import React, { useEffect, useState } from 'react';
import { Form, Select } from 'antd';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';

import { FormSection } from '../FormLayout';
import { getServerClusters } from '../../services';

export default function Cluster({ cate, clusterRef }) {
  const { t } = useTranslation('datasourceManage');
  const [clusters, setClusters] = useState<any[]>([]);
  const form = Form.useFormInstance();

  useEffect(() => {
    getServerClusters().then((res) => {
      setClusters(res);
      // 新增的时候，自动填充第一个集群
      const values = form.getFieldsValue();
      if (values?.cluster_name === undefined) {
        form.setFieldsValue({ cluster_name: res?.[0] });
      }
    });
  }, []);
  return (
    <FormSection title={<label htmlFor={`settings_${cate}.cluster_name`}>{t('form.cluster')}</label>} help={t('form.cluster_tip')}>
      <Form.Item name={['settings', `${cate}.cluster_name`]}>
        <Select ref={clusterRef} allowClear>
          {_.map(_.concat(clusters, 'no_assigned_engine'), (item) => {
            return (
              <Select.Option key={item} value={item}>
                {item}
              </Select.Option>
            );
          })}
        </Select>
      </Form.Item>
    </FormSection>
  );
}
