import React from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';

import EditableTagsSelect, { type EditableTagsSelectProps } from '@/components/EditableTagsSelect';

import KVTags from './KVTags';
import './locale';

export { KVTags };

// 校验单个标签格式是否正确
function isTagValid(tag: string) {
  return /^[a-zA-Z_]\w*=[^=]+$/.test(tag);
}

// 校验所有标签格式
export function validatorOfKVTagSelect() {
  return {
    validator(_, value) {
      const isInvalid = value?.some((tag) => !isTagValid(tag));
      return isInvalid ? Promise.reject(new Error(i18next.t('KVTagSelect:append_tags_msg'))) : Promise.resolve();
    },
  };
}

export default function KVTagSelect(props: EditableTagsSelectProps) {
  const { t } = useTranslation('KVTagSelect');
  return (
    <EditableTagsSelect
      tokenSeparators={[' ']}
      open={false}
      placeholder={t('append_tags_placeholder')}
      getTagError={(tag) => (isTagValid(tag) ? undefined : t('append_tags_msg2'))}
      getEditSelectionStart={(tag) => tag.indexOf('=') + 1}
      {...props}
    />
  );
}
