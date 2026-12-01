import React from 'react';
import { Form, Radio, Tooltip } from 'antd';
import type { FormInstance } from 'antd';
import { CloudServerOutlined, DeploymentUnitOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { IS_PRO } from '@/utils/constant';
import { getDeploymentMode, getPrometheusAddress, isQueryViaEdge, type DeploymentDatasource, type DeploymentMode } from '../../utils/deploymentMode';
import { FormSection } from '../FormLayout';

export function useDeploymentMode(form: FormInstance, type: DeploymentDatasource, data?: { settings?: Record<string, unknown> }) {
  const initialMode = getDeploymentMode(type, data?.settings);
  const initialUseEdge = initialMode === 'edge' && data?.settings?.use_edge === true;
  const mode: DeploymentMode = Form.useWatch(['settings', 'deployment_mode'], form) ?? initialMode;
  const useEdge = Form.useWatch(['settings', 'use_edge'], form) ?? initialUseEdge;
  return {
    mode,
    queryViaEdge: isQueryViaEdge(mode, useEdge),
    initialValues: {
      ...data,
      settings: {
        ...data?.settings,
        ...(type === 'prometheus' && { internal_addr: getPrometheusAddress(data?.settings, 'internal_addr'), write_addr: getPrometheusAddress(data?.settings, 'write_addr') }),
        deployment_mode: initialMode,
        ...(IS_PRO && { use_edge: initialUseEdge }),
      },
    },
  };
}

export default function DeploymentModeSection({ form, type }: { form: FormInstance; type: DeploymentDatasource }) {
  const { t } = useTranslation('datasourceManage');
  return (
    <FormSection title={t('form.deployment_mode')} required>
      <div role='radiogroup' aria-label={t('form.deployment_mode')} aria-required='true'>
        <Form.Item name={['settings', 'deployment_mode']} noStyle>
          <Radio.Group
            name='deployment_mode'
            className='datasource-deployment-options'
            onChange={({ target }) => {
              if (IS_PRO && target.value === 'default') {
                form.setFields([{ name: ['settings', 'use_edge'], value: false, errors: [] }]);
              }
            }}
          >
            <Radio value='default' aria-label={t('form.default_mode')}>
              <CloudServerOutlined aria-hidden />
              {t('form.default_mode')}
              <Tooltip title={t('form.default_mode_tip')} overlayClassName='datasource-form-tooltip' trigger={['hover', 'focus']}>
                <QuestionCircleOutlined tabIndex={0} />
              </Tooltip>
            </Radio>
            <Radio value='edge' aria-label={t('form.edge_mode')}>
              <DeploymentUnitOutlined aria-hidden />
              {t('form.edge_mode')}
              <Tooltip title={t(type === 'elasticsearch' ? 'form.es_edge_mode_tip' : 'form.edge_mode_tip')} overlayClassName='datasource-form-tooltip' trigger={['hover', 'focus']}>
                <QuestionCircleOutlined tabIndex={0} />
              </Tooltip>
            </Radio>
          </Radio.Group>
        </Form.Item>
      </div>
    </FormSection>
  );
}
