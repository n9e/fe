import React from 'react';
import { Button, Tooltip } from 'antd';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useHistory } from 'react-router-dom';

export default function RuleAddButton({ path, state }: { path: string; state?: unknown }) {
  const { t } = useTranslation();
  const history = useHistory();
  const label = t('common:btn.add');
  return (
    <Tooltip title={label}>
      <Button type='primary' aria-label={label} icon={<Plus size={16} />} className='inline-flex items-center justify-center' onClick={() => history.push(path, state)} />
    </Tooltip>
  );
}
