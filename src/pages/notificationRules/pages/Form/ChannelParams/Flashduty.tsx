import React, { useEffect, useMemo } from 'react';
import { Form, Select } from 'antd';
import { FormListFieldData } from 'antd/lib/form/FormList';
import { useTranslation } from 'react-i18next';
import { useRequest } from 'ahooks';
import _ from 'lodash';

import { ChannelItem } from '@/pages/notificationChannels/types';

import { getFlashdutyChannelList } from '../../../services';
import type { FlashDutyChannel } from '../../../services';
import { NS, OPTIONS_CACHE_STALE_TIME } from '../../../constants';

const SHARED_INTEGRATION_REQUIRED = 'only shared integration is supported, please use a shared integration_key';

interface Props {
  prefixNamePath?: (string | number)[];
  field: FormListFieldData;
  channelItem?: ChannelItem;
}

export default function Flashduty(props: Props) {
  return <FlashdutyInner key={props.channelItem?.id ?? 'no-channel'} {...props} />;
}

function FlashdutyInner(props: Props) {
  const { t } = useTranslation(NS);
  const { prefixNamePath, field, channelItem } = props;
  const form = Form.useFormInstance();
  const channelId = channelItem?.id;
  const { data, error } = useRequest<FlashDutyChannel[], []>(
    () => {
      if (channelId == null) return Promise.resolve([]);
      return getFlashdutyChannelList(channelId);
    },
    {
      ready: channelId != null,
      cacheKey: channelId != null ? `notify-rule-flashduty-channels-${channelId}` : undefined,
      staleTime: OPTIONS_CACHE_STALE_TIME,
      onError: () => {},
    },
  );
  const usesDedicatedIntegration = error?.message?.trim() === SHARED_INTEGRATION_REQUIRED;
  const loadFailed = !!error && !usesDedicatedIntegration;

  useEffect(() => {
    if (usesDedicatedIntegration) {
      const idsPath = [...(prefixNamePath ?? []), field.name, 'params', 'ids'];
      const selectedIds = form.getFieldValue(idsPath);
      if (Array.isArray(selectedIds) && selectedIds.length > 0) {
        form.setFields([{ name: idsPath, value: [] }]);
      }
    }
  }, [usesDedicatedIntegration, prefixNamePath, field.name, form]);

  const channelOptions = useMemo(
    () =>
      _.map(error ? [] : data ?? [], (item) => {
        return {
          label: item.channel_name,
          value: item.channel_id,
        };
      }),
    [data, error],
  );

  return (
    <div>
      <Form.Item
        {..._.omit(field, 'key')}
        label={t('notification_configuration.flashduty.ids')}
        name={[field.name, 'params', 'ids']}
        extra={usesDedicatedIntegration ? t('notification_configuration.flashduty.dedicated_integration_hint') : undefined}
        validateStatus={loadFailed ? 'error' : undefined}
        help={loadFailed ? error?.message || t('common:request_fail_msg') : undefined}
      >
        <Select options={channelOptions} showSearch optionFilterProp='label' mode='multiple' disabled={usesDedicatedIntegration || undefined} />
      </Form.Item>
    </div>
  );
}
