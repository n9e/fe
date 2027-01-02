const messageType = 'fc:dashboard-view-url-change';
const maxBytes = 64 * 1024;

export interface GrafanaVariable {
  name: string;
  value: string | string[];
}

export function isVariable(key: string) {
  return key.startsWith('var-') && key.length > 4;
}

export function getVariables(params: URLSearchParams): GrafanaVariable[] {
  const variables = new Map<string, string[]>();
  params.forEach((value, key) => {
    if (!isVariable(key)) return;
    const name = key.slice(4);
    const values = variables.get(name);
    if (values) values.push(value);
    else variables.set(name, [value]);
  });
  return Array.from(variables, ([name, values]) => ({ name, value: values.length === 1 ? values[0] : values }));
}

function getTrustedIframeUrl(origin: string, iframeUrl: string, dev: boolean) {
  try {
    const expected = new URL(iframeUrl, window.location.href);
    if (!['http:', 'https:'].includes(expected.protocol)) return;
    if (origin === expected.origin) return expected;
    if (!dev || !['localhost', '127.0.0.1'].includes(expected.hostname)) return;
    expected.hostname = expected.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
    if (origin === expected.origin) return expected;
  } catch {
    return;
  }
}

// 部署前缀和看板名称可能变化，只比较 /d/ 或 /d-solo/ 后的完整 UID。
function getDashboardUid(pathname: string) {
  return pathname.match(/\/d(?:-solo)?\/([^/]+)/)?.[1];
}

export function readMessage(event: MessageEvent<unknown>, source: Window | null | undefined, iframeUrl: string, dev: boolean) {
  if (!iframeUrl || !source || event.source !== source) return;
  const expected = getTrustedIframeUrl(event.origin, iframeUrl, dev);
  if (!expected) return;
  const data = event.data;
  if (!data || typeof data !== 'object' || !('type' in data) || data.type !== messageType || !('search' in data) || !('pathname' in data)) return;
  const { search, pathname } = data;
  if (typeof search !== 'string' || typeof pathname !== 'string' || !pathname.startsWith('/') || Object.keys(data).length !== 3) return;
  if (search.length + pathname.length > maxBytes || new Blob([JSON.stringify(data)]).size > maxBytes) return;
  // 自定义入口可能不含 UID，保留原有的来源和消息格式校验。
  const uid = getDashboardUid(expected.pathname);
  if (uid && getDashboardUid(pathname) !== uid) return;
  return new URLSearchParams(search);
}
