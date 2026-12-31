import React from 'react';
import _ from 'lodash';
import { CheckOutlined, LoadingOutlined } from '@ant-design/icons';

import { IAiChatToolCallGroup } from '../types';

/**
 * The steps the assistant took, as the backend named them for a reader
 * ("检索指标名"). The calls themselves stay on the server; what the user
 * needs is to see that work happened, and what kind: a kind is one line,
 * however often it ran, so a long search does not push the answer away.
 */
export default function ToolGroupBlock({ group, isFinish }: { group?: IAiChatToolCallGroup; isFinish?: boolean }) {
  const names = (group?.items ?? []).map((item) => item.content?.trim()).filter((name): name is string => !!name);
  if (!names.length) return null;
  const last = names[names.length - 1];
  return (
    <ol className='ai-chat-tool-group m-0 list-none space-y-1 p-0 text-sm text-main'>
      {Object.entries<number>(_.countBy(names)).map(([name, count]) => {
        const running = !isFinish && name === last;
        return (
          <li key={name} className='flex items-center gap-2'>
            <span className={running ? 'text-primary' : 'text-success'} aria-hidden='true'>
              {running ? <LoadingOutlined spin /> : <CheckOutlined />}
            </span>
            <span>{name}</span>
            {count > 1 && <span className='text-hint'>×{count}</span>}
          </li>
        );
      })}
    </ol>
  );
}
