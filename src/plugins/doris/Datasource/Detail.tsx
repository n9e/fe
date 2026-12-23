import React from 'react';
import { Row, Col } from 'antd';
import { useTranslation } from 'react-i18next';

import { IS_PRO } from '@/utils/constant';

interface Props {
  data: any;
}
export default function Index(props: Props) {
  const { t } = useTranslation('datasourceManage');
  const { data } = props;
  const type = 'doris';
  const queryViaEdge = IS_PRO && data.settings?.use_edge === true;
  const internalAddr = typeof data.settings?.['doris.internal_addr'] === 'string' ? data.settings['doris.internal_addr'].trim() : '';

  return (
    <div>
      <div className='page-title'>FE node</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={24}>{t(queryViaEdge ? 'form.doris_internal_addr' : 'form.doris_center_addr')}：</Col>
          <Col span={24} className='second-color'>
            {data.settings?.[queryViaEdge ? 'doris.internal_addr' : 'doris.addr'] || '-'}
          </Col>
          {!queryViaEdge && internalAddr && (
            <>
              <Col span={24} className='mt-2'>
                {t('form.doris_internal_addr')}：
              </Col>
              <Col span={24} className='second-color'>
                {internalAddr}
              </Col>
            </>
          )}
        </Row>
      </div>
      <div className='page-title'>{t('form.auth')}</div>
      <div className='flash-cat-block'>
        <Row gutter={16}>
          <Col span={12}>{t('form.username')}：</Col>
          <Col span={12}>{t('form.password')}：</Col>
          <Col span={12} className='second-color'>
            {data.settings ? data.settings['doris.user'] : '-'}
          </Col>
          <Col span={12} className='second-color'>
            {data.settings ? '******' : '-'}
          </Col>
        </Row>
      </div>
      <div className='page-title'>{t('common:advanced_settings')}</div>
      <div className='flash-cat-block'>
        <Col span={24}>{t('datasource:datasource.timeout_ms')}</Col>
        <Col span={24} className='second-color'>
          {data.settings[`${type}.timeout`] || '-'}
        </Col>
        <Col span={24}>{t('datasource:datasource.max_query_rows')}</Col>
        <Col span={24} className='second-color'>
          {data.settings[`${type}.max_query_rows`] || '-'}
        </Col>
        <Col span={24}>{t('datasource:datasource.max_idle_conns')}</Col>
        <Col span={24} className='second-color'>
          {data.settings[`${type}.max_idle_conns`] || '-'}
        </Col>
        <Col span={24}>{t('datasource:datasource.max_open_conns')}</Col>
        <Col span={24} className='second-color'>
          {data.settings[`${type}.max_open_conns`] || '-'}
        </Col>
        <Col span={24}>{t('datasource:datasource.conn_max_lifetime')}</Col>
        <Col span={24} className='second-color'>
          {data.settings[`${type}.conn_max_lifetime`] || '-'}
        </Col>
      </div>
      <div className='page-title'>{t('form.other')}</div>
      <div className='flash-cat-block'>
        {IS_PRO && (
          <Row gutter={16}>
            <Col span={24}>{t('form.edge_query')}：</Col>
            <Col span={24} className='second-color'>
              {queryViaEdge ? t('form.yes') : t('form.no')}
            </Col>
          </Row>
        )}
        <Row gutter={16}>
          <Col span={24}>{t('datasourceManage:form.cluster')}：</Col>
          <Col span={24} className='second-color'>
            {data['cluster_name'] || '-'}
          </Col>
        </Row>
      </div>
    </div>
  );
}
