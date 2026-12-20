/*
 * Copyright 2022 Nightingale Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */
import React, { useState } from 'react';
import { Alert, Button } from 'antd';
import { LineChartOutlined, CloseCircleOutlined } from '@ant-design/icons';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';

import PageLayout from '@/components/pageLayout';
import { useExplorerDatasources } from '@/components/ExplorerDatasourceGuide';
import { useAiChatContext } from '@/components/AiChatNG';
import { IS_ENT } from '@/utils/constant';

import { useLocation } from 'react-router-dom';
import { metricSource } from './metricSource';
import Explorer from './Explorer';
import './index.less';

export default function MetricExplorerPage() {
  const { t } = useTranslation('explorer');
  const { search } = useLocation();
  const { guide, datasources } = useExplorerDatasources('metric');
  const { queryPageFrom, closeAiChat } = useAiChatContext();
  const [panels, setPanels] = useState([
    {
      uuid: _.uniqueId('panel_'),
    },
  ]);

  const pageProps = {
    title: t('title'),
    icon: <LineChartOutlined />,
    doc: IS_ENT ? '/docs/content/flashcat/metric/explore/' : 'https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/quickstart/ad-hoc/',
  };
  if (guide) return <PageLayout {...pageProps}>{guide}</PageLayout>;

  const requested = metricSource(search, datasources);
  if (requested === null)
    return (
      <PageLayout {...pageProps}>
        <div className='p-4'>
          <Alert type='warning' showIcon message={t('invalidMetricSource')} />
        </div>
      </PageLayout>
    );
  const defaultCate = requested || (datasources.some((source) => source.plugin_type === 'prometheus') ? 'prometheus' : datasources[0].plugin_type);
  return (
    <PageLayout {...pageProps}>
      <div className='n9e'>
        <div className='w-full h-full flex'>
          <div className='flex-1 min-w-0 h-full best-looking-scroll'>
            {_.map(panels, (panel, idx) => {
              return (
                <div
                  key={requested ? panel.uuid + ':' + new URLSearchParams(search).get('data_source_id') + ':' + (new URLSearchParams(search).get('prom_ql') || '') : panel.uuid}
                  className='bg-fc-100 fc-border rounded-lg p-4 mb-4 relative flex'
                >
                  <Explorer tabKey={panel.uuid} type='metric' defaultCate={defaultCate} panelIdx={idx} />
                  {panels.length > 1 && (
                    <CloseCircleOutlined
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 4,
                        fontSize: 14,
                      }}
                      onClick={() => {
                        const currentPanelKey = (queryPageFrom?.param as any)?.panelKey;
                        if (currentPanelKey === panel.uuid) {
                          closeAiChat();
                        }
                        setPanels(_.filter(panels, (item) => item.uuid !== panel.uuid));
                      }}
                    />
                  )}
                </div>
              );
            })}
            <Button
              className='w-full mb-4'
              onClick={() => {
                setPanels([...panels, { uuid: _.uniqueId('panel_') }]);
              }}
            >
              {t('addPanel')}
            </Button>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
