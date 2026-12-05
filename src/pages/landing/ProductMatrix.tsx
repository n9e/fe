import React from 'react';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';
import { ArrowRightOutlined } from '@ant-design/icons';
import {
  Bell,
  Cloud,
  Container,
  Cpu,
  Database,
  FileText,
  Flame,
  HardDrive,
  History,
  Layers,
  LayoutPanelLeft,
  MessageSquare,
  Monitor,
  Network,
  PawPrint,
  PlugZap,
  Server,
  Smartphone,
  Sparkles,
  TriangleAlert,
  Users as UsersIcon,
  UsersRound,
  Waypoints,
  type LucideIcon,
} from 'lucide-react';

import {
  landingCollectionProduct,
  landingFootnotes,
  landingInfrastructureCategories,
  landingIntegrationCatalog,
  landingIntegrationProducts,
  landingNotificationCards,
  landingObservabilityProducts,
  landingScenarioProducts,
} from './landing.data';
import { useLandingOpenAi } from './useLandingAi';

const scenarioIcons: LucideIcon[] = [UsersIcon, Flame, History, Sparkles];
const notificationIcons: LucideIcon[] = [Bell, FileText, MessageSquare, UsersRound];
const infrastructureIcons: LucideIcon[] = [Layers, Server, PlugZap, Smartphone, Cloud, HardDrive, Container, Cpu, Network];

function isInternalUrl(url?: string): boolean {
  if (!url) return false;
  return url.startsWith('/') && !url.startsWith('//');
}

interface LinkProps {
  href?: string;
  target?: '_blank';
  rel?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

function makeLinkProps(url: string | undefined, history: ReturnType<typeof useHistory>, onAction?: () => void): LinkProps {
  if (onAction) {
    return {
      href: '#',
      onClick: (e) => {
        e.preventDefault();
        onAction();
      },
    };
  }
  if (!url) {
    return {
      href: '#',
      onClick: (e) => {
        e.preventDefault();
      },
    };
  }
  if (isInternalUrl(url)) {
    return {
      href: url,
      onClick: (e) => {
        e.preventDefault();
        history.push(url);
      },
    };
  }
  return {
    href: url,
    target: '_blank',
    rel: 'noopener noreferrer',
  };
}

/** Product architecture overview: what Nightingale covers, from ingestion to notification */
export default function ProductMatrix() {
  const { t } = useTranslation('n9e-landing');
  const history = useHistory();
  const handleAskAi = useLandingOpenAi();

  return (
    <>
      {/* Section header for the matrix */}
      <div className='n9e-landing-header'>
        <div className='n9e-landing-kicker'>{t('matrix.headerKicker')}</div>
        <div className='n9e-landing-subtitle'>{t('matrix.headerSubtitle')}</div>
      </div>

      {/* Section 2 · 产品矩阵 — nested tinted shell containers wrap white sub-panels */}
      <div className='n9e-landing-matrix'>
        {/* Left tinted shell — violet wash holds scenario + observability panels */}
        <div className='n9e-landing-matrix-main-shell'>
          <section className='n9e-landing-panel n9e-landing-panel-violet n9e-landing-panel-scenario'>
            <div className='n9e-landing-panel-tag'>
              <TriangleAlert className='n9e-landing-panel-tag-icon' strokeWidth={1.9} />
              <span>{t('matrix.scenarioTag')}</span>
            </div>
            <div className='n9e-landing-card-grid'>
              {landingScenarioProducts.map((item, index) => {
                const Icon = scenarioIcons[index] || Sparkles;
                const onAction = item.action === 'openAiChat' ? () => handleAskAi() : undefined;
                const linkProps = makeLinkProps(item.url, history, onAction);
                return (
                  <a {...linkProps} className='n9e-landing-feature-card' key={item.titleKey}>
                    <span className='n9e-landing-feature-icon'>
                      <Icon strokeWidth={1.8} />
                    </span>
                    <div className='n9e-landing-feature-title'>{t(item.titleKey)}</div>
                    <div className='n9e-landing-feature-description'>{t(item.descriptionKey)}</div>
                  </a>
                );
              })}
            </div>
            <div className='n9e-landing-inline-notes'>
              {landingFootnotes.scenario.map((key, index) => (
                <React.Fragment key={key}>
                  {index > 0 && <span className='n9e-landing-note-divider'>|</span>}
                  <span>{t(key)}</span>
                </React.Fragment>
              ))}
            </div>
          </section>

          <section className='n9e-landing-panel n9e-landing-panel-violet n9e-landing-panel-observability'>
            <div className='n9e-landing-panel-tag'>
              <Monitor className='n9e-landing-panel-tag-icon' strokeWidth={1.9} />
              <span>{t('matrix.observabilityTag')}</span>
            </div>
            <div className='n9e-landing-pill-grid'>
              {landingObservabilityProducts.map((item) => {
                const linkProps = makeLinkProps(item.url, history);
                return (
                  <a {...linkProps} className='n9e-landing-pill' key={item.titleKey}>
                    {t(item.titleKey)}
                  </a>
                );
              })}
            </div>
            <div className='n9e-landing-caption'>{t(landingFootnotes.observability)}</div>
          </section>
        </div>

        {/* Right tinted shell — pink wash, holds 4 notification cards stacked */}
        <div className='n9e-landing-matrix-duty-shell'>
          <section className='n9e-landing-panel n9e-landing-panel-pink n9e-landing-panel-duty'>
            <div className='n9e-landing-panel-tag'>
              <Bell className='n9e-landing-panel-tag-icon' strokeWidth={1.9} />
              <span>{t('matrix.notificationTag')}</span>
            </div>
            <div className='n9e-landing-stack n9e-landing-stack-duty'>
              {landingNotificationCards.map((item, index) => {
                const Icon = notificationIcons[index] || Bell;
                const linkProps = makeLinkProps(item.url, history);
                return (
                  <a {...linkProps} className='n9e-landing-duty-card' key={item.titleKey}>
                    <span className='n9e-landing-duty-icon-slot'>
                      <Icon className='n9e-landing-duty-icon' strokeWidth={1.9} />
                    </span>
                    <div className='n9e-landing-duty-text'>
                      <div className='n9e-landing-duty-title'>{t(item.titleKey)}</div>
                      <div className='n9e-landing-duty-description'>{t(item.descriptionKey)}</div>
                    </div>
                  </a>
                );
              })}
            </div>
            <div className='n9e-landing-inline-notes n9e-compact'>
              {landingFootnotes.notification.map((key, index) => (
                <React.Fragment key={key}>
                  {index > 0 && <span className='n9e-landing-note-divider'>|</span>}
                  <span>{t(key)}</span>
                </React.Fragment>
              ))}
            </div>
          </section>
        </div>

        {/* Vertical arrow indicators between shells */}
        <div className='n9e-landing-matrix-arrow n9e-landing-matrix-arrow-ingest'>
          <span className='n9e-landing-matrix-arrow-bg' aria-hidden />
          <div className='n9e-landing-matrix-arrow-label'>
            <span className='n9e-landing-matrix-arrow-up' aria-hidden />
            <span>{t('matrix.dataIngestArrow')}</span>
          </div>
        </div>
        <div className='n9e-landing-matrix-arrow n9e-landing-matrix-arrow-alert'>
          <span className='n9e-landing-matrix-arrow-bg' aria-hidden />
          <div className='n9e-landing-matrix-arrow-label'>
            <span className='n9e-landing-matrix-arrow-up' aria-hidden />
            <span>{t('matrix.alertEventArrow')}</span>
          </div>
        </div>

        {/* Bottom tinted shell — blue wash, holds collection + integration + infrastructure */}
        <div className='n9e-landing-matrix-data-shell'>
          <div className='n9e-landing-data-grid'>
            <section className='n9e-landing-panel n9e-landing-panel-blue n9e-landing-panel-collection'>
              <div className='n9e-landing-panel-tag'>
                <Database className='n9e-landing-panel-tag-icon' strokeWidth={1.9} />
                <span>{t('matrix.collectionTag')}</span>
              </div>
              <a href={landingCollectionProduct.url} target='_blank' rel='noopener noreferrer' className='n9e-landing-collector-card'>
                <div className='n9e-landing-collector-badge'>
                  <PawPrint strokeWidth={1.8} />
                </div>
                <div className='n9e-landing-collector-text'>
                  <div className='n9e-landing-collector-title'>{landingCollectionProduct.title}</div>
                  <div className='n9e-landing-collector-description'>{t(landingCollectionProduct.descriptionKey)}</div>
                </div>
              </a>
              <div className='n9e-landing-caption'>{t(landingCollectionProduct.footerKey)}</div>
            </section>

            <section className='n9e-landing-panel n9e-landing-panel-blue n9e-landing-panel-integration'>
              <div className='n9e-landing-panel-tag'>
                <Waypoints className='n9e-landing-panel-tag-icon' strokeWidth={1.9} />
                <span>{t('matrix.integrationTag')}</span>
              </div>
              <div className='n9e-landing-chip-grid'>
                {landingIntegrationProducts.map((item) => {
                  const linkProps = makeLinkProps(item.url, history);
                  return (
                    <a {...linkProps} className='n9e-landing-integration-chip' key={item.label}>
                      <span className='n9e-landing-integration-chip-logo-wrap'>{item.iconUrl ? <img src={item.iconUrl} alt='' /> : null}</span>
                      <span className='n9e-landing-integration-chip-label'>{item.label}</span>
                    </a>
                  );
                })}
              </div>
              <div className='n9e-landing-integration-footer'>
                <span className='n9e-landing-caption'>{t(landingFootnotes.integration)}</span>
                <a {...makeLinkProps(landingIntegrationCatalog.url, history)} className='n9e-landing-integration-browse'>
                  <span>{t(landingIntegrationCatalog.labelKey)}</span>
                  <ArrowRightOutlined className='n9e-landing-integration-browse-arrow' />
                </a>
              </div>
            </section>
          </div>

          <section className='n9e-landing-panel n9e-landing-panel-blue n9e-landing-panel-infrastructure'>
            <div className='n9e-landing-panel-tag'>
              <LayoutPanelLeft className='n9e-landing-panel-tag-icon' strokeWidth={1.9} />
              <span>{t('matrix.infrastructureTag')}</span>
            </div>
            <div className='n9e-landing-infrastructure-grid'>
              {landingInfrastructureCategories.map((item, index) => {
                const Icon = infrastructureIcons[index] || Server;
                return (
                  <article className='n9e-landing-infrastructure-item' key={item.titleKey}>
                    <span className='n9e-landing-icon n9e-landing-icon-blue'>
                      <Icon strokeWidth={1.8} />
                    </span>
                    <div>{t(item.titleKey)}</div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
