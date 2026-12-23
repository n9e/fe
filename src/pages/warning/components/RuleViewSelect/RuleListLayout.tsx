import React, { useState } from 'react';
import { BusinessGroupSearchContext, useBusinessGroupSearch } from '@/components/BusinessGroup/search';
import BusinessGroupSideBarWithAll from '@/components/BusinessGroup/BusinessGroupSideBarWithAll';

import { RuleViewTarget } from './index';

type Props = React.PropsWithChildren<{ className: string } & Omit<React.ComponentProps<typeof BusinessGroupSideBarWithAll>, 'headerExtra' | 'collapsedHeaderPaddingBottom'>>;

export default function RuleListLayout({ className, children, ...group }: Props) {
  const search = useBusinessGroupSearch();
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  return (
    <div className={`n9e ${className}`}>
      <BusinessGroupSearchContext.Provider value={search}>
        <RuleViewTarget.Provider value={target}>
          <BusinessGroupSideBarWithAll {...group} collapsedHeaderPaddingBottom={8} headerExtra={<div ref={setTarget} className='min-w-0 flex-1' />} />
          {children}
        </RuleViewTarget.Provider>
      </BusinessGroupSearchContext.Provider>
    </div>
  );
}
