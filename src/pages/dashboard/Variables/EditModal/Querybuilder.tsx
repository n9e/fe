import React, { useContext } from 'react';
import { Alert, Form } from 'antd';
import _ from 'lodash';

import { CommonStateContext } from '@/App';
import { DatasourceCateEnum } from '@/utils/constant';
import { VariableQuerybuilder as ClickHouse } from '@/plugins/clickHouse';
import { VariableQuerybuilder as Prometheus } from '@/plugins/prometheus';
import { VariableQuerybuilder as Elasticsearch } from '@/plugins/elasticsearch';

import LogVariableQuery from '@/plugins/shared/Dashboard/LogQuery/VariableQuery';
import { replaceDatasourceVariables } from '../utils/replaceTemplateVariables';

// @ts-ignore
import VariableQuerybuilderPro from 'plus:/parcels/Dashboard/VariableQuerybuilder';

export default function Querybuilder({ variables }: { variables?: import('../types').IVariable[] }) {
  const { datasourceList } = useContext(CommonStateContext);
  const datasourceCate = Form.useWatch(['datasource', 'cate']);
  const datasourceValue = Form.useWatch(['datasource', 'value']);
  const currentdatasourceValue = replaceDatasourceVariables(datasourceValue, {
    datasourceList,
    variables,
  });
  const subProps = {
    datasourceCate,
  };

  return (
    <>
      {currentdatasourceValue === undefined && datasourceValue !== undefined && <Alert className='mb-2' type='warning' message={`Invalid datasource value ${datasourceValue}`} />}
      <div style={{ display: currentdatasourceValue === undefined ? 'none' : 'block' }}>
        {datasourceCate === DatasourceCateEnum.prometheus && <Prometheus />}
        {datasourceCate === DatasourceCateEnum.elasticsearch && <Elasticsearch variables={variables} />}
        {datasourceCate === DatasourceCateEnum.ck && <ClickHouse />}
        {(datasourceCate === 'loki' || datasourceCate === 'victorialogs') && <LogVariableQuery key={datasourceCate} cate={datasourceCate} datasourceId={currentdatasourceValue} />}
        <VariableQuerybuilderPro variables={variables} {...subProps} datasourceValue={currentdatasourceValue!} />
      </div>
    </>
  );
}
