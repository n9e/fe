import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';

import type { IValueMapping } from '../../../types';
import { getBuiltinColorCssValue } from '../../../Components/ColorPicker/builtinColors';

interface Props {
  valueMappings?: IValueMapping[] | null;
  showColor?: boolean;
  editText: string;
  onEdit: () => void;
}

export function getValueMappingConditionText(mapping: IValueMapping, t: (key: string) => string) {
  const { match = {} } = mapping;

  if (mapping.type === 'range') {
    const from = match.from == null ? '−∞' : match.from;
    const to = match.to == null ? '∞' : match.to;
    return `[${from} - ${to}]`;
  }
  if (mapping.type === 'specialValue') {
    return match.specialValue === 'empty' ? t('panel.options.valueMappings.emptyString') : t('panel.options.valueMappings.nullValue');
  }
  if (mapping.type === 'textValue') {
    return match.textValue == null || match.textValue === '' ? '-' : String(match.textValue);
  }
  return match.special == null ? '-' : String(match.special);
}

export default function Preview({ valueMappings: mappings, showColor = false, editText, onEdit }: Props) {
  const { t } = useTranslation('dashboard');
  const valueMappings = mappings ?? [];
  return (
    <div>
      {valueMappings.map((mapping, index) => {
        const color = mapping.result?.color;

        return (
          <div
            key={index}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              minHeight: 24,
              marginBottom: 4,
            }}
          >
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{getValueMappingConditionText(mapping, t)}</span>
            <ArrowRightOutlined style={{ color: 'var(--fc-text-3)' }} />
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{mapping.result?.text || '-'}</span>
            {showColor && (
              <span
                aria-hidden='true'
                style={{
                  flex: '0 0 16px',
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  backgroundColor: getBuiltinColorCssValue(color),
                }}
              />
            )}
          </div>
        );
      })}
      <Button block onClick={onEdit} style={{ marginTop: valueMappings.length > 0 ? 8 : 0 }}>
        {editText}
      </Button>
    </div>
  );
}
