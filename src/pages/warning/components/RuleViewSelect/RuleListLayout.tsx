import React, { useState } from 'react';
import BusinessGroupSideBarWithAll from '@/components/BusinessGroup/BusinessGroupSideBarWithAll';

import { RuleViewTarget } from './index';

type Props = React.PropsWithChildren<{ className: string } & Pick<React.ComponentProps<typeof BusinessGroupSideBarWithAll>, 'gids' | 'setGids' | 'localeKey'>>;

export default function RuleListLayout({ className, children, ...group }: Props) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <div className={`n9e ${className}`}>
      <RuleViewTarget.Provider value={target}>
        <BusinessGroupSideBarWithAll {...group} collapsedHeaderPaddingBottom={8} headerExtra={<div ref={setTarget} className='min-w-0 flex-1' />} />
        {children}
      </RuleViewTarget.Provider>
    </div>
  );
}
