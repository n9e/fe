/*
 * Copyright 2022 Nightingale Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */
import React from 'react';
import classnames from 'classnames';
import { useTranslation } from 'react-i18next';
import { Divider, Tooltip } from 'antd';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

import { SectionItem, SectionTag } from '../SectionCard';
import RuleSummary from './RuleSummary';

interface IProps {
  sections: SectionItem[];
  activeSection: string;
  onSectionClick: (key: string) => void;
  datasourceList: { id: number; name: string }[];
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar(props: IProps) {
  const { sections, activeSection, onSectionClick, datasourceList, collapsed, onToggle } = props;
  const { t } = useTranslation('alertRules');
  const toggleLabel = collapsed ? t('form_ng.expand_sidebar') : t('form_ng.collapse_sidebar');

  return (
    <aside
      className={classnames(
        'bg-fc-100 flex-none h-full py-4 border-l border-[var(--fc-border-color)] flex flex-col overflow-hidden',
        collapsed ? 'w-[41px] px-2' : 'w-[260px] pl-3 pr-4',
      )}
    >
      <div className={classnames('flex items-center flex-none mb-1', !collapsed && 'justify-between -mr-2')}>
        {!collapsed && <div className='font-bold text-soft/80'>{t('step_title')}</div>}
        <Tooltip title={toggleLabel} placement='left'>
          {/* Native button: an antd Button would be disabled together with the read-only form. */}
          <button
            type='button'
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            className='inline-flex items-center justify-center w-6 h-6 p-0 rounded border-0 bg-transparent text-soft cursor-pointer hover:bg-fc-200 hover:text-title'
            onClick={onToggle}
          >
            {collapsed ? <PanelRightOpen size={16} strokeWidth={1.5} /> : <PanelRightClose size={16} strokeWidth={1.5} />}
          </button>
        </Tooltip>
      </div>
      <div className='flex flex-col gap-1.5'>
        {sections.map((item, index) => {
          const active = activeSection === item.key;
          return (
            <Tooltip key={item.key} title={collapsed ? item.title : undefined} placement='left'>
              <button
                type='button'
                aria-label={collapsed ? item.title : undefined}
                aria-current={active ? 'step' : undefined}
                className={classnames(
                  'flex items-center w-full min-h-7 py-0 rounded-lg bg-transparent text-left cursor-pointer focus:outline-none border-0',
                  collapsed ? 'justify-center px-0' : 'px-2',
                  active ? 'text-violet-1100' : 'text-soft hover:bg-fc-200 hover:text-title',
                  active && !collapsed && 'bg-violet-300',
                )}
                onClick={() => {
                  onSectionClick(item.key);
                }}
              >
                <span
                  className={classnames(
                    'inline-flex items-center justify-center w-[22px] h-[22px] rounded-full text-xs flex-none',
                    active ? 'bg-violet-900 text-white' : 'fc-border text-main',
                    !collapsed && 'mr-2',
                  )}
                >
                  {index + 1}
                </span>
                {!collapsed && (
                  <>
                    <span className='truncate text-sm leading-5 flex-1 text-left'>{item.title}</span>
                    <SectionTag tag={item.tag} className='ml-auto' />
                  </>
                )}
              </button>
            </Tooltip>
          );
        })}
      </div>
      {!collapsed && (
        <>
          <Divider />
          <div className='font-bold text-soft/80 mb-2'>{t('form_ng.rule_summary')}</div>
          <div className='flex-1 min-h-0 overflow-x-hidden overflow-y-auto best-looking-scroll'>
            <RuleSummary datasourceList={datasourceList} />
          </div>
        </>
      )}
    </aside>
  );
}
