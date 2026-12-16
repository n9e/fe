import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useAiChatContext } from '@/components/AiChatNG';
import { buildPageFrom, getRecommendByUrl } from '@/components/AiChatNG/recommend';

const PAGE_URL = '/landing';

/** Open the AI drawer; a prefill is offered as a suggestion, not sent */
export function useLandingOpenAi() {
  const { i18n } = useTranslation();
  const { openAiChat } = useAiChatContext();

  return useCallback(
    (prefill?: string) => {
      const recommend = getRecommendByUrl(PAGE_URL, i18n.language);
      openAiChat({
        queryPageFrom: buildPageFrom({ url: PAGE_URL }),
        promptList: prefill ? [prefill] : recommend?.promptList,
      });
    },
    [openAiChat, i18n.language],
  );
}

/** Open the AI drawer and send the question right away, in a new conversation */
export function useLandingAskAi() {
  const { openAiChat } = useAiChatContext();

  return useCallback(
    (question: string) => {
      const content = question.trim();
      if (!content) return;
      openAiChat({
        queryPageFrom: buildPageFrom({ url: PAGE_URL }),
        buttonLaunch: { content, autoExecute: true, reuseConversation: false },
      });
    },
    [openAiChat],
  );
}
