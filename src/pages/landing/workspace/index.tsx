import React, { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Input, Skeleton } from 'antd';
import { ReadOutlined, ReloadOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import moment from 'moment';
import _ from 'lodash';
import { ArrowRight, BellRing, ChevronRight, CircleCheck, Database, LayoutDashboard, SendHorizontal, Server, Sparkles, type LucideIcon } from 'lucide-react';

import { CommonStateContext } from '@/App';
import { getAlertSeverityName } from '@/utils/alertSeverity';

import { DOC_LINKS } from '../landing.data';
import OnboardingChecklist from '../OnboardingChecklist';
import ProductMatrix from '../ProductMatrix';
import QuickStartGuide from '../QuickStartGuide';
import { useLandingAskAi } from '../useLandingAi';
import { ALERT_SEVERITIES, dashboardPath, pickRecentDashboards } from './data';
import { WorkspaceData } from './useWorkspaceData';

const AI_SUGGESTION_KEYS = ['workspace.ai.suggestions.0', 'workspace.ai.suggestions.1', 'workspace.ai.suggestions.2'];

/** A link when the user may open the target page, plain content otherwise (no click into a 403) */
function MaybeLink({ to, className, title, children }: { to?: string; className: string; title?: string; children: React.ReactNode }) {
  if (to) {
    return (
      <Link to={to} className={className} title={title}>
        {children}
      </Link>
    );
  }
  return (
    <div className={className} title={title}>
      {children}
    </div>
  );
}

function formatCount(value: number | null | undefined) {
  return _.isNil(value) ? '—' : value;
}

interface StatProps {
  icon: LucideIcon;
  label: string;
  to?: string;
  loading?: boolean;
  value: React.ReactNode;
  suffix?: React.ReactNode;
  meta?: React.ReactNode;
}

function Stat({ icon: Icon, label, to, loading, value, suffix, meta }: StatProps) {
  return (
    <MaybeLink to={to} className='n9e-landing-ws-stat'>
      <div className='n9e-landing-ws-stat-label'>
        <Icon strokeWidth={1.9} />
        <span>{label}</span>
      </div>
      {loading ? (
        <Skeleton.Button active size='small' className='n9e-landing-ws-stat-skeleton' />
      ) : (
        <div className='n9e-landing-ws-stat-value'>
          {value}
          {suffix && <span className='n9e-landing-ws-stat-suffix'>{suffix}</span>}
        </div>
      )}
      <div className='n9e-landing-ws-stat-meta'>{!loading && meta}</div>
    </MaybeLink>
  );
}

function CardHead({ title, subtitle, moreTo }: { title: string; subtitle?: string; moreTo?: string }) {
  const { t } = useTranslation('n9e-landing');
  return (
    <div className='n9e-landing-ws-card-head'>
      <div className='n9e-landing-ws-card-heading'>
        <h3 className='n9e-landing-ws-card-title'>{title}</h3>
        {subtitle && <span className='n9e-landing-ws-card-sub'>{subtitle}</span>}
      </div>
      {moreTo && (
        <Link to={moreTo} className='n9e-landing-ws-more'>
          {t('workspace.viewAll')}
          <ArrowRight strokeWidth={1.9} />
        </Link>
      )}
    </div>
  );
}

function AskAi() {
  const { t } = useTranslation('n9e-landing');
  const ask = useLandingAskAi();
  const [question, setQuestion] = useState('');

  const submit = () => {
    if (!question.trim()) return;
    ask(question);
    setQuestion('');
  };

  return (
    <section className='n9e-landing-ws-ai'>
      <div className='n9e-landing-ws-ai-head'>
        <Sparkles strokeWidth={1.9} />
        <span>{t('workspace.ai.title')}</span>
      </div>
      <Input
        size='large'
        value={question}
        placeholder={t('workspace.ai.placeholder')}
        onChange={(e) => setQuestion(e.target.value)}
        onPressEnter={(e) => {
          // Enter that confirms an IME candidate must not send; keyCode 229 covers Safari, where compositionend fires before this keydown
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          submit();
        }}
        suffix={
          <Button type='primary' size='small' disabled={!question.trim()} onClick={submit} icon={<SendHorizontal className='n9e-landing-ws-ai-send-icon' strokeWidth={1.9} />}>
            {t('workspace.ai.send')}
          </Button>
        }
      />
      <div className='n9e-landing-ws-ai-suggestions'>
        {AI_SUGGESTION_KEYS.map((key) => (
          <button type='button' key={key} className='n9e-landing-ws-ai-suggestion' onClick={() => ask(t(key))}>
            {t(key)}
          </button>
        ))}
      </div>
    </section>
  );
}

function ProductOverview() {
  const { t } = useTranslation('n9e-landing');
  const [open, setOpen] = useState(false);

  return (
    <section className='n9e-landing-ws-overview'>
      <button type='button' className='n9e-landing-ws-overview-toggle' aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <ChevronRight className={classNames('n9e-landing-ws-overview-chevron', { 'is-open': open })} strokeWidth={1.9} />
        <span className='n9e-landing-ws-overview-title'>{t('workspace.overview.title')}</span>
        <span className='n9e-landing-ws-overview-hint'>{t('workspace.overview.hint')}</span>
      </button>
      {open && (
        <div className='n9e-landing-ws-overview-body'>
          <ProductMatrix />
          <QuickStartGuide />
        </div>
      )}
    </section>
  );
}

interface Props {
  data: WorkspaceData;
  canViewDashboards: boolean;
}

/** Home page for an instance with live data: current status first, product introduction folded away */
export default function Workspace({ data, canViewDashboards }: Props) {
  const { t } = useTranslation('n9e-landing');
  const { perms, datasourceList } = useContext(CommonStateContext);
  const { overview, alerts, refreshing, updatedAt, refresh } = data;
  const can = (path: string) => _.includes(perms, path);
  const alertsTo = can('/alert-cur-events') ? '/alert-cur-events' : undefined;

  const hostTotal = overview?.hostTotal;
  const hostOnline = overview?.hostOnline;
  const hostOffline = !_.isNil(hostTotal) && !_.isNil(hostOnline) ? Math.max(hostTotal - hostOnline, 0) : undefined;
  let hostMeta: React.ReactNode = null;
  if (hostTotal === 0) {
    hostMeta = t('workspace.stats.hostsNone');
  } else if (hostOffline !== undefined) {
    hostMeta =
      hostOffline > 0 ? (
        <span className='n9e-landing-ws-bad'>{t('workspace.stats.hostsOffline', { count: hostOffline })}</span>
      ) : (
        <span className='n9e-landing-ws-ok'>{t('workspace.stats.hostsAllOnline')}</span>
      );
  }

  let alertMeta: React.ReactNode = null;
  if (alerts && alerts.total === 0) {
    alertMeta = <span className='n9e-landing-ws-ok'>{t('workspace.stats.alertsNone')}</span>;
  } else if (alerts) {
    alertMeta = ALERT_SEVERITIES.map((severity, index) => (
      <span key={severity} className='n9e-landing-ws-sev-count'>
        <i className={`n9e-landing-ws-sev-dot n9e-landing-ws-sev-${severity}`} />
        {getAlertSeverityName(severity)} {alerts.counts[index]}
      </span>
    ));
  }

  const datasourceTypes = _.uniq(_.map(datasourceList, 'plugin_type')).slice(0, 3).join(' · ');
  const dashboards = overview?.dashboards;
  const recentDashboards = dashboards ? pickRecentDashboards(dashboards) : [];

  let alertBody: React.ReactNode;
  if (alerts === undefined) {
    alertBody = <Skeleton active title={false} paragraph={{ rows: 5 }} />;
  } else if (alerts === null) {
    alertBody = <div className='n9e-landing-ws-empty'>{t('workspace.loadFailed')}</div>;
  } else if (alerts.top.length === 0) {
    alertBody = (
      <div className='n9e-landing-ws-empty n9e-landing-ws-ok'>
        <CircleCheck strokeWidth={1.9} />
        {t('workspace.alerts.empty')}
      </div>
    );
  } else {
    alertBody = (
      <ul className='n9e-landing-ws-list'>
        {alerts.top.map((item) => (
          <li key={item.id}>
            <MaybeLink to={alertsTo && `/alert-cur-events/${item.id}`} className='n9e-landing-ws-row' title={item.rule_name}>
              <span className={`n9e-landing-ws-sev-tag n9e-landing-ws-sev-tag-${item.severity}`}>{getAlertSeverityName(item.severity)}</span>
              <span className='n9e-landing-ws-row-name'>{item.rule_name}</span>
              {item.target_ident && <span className='n9e-landing-ws-row-meta'>{item.target_ident}</span>}
              <span className='n9e-landing-ws-row-time'>{moment.unix(item.trigger_time).fromNow()}</span>
            </MaybeLink>
          </li>
        ))}
      </ul>
    );
  }

  let dashboardBody: React.ReactNode;
  if (dashboards === null) {
    dashboardBody = <div className='n9e-landing-ws-empty'>{t('workspace.loadFailed')}</div>;
  } else if (recentDashboards.length === 0) {
    dashboardBody = <div className='n9e-landing-ws-empty'>{t('workspace.dashboards.empty')}</div>;
  } else {
    dashboardBody = (
      <ul className='n9e-landing-ws-list'>
        {recentDashboards.map((board) => (
          <li key={board.id}>
            <Link to={dashboardPath(board)} className='n9e-landing-ws-row' title={board.name}>
              <LayoutDashboard className='n9e-landing-ws-row-icon' strokeWidth={1.9} />
              <span className='n9e-landing-ws-row-name'>{board.name}</span>
              <span className='n9e-landing-ws-row-time'>{moment.unix(board.update_at).fromNow()}</span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className='n9e-landing-workspace'>
      <div className='n9e-landing-ws-toolbar'>
        <div className='n9e-landing-ws-heading'>
          <h2 className='n9e-landing-ws-title'>{t('workspace.title')}</h2>
          {updatedAt && <span className='n9e-landing-ws-updated'>{t('workspace.updatedAt', { time: moment(updatedAt).format('HH:mm:ss') })}</span>}
        </div>
        <div className='n9e-landing-ws-actions'>
          <Button icon={<ReloadOutlined spin={refreshing} />} disabled={refreshing} onClick={refresh}>
            {t('workspace.refresh')}
          </Button>
          <Button icon={<ReadOutlined />} href={DOC_LINKS.base} target='_blank' rel='noopener noreferrer'>
            {t('workspace.docs')}
          </Button>
        </div>
      </div>

      <div className='n9e-landing-ws-stats'>
        <Stat
          icon={Server}
          label={t('workspace.stats.hosts')}
          to={can('/targets') ? '/targets' : undefined}
          value={formatCount(hostOnline)}
          suffix={!_.isNil(hostTotal) && `/ ${hostTotal}`}
          meta={hostMeta}
        />
        <Stat icon={BellRing} label={t('workspace.stats.alerts')} to={alertsTo} loading={alerts === undefined} value={formatCount(alerts?.total)} meta={alertMeta} />
        {canViewDashboards && <Stat icon={LayoutDashboard} label={t('workspace.stats.dashboards')} to='/dashboards' value={formatCount(dashboards?.length)} />}
        <Stat
          icon={Database}
          label={t('workspace.stats.datasources')}
          to={can('/datasources') ? '/datasources' : undefined}
          value={datasourceList?.length ?? 0}
          meta={datasourceTypes}
        />
      </div>

      <div className={classNames('n9e-landing-ws-grid', { 'is-single': !canViewDashboards })}>
        <section className='n9e-landing-ws-card'>
          <CardHead title={t('workspace.alerts.title')} subtitle={t('workspace.alerts.subtitle')} moreTo={alertsTo} />
          {alertBody}
        </section>
        {canViewDashboards && (
          <section className='n9e-landing-ws-card'>
            <CardHead title={t('workspace.dashboards.title')} subtitle={t('workspace.dashboards.subtitle')} moreTo='/dashboards' />
            {dashboardBody}
          </section>
        )}
      </div>

      <AskAi />

      <OnboardingChecklist />

      <ProductOverview />
    </div>
  );
}
