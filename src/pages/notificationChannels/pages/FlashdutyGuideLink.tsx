import React from 'react';
import { useTranslation } from 'react-i18next';

import { isChineseLanguage } from '@/utils/n9eSiteDoc';

import { NS } from '../constants';

export default function FlashdutyGuideLink() {
  const { t, i18n } = useTranslation(NS);
  const locale = isChineseLanguage(i18n.language) ? '/zh' : '';
  return (
    <a href={`https://n9e.io${locale}/docs/notifications/flashduty?from=console`} target='_blank' rel='noreferrer'>
      {t('flashduty_request_config.setup_guide')}
    </a>
  );
}
