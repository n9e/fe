import React from 'react';
import { Tooltip, Button, Form, Space } from 'antd';
import { ShareAltOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { basePrefix } from '@/App';
import { copyToClipBoard } from '@/utils';
import { addAppBasePrefix } from '@/utils/appUrl';

import { NAME_SPACE } from '../../constants';
import { getLocationSearchByFormValues } from '../../utils/getFormValuesBySearchParams';

interface Props {
  tooltip?: string;
  hideIcon?: boolean;
  hideText?: boolean;
}

function useCopyLogLink() {
  const { pathname } = useLocation();
  const form = Form.useFormInstance();
  return () => {
    const values = form.getFieldsValue();
    const display = form.getFieldValue('logDisplay');
    const search = getLocationSearchByFormValues({
      ...values,
      // 空结果时也要覆盖表单中可能保留的旧选列。
      query: { ...values.query, logMode: display?.logMode, organizeFields: display?.organizeFields },
    });
    if (search) {
      const path = addAppBasePrefix(pathname, basePrefix);
      copyToClipBoard(`${window.location.origin}${path}?${search}&__execute__=true`);
    }
  };
}

export default function index(props: Props) {
  const { tooltip, hideIcon, hideText = true } = props;
  const { t } = useTranslation(NAME_SPACE);
  const copyLink = useCopyLogLink();

  return (
    <Tooltip title={tooltip || t('share_tip')} placement='left'>
      <Button icon={!hideIcon && <ShareAltOutlined />} onClick={copyLink}>
        {!hideText && t('share_btn')}
      </Button>
    </Tooltip>
  );
}

export function ShareLinkText(props: Props) {
  const { tooltip, hideIcon, hideText = true } = props;
  const { t } = useTranslation(NAME_SPACE);
  const copyLink = useCopyLogLink();

  return (
    <Tooltip title={tooltip || t('share_tip')} placement='left'>
      <Space onClick={copyLink}>
        {!hideIcon && <ShareAltOutlined />}
        {!hideText && t('share_btn')}
      </Space>
    </Tooltip>
  );
}
