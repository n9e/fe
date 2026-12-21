import React, { useContext, useEffect } from 'react';
import { Button, Form, Radio, Tooltip } from 'antd';
import type { FormInstance } from 'antd';
import { BookOutlined, CloudServerOutlined, DeploymentUnitOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import DocumentDrawer from '@/components/DocumentDrawer';
import UsageDocs from '@/components/UsageDocs';
import { IS_ENT, IS_PRO } from '@/utils/constant';
import { getDeploymentMode, getPrometheusAddress, isQueryViaEdge, type DeploymentDatasource, type DeploymentMode } from '../../utils/deploymentMode';
import { FormSection } from '../FormLayout';

const EDGE_MODE_DOC_PATH = '/docs/content/flashcat/infrastructure/datasource/how-to-integrate-datasource-in-edge-mode/';

export function useDeploymentMode(form: FormInstance, type: DeploymentDatasource, data?: { settings?: Record<string, unknown> }) {
  const initialMode: DeploymentMode = IS_PRO ? getDeploymentMode(type, data?.settings) : 'default';
  const initialUseEdge = IS_PRO && initialMode === 'edge' && data?.settings?.use_edge === true;
  const watchedMode = Form.useWatch(['settings', 'deployment_mode'], form);
  const mode: DeploymentMode = IS_PRO ? watchedMode ?? initialMode : 'default';
  // The switch unmounts in default mode, but its current value remains in the form store.
  const watchedUseEdge = Form.useWatch(['settings', 'use_edge'], form);
  const useEdge = IS_PRO ? watchedUseEdge ?? form.getFieldValue(['settings', 'use_edge']) ?? initialUseEdge : false;
  const queryViaEdge = isQueryViaEdge(mode, useEdge);

  useEffect(() => {
    if (!queryViaEdge) {
      return;
    }
    if (type === 'doris') {
      form.setFieldsValue({ settings: { 'doris.addr': '' } });
    } else if (type === 'elasticsearch') {
      form.setFieldsValue({ http: { url: '', urls: [''] } });
    } else {
      form.setFieldsValue({ http: { url: '' } });
    }
  }, [form, queryViaEdge, type]);

  return {
    mode,
    queryViaEdge,
    initialValues: {
      ...data,
      settings: {
        ...data?.settings,
        ...(type === 'prometheus' && { internal_addr: getPrometheusAddress(data?.settings, 'internal_addr'), write_addr: getPrometheusAddress(data?.settings, 'write_addr') }),
        ...(IS_PRO && { deployment_mode: initialMode, use_edge: initialUseEdge }),
      },
    },
  };
}

export default function DeploymentModeSection({ form, type }: { form: FormInstance; type: DeploymentDatasource }) {
  const { t, i18n } = useTranslation('datasourceManage');
  const { darkMode } = useContext(CommonStateContext);
  const mode: DeploymentMode = Form.useWatch(['settings', 'deployment_mode'], form) ?? form.getFieldValue(['settings', 'deployment_mode']) ?? 'default';

  if (!IS_PRO) {
    return null;
  }

  return (
    <FormSection title={t('form.deployment_mode')} required>
      <div className='flex flex-wrap items-center gap-3'>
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
                <Tooltip
                  title={t(type === 'elasticsearch' ? 'form.es_edge_mode_tip' : 'form.edge_mode_tip')}
                  overlayClassName='datasource-form-tooltip'
                  trigger={['hover', 'focus']}
                >
                  <QuestionCircleOutlined tabIndex={0} />
                </Tooltip>
              </Radio>
            </Radio.Group>
          </Form.Item>
        </div>
        {IS_ENT && mode === 'edge' && (
          <UsageDocs>
            <Button
              type='link'
              size='small'
              className='flex h-auto items-center border-0 p-0 text-xs'
              icon={<BookOutlined aria-hidden />}
              onClick={() => {
                DocumentDrawer({
                  language: i18n?.language,
                  darkMode,
                  title: t('form.edge_mode_doc'),
                  type: 'iframe',
                  documentPath: EDGE_MODE_DOC_PATH,
                });
              }}
            >
              {t('form.edge_mode_doc')}
            </Button>
          </UsageDocs>
        )}
      </div>
    </FormSection>
  );
}
