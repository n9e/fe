import React from 'react';
import { Button, Tooltip } from 'antd';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  title: React.ReactNode;
  collapsed: boolean;
  selection: string;
  headerExtra?: React.ReactNode;
  sidebarWidth?: number;
  onToggle?: () => void;
  actions?: React.ReactNode;
}

export default function BusinessGroupSidebarHeader({ title, collapsed, selection, onToggle, actions, headerExtra, sidebarWidth }: Props) {
  const { t } = useTranslation('BusinessGroup');
  const action = t(collapsed ? 'sidebar.expand' : 'sidebar.collapse');
  const selected = collapsed && (
    <Tooltip title={t('sidebar.selected', { selection })}>
      <span className='n9e-business-group-header__selection'>{selection}</span>
    </Tooltip>
  );
  const toggle = onToggle && (
    <Tooltip title={action}>
      <Button
        type={headerExtra ? 'default' : 'text'}
        size={headerExtra ? 'middle' : 'small'}
        aria-label={action}
        aria-expanded={!collapsed}
        onClick={onToggle}
        icon={collapsed ? <PanelLeftOpen size={16} strokeWidth={1.5} /> : <PanelLeftClose size={16} strokeWidth={1.5} />}
      />
    </Tooltip>
  );
  if (headerExtra) {
    return (
      <header className='n9e-business-group-toolbar'>
        <div className={`flex min-w-0 shrink-0 items-center gap-2 ${collapsed ? 'flex-row-reverse' : ''}`} style={{ width: collapsed ? sidebarWidth : '100%' }}>
          {headerExtra}
          {toggle}
        </div>
        {collapsed && (
          <>
            <strong>{title}</strong>
            {selected}
          </>
        )}
      </header>
    );
  }
  return (
    <header className='n9e-business-group-header'>
      <strong>{title}</strong>
      {selected}
      <div className='n9e-business-group-header__actions'>
        {!collapsed && actions}
        {toggle}
      </div>
    </header>
  );
}
