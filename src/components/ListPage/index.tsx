import React from 'react';
import { Alert, Button, Empty } from 'antd';
import { CircleAlert } from 'lucide-react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';
import moment from 'moment';

import RefreshIcon from '@/components/RefreshIcon';
import './locale';

export interface ListPageMetric {
  key: string;
  label: string;
  /** `undefined` until known: an unknown number must never read as zero. */
  value?: React.ReactNode;
  /** Colors the number when it is above zero. */
  tone?: 'warning' | 'danger';
  /** What the number counts, such as "last 7 days" or "of 12 jobs". */
  hint?: React.ReactNode;
  /** Whether the click filter below is applied. */
  active?: boolean;
  onClick?: () => void;
}

interface ListPageProps {
  /** At most five, shown as one strip. */
  metrics?: ListPageMetric[];
  /** Stays available on an empty list, where rows may have been added elsewhere. */
  onRefresh: () => void;
  /** Off when the page already offers a refresh, for example next to its tabs. Retry still calls `onRefresh`. */
  refreshButton?: boolean;
  /** Narrows the rows: search first, then filters. */
  filters?: React.ReactNode;
  /** Set only while a filter is applied. */
  onClearFilters?: () => void;
  /** Add first, then batch actions and display options. */
  actions?: React.ReactNode;
  /** Nothing to count or narrow yet: hides the metrics and filters. */
  blank?: boolean;
  /** The last request failed. `stale` means the rows below still answer the current query; `staleAt` is when they were loaded (ms). */
  failure?: { stale: boolean; message?: string; staleAt?: number };
  /** Page notices, such as partial data. Shown below the refresh failure, which is the most urgent. */
  notices?: React.ReactNode;
  /** The table. */
  children: React.ReactNode;
}

const TONE = { warning: 'text-orange-1100', danger: 'text-red-1100' };

/**
 * Skeleton for list pages. Every region has one place and one job, so pages stay aligned with each other:
 * notice, metrics, toolbar, then the table.
 */
export default function ListPage({ metrics, onRefresh, refreshButton = true, filters, onClearFilters, actions, blank, failure, notices, children }: ListPageProps) {
  const { t } = useTranslation('listPage');
  const failed = failure && !failure.stale;
  const narrowable = !blank && !failed;
  const showRefresh = refreshButton && !failed;
  const toolbar = showRefresh || (narrowable && (filters || onClearFilters)) || actions;

  return (
    <div className='flex min-w-0 flex-col gap-4'>
      {failure?.stale && (
        <Alert
          type='warning'
          showIcon
          message={
            failure.staleAt
              ? t('refresh_failed_at', { time: moment(failure.staleAt).format(moment(failure.staleAt).isSame(moment(), 'day') ? 'HH:mm' : 'MM-DD HH:mm') })
              : t('refresh_failed')
          }
          action={
            <Button type='link' size='small' onClick={onRefresh}>
              {t('retry')}
            </Button>
          }
        />
      )}
      {notices}
      {metrics && narrowable && <StatStrip items={metrics} />}
      <div className='flex min-w-0 flex-col gap-2'>
        {toolbar && (
          <div className='flex items-start justify-between gap-4'>
            {/* 8px inside a group of controls, 12px between groups. */}
            <div className='flex min-w-0 flex-wrap items-center gap-3'>
              {showRefresh && <RefreshIcon onClick={onRefresh} />}
              {narrowable && (
                <>
                  {filters && <div className='flex min-w-0 flex-wrap items-center gap-2'>{filters}</div>}
                  {onClearFilters && (
                    <Button type='text' onClick={onClearFilters}>
                      {t('common:btn.reset')}
                    </Button>
                  )}
                </>
              )}
            </div>
            {actions && <div className='flex shrink-0 items-center gap-3'>{actions}</div>}
          </div>
        )}
        {failed ? (
          <div role='alert' className='flex flex-col items-center gap-2 rounded-lg border border-solid border-[var(--fc-border-color)] bg-fc-100 px-4 py-16 text-center'>
            <CircleAlert size={24} className='text-red-1100' aria-hidden />
            <div className='text-l1 font-medium text-title'>{t('load_failed')}</div>
            {failure.message && <div className='max-w-[460px] break-words text-hint'>{failure.message}</div>}
            <Button className='mt-2' onClick={onRefresh}>
              {t('retry')}
            </Button>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/** Empty table body while filters are applied, so that no result does not read as no data. */
export function NoMatch({ onClear }: { onClear: () => void }) {
  const { t } = useTranslation('listPage');
  return (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('no_match')}>
      <Button onClick={onClear}>{t('clear_filters')}</Button>
    </Empty>
  );
}

/** No number yet, or a number that is zero ("0", "0%", "0.0 k"): neither is colored. */
const isZeroValue = (value: React.ReactNode) =>
  value === undefined || value === null || value === '' || value === 0 || (typeof value === 'string' && /^0+(\.0+)?(?![\d.])/.test(value.trim()));

/** One row of key numbers. A number is colored only when it needs attention. */
export function StatStrip({ items }: { items: ListPageMetric[] }) {
  return (
    <div className='grid auto-cols-fr grid-flow-col gap-px overflow-hidden rounded-lg border border-solid border-[var(--fc-border-color)] bg-[var(--fc-border-color)]'>
      {items.map(({ key, label, value, hint, tone, active, onClick }) => {
        const content = (
          <>
            <span className={classNames('truncate', active ? 'font-medium text-primary' : 'text-hint')}>{label}</span>
            <span className={classNames('text-l3 font-medium tabular-nums', tone && !isZeroValue(value) ? TONE[tone] : 'text-title')}>{value ?? '—'}</span>
            {hint && <span className='truncate text-sm text-hint'>{hint}</span>}
          </>
        );
        const className = 'flex min-w-0 flex-col gap-1 bg-fc-100 px-4 py-3 text-left';
        return onClick ? (
          <button
            key={key}
            type='button'
            aria-pressed={!!active}
            className={classNames(
              className,
              'cursor-pointer border-0 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fc-fill-primary)]',
              active ? 'shadow-[inset_0_-2px_0_var(--fc-fill-primary)]' : 'hover:bg-fc-150',
            )}
            onClick={onClick}
          >
            {content}
          </button>
        ) : (
          <div key={key} className={className}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
