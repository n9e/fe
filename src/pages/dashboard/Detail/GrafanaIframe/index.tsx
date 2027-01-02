import React from 'react';

import { adjustURL } from '@/pages/embeddedDashboards/utils';

import useGrafanaSync, { SyncProps } from './useGrafanaSync';

interface Props extends SyncProps {
  sync: boolean;
  embeddedSearch?: string;
}

function SyncedIframe(props: SyncProps) {
  const { iframeRef, src, reloadKey } = useGrafanaSync(props);
  return <iframe key={reloadKey} ref={iframeRef} className='embedded-dashboards-iframe' src={src} width='100%' height='100%' />;
}

export default function GrafanaIframe(props: Props) {
  if (props.sync) return <SyncedIframe key={props.iframeUrl} {...props} />;
  const { iframeUrl, darkMode, range, intervalSeconds, refreshLocalKey, embeddedSearch } = props;
  const src = adjustURL(iframeUrl, darkMode, {
    range,
    refreshIntervalSeconds: embeddedSearch === undefined ? intervalSeconds : intervalSeconds ?? 0,
    refreshLocalKey: embeddedSearch === undefined ? refreshLocalKey : undefined,
    windowSearch: embeddedSearch,
  });
  return <iframe className='embedded-dashboards-iframe' src={src} width='100%' height='100%' />;
}
