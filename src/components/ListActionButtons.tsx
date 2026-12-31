import React from 'react';
import { Button, Dropdown, Tooltip } from 'antd';
import { Ellipsis, Import } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const buttonClass = 'inline-flex items-center justify-center';

export function ListAddButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button type='primary' onClick={onClick}>
      {t('common:btn.add')}
    </Button>
  );
}

export function ListImportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const label = t('common:btn.import');
  return (
    <Tooltip title={label}>
      <Button aria-label={label} icon={<Import size={14} />} className={buttonClass} disabled={disabled} onClick={onClick} />
    </Tooltip>
  );
}

export function ListMoreButton({ children, disabled }: { children: React.ReactElement; disabled?: boolean }) {
  const { t } = useTranslation();
  const label = t('common:btn.more');
  return (
    <Dropdown overlay={children} trigger={['click']} disabled={disabled}>
      <Tooltip title={label}>
        <Button aria-label={label} icon={<Ellipsis size={14} />} className={buttonClass} disabled={disabled} onClick={(e) => e.stopPropagation()} />
      </Tooltip>
    </Dropdown>
  );
}
