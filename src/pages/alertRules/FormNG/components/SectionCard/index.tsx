import React, { useContext, useEffect, useState } from 'react';
import classnames from 'classnames';
import { useTranslation } from 'react-i18next';
import { DownOutlined } from '@ant-design/icons';

import { CommonStateContext } from '@/App';
import DocumentDrawer from '@/components/DocumentDrawer';
import UsageDocs from '@/components/UsageDocs';

export interface SectionItem {
  key: string;
  title: string;
  description: string;
  tag: 'default' | 'core' | 'optional' | 'recommended';
  helpDoc?: {
    documentPath: string;
  };
}

// 'recommended' and 'optional' tell the user a section can be skipped; 'core' and 'default' say nothing actionable, so they are not rendered.
const tagI18nKeys: Partial<Record<SectionItem['tag'], string>> = {
  optional: 'tag_optional',
  recommended: 'tag_recommended',
};

export function SectionTag(props: { tag: SectionItem['tag']; className?: string }) {
  const { tag, className } = props;
  const { t } = useTranslation('alertRules');
  const i18nKey = tagI18nKeys[tag];

  if (!i18nKey) return null;
  return <span className={classnames('text-[10px] px-1.5 py-0.5 rounded leading-none bg-fc-200 text-hint fc-border', className)}>{t(i18nKey)}</span>;
}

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
  const { t, i18n } = useTranslation('alertRules');
  const { darkMode } = useContext(CommonStateContext);
  const [collapsed, setCollapsed] = useState(props.collapsed ?? item.tag === 'optional');

  // A collapsed card shows its configured summary in place of the description, so the single-line header is not crowded.
  const showSummary = collapsed && !!summary;

  // Sync with externally controlled collapsed prop
  useEffect(() => {
    if (props.collapsed !== undefined) {
      setCollapsed(props.collapsed);
    }
  }, [props.collapsed]);

  return (
    <div ref={sectionRef} className={classnames('bg-fc-100 scroll-mt-4 [&+&]:mt-2', props.className)} data-section-key={item.key}>
      <div className='fc-border rounded-lg shadow-[0_3px_12px_rgba(0,0,0,0.04)] overflow-hidden'>
        <div
          className={classnames('flex items-center gap-3 px-4 py-2.5 cursor-pointer select-none', { 'border-0 border-b border-solid border-[var(--fc-border-color)]': !collapsed })}
          onClick={() => {
            const next = !collapsed;
            setCollapsed(next);
            onSetCollapsed?.(next);
          }}
        >
          <div className='flex items-center justify-center w-[22px] h-[22px] rounded-md text-xs font-normal shrink-0 bg-fc-200 text-main'>{index + 1}</div>
          <div className='flex items-baseline gap-2.5 min-w-0 flex-1'>
            <div className='flex items-center gap-2 min-w-0'>
              <div className='text-l1 font-bold text-title truncate'>{item.title}</div>
              <SectionTag tag={item.tag} className='shrink-0' />
            </div>
            <div className='flex flex-1 min-w-0 text-[12px] text-soft font-normal'>
              {!showSummary && (
                <span className='truncate' title={item.description}>
                  {item.description}
                </span>
              )}
              {item.helpDoc && (
                <UsageDocs>
                  {!showSummary && <span className='mx-1.5 text-[var(--fc-border-color)]'>|</span>}
                  <a
                    className='shrink-0 text-primary cursor-pointer hover:underline'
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
              )}
            </div>
          </div>
          {showSummary && <div className='shrink min-w-0 max-w-[50%] truncate text-[12px] text-soft'>{summary}</div>}
          <DownOutlined className='text-soft text-[10px] transition-transform duration-200' style={{ transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }} />
        </div>
        <div
          className={empty ? 'min-h-[112px] m-4.5 border border-dashed border-[var(--fc-border-color)] rounded-lg' : 'px-4 py-3'}
          style={{ display: collapsed ? 'none' : undefined }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
