import React, { useContext, useMemo } from 'react';
import { Form, Space, Input } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import { withFlashcatFrom } from '@/utils/flashcatFrom';
import { N9E_SITE_ORIGIN, isChineseLanguage } from '@/utils/n9eSiteDoc';
import { DatasourceCateEnum } from '@/utils/constant';
import { VariableQuerybuilder as ClickHouse } from '@/plugins/clickHouse';
import Elasticsearch from '@/plugins/elasticsearch/Dashboard/VariableQuerybuilder';

import { IVariable } from './definition';
import { replaceExpressionVars, getVaraiableSelected } from './constant';

// @ts-ignore
import VariableQuerybuilderPro from 'plus:/parcels/Dashboard/VariableQuerybuilder';
import UsageDocs from '@/components/UsageDocs';

interface Props {
  dashboardId: string;
  variables: IVariable[];
}

export default function Querybuilder(props: Props) {
  const { t, i18n } = useTranslation('dashboard');
  const { datasourceList } = useContext(CommonStateContext);
  const { dashboardId, variables } = props;
  const datasourceCate = Form.useWatch(['datasource', 'cate']);
  const datasourceValue = Form.useWatch(['datasource', 'value']);
  const currentdatasourceValue = _.toNumber(
    replaceExpressionVars({
      text: datasourceValue,
      variables: variables,
      limit: variables.length,
      dashboardId,
      datasourceList,
    }),
  );
  const variablesWithSelectedValue = useMemo(() => variables.map((variable) => ({ ...variable, value: getVaraiableSelected(variable, dashboardId) })), [dashboardId, variables]);

  if (datasourceCate === DatasourceCateEnum.elasticsearch) {
    return <Elasticsearch variables={variablesWithSelectedValue} />;
  }
  if (_.includes(['prometheus', 'pgsql'], datasourceCate)) {
    return (
      <div>
        <Form.Item
          label={
            <Space>
              {t('var.definition')}
              {datasourceCate === 'prometheus' && (
                <UsageDocs>
                  <QuestionCircleOutlined
                    onClick={() => {
                      // 非中文界面跳转新官网的英文变量文档，中文界面保留视频教程
                      if (!isChineseLanguage(i18n.language)) {
                        window.open(withFlashcatFrom(`${N9E_SITE_ORIGIN}/docs/query/variables`));
                        return;
                      }
                      window.open(
                        withFlashcatFrom('https://flashcat.cloud/media/?type=夜莺监控&source=aHR0cHM6Ly9kb3dubG9hZC5mbGFzaGNhdC5jbG91ZC9uOWUtMTMtZGFzaGJvYXJkLWludHJvLm1wNA=='),
                      );
                    }}
                  />
                </UsageDocs>
              )}
            </Space>
          }
          name='definition'
          rules={[{ required: true, message: t('var.definition_msg1') }]}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
        </Form.Item>
      </div>
    );
  }
  if (datasourceCate === DatasourceCateEnum.ck) {
    return <ClickHouse />;
  }
  return <VariableQuerybuilderPro {...props} variables={variablesWithSelectedValue} datasourceCate={datasourceCate} datasourceValue={currentdatasourceValue} />;
}
