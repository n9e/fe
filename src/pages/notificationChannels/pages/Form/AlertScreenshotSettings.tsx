import React, { useState } from 'react';
import { InfoCircleOutlined } from '@ant-design/icons';
import { Collapse } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import { useShowUsageDocs } from '@/components/UsageDocs';

import { NS } from '../../constants';

interface Props {
  documentPath: string;
  children: React.ReactNode;
}

export default function AlertScreenshotSettings({ documentPath, children }: Props) {
  const { t } = useTranslation(NS);
  const showUsageDocs = useShowUsageDocs();
  const [expanded, setExpanded] = useState(false);

  return (
    <Collapse
      ghost
      activeKey={expanded ? ['advanced'] : []}
      onChange={(keys) => setExpanded(keys.includes('advanced'))}
      className='n9e-collapse-advanced-settings [&_.ant-collapse-header]:!flex-wrap [&_.ant-collapse-header]:!items-center [&_.ant-collapse-extra]:!ml-4 [&_.ant-collapse-extra]:min-w-0 [&_.ant-collapse-extra]:max-md:!ml-6 [&_.ant-collapse-extra]:max-md:basis-full'
    >
      <Collapse.Panel
        key='advanced'
        collapsible='header'
        header={
          <button
            type='button'
            aria-expanded={expanded}
            className='font-bolder block cursor-pointer border-0 bg-transparent p-0 text-l1'
            onKeyPress={(event) => event.stopPropagation()}
          >
            {t('alert_screenshot_settings')}
          </button>
        }
        extra={
          showUsageDocs && (
            <span className='flex items-center gap-1.5 text-base text-main'>
              <InfoCircleOutlined aria-hidden='true' className='flex h-[22px] shrink-0 items-center text-hint' />
              <span>
                <Trans
                  ns={NS}
                  i18nKey='alert_screenshot_curve_guide'
                  components={{
                    doc: (
                      <a
                        className='whitespace-nowrap underline-offset-2'
                        style={{ color: 'var(--fc-text-link)', textDecoration: 'underline' }}
                        href={documentPath}
                        target='_blank'
                        rel='noreferrer'
                        onKeyPress={(event) => event.stopPropagation()}
                      />
                    ),
                  }}
                />
              </span>
            </span>
          )
        }
        forceRender
      >
        {children}
      </Collapse.Panel>
    </Collapse>
  );
}
