import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import _ from 'lodash';
import { Button, Input, Spin, Tooltip } from 'antd';
import type { TextAreaRef } from 'antd/lib/input/TextArea';
import { LoadingOutlined, PauseCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { CornerDownLeft, SendHorizontal, Square } from 'lucide-react';
import type { ActionResponse } from '@flashcatcloud/ai-kit/actions';

import { useCanAccessFlashAiChat } from '@/components/AiChat/hooks/useFlashAiAccess';
import IconFont from '@/components/IconFont';

import { cancelMessage, createChat, getMessageDetail, getMessageHistory, sendMessage } from './services';
import { NAME_SPACE, PAGE_RUNTIME } from './constants';
import { EmptyConversation, MessageItem } from './MessageBlocks';
import {
  AiChatPageActionStates,
  EAiChatContentType,
  IAiChatAction,
  IAiChatHistoryItem,
  IAiChatMessage,
  IAiChatMessageLocator,
  IAiChatMessageQuery,
  IAiChatPageActionRequest,
  IAiChatPageObserveRequest,
  IAiChatPageResult,
  IAiChatProps,
  IAiChatStreamSegment,
  IAiChatTurnScope,
} from './types';
import { uiActionRuntime } from './uiActionRuntime';
import { applyStreamChunk, buildStreamingMessage, cn, findStreamResponse, upsertMessage, useAutoScroll, reportedPageActions } from './utils';
import { useAiChatStream } from './useStream';
import { useAiChatContext } from './context';
import { normalizeError } from '@/utils/appError';
import { reportPageError } from '@/utils/pageError';

import './query-dock.less';

const POLLING_INTERVAL = 3000;
// About half a minute of failing reads in a row.
const MAX_POLLING_FAILURES = 10;
const STREAM_RENDER_INTERVAL = 50;

export default function ChatPanel(props: IAiChatProps) {
  const canAccess = useCanAccessFlashAiChat();
  return canAccess ? <ChatPanelContent {...props} /> : null;
}

function ChatPanelContent(props: IAiChatProps) {
  const { t } = useTranslation(NAME_SPACE);
  const {
    placeholder,
    suggestion,
    chatId,
    queryPageFrom,
    queryAction,
    promptList,
    initialMessage,
    buttonLaunch,
    continuationMessage,
    initialSkill,
    onChatChange,
    onError,
    welcomeSlot,
    inputContainerClassName,
    variant = 'full',
    collapsed = false,
    inputPrefix,
    inputSuffix,
    onTurn,
    prepareTurn,
    onConversationInteract,
    onBusyChange,
    attachPageActions = false,
    active = true,
  } = props;
  const slim = variant === 'slim';
  const { shareReadonly } = useAiChatContext();
  // Read through a ref: callers rebuild this object freely on render, and a
  // new identity must not be mistaken for a new conversation.
  const queryPageFromRef = useRef(queryPageFrom);
  queryPageFromRef.current = queryPageFrom;
  // A page may hand a reader instead of an object, so what goes out with a
  // message is the page as it is at that moment, not as it was at mount.
  const currentPageFrom = () => {
    const source = queryPageFromRef.current;
    return typeof source === 'function' ? source() : source;
  };
  const attachPageActionsRef = useRef(attachPageActions);
  attachPageActionsRef.current = attachPageActions;
  // What every request of a turn says about the page: the protocol version when
  // the page has actions, so the model is given page tools at all, and the
  // actions themselves when this entry was opened to operate the page.
  // `continuation` is false only for the user's own message: that is the turn
  // boundary that expires confirm approvals, while the page results sent back
  // inside the turn keep them.
  const pageQuery = (continuation: boolean): Pick<IAiChatMessageQuery, 'page_runtime' | 'page_actions'> => {
    const actions = uiActionRuntime.manifest({ continuation });
    if (!actions.length) return {};
    return { page_runtime: PAGE_RUNTIME, page_actions: attachPageActionsRef.current ? actions : undefined };
  };
  const [activeChat, setActiveChat] = useState<IAiChatHistoryItem>();
  const [messages, setMessages] = useState<IAiChatMessage[]>([]);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const activeRef = useRef(active);
  activeRef.current = active;
  // Slim: the composer takes focus when the dock opens or starts over, so the
  // user can type at once and Esc reaches the dock as the key legend promises.
  const composerRef = useRef<TextAreaRef>(null);
  useEffect(() => {
    if (slim && active) {
      composerRef.current?.focus();
      // Measured while hidden, the composer opens at two rows; measure again now it shows.
      (composerRef.current?.resizableTextArea as { resizeTextarea?: () => void } | undefined)?.resizeTextarea?.();
    }
  }, [slim, active]);
  const turnGenerationRef = useRef(0);
  const pendingTurnRef = useRef<{
    endScope: (how: 'cancel' | 'finish') => void;
    scope?: IAiChatTurnScope;
    locator?: IAiChatMessageLocator;
    content: string;
    actionOutcome?: ActionResponse;
  }>();
  const finishingTurnsRef = useRef(new Set<string>());
  const [inputValue, setInputValue] = useState('');
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [draftHint, setDraftHint] = useState(false);
  // The question being sent, shown at once: the server-side message it becomes
  // only exists after chat/new and message/new have both returned.
  const [pendingContent, setPendingContent] = useState<string>();
  // Which suggestion the arrow keys have moved to; Tab fills it, Enter sends it.
  const [highlight, setHighlight] = useState(0);
  // Several docks can be mounted on one page.
  const [promptListId] = useState(() => _.uniqueId('ai-query-dock-prompts-'));
  const [composerFocused, setComposerFocused] = useState(false);
  useEffect(() => {
    onBusyChange?.(submitting);
    if (!submitting) setDraftHint(false);
  }, [submitting, onBusyChange]);
  const [isComposing, setIsComposing] = useState(false);
  const [streamingLocator, setStreamingLocator] = useState<IAiChatMessageLocator>();
  const chatBodyRef = useRef<HTMLDivElement>(null);
  const chatContentRef = useRef<HTMLDivElement>(null);
  const pollingTimerRef = useRef<number>();
  const streamRenderTimerRef = useRef<number>();
  const startStreamRef = useRef<(streamId: string) => Promise<void> | void>();
  const streamBufferRef = useRef<{ locator?: IAiChatMessageLocator; segments: IAiChatStreamSegment[] }>({ locator: undefined, segments: [] });
  const activeChatRef = useRef<IAiChatHistoryItem>();
  const visibleChatIdRef = useRef<string | undefined>(chatId);
  const messageLoadRequestRef = useRef(0);
  const [pageActionStates, setPageActionStates] = useState<AiChatPageActionStates>({});
  // Turns this panel sent in this session. Only these may run a page action:
  // a message loaded from history was written for a page that may no longer
  // be on screen, and a reload must not replay a write.
  const liveTurnsRef = useRef(new Set<string>());
  const executedCallsRef = useRef(new Set<string>());
  // The chat this panel created itself. A parent that hands it back as
  // `chatId` is confirming, not switching: nothing to stop, nothing to load.
  const ownChatIdRef = useRef<string>();
  const stopRef = useRef<() => void>(() => undefined);
  const abandonTurnRef = useRef<(locator: IAiChatMessageLocator, error: Error) => void>(() => undefined);
  const onTurnRef = useRef(onTurn);
  onTurnRef.current = onTurn;

  // Answers the page request a live turn ended on: runs the action, or reports
  // what the page can do right now.
  const runPageRequest = useCallback(async (message: IAiChatMessage): Promise<IAiChatPageResult | undefined> => {
    if (!liveTurnsRef.current.has(`${message.chat_id}:${message.seq_id}`)) return;
    const last = message.response?.[message.response.length - 1];
    if (last?.content_type === EAiChatContentType.PageObserve) {
      const request = last.param as IAiChatPageObserveRequest | undefined;
      if (!request?.call_id || executedCallsRef.current.has(request.call_id)) return;
      executedCallsRef.current.add(request.call_id);
      if (!activeRef.current) return;
      return { call_id: request.call_id, content: { page: uiActionRuntime.pageContext(), actions: uiActionRuntime.manifest({ continuation: true }) } };
    }
    if (last?.content_type !== EAiChatContentType.PageAction) return;
    const request = last.param as IAiChatPageActionRequest | undefined;
    if (!request?.call_id || !request.name || executedCallsRef.current.has(request.call_id)) return;
    executedCallsRef.current.add(request.call_id);
    if (!activeRef.current) return;
    setPageActionStates((previous) => ({ ...previous, [request.call_id]: 'running' }));
    const outcome = pendingTurnRef.current?.scope
      ? await pendingTurnRef.current.scope.executePageAction(request)
      : await uiActionRuntime.execute({ callId: request.call_id, name: request.name, args: request.args ?? {} });
    setPageActionStates((previous) => ({ ...previous, [request.call_id]: outcome }));
    return { call_id: request.call_id, content: outcome };
  }, []);
  const continueTurnRef = useRef<(previous: IAiChatMessage, result: IAiChatPageResult) => Promise<void>>();

  // 在会话切换提交后、异步回调执行前同步更新 ref，避免旧会话回包写回当前界面。
  useLayoutEffect(() => {
    if (visibleChatIdRef.current === chatId) return;

    visibleChatIdRef.current = chatId;
    if (!chatId) {
      activeChatRef.current = undefined;
    } else if (activeChatRef.current?.chat_id !== chatId) {
      activeChatRef.current = { chat_id: chatId, title: '', last_update: 0, page_from: currentPageFrom() };
    }
  }, [chatId]);

  const isCurrentChat = useCallback((targetChatId: string) => {
    return visibleChatIdRef.current === targetChatId || (!visibleChatIdRef.current && activeChatRef.current?.chat_id === targetChatId);
  }, []);
  const { maybeScrollToBottom, scrollToBottom } = useAutoScroll(chatBodyRef, chatContentRef);

  const cleanupPolling = useCallback(() => {
    if (pollingTimerRef.current) {
      window.clearInterval(pollingTimerRef.current);
      pollingTimerRef.current = undefined;
    }
  }, []);

  const handleError = useCallback(
    (error: Error) => {
      onError?.(error);
    },
    [onError],
  );

  const mergeMessage = useCallback((message: IAiChatMessage) => {
    setMessages((previous) => upsertMessage(previous, message));
  }, []);

  // 流式 chunk 先写入 ref 缓冲，再按固定节奏批量刷新到 React state，避免每个 chunk 都触发整棵消息树渲染。
  const flushStreamingMessage = useCallback(() => {
    const { locator, segments } = streamBufferRef.current;
    if (!locator) return;

    setMessages((previous) => {
      const target = previous.find((item) => item.chat_id === locator.chat_id && item.seq_id === locator.seq_id);
      if (!target) return previous;
      return upsertMessage(previous, buildStreamingMessage(target, segments));
    });
  }, []);

  const cancelScheduledStreamRender = useCallback(() => {
    if (streamRenderTimerRef.current) {
      window.clearTimeout(streamRenderTimerRef.current);
      streamRenderTimerRef.current = undefined;
    }
  }, []);

  const scheduleStreamRender = useCallback(() => {
    if (streamRenderTimerRef.current) return;

    streamRenderTimerRef.current = window.setTimeout(() => {
      streamRenderTimerRef.current = undefined;
      flushStreamingMessage();
    }, STREAM_RENDER_INTERVAL);
  }, [flushStreamingMessage]);

  const flushStreamingMessageImmediately = useCallback(() => {
    cancelScheduledStreamRender();
    flushStreamingMessage();
  }, [cancelScheduledStreamRender, flushStreamingMessage]);

  const syncMessageDetail = useCallback(
    async (locator: IAiChatMessageLocator, options?: { startStream?: boolean }) => {
      const generation = turnGenerationRef.current;
      const key = `${locator.chat_id}:${locator.seq_id}`;
      const isCurrentTurn = () => {
        const pending = pendingTurnRef.current?.locator;
        return (
          activeRef.current &&
          generation === turnGenerationRef.current &&
          isCurrentChat(locator.chat_id) &&
          (!pending || (pending.chat_id === locator.chat_id && pending.seq_id === locator.seq_id))
        );
      };
      if (!isCurrentTurn() || finishingTurnsRef.current.has(key)) return false;
      let detail: IAiChatMessage;
      try {
        detail = await getMessageDetail(locator);
      } catch (error) {
        if (!isCurrentTurn()) return false;
        throw error;
      }
      if (!isCurrentTurn() || finishingTurnsRef.current.has(key)) return false;

      const streamingState = streamBufferRef.current;
      const shouldOverlayStream =
        streamingState.locator?.chat_id === locator.chat_id && streamingState.locator?.seq_id === locator.seq_id && streamingState.segments.length > 0 && !detail.is_finish;

      const nextMessage = shouldOverlayStream ? buildStreamingMessage(detail, streamingState.segments) : detail;
      mergeMessage(nextMessage);

      if (!detail.is_finish) {
        onTurnRef.current?.({ phase: 'running', message: nextMessage });
        const streamResponse = findStreamResponse(detail);
        const isCurrentStream = streamingState.locator?.chat_id === locator.chat_id && streamingState.locator?.seq_id === locator.seq_id;
        if ((options?.startStream || !isCurrentStream) && streamResponse?.stream_id) {
          setStreamingLocator(locator);
          streamBufferRef.current = {
            locator,
            segments: isCurrentStream ? streamingState.segments : [],
          };
          startStreamRef.current?.(streamResponse.stream_id);
        }
      }

      if (detail.is_finish) {
        // Polling and stream completion can return the same turn together.
        // Only this owner may announce completion after the page action settles.
        finishingTurnsRef.current.add(key);
        cleanupPolling();
        setStreamingLocator(undefined);
        streamBufferRef.current = {
          locator: undefined,
          segments: [],
        };
        const pageResult = detail.err_code ? undefined : await runPageRequest(detail);
        if (!isCurrentTurn()) return false;
        const pending = pendingTurnRef.current;
        const outcome = pageResult && 'status' in pageResult.content ? pageResult.content : undefined;
        if (pending && outcome) pending.actionOutcome = outcome;
        // The result goes back to the model, which carries the same turn on. A
        // declined action is the user's decision — they stopped it, refused it,
        // or changed the panel under it — and the turn ends there instead.
        if (pageResult && outcome?.status !== 'declined') {
          // The host learns of the step now, not when the model has finished writing about it.
          onTurnRef.current?.({ phase: 'running', message: detail, actionOutcome: outcome });
          void continueTurnRef.current?.(detail, pageResult);
          return false;
        }
        setSubmitting(false);
        setPendingContent(undefined);
        pending?.endScope('finish');
        onTurnRef.current?.({
          phase: 'done',
          message: detail,
          actionOutcome: pending?.actionOutcome,
          reason: detail.err_code === -2 ? 'stopped' : detail.err_code ? 'error' : undefined,
        });
      }

      return !detail.is_finish;
    },
    [cleanupPolling, isCurrentChat, mergeMessage, runPageRequest],
  );

  const { start: startStream, stop: stopStream } = useAiChatStream({
    onChunk: (chunk) => {
      const locator = streamBufferRef.current.locator;
      if (!locator) return;

      if (chunk.type === 'thinking' || chunk.type === 'text' || chunk.type === 'step') {
        const previousSegments = streamBufferRef.current.segments;
        const nextSegments = applyStreamChunk(previousSegments, chunk);
        if (nextSegments !== previousSegments) {
          streamBufferRef.current.segments = nextSegments;
          scheduleStreamRender();
        }
      }

      if (chunk.type === 'error' && chunk.error) {
        handleError(new Error(chunk.error));
      }
    },
    onFinish: () => {
      const locator = streamBufferRef.current.locator;
      if (!locator) return;
      flushStreamingMessageImmediately();
      syncMessageDetail(locator).catch((error) => handleError(error instanceof Error ? error : new Error('sync message failed')));
    },
    // The stream can end or fail while the turn goes on server-side; polling
    // picks the turn back up and stops itself once the message finishes.
    onClose: () => {
      const locator = streamBufferRef.current.locator;
      if (!locator) return;
      flushStreamingMessageImmediately();
      startPollingRef.current?.(locator);
    },
    onError: (error) => {
      handleError(error);
      const locator = streamBufferRef.current.locator;
      if (locator) startPollingRef.current?.(locator);
    },
  });

  // 流式消息更新后，如果用户未手动滚动则跟随到底部
  useEffect(() => {
    if (streamingLocator) {
      maybeScrollToBottom('auto');
    }
  }, [messages, streamingLocator, maybeScrollToBottom]);

  useEffect(() => {
    startStreamRef.current = startStream;
  }, [startStream]);
  const startPollingRef = useRef<(locator: IAiChatMessageLocator) => void>();

  const startPolling = useCallback(
    (locator: IAiChatMessageLocator) => {
      if (!isCurrentChat(locator.chat_id)) return;
      cleanupPolling();
      let failures = 0;
      pollingTimerRef.current = window.setInterval(() => {
        if (!isCurrentChat(locator.chat_id)) {
          cleanupPolling();
          return;
        }
        syncMessageDetail(locator)
          .then(() => {
            failures = 0;
          })
          .catch((error) => {
            // A dropped connection or a restarting server comes back by itself; past that the turn is lost.
            failures += 1;
            if (failures === MAX_POLLING_FAILURES) abandonTurnRef.current(locator, error instanceof Error ? error : new Error('poll message failed'));
          });
      }, POLLING_INTERVAL);
    },
    [cleanupPolling, handleError, isCurrentChat, syncMessageDetail],
  );
  useEffect(() => {
    startPollingRef.current = startPolling;
  }, [startPolling]);

  // Follows a message the server has accepted. Failing to read it once does not
  // undo it, so polling takes over from there and reports what keeps failing.
  const followMessage = useCallback(
    async (locator: IAiChatMessageLocator) => {
      let running = true;
      try {
        running = await syncMessageDetail(locator, { startStream: true });
      } catch (error) {
        // Read, but its ending could not be handled: there is nothing left to poll for.
        if (finishingTurnsRef.current.has(`${locator.chat_id}:${locator.seq_id}`)) throw error;
      }
      if (running) startPolling(locator);
    },
    [startPolling, syncMessageDetail],
  );

  const loadMessages = useCallback(
    async (targetChatId: string) => {
      const requestId = ++messageLoadRequestRef.current;
      // 记下发起时所在的页面：请求还没回来用户就翻走了的话，这个 403 属于上一页，
      // 不能拿它去顶掉用户当前正看着的那一屏
      const sourcePathname = window.location.pathname;
      const isLatestRequest = () => requestId === messageLoadRequestRef.current && isCurrentChat(targetChatId);
      setMessagesLoading(true);
      try {
        const nextMessages = await getMessageHistory({ chat_id: targetChatId });
        if (!isLatestRequest()) return;

        setMessages(nextMessages);
        const previous = activeChatRef.current;
        const nextChat =
          previous?.chat_id === targetChatId
            ? previous
            : {
                chat_id: targetChatId,
                title: previous?.title || '',
                last_update: previous?.last_update || 0,
                page_from: previous?.page_from || currentPageFrom(),
              };
        activeChatRef.current = nextChat;
        setActiveChat(nextChat);
        onChatChange?.(nextChat);

        const unfinishedMessage = [...nextMessages].reverse().find((message) => !message.is_finish);
        if (unfinishedMessage) {
          const locator = {
            chat_id: unfinishedMessage.chat_id,
            seq_id: unfinishedMessage.seq_id,
          };
          setSubmitting(true);
          if (await syncMessageDetail(locator, { startStream: true })) {
            startPolling(locator);
          }
        }

        requestAnimationFrame(() => scrollToBottom('auto'));
      } catch (error) {
        if (isLatestRequest()) {
          setSubmitting(false);
          setPendingContent(undefined);
          // 读不到这个会话（多半是没有 FlashAI 权限，或会话不属于自己）：
          // 这个请求带着 silence，不报出来就是白屏转圈，所以在这里显式交给整页错误
          if ((error as { status?: number })?.status === 403 && window.location.pathname === sourcePathname) {
            reportPageError(
              normalizeError({
                status: 403,
                message: (error as { message?: string })?.message || '',
                data: (error as { data?: any })?.data,
                action: 'ai_chat.load_messages',
                path: sourcePathname,
              }),
            );
            return;
          }
          handleError(error instanceof Error ? error : new Error('load messages failed'));
        }
      } finally {
        if (isLatestRequest()) {
          setMessagesLoading(false);
        }
      }
    },
    [handleError, isCurrentChat, onChatChange, scrollToBottom, startPolling, syncMessageDetail],
  );

  useEffect(() => {
    cleanupPolling();
    stopStream();
  }, [cleanupPolling, stopStream]);

  useEffect(() => {
    if (chatId && chatId === ownChatIdRef.current && activeChatRef.current?.chat_id === chatId) {
      return;
    }
    // First send creates the chat locally before the parent lifts `chatId`.
    // loadMessages (and friends) changing identity must not tear that down or
    // the turn is cancelled with "已停止，尚未修改" and the send looks dead.
    if (!chatId && (ownChatIdRef.current || pendingTurnRef.current)) {
      return;
    }
    turnGenerationRef.current += 1;
    pendingTurnRef.current?.scope?.cancel();
    pendingTurnRef.current = undefined;
    liveTurnsRef.current.clear();
    cancelScheduledStreamRender();
    cleanupPolling();
    stopStream();
    setSubmitting(false);
    setPendingContent(undefined);
    setStreamingLocator(undefined);
    // 切会话时未 flush 的流式缓冲有意丢弃：切回时由 loadMessages 从服务端重拉兜底。
    streamBufferRef.current = {
      locator: undefined,
      segments: [],
    };

    if (!chatId) {
      messageLoadRequestRef.current += 1;
      activeChatRef.current = undefined;
      setActiveChat(undefined);
      setMessages([]);
      setMessagesLoading(false);
      return;
    }

    const nextChat =
      activeChatRef.current?.chat_id === chatId
        ? activeChatRef.current
        : {
            chat_id: chatId,
            title: '',
            last_update: 0,
            page_from: currentPageFrom(),
          };
    activeChatRef.current = nextChat;
    setActiveChat(nextChat);
    loadMessages(chatId);
  }, [cancelScheduledStreamRender, chatId, cleanupPolling, loadMessages, stopStream]);

  useEffect(() => {
    return () => {
      turnGenerationRef.current += 1;
      const pending = pendingTurnRef.current;
      pending?.scope?.cancel();
      pendingTurnRef.current = undefined;
      liveTurnsRef.current.clear();
      // Only the dock ends its turn on the server when it goes away: that turn
      // may finish in a page action, which nothing can run once the page is
      // gone. The full chat lets an answer finish in the background, as it
      // always has, and shows it in the history.
      if (slim && pending?.locator) void cancelMessage(pending.locator).catch(() => {});
      cancelScheduledStreamRender();
      cleanupPolling();
      stopStream();
    };
  }, [cancelScheduledStreamRender, cleanupPolling, stopStream, slim]);

  const initialMessageSentRef = useRef(false);
  const sentContinuationIdsRef = useRef(new Set<string | number>());
  const acceptedChatIdsRef = useRef(new Set<string>());

  const createNewChat = useCallback(
    async (generation: number) => {
      try {
        const chat = await createChat(currentPageFrom());
        if (generation !== turnGenerationRef.current || !activeRef.current) return;
        ownChatIdRef.current = chat.chat_id;
        activeChatRef.current = chat;
        setActiveChat(chat);
        setMessages([]);
        return chat;
      } catch (error) {
        if (generation !== turnGenerationRef.current || !activeRef.current) return;
        handleError(error instanceof Error ? error : new Error('create chat failed'));
        return undefined;
      }
    },
    [handleError],
  );

  const sendUserMessage = useCallback(
    async (action?: IAiChatAction, overrideContent?: string) => {
      if (submitting || pendingTurnRef.current || shareReadonly || !activeRef.current) return;
      const content = (overrideContent ?? inputValue).trim();
      if (!content) return;

      const generation = ++turnGenerationRef.current;
      // Hoisted, so the host can be handed it while the turn is being set up.
      function stopThisTurn() {
        if (pendingTurnRef.current === pending) stopRef.current();
      }
      const pending = { endScope, scope: prepareTurn?.(stopThisTurn), content, locator: undefined as IAiChatMessageLocator | undefined };
      pendingTurnRef.current = pending;
      // Ends this turn's scope at most once: paths that bump the generation
      // (reset, stop, unmount) have already cancelled it and cleared the ref.
      function endScope(how: 'cancel' | 'finish') {
        if (pendingTurnRef.current !== pending) return;
        pendingTurnRef.current = undefined;
        pending.scope?.[how]?.();
      }
      const pageFrom = currentPageFrom();
      setSubmitting(true);
      setPendingContent(content);
      setInputValue('');
      setDraftHint(false);
      try {
        const currentChat = chatId && activeChat?.chat_id !== chatId ? undefined : activeChat;
        const chat = currentChat || (chatId ? { chat_id: chatId, title: '', last_update: 0, page_from: currentPageFrom() } : await createNewChat(generation));
        if (generation !== turnGenerationRef.current || !activeRef.current) {
          endScope('cancel');
          return;
        }
        if (!chat) {
          setInputValue((draft) => draft || content);
          endScope('finish');
          setSubmitting(false);
          setPendingContent(undefined);
          return;
        }
        // Lift the id before message/new so the chatId effect sees a stable
        // owned conversation instead of re-entering the !chatId reset path.
        if (!chatId) {
          onChatChange?.(chat);
        }

        const references =
          initialSkill && messagesRef.current.length === 0 && !acceptedChatIdsRef.current.has(chat.chat_id)
            ? [{ id: initialSkill, name: initialSkill, type: 'skill' as const, skill: { name: initialSkill } }]
            : undefined;
        const query = {
          content: references ? `<@${references[0].id}> ${content}` : content,
          references,
          action: action || queryAction,
          page_from: pageFrom || chat.page_from,
        };

        const result = await sendMessage({ chat_id: chat.chat_id, query: { ...query, ...pageQuery(false) } });
        // Acceptance survives closing the dock before the response arrives.
        acceptedChatIdsRef.current.add(chat.chat_id);
        if (generation !== turnGenerationRef.current || !activeRef.current) {
          endScope('cancel');
          void cancelMessage({ chat_id: result.chat_id, seq_id: result.seq_id }).catch(handleError);
          return;
        }
        pending.locator = { chat_id: result.chat_id, seq_id: result.seq_id };
        liveTurnsRef.current.add(`${result.chat_id}:${result.seq_id}`);

        const optimisticMessage: IAiChatMessage = {
          chat_id: result.chat_id,
          seq_id: result.seq_id,
          query,
          response: [],
          cur_step: t('message.generating'),
          is_finish: false,
          recommend_action: [],
          err_code: 0,
        };

        setPendingContent(undefined);
        mergeMessage(optimisticMessage);
        onTurnRef.current?.({ phase: 'running', message: optimisticMessage });
        scrollToBottom('smooth');
        onChatChange?.({
          ...chat,
          title: chat.title || content.slice(0, 50),
          last_update: Math.floor(Date.now() / 1000),
          is_new: false,
        });

        const locator = {
          chat_id: result.chat_id,
          seq_id: result.seq_id,
        };

        await followMessage(locator);
      } catch (error) {
        if (generation !== turnGenerationRef.current || !activeRef.current) {
          endScope('cancel');
          return;
        }
        endScope('finish');
        setSubmitting(false);
        setPendingContent(undefined);
        if (!pending.locator) setInputValue((draft) => draft || content);
        const nextError = error instanceof Error ? error : new Error('send message failed');
        handleError(nextError);
      }
    },
    [
      activeChat,
      chatId,
      createNewChat,
      handleError,
      inputValue,
      initialSkill,
      mergeMessage,
      onChatChange,
      queryAction,
      prepareTurn,
      scrollToBottom,
      shareReadonly,
      followMessage,
      submitting,
      t,
    ],
  );

  // Sends the page's result back as the answer to the call the model made,
  // then follows the turn on. It carries no user text, so it shows no bubble.
  const continueTurn = useCallback(
    async (previous: IAiChatMessage, pageResult: IAiChatPageResult) => {
      const pending = pendingTurnRef.current;
      const generation = turnGenerationRef.current;
      const isCurrent = () => generation === turnGenerationRef.current && activeRef.current && pendingTurnRef.current === pending;
      if (!pending || !isCurrent()) return;
      // The result answers a call this protocol made, so it carries the version
      // even when the page has since lost its actions (an action that navigated away).
      const query: IAiChatMessageQuery = {
        content: '',
        page_from: currentPageFrom() || previous.query.page_from,
        ...pageQuery(true),
        page_runtime: PAGE_RUNTIME,
        page_result: pageResult,
      };
      try {
        const result = await sendMessage({ chat_id: previous.chat_id, query });
        const locator = { chat_id: result.chat_id, seq_id: result.seq_id };
        if (!isCurrent()) {
          void cancelMessage(locator).catch(handleError);
          return;
        }
        pending.locator = locator;
        liveTurnsRef.current.add(`${locator.chat_id}:${locator.seq_id}`);
        const message: IAiChatMessage = { ...locator, query, response: [], cur_step: t('message.generating'), is_finish: false, recommend_action: [], err_code: 0 };
        mergeMessage(message);
        onTurnRef.current?.({ phase: 'running', message });
        await followMessage(locator);
      } catch (error) {
        if (!isCurrent()) return;
        pending.endScope('finish');
        setSubmitting(false);
        const failure = error instanceof Error ? error : new Error('send page result failed');
        // Marked on the step itself, so the way to try again sits under it.
        const lost = { ...previous, err_code: -1, err_msg: error instanceof Error ? error.message : undefined };
        mergeMessage(lost);
        onTurnRef.current?.({ phase: 'done', message: lost, actionOutcome: pending.actionOutcome, reason: 'error' });
        handleError(failure);
      }
    },
    [followMessage, handleError, mergeMessage, t],
  );
  continueTurnRef.current = continueTurn;

  useEffect(() => {
    if (initialMessage && !initialMessageSentRef.current) {
      initialMessageSentRef.current = true;
      sendUserMessage(undefined, initialMessage);
    }
  }, [initialMessage, sendUserMessage]);

  const [buttonQueue, setButtonQueue] = useState<Array<{ id: number; content: string }>>([]);
  const seenButtonLaunches = useRef(new Set<number>());
  useEffect(() => {
    if (!buttonLaunch || seenButtonLaunches.current.has(buttonLaunch.id)) return;
    seenButtonLaunches.current.add(buttonLaunch.id);
    if (!buttonLaunch.content) return;
    if (buttonLaunch.autoExecute) {
      setButtonQueue((queue) => [...queue, { id: buttonLaunch.id, content: buttonLaunch.content }]);
    } else {
      setInputValue(buttonLaunch.content);
      composerRef.current?.focus();
    }
  }, [buttonLaunch]);

  useEffect(() => {
    const next = buttonQueue[0];
    if (!next || submitting || pendingTurnRef.current || !activeRef.current) return;
    setButtonQueue((queue) => queue.slice(1));
    void sendUserMessage(undefined, next.content);
  }, [buttonQueue, sendUserMessage, submitting]);

  useEffect(() => {
    if (!continuationMessage?.content.trim() || sentContinuationIdsRef.current.has(continuationMessage.id) || submitting || pendingTurnRef.current || !activeRef.current) {
      return;
    }

    sentContinuationIdsRef.current.add(continuationMessage.id);
    void sendUserMessage(undefined, continuationMessage.content);
  }, [continuationMessage, sendUserMessage, submitting]);

  const handleStop = useCallback(() => {
    const pending = pendingTurnRef.current;
    const locator = pending?.locator ?? streamBufferRef.current.locator;
    // Revoke execution before any network cancellation: late responses must
    // never regain the right to write into the page or finish another turn.
    turnGenerationRef.current += 1;
    pending?.scope?.cancel();
    pendingTurnRef.current = undefined;
    liveTurnsRef.current.clear();
    cancelScheduledStreamRender();
    stopStream();
    cleanupPolling();
    setSubmitting(false);
    setPendingContent(undefined);
    setStreamingLocator(undefined);
    streamBufferRef.current = { locator: undefined, segments: [] };
    const message = locator && messagesRef.current.find((item) => item.chat_id === locator.chat_id && item.seq_id === locator.seq_id);
    if (message) {
      const stopped = { ...message, is_finish: true, err_code: -2 };
      mergeMessage(stopped);
      onTurnRef.current?.({ phase: 'done', message: stopped, reason: 'stopped' });
    }
    if (locator) void cancelMessage(locator).catch((error) => handleError(error instanceof Error ? error : new Error('cancel message failed')));
  }, [cancelScheduledStreamRender, cleanupPolling, handleError, mergeMessage, stopStream]);

  stopRef.current = handleStop;
  // The reply cannot be read any more: end the turn so the user can ask again.
  abandonTurnRef.current = (locator, error) => {
    const pending = pendingTurnRef.current;
    const message = messagesRef.current.find((item) => item.chat_id === locator.chat_id && item.seq_id === locator.seq_id);
    // It may still be generating, which would refuse the retry offered below.
    void cancelMessage(locator).catch(() => undefined);
    pending?.endScope('finish');
    // As with stop: a read that comes back after this belongs to nobody.
    turnGenerationRef.current += 1;
    pendingTurnRef.current = undefined;
    liveTurnsRef.current.clear();
    cancelScheduledStreamRender();
    cleanupPolling();
    stopStream();
    setSubmitting(false);
    setStreamingLocator(undefined);
    streamBufferRef.current = { locator: undefined, segments: [] };
    if (message) {
      const lost = { ...message, is_finish: true, err_code: -1, err_msg: error.message };
      mergeMessage(lost);
      onTurnRef.current?.({ phase: 'done', message: lost, actionOutcome: pending?.actionOutcome, reason: 'error' });
    }
    handleError(error);
  };
  useEffect(() => {
    if (!active) stopRef.current();
  }, [active]);

  const messageItems = useMemo(() => {
    const states = { ...reportedPageActions(messages), ...pageActionStates };
    const last = messages[messages.length - 1];
    // A turn can span several messages; the question is in the one the user sent.
    const asked = _.findLast(messages, (item) => !!item.query.content?.trim())?.query;
    const question = asked?.content.replace(/<@[^>]+>/g, '').trim();
    const retry = question && !submitting && !shareReadonly && last?.is_finish ? () => void sendUserMessage(asked?.action, question) : undefined;
    return messages.map((messageItem) => (
      <MessageItem
        variant={variant}
        key={`${messageItem.chat_id}-${messageItem.seq_id}`}
        message={messageItem}
        isStreaming={streamingLocator?.chat_id === messageItem.chat_id && streamingLocator?.seq_id === messageItem.seq_id}
        onActionClick={sendUserMessage}
        onOKForFormSelectContent={sendUserMessage}
        maybeScrollToBottom={maybeScrollToBottom}
        pageActionStates={states}
        isLatest={messageItem === last}
        onRetry={messageItem === last ? retry : undefined}
      />
    ));
  }, [maybeScrollToBottom, messages, pageActionStates, sendUserMessage, shareReadonly, streamingLocator?.chat_id, streamingLocator?.seq_id, submitting]);

  const welcomeContent = typeof welcomeSlot === 'function' ? welcomeSlot((prompt) => sendUserMessage(undefined, prompt)) : welcomeSlot;

  const onSendClick = () => {
    if (submitting) {
      handleStop();
    } else {
      sendUserMessage();
    }
  };
  // The dock's bar is a row of same-sized line icons; send and stop join it
  // instead of standing out as a filled button.
  const sendButton = slim ? (
    <Tooltip title={submitting ? t('input.stop') : t('input.send')}>
      <Button
        type='text'
        size='small'
        className={cn('flex h-6 w-6 items-center justify-center p-0', submitting ? 'text-main' : inputValue.trim() && 'text-primary')}
        disabled={shareReadonly || (!submitting && !inputValue.trim())}
        aria-label={submitting ? t('input.stop') : t('input.send')}
        icon={submitting ? <Square size={14} strokeWidth={1.75} fill='currentColor' /> : <SendHorizontal size={14} strokeWidth={1.75} />}
        onClick={onSendClick}
      />
    </Tooltip>
  ) : (
    <Button
      type='primary'
      shape='circle'
      disabled={shareReadonly}
      aria-label={submitting ? t('input.stop') : t('input.send')}
      icon={submitting ? <PauseCircleOutlined /> : <IconFont type='icon-ic_send' style={{ color: '#fff', fontSize: 14 }} />}
      onClick={onSendClick}
    />
  );

  const prompts = (promptList ?? []).map((prompt) => (typeof prompt === 'string' ? { label: prompt, value: prompt } : prompt));
  const pendingItem =
    slim && pendingContent && !messages.length ? (
      <MessageItem
        variant={variant}
        key='pending'
        message={{ chat_id: '', seq_id: 0, query: { content: pendingContent, page_from: currentPageFrom() }, response: [], cur_step: t('message.generating'), is_finish: false }}
        isStreaming={false}
        onActionClick={sendUserMessage}
        onOKForFormSelectContent={sendUserMessage}
        maybeScrollToBottom={maybeScrollToBottom}
        pageActionStates={pageActionStates}
      />
    ) : null;
  const hasConversation = messagesLoading || messageItems.length > 0 || !!welcomeContent || !!pendingItem;
  const listHidden = slim && (collapsed || !hasConversation);
  // Empty slim: the suggestions float under the bar the way the conversation
  // will, one per row. They go away when the user turns to the page behind
  // them, and as soon as the user types or sends —
  // otherwise a cancelled first turn flashes them back under a "stopped"
  // status and looks like the send did nothing useful.
  const suggestionsOpen = slim && composerFocused && !collapsed && !hasConversation && !submitting && prompts.length > 0 && !inputValue.trim();
  const highlighted = prompts[Math.min(highlight, prompts.length - 1)];
  // The host's suggested next message, offered while the composer is empty and
  // idle: the placeholder carries it in primary and a Tab key beside it fills it
  // in. Not while sending, when the placeholder is the draft hint and the
  // suggestion belongs to the turn just replaced.
  const offered = slim && !submitting && !inputValue.trim() ? suggestion : undefined;
  const sendPrompt = (value: string) => {
    void sendUserMessage(undefined, value);
  };
  const suggestionSheet = suggestionsOpen ? (
    <div
      id={promptListId}
      role='listbox'
      aria-label={t('dock.try')}
      className='ai-query-dock-sheet absolute left-0 right-0 top-full z-20 overflow-hidden rounded-b-lg rounded-t-none border'
    >
      <div className='px-3 pb-1 pt-2 text-xs text-primary'>{t('dock.try')}</div>
      <div className='pb-1'>
        {prompts.map((prompt, index) => (
          <button
            key={prompt.value}
            id={`${promptListId}-${index}`}
            type='button'
            role='option'
            aria-selected={index === highlight}
            tabIndex={-1}
            className={cn('ai-query-dock-prompt', index === highlight && 'is-active')}
            onMouseEnter={() => setHighlight(index)}
            // mousedown, not click: the composer keeps focus, so the next Enter
            // still lands in the box rather than on a button.
            onMouseDown={(event) => {
              event.preventDefault();
              sendPrompt(prompt.value);
            }}
          >
            {prompt.label}
          </button>
        ))}
      </div>
      <div className='ai-query-dock-keys'>
        <kbd>Tab</kbd>
        <span>{t('dock.key_fill')}</span>
        <i />
        <kbd>
          <CornerDownLeft size={11} strokeWidth={2} aria-hidden='true' />
        </kbd>
        <span>{t('dock.key_send')}</span>
        <i />
        <kbd>Esc</kbd>
        <span>{t('dock.close')}</span>
      </div>
    </div>
  ) : null;

  const conversation = (
    <div
      ref={chatBodyRef}
      onPointerDown={onConversationInteract}
      onWheel={onConversationInteract}
      onFocusCapture={onConversationInteract}
      className={cn(
        'min-h-0 w-full best-looking-scroll',
        slim
          ? cn(
              'ai-query-dock-sheet ai-query-dock-conversation absolute left-0 right-0 top-full z-20 max-h-[52vh] overflow-y-auto overscroll-contain rounded-b-lg rounded-t-none border p-3',
              draftHint && !listHidden && 'ai-query-dock-conversation-with-draft-hint',
            )
          : 'h-full flex-1',
        listHidden && 'hidden',
      )}
    >
      <div ref={chatContentRef} className={cn('flex w-full flex-col', slim ? 'max-w-[880px]' : 'mx-auto min-h-full max-w-[900px]')}>
        {messagesLoading ? (
          <div className='flex flex-1 items-center justify-center'>
            <Spin indicator={<LoadingOutlined />} />
          </div>
        ) : (
          <div className={cn('flex-1 flex flex-col', slim ? 'gap-3' : 'gap-8')}>
            {pendingItem ||
              (messageItems.length
                ? messageItems
                : welcomeContent
                ? welcomeContent
                : !slim && (
                    <EmptyConversation
                      prompts={promptList?.map((prompt) => (typeof prompt === 'string' ? prompt : prompt.value))}
                      onPromptClick={(prompt) => {
                        setInputValue(prompt);
                      }}
                    />
                  ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={cn('flex w-full min-h-0', slim ? 'relative' : 'h-full')} {...(slim ? { 'data-ai-surface': 'query-dock' } : {})}>
      <div className='flex w-full min-w-0 flex-1 flex-col'>
        {!slim && conversation}
        <div
          className={cn(
            slim
              ? cn(
                  'ai-query-dock-input flex w-full items-center gap-2 border px-2 py-[3px]',
                  // The bar and whatever floats under it read as one surface.
                  listHidden && !suggestionsOpen ? 'rounded-lg' : 'rounded-t-lg rounded-b-none border-b-0',
                )
              : 'mx-auto mt-4 w-full max-w-[900px] rounded-lg fc-border shadow-md',
            inputContainerClassName,
          )}
        >
          {slim && inputPrefix}
          <div className={slim ? 'ai-query-dock-composer' : 'contents'}>
            <Input.TextArea
              aria-label={slim ? t('dock.open') : undefined}
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
              {...(suggestionsOpen && { 'aria-autocomplete': 'list' as const, 'aria-controls': promptListId, 'aria-activedescendant': `${promptListId}-${highlight}` })}
              ref={composerRef}
              autoSize={slim ? { minRows: 1, maxRows: 4 } : { minRows: 3, maxRows: 8 }}
              bordered={false}
              value={inputValue}
              placeholder={shareReadonly ? t('input.share_readonly_placeholder') : slim && submitting ? t('dock.placeholder_draft') : placeholder ?? t('input.placeholder')}
              disabled={shareReadonly}
              onChange={(event) => {
                setInputValue(event.target.value);
                setDraftHint(false);
              }}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              onKeyDown={(event) => {
                if (isComposing) return;
                if (suggestionsOpen && highlighted) {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    setHighlight((previous) => (previous + (event.key === 'ArrowDown' ? 1 : prompts.length - 1)) % prompts.length);
                    return;
                  }
                  if (event.key === 'Tab' && !event.shiftKey) {
                    event.preventDefault();
                    setInputValue(highlighted.value);
                    return;
                  }
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    sendPrompt(highlighted.value);
                    return;
                  }
                } else if (offered && event.key === 'Tab' && !event.shiftKey) {
                  event.preventDefault();
                  setInputValue(offered);
                  return;
                }
                if (event.key !== 'Enter') return;
                if (event.shiftKey) return;
                event.preventDefault();
                if (slim && (submitting || pendingTurnRef.current)) {
                  setDraftHint(true);
                  return;
                }
                sendUserMessage();
              }}
              className={
                slim
                  ? cn(
                      'min-w-0 flex-1 bg-transparent px-2 py-[3px] text-sm text-main placeholder:text-[13px]',
                      offered ? 'placeholder:text-primary' : 'placeholder:text-placeholder',
                    )
                  : 'bg-transparent px-5 py-3.5 text-base text-main placeholder:text-[14px] placeholder:text-placeholder'
              }
            />
            {slim ? (
              <>
                {offered && (
                  <button
                    type='button'
                    aria-label={`${t('dock.key_fill')}: ${offered}`}
                    className='ai-query-dock-suggestion-key inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap border-0 bg-transparent px-0.5 text-xs text-main hover:text-title'
                    // Pressing it must not take the focus off the composer.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setInputValue(offered);
                      composerRef.current?.focus();
                    }}
                  >
                    <kbd>Tab</kbd>
                    <span>{t('dock.key_fill')}</span>
                  </button>
                )}
                {sendButton}
                {inputSuffix}
              </>
            ) : (
              <div className='mt-3 flex items-center justify-between gap-2 px-2 pb-2'>
                <div />
                <div className='flex items-center gap-2'>{sendButton}</div>
              </div>
            )}
          </div>
        </div>
        {slim && draftHint && (
          <div className={cn('ai-query-dock-draft-hint text-hint', !listHidden && 'ai-query-dock-draft-hint-bridge')} role='status'>
            {t('dock.wait_to_send')}
          </div>
        )}
        {/* Under the bar on screen, so after it for the keyboard too. */}
        {slim && conversation}
        {suggestionSheet}
      </div>
    </div>
  );
}
