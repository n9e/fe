import React, { useContext, useRef, useState } from 'react';
import { Form, Input, Checkbox, Tooltip, Alert, Drawer, Select } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { Trans, useTranslation } from 'react-i18next';

import { DatasourceForm, FormSection, AddressCard } from '@/pages/datasource/components/FormLayout';
import { IS_PLUS, IS_PRO } from '@/utils/constant';
import { CommonStateContext } from '@/App';
import Markdown from '@/components/Markdown';
import DeploymentModeSection, { useDeploymentMode } from '@/pages/datasource/components/items/DeploymentMode';
import { centerAddressValidation, internalAddressValidation, normalizeDeploymentValues } from '@/pages/datasource/utils/deploymentMode';
import EdgeQuerySwitch from '../../components/items/EdgeQuerySwitch';
import Name from '../../components/items/Name';
import HTTP, { HTTPAddress } from '../../components/items/HTTP';
import BasicAuth from '../../components/items/BasicAuth';
import SkipTLSVerify from '../../components/items/SkipTLSVerify';
import Headers from '../../components/items/Headers';
import Description from '../../components/items/Description';
import Footer from '../../components/items/Footer';
import Cluster from '../../components/items/Cluster';
import MTLS from '../../components/items/MTLS';
import { isChineseLanguage } from '@/utils/n9eSiteDoc';
import prom_installation from './prom_installation.md';

// 非中文界面使用 Prometheus 官方发布地址，中文界面保留国内下载镜像
const PROM_MIRROR_URL = 'download.flashcat.cloud/prometheus-2.50.1.linux-amd64.tar.gz';
const PROM_OFFICIAL_URL = 'https://github.com/prometheus/prometheus/releases/download/v2.50.1/prometheus-2.50.1.linux-amd64.tar.gz';

export default function FormCpt({ data, onFinish, submitLoading }: any) {
  const { t, i18n } = useTranslation('datasourceManage');
  const [form] = Form.useForm();
  const clusterRef = useRef<any>();
  const { mode, queryViaEdge, initialValues } = useDeploymentMode(form, 'prometheus', data);
  const { groupedDatasourceList } = useContext(CommonStateContext);
  const datasources = _.get(groupedDatasourceList, 'prometheus', []);
  const [helpDrawerVisible, setHelpDrawerVisible] = useState(false);

  return (
    <DatasourceForm
      form={form}
      onFinish={(values) => {
        onFinish(normalizeDeploymentValues('prometheus', values), clusterRef.current);
      }}
      initialValues={initialValues}
    >
      {_.isEmpty(datasources) && (
        <Alert
          message={
            <Trans
              ns='datasourceManage'
              i18nKey='form.prom.help_content'
              components={{
                a: (
                  <a
                    onClick={() => {
                      setHelpDrawerVisible(true);
                    }}
                  />
                ),
              }}
            />
          }
        />
      )}
      <Name />
      <DeploymentModeSection form={form} type='prometheus' />
      <HTTP>
        {mode === 'edge' && <EdgeQuerySwitch form={form} />}
        {!queryViaEdge && (
          <HTTPAddress label={t('form.center_url')} validation={centerAddressValidation()}>
            <div className='datasource-address-help'>
              <div>{t('form.prom.url_tip')}</div>
              <div>{'1. Prometheus:  http://localhost:9090/'}</div>
              <div>{'2. Thanos:  http://localhost:19192/'}</div>
              <div>{'3. VictoriaMetrics Cluster Version:  http://{vmselect}:8481/select/0/prometheus/'}</div>
              <div>{'4. VictoriaMetrics Single-Node Version: http://{vmselect}:8428/'}</div>
              <div>{'5. M3:  http://localhost:7201/'}</div>
              <div>{'6. SLS:  https://{project}.{sls-enpoint}/prometheus/{project}/{metricstore}/'}</div>
              <div>{'7. Mimir:  http://mimir:9009/prometheus'}</div>
            </div>
          </HTTPAddress>
        )}
        {(!IS_PRO || mode === 'edge') && (
          <AddressCard tone='internal'>
            <Form.Item
              label={t('form.prom.read_addr')}
              tooltip={t(queryViaEdge ? 'form.edge_address_required' : 'form.prom.read_addr_tip')}
              name={['settings', 'internal_addr']}
              {...internalAddressValidation(t('form.edge_address_required'))}
            >
              <Input />
            </Form.Item>
          </AddressCard>
        )}
        <AddressCard tone='write'>
          <Form.Item
            label={
              <div>
                <span>Remote Write URL</span>
                <Tooltip
                  overlayClassName='datasource-form-tooltip'
                  title={
                    <div>
                      {t('form.prom.write_addr_tip')}
                      <br />
                      1. Prometheus: http://localhost:9090/api/v1/write <br />
                      2. Thanos: http://localhost:19192/ <br />
                      3. VictoriaMetrics Cluster Version: http://{'{'}vminsert{'}'}:8480/insert/0/prometheus/api/v1/write <br />
                      4. VictoriaMetrics Single Version: http://localhost:8428/api/v1/write
                    </div>
                  }
                >
                  <QuestionCircleOutlined className='ant-form-item-tooltip' />
                </Tooltip>
              </div>
            }
            name={['settings', 'write_addr']}
          >
            <Input />
          </Form.Item>
        </AddressCard>
      </HTTP>
      <FormSection title={t('form.auth')}>
        <BasicAuth />
        <SkipTLSVerify />
        <Headers />
      </FormSection>
      <FormSection title={t('common:advanced_settings')} collapsible>
        <MTLS namePath={['http', `tls`]} />
      </FormSection>
      <FormSection title={t('form.other')}>
        <Form.Item label={t('form.prom.tsdb_type')} name={['settings', 'prometheus.tsdb_type']}>
          <Select
            options={_.map(['Prometheus', 'Thanos', 'VictoriaMetrics', 'M3', 'SLS'], (item) => {
              return { label: item, value: item };
            })}
            showSearch
          />
        </Form.Item>
        <Form.Item valuePropName='checked' name={[`is_default`]} hidden={!IS_PLUS}>
          <Checkbox>
            {t('default')}
            <Tooltip title={t('default_tip')}>
              <div className='ant-form-item-label' style={{ padding: 0 }}>
                <label>
                  <QuestionCircleOutlined className='ant-form-item-tooltip' />
                </label>
              </div>
            </Tooltip>
          </Checkbox>
        </Form.Item>
      </FormSection>
      <Cluster form={form} clusterRef={clusterRef} edgeMode={mode === 'edge'} requireValidCluster={queryViaEdge} />
      <Description />
      <Footer id={data?.id} submitLoading={submitLoading} disableTestAndSave={queryViaEdge} />
      <Drawer
        visible={helpDrawerVisible}
        width={800}
        title={t('form.prom.prom_installation_title')}
        onClose={() => {
          setHelpDrawerVisible(false);
        }}
        className='n9e-antd-drawer'
      >
        <div>
          <Trans
            ns='datasourceManage'
            i18nKey='form.prom.prom_installation'
            components={{
              a: <a href='https://prometheus.io/docs/prometheus/latest/installation/' target='_blank' />,
            }}
          />
        </div>
        <Markdown content={isChineseLanguage(i18n.language) ? prom_installation : prom_installation.replace(PROM_MIRROR_URL, PROM_OFFICIAL_URL)} />
      </Drawer>
    </DatasourceForm>
  );
}
