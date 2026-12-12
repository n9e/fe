import React, { useContext } from 'react';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';

import { CommonStateContext } from '@/App';
import EmptyGuide from '@/components/EmptyGuide';
import { HelpLink } from '@/components/pageLayout';

export const RECORDING_RULES_DOC_URL = 'https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/data-query/metrics/recording-rules/';

export default function RecordingRulesEmptyGuide({ gids }: { gids?: string }) {
  const { t } = useTranslation('recordingRulesEmptyGuide');
  const history = useHistory();
  const { businessGroup } = useContext(CommonStateContext);
  const canAdd = businessGroup.isLeaf && gids !== '-2' && gids === String(businessGroup.id);

  return (
    <EmptyGuide
      title={t('title')}
      description={t('description')}
      actions={
        <>
          {canAdd && (
            <Button type='primary' onClick={() => history.push(`/recording-rules/add/${businessGroup.id}`)}>
              {t('common:btn.add')}
            </Button>
          )}
          <HelpLink src={RECORDING_RULES_DOC_URL} />
        </>
      }
    />
  );
}
