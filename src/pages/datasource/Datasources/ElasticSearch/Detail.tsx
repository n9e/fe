import React from 'react';
import { Row, Col, Space } from 'antd';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import AdvancedWrap from '@/components/AdvancedWrap';
import { IS_PRO } from '@/utils/constant';
import { EdgeClusterStatusBadge } from '../../components/items/EdgeQuerySwitch';
import { configuredUrls, getElasticsearchUrls } from '../../utils/deploymentMode';

interface Props {
  data: any;
}
export default function Index(props: Props) {
  const { t } = useTranslation('datasourceManage');
  const { data } = props;
  const queryViaEdge = IS_PRO && data.settings?.use_edge === true;
  const internalUrls = configuredUrls(data.settings?.internal_urls);
  const urls = queryViaEdge ? internalUrls : getElasticsearchUrls(data.http);

  return (
    <div>
      <div className='page-title'>HTTP</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={24}>{t(queryViaEdge ? 'form.internal_url' : 'form.center_url')}：</Col>
          <Col span={24} className='second-color'>
            {urls.length ? urls.map((url) => <div key={url}>{url}</div>) : '-'}
          </Col>
          {!queryViaEdge && internalUrls.length > 0 && (
            <>
              <Col span={24} className='mt-2'>
                {t('form.internal_url')}：
              </Col>
              <Col span={24} className='second-color'>
                {internalUrls.map((url) => (
                  <div key={url}>{url}</div>
                ))}
              </Col>
            </>
          )}
        </Row>
      </div>
      <div className='page-title'>{t('form.auth')}</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={8}>{t('form.username')}：</Col>
          <Col span={8}>{t('form.password')}：</Col>
          <Col span={8}>{t('form.skip_ssl_verify')}：</Col>
          <Col span={8} className='second-color'>
            {data?.auth?.basic_auth_user || '-'}
          </Col>
          <Col span={8} className='second-color'>
            {data?.auth?.basic_auth_password ? '******' : '-'}
          </Col>
          <Col span={8} className='second-color'>
            {data.http?.tls?.skip_tls_verify ? t('form.yes') : t('form.no')}
          </Col>
        </Row>
      </div>
      {!_.isEmpty(data?.http?.headers) && (
        <>
          <div className='page-title'>{t('form.headers')}</div>
          <div className='flash-cat-block'>
            <Row gutter={16}>
              {_.map(data?.http?.headers, (val, key) => {
                return (
                  <Col key={key} span={24}>
                    {key + ' : ' + val}
                  </Col>
                );
              })}
            </Row>
          </div>
        </>
      )}
      <div className='page-title'>{t('form.other')}</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={8}>{t('form.es.version')}：</Col>
          <Col span={8}>{t('form.es.max_shard')}：</Col>
          <Col span={8}>{t('form.es.min_interval')}：</Col>
          <Col span={8} className='second-color'>
            {data.settings?.version || '-'}
          </Col>
          <Col span={8} className='second-color'>
            {data.settings?.max_shard || '-'}
          </Col>
          <Col span={8} className='second-color'>
            {data.settings?.min_interval || '-'}
          </Col>
          <Col span={24} className='mt-2'>
            {t('form.es.write_config')}:
          </Col>
          <Col span={24} className='second-color'>
            {data.settings?.enable_write ? t('form.es.enable_write') : t('form.es.disable_write')}
          </Col>
        </Row>
        <AdvancedWrap var='VITE_IS_PRO,VITE_IS_ENT'>
          {IS_PRO && (
            <Row gutter={16} className='mt-2 mb-2'>
              <Col span={24}>{t('form.edge_query')}：</Col>
              <Col span={24} className='second-color'>
                {queryViaEdge ? t('form.yes') : t('form.no')}
              </Col>
            </Row>
          )}
          <Row gutter={16}>
            <Col span={24}>{t('form.cluster')}：</Col>
            <Col span={24} className='second-color'>
              <Space>
                <span>{data?.cluster_name || '-'}</span>
                {queryViaEdge && <EdgeClusterStatusBadge clusterName={data?.cluster_name} />}
              </Space>
            </Col>
          </Row>
        </AdvancedWrap>
      </div>
    </div>
  );
}
