import React from 'react';
import { Tabs } from 'antd';
import { ArrowLeft } from 'lucide-react';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import './index.less';
import './locale';

export interface DetailTab {
  key: string;
  label: React.ReactNode;
  /** A count shown after the label. */
  count?: number;
  /** The count is a number of problems: red when above zero. */
  danger?: boolean;
}

interface DetailPageProps {
  onBack?: () => void;
  icon?: React.ReactNode;
  title: React.ReactNode;
  /** Switches to another object of the same kind, right after the name. */
  switcher?: React.ReactNode;
  /** Only for states that need attention: a normal state shows nothing. */
  status?: React.ReactNode;
  /** Type, environment and other facts about where the object lives, shown in muted text. */
  meta?: React.ReactNode[];
  /** Time range, refresh and page-wide actions. */
  extra?: React.ReactNode;
  /** The problem to act on, with a way into the diagnosis. Nothing when there is none. */
  notice?: React.ReactNode;
  tabs?: DetailTab[];
  /** Controls that scope every tab, such as the run being looked at, at the right end of the tab bar. */
  tabsExtra?: React.ReactNode;
  activeTab?: string;
  onTabChange?: (key: string) => void;
  children: React.ReactNode;
}

/**
 * Skeleton for detail pages: header, tabs, notice, then the tab content.
 * The content is a stack of `Section` cards 16px apart.
 */
export type DetailPageHeader = Omit<DetailPageProps, 'tabs' | 'tabsExtra' | 'activeTab' | 'onTabChange' | 'notice' | 'children'>;

export default function DetailPage({ onBack, icon, title, switcher, status, meta, extra, notice, tabs, tabsExtra, activeTab, onTabChange, children }: DetailPageProps) {
  const { t } = useTranslation('detailPage');
  return (
    <div className='flex min-w-0 flex-col gap-4'>
      <div className='flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2'>
        <div className='flex min-w-0 items-center gap-2'>
          {onBack && (
            <button
              type='button'
              aria-label={t('back')}
              onClick={onBack}
              className='-ml-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-hint transition-colors hover:bg-fc-200 hover:text-title focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fc-fill-primary)]'
            >
              <ArrowLeft size={16} />
            </button>
          )}
          {icon && <span className='flex shrink-0 items-center'>{icon}</span>}
          <h2 className='m-0 min-w-0 truncate text-l2 font-medium text-title'>{title}</h2>
          {switcher}
          {status}
          {meta?.filter(Boolean).map((m, i) => (
            <span key={i} className='shrink-0 whitespace-nowrap text-hint'>
              {m}
            </span>
          ))}
        </div>
        {extra && <div className='flex shrink-0 flex-wrap items-center gap-2'>{extra}</div>}
      </div>
      {tabs && (
        <Tabs className='fc-detail-page-tabs' activeKey={activeTab} onChange={onTabChange} tabBarExtraContent={tabsExtra}>
          {tabs.map((tab) => (
            <Tabs.TabPane
              key={tab.key}
              tab={
                <span className='flex items-center gap-1.5'>
                  {tab.label}
                  {tab.count !== undefined && <span className={classNames('tabular-nums', tab.danger && tab.count > 0 ? 'text-red-1100' : 'text-hint')}>{tab.count}</span>}
                </span>
              }
            />
          ))}
        </Tabs>
      )}
      {notice}
      {children}
    </div>
  );
}

interface SectionProps {
  title?: React.ReactNode;
  /** Shown after the title in muted text. */
  count?: React.ReactNode;
  extra?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** One card per block. Cards are never nested: group inside with a title or a divider. */
export function Section({ title, count, extra, className, children }: SectionProps) {
  return (
    <section className={classNames('min-w-0 rounded-lg border border-solid border-[var(--fc-border-color)] bg-fc-100 p-4', className)}>
      {(title || extra) && (
        <div className='mb-3 flex min-h-[24px] items-center justify-between gap-4'>
          <div className='flex min-w-0 items-baseline gap-2'>
            <h3 className='m-0 truncate text-l1 font-medium text-title'>{title}</h3>
            {count !== undefined && count !== null && <span className='shrink-0 text-hint tabular-nums'>{count}</span>}
          </div>
          {extra && <div className='flex shrink-0 items-center gap-2'>{extra}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export interface InfoItem {
  label: React.ReactNode;
  value?: React.ReactNode;
  /** Spans the whole row, for long values such as paths. */
  wide?: boolean;
}

const blank = (v: React.ReactNode) => v === undefined || v === null || v === '' || v === '—' || v === '-';

/** Facts as label over value. Empty values take no room. */
export function InfoGrid({ items }: { items: InfoItem[] }) {
  const shown = items.filter((i) => !blank(i.value));
  if (!shown.length) return null;
  return (
    <dl className='m-0 grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-3 xl2:grid-cols-4'>
      {shown.map((item, i) => (
        <div key={i} className={classNames('flex min-w-0 flex-col gap-0.5', item.wide && 'col-span-full')}>
          <dt className='truncate text-hint'>{item.label}</dt>
          <dd className='m-0 break-words text-main'>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
