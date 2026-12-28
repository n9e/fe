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
import React, { useMemo, useState } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Button, Input, Modal, Spin } from 'antd';
import { useRequest } from 'ahooks';
import { useTranslation } from 'react-i18next';
import { Virtuoso } from 'react-virtuoso';

import { getPromData } from '../services';

interface MetricsExplorer {
  url: string;
  datasourceValue: number;
  show: boolean;
  updateShow(show: boolean): void;
  insertAtCursor(query: string): void;
}

const ROW_HEIGHT = 32;

function ExplorerContent({ endpoint, onSelect }: { endpoint: string; onSelect: (metric: string) => void }) {
  const { t } = useTranslation('promQLInput');
  const [searchValue, setSearchValue] = useState('');
  const { data, loading, error, refresh } = useRequest(async (): Promise<string[]> => {
    const names = await getPromData(endpoint, {});
    if (!Array.isArray(names)) throw new Error('Invalid metric names response');
    return names;
  });
  const metrics = useMemo(() => (searchValue ? data?.filter((metric) => metric.includes(searchValue)) : data), [data, searchValue]);

  return (
    <>
      <Input
        prefix={<SearchOutlined />}
        placeholder={t('metricSearchPlaceholder')}
        onBlur={(e) => setSearchValue(e.currentTarget.value)}
        onPressEnter={(e) => {
          e.preventDefault();
          setSearchValue(e.currentTarget.value);
        }}
      />
      {loading ? (
        <div className='flex h-[120px] items-center justify-center'>
          <Spin delay={300} />
        </div>
      ) : error ? (
        <div role='alert' className='flex min-h-[120px] flex-wrap items-center justify-center gap-2'>
          <span className='text-error'>{t('metricsLoadFailed')}</span>
          <Button size='small' onClick={refresh}>
            {t('metricsRetry')}
          </Button>
        </div>
      ) : !metrics?.length ? (
        <div role='status' className='flex min-h-[120px] items-center justify-center text-hint'>
          {data?.length ? t('metricsNoMatch') : t('metricsEmpty')}
        </div>
      ) : (
        <Virtuoso
          key={searchValue}
          className='prom-graph-metrics-explorer-list best-looking-scroll mt-4 max-h-[56vh] overscroll-contain [overflow-anchor:none]'
          style={{ height: metrics.length * ROW_HEIGHT }}
          data={metrics}
          fixedItemHeight={ROW_HEIGHT}
          increaseViewportBy={ROW_HEIGHT * 32}
          itemContent={(_, metric) => (
            <div
              title={metric}
              className='box-border cursor-pointer truncate px-2 py-1.5 leading-5 hover:bg-fc-200'
              style={{ height: ROW_HEIGHT }}
              // 避免搜索框先失焦刷新列表，导致当前行收不到 click。
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(metric)}
            >
              {metric}
            </div>
          )}
        />
      )}
    </>
  );
}

const MetricsExplorer: React.FC<MetricsExplorer> = ({ url, datasourceValue, show, updateShow, insertAtCursor }) => {
  const endpoint = `${url}/${datasourceValue}/api/v1/label/__name__/values`;

  function checkMetric(value: string) {
    insertAtCursor(value);
    updateShow(false);
  }

  return (
    <Modal
      className='prom-graph-metrics-explorer-modal'
      width={540}
      visible={show}
      title='Metrics Explorer'
      footer={null}
      onCancel={() => updateShow(false)}
      getContainer={false}
      destroyOnClose
    >
      <ExplorerContent key={endpoint} endpoint={endpoint} onSelect={checkMetric} />
    </Modal>
  );
};

export default MetricsExplorer;
