import React, { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { Spin } from 'antd';
import _ from 'lodash';
import { Activity, BookOpenText, Bot, Boxes, Sparkles, Star, type LucideIcon } from 'lucide-react';

import { CommonStateContext } from '@/App';
import PageLayout from '@/components/pageLayout';

import { DOC_LINKS, landingAiAssistant, landingHero } from './landing.data';
import OnboardingChecklist from './OnboardingChecklist';
import ProductMatrix from './ProductMatrix';
import QuickStartGuide from './QuickStartGuide';
import { useLandingOpenAi } from './useLandingAi';
import Workspace from './workspace';
import { isWorkspaceMode } from './workspace/data';
import useWorkspaceData from './workspace/useWorkspaceData';
import './style.less';

const aiCapabilityIcons: LucideIcon[] = [Sparkles, Activity, Boxes, BookOpenText];

/** Introduction page for an instance without data yet: product pitch, setup checklist, architecture */
function Introduction() {
  const { t } = useTranslation('n9e-landing');
  const handleAskAi = useLandingOpenAi();

  return (
    <>
      {/* Section 1 · Hero */}
      <section className='n9e-landing-hero'>
        <div className='n9e-landing-hero-bg' aria-hidden>
          <div className='n9e-landing-hero-bg-base' />
          <img className='n9e-landing-hero-bg-gradient n9e-landing-hero-bg-gradient-light' src={landingHero.lightGradientUrl} alt='' />
          <img className='n9e-landing-hero-bg-gradient n9e-landing-hero-bg-gradient-dark' src={landingHero.darkGradientUrl} alt='' />
          <div className='n9e-landing-hero-bg-tint' />
        </div>
        <div className='n9e-landing-hero-copy'>
          <div className='n9e-landing-badge'>
            <span className='n9e-landing-badge-dot' />
            <span>{t('hero.badge')}</span>
          </div>
          <div className='n9e-landing-hero-title'>
            <div className='n9e-landing-hero-title-main'>{landingHero.title}</div>
            <div className='n9e-landing-hero-title-highlight'>{t('hero.highlight')}</div>
          </div>
          <div className='n9e-landing-hero-description'>{t('hero.description')}</div>
          <div className='n9e-landing-hero-actions'>
            <a className='n9e-landing-hero-btn n9e-landing-hero-btn-primary' href={landingHero.primaryAction.url} target='_blank' rel='noopener noreferrer'>
              <BookOpenText className='n9e-landing-hero-btn-icon' strokeWidth={1.9} />
              <span>{t('hero.primaryAction')}</span>
            </a>
            <button className='n9e-landing-hero-btn n9e-landing-hero-btn-secondary' type='button' onClick={() => handleAskAi()}>
              <Sparkles className='n9e-landing-hero-btn-icon n9e-landing-ai-breath-icon' strokeWidth={1.9} />
              <span>{t('hero.secondaryAction')}</span>
            </button>
            <a className='n9e-landing-hero-btn n9e-landing-hero-btn-ghost' href={DOC_LINKS.github} target='_blank' rel='noopener noreferrer'>
              <Star className='n9e-landing-hero-btn-icon' strokeWidth={1.9} />
              <span>GitHub</span>
            </a>
          </div>
        </div>
        <div className='n9e-landing-hero-visual'>
          <div className='n9e-landing-hero-window'>
            <div className='n9e-landing-hero-window-bar'>
              <span className='n9e-landing-hero-window-dot' />
              <span className='n9e-landing-hero-window-dot' />
              <span className='n9e-landing-hero-window-dot' />
            </div>
            <img className='n9e-landing-hero-screenshot n9e-landing-hero-screenshot-light' src={landingHero.heroScreenshot} alt='' />
            <img className='n9e-landing-hero-screenshot n9e-landing-hero-screenshot-dark' src={landingHero.heroScreenshotDark} alt='' />
          </div>
        </div>
      </section>

      {/* Section 1.5 · 新手任务清单（仍有当前用户可完成的步骤时展示） */}
      <OnboardingChecklist />

      <ProductMatrix />

      <QuickStartGuide />

      {/* Section 4 · AI 助手 callout */}
      <section className='n9e-landing-section'>
        <div className='n9e-landing-ai-callout'>
          {/* The whole card opens the assistant; the button keeps keyboard access and its click bubbles up here */}
          <div className='n9e-landing-ai-callout-inner n9e-landing-ai-callout-clickable' onClick={() => handleAskAi()}>
            <div className='n9e-landing-ai-callout-icon'>
              <Bot strokeWidth={1.8} />
            </div>
            <div className='n9e-landing-ai-callout-body'>
              <h3 className='n9e-landing-ai-callout-title'>{t('aiAssistant.title')}</h3>
              <p className='n9e-landing-ai-callout-description'>{t('aiAssistant.description')}</p>
              <div className='n9e-landing-ai-capability-list'>
                {landingAiAssistant.capabilities.map((cap, index) => {
                  const Icon = aiCapabilityIcons[index] || Sparkles;
                  return (
                    <span key={cap.titleKey} className='n9e-landing-ai-capability-tag'>
                      <Icon className='n9e-landing-ai-capability-icon' strokeWidth={1.9} />
                      {t(cap.titleKey)}
                    </span>
                  );
                })}
              </div>
              <button type='button' className='n9e-landing-ai-callout-btn'>
                <Sparkles className='n9e-landing-ai-callout-btn-icon n9e-landing-ai-breath-icon' strokeWidth={1.9} />
                {t('aiAssistant.action')}
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export default function Landing() {
  const { t } = useTranslation('n9e-landing');
  const { perms } = useContext(CommonStateContext);
  const canViewDashboards = _.includes(perms, '/dashboards');
  const data = useWorkspaceData(canViewDashboards);
  const { overview } = data;

  return (
    <PageLayout title={t('pageTitle')}>
      <div className='n9e-landing-page best-looking-scroll'>
        <div className='n9e-landing-surface'>
          {!overview ? (
            <div className='n9e-landing-loading'>
              <Spin />
            </div>
          ) : isWorkspaceMode(overview.hostTotal, overview.dashboards?.length ?? null) ? (
            <Workspace data={data} canViewDashboards={canViewDashboards} />
          ) : (
            <Introduction />
          )}
        </div>
      </div>
    </PageLayout>
  );
}
