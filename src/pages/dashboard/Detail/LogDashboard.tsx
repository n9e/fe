import React from 'react';

import Detail from './Detail';
import { createLogTemplate, type LogTemplateProps } from './utils/logTemplate';

const initialRange = { start: 'now-1h', end: 'now' };

export default function LogDashboard({ fallback, headerContainer, ...props }: LogTemplateProps & { fallback: React.ReactElement; headerContainer: HTMLElement }) {
  const template = createLogTemplate(props);
  if (!template) return fallback;
  return <Detail embeddedHeaderContainer={headerContainer} embedded={{ template }} range={initialRange} />;
}
