import React, { useEffect, useState } from 'react';
import { Button, Form, Select, Space, Tag, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';

import { useIsAuthorized } from '@/components/AuthorizationWrapper';
import request from '@/utils/request';
import { RequestMethod } from '@/store/common';
import { CollectTemplateCate, getCollectTemplateCate, mergeCollectTemplateTags, splitCollectTemplateTags } from '../utils/collectTemplate';

interface CollectTemplate {
  id: number;
  name: string;
  cate?: string;
  device_type?: string;
  brand?: string;
  models?: string[];
}

export function useCollectTemplates(enabled: boolean) {
  const canReadTemplates = useIsAuthorized(['/collect-tpls']);
  const [templates, setTemplates] = useState<CollectTemplate[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!canReadTemplates) {
      setTemplates(undefined);
      return;
    }
    if (!enabled || templates) return;
    let cancelled = false;
    setFailed(false);
    request('/api/n9e-plus/collect-tpls', { method: RequestMethod.Get })
      .then((response) => {
        if (!cancelled) setTemplates(Array.isArray(response.dat) ? response.dat : []);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadTemplates, enabled, templates, retry]);

  return {
    canReadTemplates,
    templates: canReadTemplates ? templates : undefined,
    loading: canReadTemplates && enabled && !templates && !failed,
    failed: canReadTemplates && enabled && failed,
    retry: () => setRetry((current) => current + 1),
  };
}

interface CollectTemplateSelectProps {
  id: string;
  value?: string;
  onChange: (name?: string) => void;
  cate: CollectTemplateCate;
  catalog: ReturnType<typeof useCollectTemplates>;
}

function CollectTemplateSelect({ id, value, onChange, cate, catalog }: CollectTemplateSelectProps) {
  const { t } = useTranslation('dashboard');
  const { canReadTemplates, templates, loading, failed } = catalog;
  const disabled = !canReadTemplates || failed;
  const options = templates?.filter((item) => getCollectTemplateCate(item.cate) === cate) || [];

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <Tooltip title={!canReadTemplates ? t('save_builtin.collect_templates_no_permission') : undefined}>
        <Select
          id={id}
          style={{ flex: 1, minWidth: 0 }}
          showSearch
          allowClear
          value={value}
          onChange={onChange}
          loading={loading}
          disabled={disabled || undefined}
          placeholder={t('save_builtin.collect_templates_placeholder')}
          optionFilterProp='search'
          optionLabelProp='label'
          virtual={false}
        >
          {options.map((item) => (
            <Select.Option key={item.id} value={item.name} label={item.name} search={[item.name, item.device_type, item.brand, ...(item.models || [])].join(' ')}>
              <div
                title={[item.name, item.device_type, item.brand, item.models?.join(', ')].filter(Boolean).join(' · ')}
                style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, minWidth: 0 }}
              >
                <span title={item.name} style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.name}
                </span>
                {[
                  { key: 'device_type', text: item.device_type },
                  { key: 'brand', text: item.brand },
                  { key: 'models', text: item.models?.join(', ') },
                ].map(({ key, text }) =>
                  text ? (
                    <Tag key={key} title={text} style={{ marginRight: 0, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {t(`collect-tpls:${key}`)}: {key === 'models' && text.length > 40 ? `${text.slice(0, 40)}...` : text}
                    </Tag>
                  ) : null,
                )}
              </div>
            </Select.Option>
          ))}
        </Select>
      </Tooltip>
      {disabled && value && (
        <Button type='link' size='small' onClick={() => onChange(undefined)}>
          {t('save_builtin.clear_binding')}
        </Button>
      )}
    </div>
  );
}

interface Props {
  id?: string;
  value?: string[];
  onChange?: (tags: string[]) => void;
  cate?: CollectTemplateCate;
  catalog: ReturnType<typeof useCollectTemplates>;
  invalidBinding: boolean;
}

export default function BuiltinDashboardTags({ id = 'tags', value = [], onChange, cate, catalog, invalidBinding }: Props) {
  const { t } = useTranslation('dashboard');
  const { normalTags, templateNames } = splitCollectTemplateTags(value);
  const binding = templateNames[0];
  const invalid = invalidBinding && !catalog.loading;

  return (
    <>
      {cate && (
        <Form.Item
          label={t('save_builtin.collect_templates')}
          htmlFor={`${id}_collect_templates`}
          validateStatus={invalid ? 'error' : undefined}
          help={invalid && !catalog.failed ? t(catalog.canReadTemplates ? 'save_builtin.collect_template_invalid' : 'save_builtin.collect_templates_no_permission') : undefined}
        >
          <CollectTemplateSelect
            id={`${id}_collect_templates`}
            value={binding}
            cate={cate}
            catalog={catalog}
            onChange={(name) => onChange?.(mergeCollectTemplateTags(normalTags, name))}
          />
        </Form.Item>
      )}
      {catalog.failed && (
        <Space role='alert'>
          <span>{t('save_builtin.collect_templates_failed')}</span>
          <Button type='link' size='small' onClick={catalog.retry}>
            {t('common:btn.reload')}
          </Button>
        </Space>
      )}
      <Form.Item label={t('save_builtin.tags')} htmlFor={id}>
        <Select
          id={id}
          mode='tags'
          tokenSeparators={[' ']}
          open={false}
          allowClear
          value={cate ? normalTags : value}
          onChange={(tags: string[]) => onChange?.(cate ? mergeCollectTemplateTags(splitCollectTemplateTags(tags).normalTags, binding) : tags)}
        />
      </Form.Item>
    </>
  );
}
