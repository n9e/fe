import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Dropdown, Menu, Tooltip } from 'antd';
import type { AiChatPageFromSource, IAiChatProps, IAiChatInputRequest, IAiQueryProgress } from '@/components/AiChatNG/types';
import { ChevronUp, ChevronDown, MoreHorizontal, Share2, SquarePen, Undo2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ChatPanel, EAiChatContentType, IAiChatMessage, IAiChatTurn } from '@/components/AiChatNG';
import { NAME_SPACE } from '@/components/AiChatNG/constants';
import { cn, runningStep } from '@/components/AiChatNG/utils';
import { buildAiChatShareUrl, copyAiChatShareUrl } from '@/components/AiChatNG/share';

/**
 * The assistant docked under a page's own input box.
 *
 * One row that is always there — a status, and the chat's input — plus the
 * conversation floating below it on demand. The chat itself is the ordinary
 * ChatPanel in its slim form; this shell only decides where it sits, when
 * the conversation is open, and what the status says. Writing into the page
 * is delegated to the page: it declares actions for model requests.
 *
 * Opening and closing does not change the conversation: one dock, one
 * conversation, until the page goes away. So the dock stays mounted while
 * closed; `open` only decides whether it is on screen. Delivery folds the
 * message list; the user unfolds it — running turns never yank it open again.
 */
export interface AiQueryDockProps {
  open: boolean;
  pageFrom: AiChatPageFromSource;
  progress?: IAiQueryProgress;
  prepareTurn?: IAiChatProps['prepareTurn'];
  canUndo?: boolean;
  onUndo?: () => void;
  promptList?: IAiChatProps['promptList'];
  /** The user asked for a fresh conversation: the page resets its status; the query box is left alone. */
  onNewConversation?: () => void;
  /** What a delivered count counts: time series (default) or table rows. */
  resultNoun?: 'series' | 'rows';
  /** What the composer suggests before the first message; defaults to the metrics wording. */
  placeholder?: string;
  onClose: () => void;
}

/** One box for every icon button on the row, so they line up and read as one set. */
const ICON_BUTTON = 'flex h-6 w-6 items-center justify-center p-0 text-hint hover:text-main';
const ICON = 14;
const STROKE = 1.75;

/** How long a step may run before the status starts counting seconds. */
const SHOW_ELAPSED_AFTER_MS = 15_000;

/**
 * Seconds since `since`, shown once a step has been going a while. Ticks on
 * its own so the dock — and the chat under it — does not re-render every
 * second just to move a number.
 */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = now - since;
  if (elapsed < SHOW_ELAPSED_AFTER_MS) return null;
  return (
    <span className='shrink-0 tabular-nums' aria-hidden='true'>
      {Math.round(elapsed / 1000)}s
    </span>
  );
}

/**
 * Close callbacks of the docks currently open on the page.
 *
 * Every dock's page registers the same action name with the one runtime, and
 * the last registration wins — so with two docks open, the assistant's answer
 * on one panel would be written into the other. Opening a dock therefore
 * closes the rest; the conversations they held are kept, only hidden.
 */
const openDocks = new Set<() => void>();

function useSoleOpenDock(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const mine = () => closeRef.current();
    openDocks.forEach((other) => other());
    openDocks.clear();
    openDocks.add(mine);
    return () => {
      openDocks.delete(mine);
    };
  }, [open]);
}

function lastResponseType(message: IAiChatMessage): string | undefined {
  const responses = message.response ?? [];
  return responses[responses.length - 1]?.content_type;
}

/** The turn ended with the model handing the page something to run. */
function delivered(message: IAiChatMessage): boolean {
  return lastResponseType(message) === EAiChatContentType.PageAction;
}

export default function AiQueryDock(props: AiQueryDockProps) {
  const { open, pageFrom, promptList, onClose, resultNoun, placeholder: firstPlaceholder, onNewConversation, progress, prepareTurn, canUndo, onUndo } = props;
  const { t } = useTranslation(NAME_SPACE);
  const rootRef = useRef<HTMLDivElement>(null);
  const [chatId, setChatId] = useState<string>();
  const [turn, setTurn] = useState<IAiChatTurn>();
  const [expanded, setExpanded] = useState(true);
  const [sendError, setSendError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // A question is on its way and has no message yet: `turn` still holds the one before it.
  const [starting, setStarting] = useState(false);
  const handleError = useCallback((error: Error) => setSendError(error.message), []);
  const [startedAt, setStartedAt] = useState<number>();
  // Each conversation is its own ChatPanel: remounting is the one way to
  // start clean, since the panel keeps the chat it created even when the
  // parent hands back no id.
  const [generation, setGeneration] = useState(0);
  const startNewConversation = () => {
    setGeneration((previous) => previous + 1);
    setChatId(undefined);
    setTurn(undefined);
    setSendError(undefined);
    setStartedAt(undefined);
    setStarting(false);
    autoFoldedRef.current = false;
    foldedThisTurnRef.current = false;
    setExpanded(true);
    onNewConversation?.();
  };

  // Set while the conversation is folded because data arrived, not because the user folded it.
  const autoFoldedRef = useRef(false);
  // Data folds the conversation once a turn: whoever opens it again after that is reading.
  const foldedThisTurnRef = useRef(false);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;
  // The assistant answered while the conversation was folded: say so on the bar.
  const [unreadReply, setUnreadReply] = useState(false);
  useEffect(() => {
    if (expanded) setUnreadReply(false);
  }, [expanded]);

  // When the query the assistant ran came back with data, the data is the
  // answer: fold the conversation the moment it lands, while the assistant is
  // still writing about it. From there the conversation is the user's to open
  // and close. An empty or failed query brings it back, because what the
  // assistant suggests next is the useful part; so does a question.
  const handleTurn = useCallback((next: IAiChatTurn) => {
    setStarting(false);
    setTurn(next);
    setSendError(undefined);
    const reopen = () => {
      if (!autoFoldedRef.current) return;
      autoFoldedRef.current = false;
      foldedThisTurnRef.current = false;
      setExpanded(true);
    };
    if (next.phase === 'running') {
      setStartedAt((previous) => previous ?? Date.now());
      if (!next.actionOutcome) return;
      if (next.actionOutcome.ok && !(next.actionOutcome.result as { empty?: boolean } | undefined)?.empty) {
        if (foldedThisTurnRef.current) return;
        foldedThisTurnRef.current = true;
        autoFoldedRef.current = true;
        setExpanded(false);
      } else reopen();
      return;
    }
    setStartedAt(undefined);
    foldedThisTurnRef.current = false;
    // What the user has to act on, a question or a failure with its retry, is not left folded away.
    if (next.reason === 'error' || lastResponseType(next.message) === EAiChatContentType.InputRequest) reopen();
    setUnreadReply(!expandedRef.current && !next.reason && !!next.message.response?.some((item) => item.content_type === EAiChatContentType.Markdown && item.content.trim()));
  }, []);

  useSoleOpenDock(open, onClose);
  // Also wired to the status text: it is the biggest target on the row.
  const toggleExpanded = () => {
    autoFoldedRef.current = false;
    setExpanded(!expanded);
  };

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector('textarea')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !expanded || (!turn && !busy)) return;
    const collapseOutside = (event: MouseEvent) => {
      if (!(event.target instanceof Node) || rootRef.current?.contains(event.target)) return;
      setExpanded(false);
    };
    document.addEventListener('click', collapseOutside, true);
    return () => document.removeEventListener('click', collapseOutside, true);
  }, [open, expanded, !!turn, busy]);

  const acting = progress?.phase === 'applying' || progress?.phase === 'querying';
  // The assistant keeps working after the page reports back, so a running turn
  // outranks the result of the step before it.
  const running = acting || turn?.phase === 'running';
  const message = turn?.message;
  let tone: 'idle' | 'running' | 'ok' | 'warn' | 'error' = 'idle';
  let status: React.ReactNode = t('dock.idle');
  // The status is one short word; anything longer lives in its hover title.
  let detail: string | undefined;
  if (turn && message) {
    if (running) {
      tone = 'running';
      status = (
        <>
          {/* Between requests the last message is finished and its result is on its way to the model. */}
          {message.is_finish ? t('dock.reviewing') : runningStep(message, t)}…
        </>
      );
    } else if (turn.reason === 'stopped') {
      status = t('dock.stopped');
    } else if (turn.reason === 'error' || message.err_code) {
      tone = 'error';
      status = t('dock.turn_failed');
      detail = message.err_msg || message.err_title || undefined;
    } else if (delivered(message)) {
      if (turn.actionOutcome?.ok) {
        const result = turn.actionOutcome.result as { empty?: boolean } | undefined;
        tone = result?.empty ? 'warn' : 'ok';
        status = t(result?.empty ? 'dock.empty' : 'dock.success');
      } else if (turn.actionOutcome) {
        tone = turn.actionOutcome.status === 'declined' ? 'warn' : 'error';
        status = turn.actionOutcome.message || t('dock.failed');
      } else {
        tone = 'running';
        status = t('dock.applying');
      }
    } else if (lastResponseType(message) === 'input_request') {
      const response = message.response?.[message.response.length - 1];
      const question = (response?.param as IAiChatInputRequest | undefined)?.question?.trim() || response?.content?.trim();
      // The model is waiting on the user: the dot asks for attention, not idle gray.
      tone = 'warn';
      status = t('dock.asked');
      detail = question || undefined;
    } else {
      status = t('dock.replied');
    }
  }

  if (starting && busy) {
    tone = 'running';
    status = <>{t('dock.understanding')}…</>;
  }
  const asked = !running && !!message && lastResponseType(message) === 'input_request';
  // A question waiting on the user is newer than the result that led to it.
  const answeredByQuestion = asked && (progress?.phase === 'success' || progress?.phase === 'empty');
  if (progress && progress.phase !== 'idle' && (acting || !running) && !answeredByQuestion) {
    const phase = progress.phase;
    tone = phase === 'success' || phase === 'undone' ? 'ok' : phase === 'failed' ? 'error' : phase === 'empty' ? 'warn' : acting ? 'running' : 'idle';
    const touched = progress.stage && progress.stage !== 'unchanged';
    const key = phase === 'stopped' && progress.stage ? `stopped_${progress.stage}` : phase === 'changed' && touched ? 'changed_touched' : phase;
    // One line: what came back. The model's own account stays in the conversation.
    const headline =
      phase === 'success' && progress.count != null ? t(resultNoun === 'rows' ? 'dock.success_rows' : 'dock.success_count', { count: progress.count }) : t(`dock.${key}`);
    status = headline;
    detail = progress.message;
  }
  const turnFailed = !running && !(starting && busy) && turn?.reason === 'error';
  // What the page did since — an undo, an edit, its own failure — is the newer news.
  const superseded = progress && !['idle', 'success', 'empty'].includes(progress.phase);
  if ((sendError || turnFailed) && !superseded) {
    // The query may well have come back before the reply about it was lost.
    const ran = progress?.phase === 'success' || progress?.phase === 'empty';
    tone = ran ? 'warn' : 'error';
    status = t(ran ? 'dock.reply_failed' : 'dock.turn_failed');
    detail = sendError || message?.err_msg || message?.err_title || undefined;
  }

  const closeLabel = t(busy || running ? 'dock.close_and_stop' : 'dock.close');
  // After a delivery the model's own suggestion replaces the generic prompt.
  const suggested = progress && (progress.phase === 'success' || progress.phase === 'empty') ? progress.followUp : undefined;
  // "Keep refining" needs something the assistant wrote; an answer or a failure left nothing to refine.
  const wrote = !!progress && !['idle', 'undone'].includes(progress.phase) && progress.stage !== 'unchanged';
  const placeholder = asked ? t('dock.placeholder_answer') : turn && wrote ? suggested || t('dock.placeholder_follow_up') : firstPlaceholder || t('dock.placeholder_first');

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      hidden={!open}
      className='mt-2 outline-none'
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // Scoped, not global: Esc belongs to whatever is open inside the page.
        event.stopPropagation();
        // Two levels: an open conversation closes first, the dock second.
        if (menuOpen) {
          setMenuOpen(false);
          return;
        }
        if (expanded && (turn || busy)) {
          setExpanded(false);
          return;
        }
        onClose();
      }}
    >
      <ChatPanel
        key={generation}
        variant='slim'
        attachPageActions
        initialSkill='explorer-query'
        active={open}
        onBusyChange={setBusy}
        prepareTurn={(stop) => {
          setSendError(undefined);
          setUnreadReply(false);
          setStarting(true);
          return prepareTurn?.(stop);
        }}
        onError={handleError}
        collapsed={!expanded}
        chatId={chatId}
        queryPageFrom={pageFrom}
        promptList={promptList}
        placeholder={placeholder}
        suggestion={asked ? undefined : suggested}
        onChatChange={(chat) => setChatId(chat?.chat_id)}
        onTurn={handleTurn}
        inputPrefix={
          <div className={cn('ai-query-dock-status flex min-w-0 items-center gap-1.5 text-sm text-main', turn && 'cursor-pointer')} onClick={turn ? toggleExpanded : undefined}>
            <span
              aria-hidden='true'
              className={cn(
                'inline-block h-[7px] w-[7px] shrink-0 rounded-full',
                tone === 'running' && 'animate-pulse bg-primary',
                tone === 'ok' && 'bg-success',
                tone === 'warn' && 'bg-warning',
                tone === 'error' && 'bg-error',
                tone === 'idle' && 'bg-fc-300',
              )}
            />
            <span
              className='ai-query-dock-status-copy'
              role='status'
              aria-live='polite'
              title={[typeof status === 'string' && status, detail].filter(Boolean).join(': ') || undefined}
            >
              {status}
            </span>
            {/* Outside the live region: a screen reader would read every tick. */}
            {running && startedAt && <Elapsed since={startedAt} />}
            {/* Only while the conversation is folded away: open, it shows its own progress. */}
            {tone === 'running' && !expanded && <span className='ai-query-dock-progress' aria-hidden='true' />}
            {unreadReply && !running && (
              // The row's own click does the opening; the button is what a keyboard can reach.
              <button
                type='button'
                // It goes away once read; keep the keyboard inside the dock.
                onClick={() => rootRef.current?.focus()}
                className='ai-query-dock-view-reply shrink-0 cursor-pointer border-0 bg-transparent p-0 text-primary hover:underline'
              >
                {t('dock.view_reply')}
              </button>
            )}
            {canUndo && (
              // The row around it toggles the conversation; a disabled button would let the click through.
              <span className='inline-flex shrink-0' onClick={(event) => event.stopPropagation()}>
                <Tooltip title={t('dock.undo')}>
                  <Button
                    type='text'
                    size='small'
                    className={ICON_BUTTON}
                    disabled={busy || running}
                    aria-label={t('dock.undo')}
                    onClick={onUndo}
                    icon={<Undo2 size={ICON} strokeWidth={STROKE} />}
                  />
                </Tooltip>
              </span>
            )}
          </div>
        }
        inputSuffix={
          <div className='ai-query-dock-actions flex shrink-0 items-center gap-1'>
            {turn && (
              <Tooltip title={expanded ? t('dock.collapse') : t('dock.expand')}>
                <Button
                  type='text'
                  size='small'
                  className={ICON_BUTTON}
                  aria-label={expanded ? t('dock.collapse') : t('dock.expand')}
                  aria-expanded={expanded}
                  onClick={toggleExpanded}
                  icon={expanded ? <ChevronUp size={ICON} strokeWidth={STROKE} /> : <ChevronDown size={ICON} strokeWidth={STROKE} />}
                />
              </Tooltip>
            )}
            {turn && (
              <Tooltip title={t('dock.new_conversation')}>
                <Button
                  type='text'
                  size='small'
                  className={ICON_BUTTON}
                  icon={<SquarePen size={ICON} strokeWidth={STROKE} />}
                  aria-label={t('dock.new_conversation')}
                  onClick={startNewConversation}
                />
              </Tooltip>
            )}
            {chatId && (
              <Dropdown
                trigger={['click']}
                visible={menuOpen}
                onVisibleChange={setMenuOpen}
                getPopupContainer={(trigger) => trigger.parentElement!}
                overlay={
                  <Menu
                    items={[
                      {
                        key: 'share',
                        label: (
                          <span className='flex items-center gap-2 whitespace-nowrap'>
                            <Share2 size={ICON} strokeWidth={STROKE} aria-hidden='true' />
                            {t('history.share')}
                          </span>
                        ),
                      },
                    ]}
                    onClick={() => {
                      setMenuOpen(false);
                      copyAiChatShareUrl(buildAiChatShareUrl(chatId), t('toolbar.share_copied'));
                    }}
                  />
                }
              >
                <Button type='text' size='small' className={ICON_BUTTON} icon={<MoreHorizontal size={ICON} strokeWidth={STROKE} />} aria-label={t('history.more_actions')} />
              </Dropdown>
            )}
            <Tooltip title={closeLabel}>
              <Button type='text' size='small' className={ICON_BUTTON} icon={<X size={ICON} strokeWidth={STROKE} />} aria-label={closeLabel} onClick={onClose} />
            </Tooltip>
          </div>
        }
      />
    </div>
  );
}
