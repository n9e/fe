import React, { useContext, useEffect, useState } from 'react';
import classnames from 'classnames';
import { useTranslation } from 'react-i18next';
import { DownOutlined } from '@ant-design/icons';
import { FileText, Database, TriangleAlert, Workflow, Bell, CalendarClock, Settings } from 'lucide-react';

import { CommonStateContext } from '@/App';
import DocumentDrawer from '@/components/DocumentDrawer';
import UsageDocs from '@/components/UsageDocs';

import './style.less';

export interface SectionItem {
  key: string;
  title: string;
  description: string;
  tag: 'default' | 'core' | 'optional' | 'recommended';
  icon?: React.ReactNode;
  helpDoc?: {
    documentPath: string;
  };
  /** Neutral single-line header with tighter spacing. Set per item because the Pro collect and network device forms share this card and keep the original look. */
  compact?: boolean;
}

export const tagClassesMap: Record<SectionItem['tag'], string> = {
  default: 'bg-primary/10 text-primary border border-primary/20',
  core: 'bg-red-900/10 text-red-900 border border-red-900/20',
  optional: 'bg-fc-200 text-soft fc-border',
  recommended: 'bg-amber-100 text-amber-800 border border-amber-200',
};

export function getTagClassName(tag: SectionItem['tag'], darkMode: boolean) {
  return darkMode && tag === 'recommended' ? 'bg-yellow-900/10 text-yellow-1100 border border-yellow-900/20' : tagClassesMap[tag];
}

export const tagI18nKeys: Record<SectionItem['tag'], string> = {
  default: 'tag_default',
  core: 'tag_core',
  optional: 'tag_optional',
  recommended: 'tag_recommended',
};

/** Grey tag that only marks the sections a user can skip. */
export function SectionTag(props: { tag: SectionItem['tag']; className?: string }) {
  const { tag, className } = props;
  const { t } = useTranslation('alertRules');

  if (tag !== 'optional' && tag !== 'recommended') return null;
  return <span className={classnames('text-[10px] px-1.5 py-0.5 rounded leading-none bg-fc-200 text-hint fc-border', className)}>{t(tagI18nKeys[tag])}</span>;
}

const sectionIcons: Record<string, React.ReactNode> = {
  basic: <FileText size={14} />,
  datasource: <Database size={14} />,
  rule: <TriangleAlert size={14} />,
  pipeline: <Workflow size={14} />,
  notify: <Bell size={14} />,
  effective: <CalendarClock size={14} />,
  advanced: <Settings size={14} />,
};

export default function SectionCard(props: {
  className?: string;
  item: SectionItem;
  index: number;
  sectionRef?: (node: HTMLDivElement | null) => void;
  children?: React.ReactNode;
  empty?: boolean;
  collapsed?: boolean;
  setCollapsed?: (collapsed: boolean) => void;
  /** 收起状态下在标题右侧展示的配置摘要 */
  summary?: React.ReactNode;
}) {
  const { item, index, sectionRef, children, empty, summary, setCollapsed: onSetCollapsed } = props;
  const { compact } = item;
  const { t, i18n } = useTranslation('alertRules');
  const { darkMode } = useContext(CommonStateContext);
  const [collapsed, setCollapsed] = useState(props.collapsed ?? item.tag === 'optional');
  const tagClassName = getTagClassName(item.tag, darkMode);

  // Sync with externally controlled collapsed prop
  useEffect(() => {
    if (props.collapsed !== undefined) {
      setCollapsed(props.collapsed);
    }
  }, [props.collapsed]);

  const helpLink = item.helpDoc && (
    <UsageDocs>
      <span className='mx-1.5 text-[var(--fc-border-color)]'>|</span>
      <a
        className='n9e-alert-rule-muted-link shrink-0 text-primary cursor-pointer hover:underline'
        onClick={(e) => {
          e.stopPropagation();
          DocumentDrawer({
            language: i18n.language,
            darkMode,
            title: t('common:page_help'),
            type: 'iframe',
            documentPath: item.helpDoc!.documentPath,
          });
        }}
      >
        {t('common:page_help')}
      </a>
    </UsageDocs>
  );

  return (
    <div ref={sectionRef} className={classnames('bg-fc-100 scroll-mt-4', compact ? '[&+&]:mt-2' : '[&+&]:mt-4', props.className)} data-section-key={item.key}>
      <div className='fc-border rounded-lg shadow-[0_3px_12px_rgba(0,0,0,0.04)] overflow-hidden'>
        <div
          className={classnames(
            'flex items-center gap-3 cursor-pointer select-none',
            compact ? 'px-4 py-2.5' : 'p-4',
            !collapsed && (compact ? 'border-0 border-b border-solid border-[var(--fc-border-color)]' : 'bg-violet-200'),
          )}
          onClick={() => {
            const next = !collapsed;
            setCollapsed(next);
            onSetCollapsed?.(next);
          }}
        >
          {compact ? (
            <>
              <div className='flex items-center justify-center w-[22px] h-[22px] rounded-md text-xs font-normal shrink-0 bg-fc-200 text-main'>{index + 1}</div>
              <div className='flex items-baseline gap-2.5 min-w-0 flex-1'>
                <div className='flex items-center gap-2 min-w-0'>
                  <div className='text-l1 font-bold text-title truncate'>{item.title}</div>
                  <SectionTag tag={item.tag} className='shrink-0' />
                </div>
                <div className='flex flex-1 min-w-0 text-[12px] text-soft font-normal'>
                  <span className='truncate' title={item.description}>
                    {item.description}
                  </span>
                  {helpLink}
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                className={classnames(
                  'flex items-center justify-center w-7 h-7 rounded-lg text-xs font-normal shrink-0 transition-colors',
                  collapsed ? 'bg-[var(--fc-violet-3)] text-main' : 'bg-[var(--fc-violet-9)] text-white',
                )}
              >
                {index + 1}
              </div>
              <div className='min-w-0 flex-1'>
                <div className='flex items-center gap-2'>
                  <span className={classnames('pt-1', !collapsed ? 'text-[var(--fc-violet-11)]' : 'text-soft')}>{item.icon ?? sectionIcons[item.key]}</span>
                  <div className='text-l1 font-bold text-title'>{item.title}</div>
                  <span className={'text-[10px] px-1.5 py-0.5 rounded leading-none ' + tagClassName}>{t(tagI18nKeys[item.tag])}</span>
                </div>
                <div className='text-[12px] text-soft pl-[22px] mt-0.5 font-normal'>
                  {item.description}
                  {helpLink}
                </div>
              </div>
            </>
          )}
          {collapsed && summary && <div className='shrink min-w-0 max-w-[50%] truncate text-[12px] text-soft'>{summary}</div>}
          <div className={classnames('flex items-center', { 'self-start mt-1': !compact })}>
            <DownOutlined className='text-soft text-[10px] transition-transform duration-200' style={{ transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }} />
          </div>
        </div>
        <div
          className={empty ? 'min-h-[112px] m-4.5 border border-dashed border-[var(--fc-border-color)] rounded-lg' : compact ? 'px-4 py-3' : 'p-4'}
          style={{ display: collapsed ? 'none' : undefined }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
