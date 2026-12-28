import React from 'react';
import { Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';

import { NAME_SPACE } from '@/components/AiChatNG/constants';

interface AiQueryDockTriggerProps {
  open: boolean;
  onClick: () => void;
}

/** The FlashAI mark inside a query box that opens and closes its dock. Kept to the
 *  box's own content height so it never makes the box taller than its neighbours. */
export const AiQueryDockTrigger = React.forwardRef<HTMLButtonElement, AiQueryDockTriggerProps>(function AiQueryDockTrigger({ open, onClick }, ref) {
  const { t } = useTranslation(NAME_SPACE);
  const label = t(open ? 'dock.close' : 'dock.open');
  // No tip while open: it would pop up over the toolbar right after the click that opened the dock.
  return (
    <Tooltip title={open ? '' : label}>
      <button
        ref={ref}
        type='button'
        aria-label={label}
        aria-expanded={open}
        className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded border-0 p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
          open ? 'bg-fc-200/80' : 'bg-transparent hover:bg-fc-200/80'
        }`}
        onClick={onClick}
      >
        <img src='/image/ai-chat/ai.gif' alt='' className='h-[14px] w-[14px]' />
      </button>
    </Tooltip>
  );
});
