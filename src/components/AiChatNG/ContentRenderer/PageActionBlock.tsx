import React from 'react';
import { CheckCircleFilled, CloseCircleFilled, LoadingOutlined, MinusCircleOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { ActionResponse } from '@flashcatcloud/ai-kit/actions';

import { NAME_SPACE } from '../constants';
import { AiChatPageActionState, IAiChatPageActionRequest } from '../types';
import { uiActionRuntime } from '../uiActionRuntime';
import ContentCard from './ContentCard';

/** Arguments that steer the assistant's own interface; the user already sees their effect. */
const INTERNAL_ARGS = ['follow_up'];

/**
 * The model asked the page to run one of the actions it declared.
 *
 * The card only reports. Running happens in the panel, once, on the turn that
 * produced the request; a card rendered from history shows what the request
 * was and, if this panel ran it, how it went — it never offers to run it
 * again, because the page it was written for may not be the page on screen.
 */
export default function PageActionBlock({ request, state }: { request?: IAiChatPageActionRequest; state?: AiChatPageActionState }) {
  const { t } = useTranslation(NAME_SPACE);

  if (!request?.call_id || !request.name) {
    return (
      <ContentCard icon={<ThunderboltOutlined />} title={t('page_action.title')} bodyClassName='p-3'>
        <div className='text-sm text-error'>{t('page_action.malformed')}</div>
      </ContentCard>
    );
  }

  return (
    <ContentCard icon={<ThunderboltOutlined />} title={t('page_action.title')} bodyClassName='p-3'>
      {/* The description was written for the model; the user reads the arguments. */}
      <div className='ai-chat-page-action-name font-mono text-xs text-hint'>{request.name}</div>
      <Args args={request.args} />
      <div className='mt-2 text-sm'>
        <State name={request.name} state={state} />
      </div>
    </ContentCard>
  );
}

/** A window reads as "now-6h → now", not as the JSON it travels in. */
function argText(value: unknown): string {
  if (typeof value === 'string') return value;
  const range = value as { start?: unknown; end?: unknown } | null;
  if (typeof range?.start === 'string' && typeof range.end === 'string') return `${range.start} → ${range.end}`;
  return JSON.stringify(value);
}

function Args({ args }: { args?: Record<string, unknown> }) {
  const entries = Object.entries(args ?? {}).filter(([key, value]) => value != null && value !== '' && !INTERNAL_ARGS.includes(key));
  if (!entries.length) return null;
  return (
    <dl className='m-0 space-y-1'>
      {entries.map(([key, value]) => (
        <div key={key} className='flex gap-2 text-sm'>
          <dt className='shrink-0 font-normal text-hint'>{key}</dt>
          <dd className='m-0 min-w-0 break-all font-mono text-main'>{argText(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function State({ name, state }: { name: string; state?: AiChatPageActionState }) {
  const { t } = useTranslation(NAME_SPACE);
  if (state === 'running') {
    return (
      <span className='text-primary'>
        <LoadingOutlined spin className='mr-1' />
        {t('page_action.running')}
      </span>
    );
  }
  if (state) return <Outcome outcome={state} />;
  // Read at render: the registry belongs to whichever page is mounted now.
  return uiActionRuntime.has(name) ? <span className='text-hint'>{t('page_action.not_run')}</span> : <span className='text-error'>{t('page_action.unsupported', { name })}</span>;
}

function Outcome({ outcome }: { outcome: ActionResponse }) {
  const { t } = useTranslation(NAME_SPACE);
  if (outcome.ok) {
    const result = outcome.result as { empty?: boolean; count?: number } | undefined;
    // Ran, but found nothing: not a failure, and not the green tick of a query that delivered.
    if (result?.empty) {
      return (
        <span className='text-warning'>
          <MinusCircleOutlined className='mr-1' />
          {t('page_action.done_empty')}
        </span>
      );
    }
    return (
      <span className='text-success'>
        <CheckCircleFilled className='mr-1' />
        {typeof result?.count === 'number' ? t('page_action.done_count', { count: result.count }) : t('page_action.done')}
      </span>
    );
  }
  if (outcome.status === 'declined') {
    return <span className='text-warning'>{outcome.message || t('page_action.declined')}</span>;
  }
  const message = outcome.message?.replace(/^The action failed:\s*/i, '');
  return (
    <span className='text-error'>
      <CloseCircleFilled className='mr-1' />
      {t('page_action.failed')}
      {message ? `：${message}` : ''}
    </span>
  );
}
