import React, { useContext, useState } from 'react';
import { CloseOutlined } from '@ant-design/icons';
import { Lightbulb } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import DocumentDrawer from '@/components/DocumentDrawer';

import { DOC_URL } from '../constants';
import ScenarioList from './ScenarioList';
import UsageDocs from '@/components/UsageDocs';

const STORAGE_KEY = 'alert_subscribes_scenario_tips_dismissed';

/**
 * 新建订阅规则时的场景说明卡片：订阅规则概念门槛高但使用频率低，只讲「什么时候该用它」。
 * 不做召回入口是有意为之——页面上已有常驻的文档入口。
 */
export default function ScenarioTips() {
  const { t, i18n } = useTranslation('alertSubscribes');
  const { darkMode } = useContext(CommonStateContext);
  const [visible, setVisible] = useState(() => localStorage.getItem(STORAGE_KEY) !== 'true');

  if (!visible) return null;

  return (
    <div className='relative mb-2 px-4 py-3 rounded-lg fc-border bg-fc-100'>
      <CloseOutlined
        className='absolute right-3 top-3 text-[12px] text-soft hover:text-title cursor-pointer'
        onClick={() => {
          localStorage.setItem(STORAGE_KEY, 'true');
          setVisible(false);
        }}
      />
      <div className='flex items-center gap-2 mb-2 pr-6 font-bold text-title'>
        <Lightbulb size={14} className='text-soft shrink-0' />
        {t('scenario_tips.title')}
      </div>
      <ScenarioList className='text-soft' />
      <UsageDocs>
        <a
          className='n9e-alert-rule-muted-link inline-block mt-2 ml-[18px]'
          onClick={() => {
            DocumentDrawer({
              language: i18n.language,
              darkMode,
              title: t('common:page_help'),
              type: 'iframe',
              documentPath: DOC_URL,
            });
          }}
        >
          {t('scenario_tips.more')} →
        </a>
      </UsageDocs>
    </div>
  );
}
