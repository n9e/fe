import type { FormInstance, FormItemProps } from 'antd';

import { IS_PRO } from '@/utils/constant';
import urlNoSpacesRule from './urlNoSpacesRule';

export type DeploymentMode = 'default' | 'edge';
export type DeploymentDatasource = 'prometheus' | 'elasticsearch' | 'doris';

const internalAddressKeys: Partial<Record<DeploymentDatasource, string>> = {
  prometheus: 'internal_addr',
  doris: 'doris.internal_addr',
};

const forwardingFields = [
  ['settings', 'deployment_mode'],
  ['settings', 'use_edge'],
];

export function isQueryViaEdge(mode: unknown, useEdge: unknown) {
  return IS_PRO && mode === 'edge' && useEdge === true;
}

function hasEdgeForwarding(form: Pick<FormInstance, 'getFieldValue'>) {
  return isQueryViaEdge(form.getFieldValue(['settings', 'deployment_mode']), form.getFieldValue(['settings', 'use_edge']));
}

export function centerAddressValidation(message?: string): Pick<FormItemProps, 'dependencies' | 'rules'> {
  return {
    dependencies: forwardingFields,
    rules: [(form) => ({ required: !hasEdgeForwarding(form), whitespace: true, message }), urlNoSpacesRule()],
  };
}

export function internalAddressValidation(centerField: string[], message: string, rules: FormItemProps['rules'] = []): Pick<FormItemProps, 'dependencies' | 'rules'> {
  return {
    dependencies: [...forwardingFields, centerField],
    rules: [
      (form) => {
        const center = form.getFieldValue(centerField);
        const hasCenter = Array.isArray(center) ? configuredUrls(center).length > 0 : typeof center === 'string' && center.trim().length > 0;
        const required = hasEdgeForwarding(form) && !hasCenter;
        return { required, whitespace: required, message };
      },
      ...rules,
    ],
  };
}

export function configuredUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((url): url is string => typeof url === 'string')
    .map((url) => url.trim())
    .filter(Boolean);
}

export function getElasticsearchUrls(http?: { url?: string; urls?: string[] }) {
  const urls = configuredUrls(http?.urls);
  return urls.length ? urls : configuredUrls([http?.url]);
}

export function getPrometheusAddress(settings: Record<string, unknown> | undefined, key: 'internal_addr' | 'write_addr') {
  const address = settings?.[key] ?? settings?.[`prometheus.${key}`];
  return typeof address === 'string' ? address : undefined;
}

export function getDeploymentMode(type: DeploymentDatasource, settings?: Record<string, unknown>): DeploymentMode {
  const mode = settings?.deployment_mode;
  if (mode === 'default' || mode === 'edge') {
    return mode;
  }
  if (type === 'elasticsearch' && configuredUrls(settings?.internal_urls).length > 0) return 'edge';
  // Older configurations only recorded the edge query flag or the engine's internal address.
  const addressKey = internalAddressKeys[type];
  const internalAddress = type === 'prometheus' ? getPrometheusAddress(settings, 'internal_addr') : addressKey && settings?.[addressKey];
  return settings?.use_edge === true || internalAddress ? 'edge' : 'default';
}

export function normalizeDeploymentValues<T extends { settings: Record<string, unknown>; http?: { urls?: string[] } }>(type: DeploymentDatasource, values: T) {
  const settings: Record<string, unknown> = { ...values.settings };
  const edgeMode = settings.deployment_mode === 'edge';
  if (IS_PRO) {
    settings.use_edge = edgeMode && settings.use_edge === true;
  } else {
    delete settings.use_edge;
  }
  if (type === 'elasticsearch') {
    const internalUrls = configuredUrls(settings.internal_urls);
    if (edgeMode && internalUrls.length) {
      settings.internal_urls = internalUrls;
    } else {
      delete settings.internal_urls;
    }
    return { ...values, settings, http: { ...values.http, urls: configuredUrls(values.http?.urls) } };
  }
  const addressKey = internalAddressKeys[type];
  if (!edgeMode && addressKey) {
    settings[addressKey] = '';
  }
  return { ...values, settings };
}
