import React from 'react';
import { Button, Empty, Pagination, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import moment from 'moment';

import Tags from '@/components/TableTags/Tags';

import { NS, SEVERITY_COLORS } from '../../constants';
import { formatDuration } from '../../utils/formatDuration';

interface AlertEvent {
  id: number;
  rule_name: string;
  severity: number;
  is_recovered: number;
  trigger_time: number;
  first_trigger_time: number;
  trigger_value: string;
  status: number;
  claimant?: string;
  datasource_id: number;
  tags?: string[];
}

interface Props {
  events: AlertEvent[];
  loading: boolean;
  pagination: { current: number; pageSize: number; total: number };
  onPageChange: (page: number) => void;
  getDatasourceName: (datasourceId: number) => string | undefined;
  showTags: boolean;
  showAck: boolean;
  onOpen: (event: AlertEvent) => void;
  onAck: (event: AlertEvent) => void;
}

/** Phone layout of the active alert table: one card per event, tapping a card opens the detail drawer. */
export default function AlertCardList(props: Props) {
  const { events, loading, pagination, onPageChange, getDatasourceName, showTags, showAck, onOpen, onAck } = props;
  const { t } = useTranslation(NS);

  return (
    <div className='flex h-full flex-col'>
      <div className='min-h-0 flex-1 overflow-y-auto'>
        <Spin spinning={loading}>
          {events.length === 0 && !loading && <Empty className='py-8' image={Empty.PRESENTED_IMAGE_SIMPLE} />}
          {events.map((event) => {
            const datasourceName = getDatasourceName(event.datasource_id);
            return (
              <div key={event.id} className='fc-border relative mb-2 cursor-pointer overflow-hidden rounded-lg py-3 pl-4 pr-3' onClick={() => onOpen(event)}>
                <div className={`event-card-circle absolute inset-y-0 left-0 w-[4px] ${SEVERITY_COLORS[event.is_recovered ? 3 : event.severity - 1]}`} />
                <div className='flex items-start justify-between gap-2'>
                  <a className='min-w-0 break-words text-[14px] font-medium'>{event.rule_name}</a>
                  <span className='shrink-0 text-hint'>{formatDuration(moment().diff(moment(event.first_trigger_time * 1000)))}</span>
                </div>
                <div className='mt-1 break-all text-hint'>
                  {datasourceName && <span className='mr-3'>{datasourceName}</span>}
                  <span className='whitespace-nowrap'>{moment(event.trigger_time * 1000).format('MM-DD HH:mm:ss')}</span>
                </div>
                <div className='mt-1 line-clamp-2 break-all'>
                  {t('trigger_value')}: {event.trigger_value}
                </div>
                {showTags && !!event.tags?.length && (
                  <div className='mt-2 overflow-hidden'>
                    <Tags data={event.tags} type='outline' maxCount={2} />
                  </div>
                )}
                {showAck && (
                  <div className='mt-2 flex items-center justify-between'>
                    <span className='text-hint'>{event.status === 1 ? event.claimant : t('status_0')}</span>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAck(event);
                      }}
                    >
                      {event.status === 0 ? t('claim') : t('unclaim')}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </Spin>
      </div>
      <Pagination className='shrink-0 pt-2 text-center' simple hideOnSinglePage {...pagination} onChange={onPageChange} />
    </div>
  );
}
