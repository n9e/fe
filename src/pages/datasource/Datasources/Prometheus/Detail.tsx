import React from 'react';
import { Row, Col } from 'antd';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';

import { IS_PRO } from '@/utils/constant';
import { getPrometheusAddress } from '../../utils/deploymentMode';

interface Props {
  data: any;
}
export default function Index(props: Props) {
  const { t } = useTranslation('datasourceManage');
  const { data } = props;
  const queryViaEdge = IS_PRO && data.settings?.use_edge === true;

  return (
    <div>
      <div className='page-title'>HTTP</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={24}>{t(queryViaEdge ? 'form.prom.read_addr' : 'form.center_url')}：</Col>
          <Col span={24} className='second-color'>
            {(queryViaEdge ? getPrometheusAddress(data.settings, 'internal_addr') : data.http?.url) || '-'}
          </Col>
        </Row>
      </div>
      <div className='page-title'>{t('form.auth')}</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={8}>{t('form.username')}：</Col>
          <Col span={8}>{t('form.password')}：</Col>
          <Col span={8}>{t('form.skip_ssl_verify')}：</Col>
          <Col span={8} className='second-color'>
            {data?.auth?.basic_auth ? data?.auth?.basic_auth_user : '-'}
          </Col>
          <Col span={8} className='second-color'>
            {data?.auth?.basic_auth ? '******' : '-'}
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
          <Col span={24}>Remote Write URL：</Col>
          <Col span={24} className='second-color'>
            {data.settings?.write_addr || '-'}
          </Col>
        </Row>
        {!queryViaEdge && (
          <Row gutter={16}>
            <Col span={24}>{t('form.prom.read_addr')}：</Col>
            <Col span={24} className='second-color'>
              {getPrometheusAddress(data.settings, 'internal_addr') || '-'}
            </Col>
          </Row>
        )}
        {IS_PRO && (
          <Row gutter={16}>
            <Col span={24}>{t('form.edge_query')}：</Col>
            <Col span={24} className='second-color'>
              {queryViaEdge ? t('form.yes') : t('form.no')}
            </Col>
          </Row>
        )}
        <Row gutter={16}>
          <Col span={24}>{t('form.cluster')}：</Col>
          <Col span={24} className='second-color'>
            {data?.cluster_name || '-'}
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={24}>{t('form.prom.tsdb_type')}：</Col>
          <Col span={24} className='second-color'>
            {data.settings?.['prometheus.tsdb_type'] || '-'}
          </Col>
        </Row>
      </div>
    </div>
  );
}
