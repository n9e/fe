import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRightOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { BarChart3, Bell, BookOpenText, PlugZap, Sparkles, type LucideIcon } from 'lucide-react';

import DocumentDrawer from '@/components/DocumentDrawer';

import { DOC_LINKS, landingQuickStartCards } from './landing.data';
import { useLandingOpenAi } from './useLandingAi';

const quickStartIcons: LucideIcon[] = [PlugZap, BarChart3, Bell, Sparkles];
const quickStartIconClasses = ['bg-violet-500/15 text-violet-500', 'bg-blue-500/15 text-blue-500', 'bg-amber-500/15 text-amber-500', 'bg-emerald-500/15 text-emerald-500'];

/** Getting-started docs, opened in a side drawer, each with an "Ask AI" shortcut */
export default function QuickStartGuide() {
  const { t, i18n } = useTranslation('n9e-landing');
  const handleAskAi = useLandingOpenAi();

  // 快速上手区的文档：在右侧抽屉内嵌打开，不跳新标签页
  const handleOpenDoc = useCallback(
    (url: string, title: string) => {
      DocumentDrawer({
        language: i18n.language,
        title,
        type: 'iframe',
        documentPath: url,
      });
    },
    [i18n.language],
  );

  return (
    <section className='n9e-landing-guide'>
      <div className='n9e-landing-guide-header'>
        <div className='n9e-landing-guide-header-left'>
          <h3 className='n9e-landing-guide-title'>{t('quickStart.title')}</h3>
          <a className='n9e-landing-guide-all-docs' href={DOC_LINKS.base} target='_blank' rel='noopener noreferrer'>
            <BookOpenText className='n9e-landing-guide-all-docs-icon' strokeWidth={1.9} />
            {t('quickStart.viewAll')}
          </a>
        </div>
      </div>
      <div className='n9e-landing-guide-grid'>
        {landingQuickStartCards.map((item, index) => {
          const Icon = quickStartIcons[index] || Sparkles;
          return (
            <div key={item.titleKey} className='n9e-landing-quickstart-card'>
              <div className='n9e-landing-quickstart-card-head'>
                <div className={classNames('n9e-landing-quickstart-icon', quickStartIconClasses[index])}>
                  <Icon strokeWidth={1.9} />
                </div>
                <div className='n9e-landing-quickstart-text'>
                  <h4 className='n9e-landing-quickstart-title'>{t(item.titleKey)}</h4>
                  <p className='n9e-landing-quickstart-description'>{t(item.descriptionKey)}</p>
                </div>
              </div>
              <div className='n9e-landing-quickstart-link-list'>
                {item.links.map((link) => {
                  const linkLabel = t(link.labelKey);
                  return (
                    <div key={link.labelKey} className='n9e-landing-quickstart-link-row'>
                      <a
                        className='n9e-landing-quickstart-link'
                        href={link.url}
                        rel='noopener noreferrer'
                        onClick={(e) => {
                          if (!link.url) return;
                          e.preventDefault();
                          handleOpenDoc(link.url, linkLabel);
                        }}
                      >
                        <ArrowRightOutlined className='n9e-landing-quickstart-link-arrow' />
                        <span className='n9e-landing-quickstart-link-label'>{linkLabel}</span>
                      </a>
                      <button
                        type='button'
                        className='n9e-landing-quickstart-ask-ai-btn'
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleAskAi(linkLabel);
                        }}
                      >
                        <Sparkles className='n9e-landing-quickstart-ask-ai-icon' strokeWidth={1.9} />
                        <span>{t('quickStart.askAi')}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
