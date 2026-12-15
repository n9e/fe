import React from 'react';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { Space, Tooltip } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import UsageDocs from '@/components/UsageDocs';

import { NS } from '../../constants';

export default function AlertScreenshotHeader({ documentPath }: { documentPath: string }) {
  const { t } = useTranslation(NS);

  return (
    <Space size={4}>
      {t('alert_screenshot_settings')}
      <UsageDocs>
        <Tooltip
          title={
            <Trans
              ns={NS}
              i18nKey='alert_screenshot_settings_tip'
              components={{
                doc: (
                  <a
                    className='whitespace-nowrap underline'
                    style={{ color: 'inherit' }}
                    href={documentPath}
                    target='_blank'
                    rel='noreferrer'
                    onClick={(event) => event.stopPropagation()}
                  />
                ),
              }}
            />
          }
          placement='top'
          overlayClassName='ant-tooltip-max-width-400'
          trigger={['hover', 'focus']}
        >
          <QuestionCircleOutlined className='n9e-ant-from-item-tooltip' tabIndex={0} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} />
        </Tooltip>
      </UsageDocs>
    </Space>
  );
}
