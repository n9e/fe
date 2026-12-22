import type { FormInstance, FormItemProps } from 'antd';

import { IS_PRO } from '@/utils/constant';
import urlNoSpacesRule from './urlNoSpacesRule';

export type DeploymentMode = 'default' | 'edge';
export type DeploymentDatasource = 'prometheus' | 'elasticsearch' | 'doris';

const internalAddressKeys: Record<Exclude<DeploymentDatasource, 'elasticsearch'>, string> = {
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

export function centerAddressValidation(message?: string): Pick<FormItemProps, 'rules'> {
  return { rules: [{ required: true, whitespace: true, message }, urlNoSpacesRule()] };
}

export function internalAddressValidation(message: string, rules: FormItemProps['rules'] = []): Pick<FormItemProps, 'dependencies' | 'rules'> {
  return {
    dependencies: forwardingFields,
    rules: [
      (form) => {
        const required = hasEdgeForwarding(form);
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
  for (const address of [settings?.[key], settings?.[`prometheus.${key}`]]) {
    if (typeof address === 'string' && address.trim()) return address.trim();
  }
  return undefined;
}

export function getDeploymentMode(type: DeploymentDatasource, settings?: Record<string, unknown>): DeploymentMode {
  if (settings?.use_edge === true) {
    return 'edge';
  }
  if (type === 'elasticsearch') {
    return configuredUrls(settings?.internal_urls).length > 0 ? 'edge' : 'default';
  }
  const internalAddress = type === 'prometheus' ? getPrometheusAddress(settings, 'internal_addr') : settings?.[internalAddressKeys.doris];
  return typeof internalAddress === 'string' && internalAddress.trim() ? 'edge' : 'default';
}

export function normalizeDeploymentValues<T extends { settings: Record<string, unknown>; http?: { url?: string; urls?: string[] } }>(type: DeploymentDatasource, values: T) {
  const { deployment_mode: mode, ...settings } = values.settings ?? {};
  if (!IS_PRO) {
    delete settings.use_edge;
    if (type === 'elasticsearch') {
      delete settings.internal_urls;
      return { ...values, settings, http: { ...values.http, urls: configuredUrls(values.http?.urls) } };
    }
    return { ...values, settings };
  }
  const edgeMode = mode === 'edge';
  const queryViaEdge = isQueryViaEdge(mode, settings.use_edge);
  settings.use_edge = queryViaEdge;
  if (type === 'elasticsearch') {
    const internalUrls = configuredUrls(settings.internal_urls);
    if (edgeMode && internalUrls.length) {
      settings.internal_urls = internalUrls;
    } else {
      delete settings.internal_urls;
    }
    const http = queryViaEdge ? { ...values.http, url: '', urls: [] } : { ...values.http, urls: configuredUrls(values.http?.urls) };
    return { ...values, settings, http };
  }
  if (!edgeMode) {
    settings[internalAddressKeys[type]] = '';
  }
  if (queryViaEdge && type === 'doris') {
    settings['doris.addr'] = '';
  }
  if (queryViaEdge && type === 'prometheus') {
    return { ...values, settings, http: { ...values.http, url: '' } };
  }
  return { ...values, settings };
}
