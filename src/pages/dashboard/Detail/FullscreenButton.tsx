import React from 'react';
import { FullscreenOutlined } from '@ant-design/icons';
import { Button, Popover } from 'antd';
import { useTranslation } from 'react-i18next';

const parameters = {
  enter: 'viewMode=fullscreen',
  header: '__show_header=true',
  variables: '__show_variables=true',
  readonly: '__readonly=true',
  disableExit: '__disable_fullscreen_exit=true',
  disableVariables: '__disable_variables=region,host',
  fixedValues: '__variable_value_fixed=true',
  range: '__from=...&__to=...',
  refresh: '__refresh=30',
  timezone: '__timezone=Asia/Shanghai',
  theme: 'themeMode=light|dark',
};

export default function FullscreenButton({ iframe, onClick }: { iframe: boolean; onClick: () => void }) {
  const { t } = useTranslation('dashboard');

  return (
    <Popover
      placement='bottomRight'
      arrowPointAtCenter
      // Ant Design 4 places the 22px arrow 16px from the right edge.
      align={{ offset: [27, 4] }}
      trigger={['hover', 'focus']}
      title={t('detail.fullscreen.parameters.title')}
      content={
        <div className='best-looking-scroll max-w-[calc(100vw-80px)] max-h-[65vh] overflow-auto whitespace-nowrap text-sm'>
          {iframe && <div className='mb-2 text-hint'>{t('detail.fullscreen.parameters.iframeExit')}</div>}
          <dl className='m-0 grid grid-cols-[max-content_max-content] gap-x-5 gap-y-1'>
            {Object.entries(parameters).map(([key, example]) => (
              <React.Fragment key={key}>
                <dt className='text-main'>{example}</dt>
                <dd className='m-0 text-hint'>{t(`detail.fullscreen.parameters.${key}`)}</dd>
              </React.Fragment>
            ))}
          </dl>
        </div>
      }
    >
      <Button aria-label={t('detail.fullscreen.parameters.enter')} onClick={onClick} icon={<FullscreenOutlined />} />
    </Popover>
  );
}
