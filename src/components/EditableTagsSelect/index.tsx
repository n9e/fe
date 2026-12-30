import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Select, Tag, Tooltip, message } from 'antd';
import type { RefSelectProps, SelectProps } from 'antd/lib/select';
import { useControllableValue } from 'ahooks';
import classNames from 'classnames';
import { useTranslation } from 'react-i18next';

import './style.less';

export interface EditableTagsSelectProps extends Omit<SelectProps<string[]>, 'labelInValue' | 'tagRender' | 'onChange'> {
  onChange?: (tags: string[]) => void;
  editable?: boolean;
  getTagError?: (tag: string) => string | undefined;
  getEditSelectionStart?: (tag: string) => number;
}

interface EditorProps {
  value: string;
  selectionStart: number;
  validate: (draft: string) => string | undefined;
  onFinish: (value: string, restoreFocus: boolean) => void;
}

function TagEditor({ value, selectionStart, validate, onFinish }: EditorProps) {
  const { t } = useTranslation('EditableTagsSelect');
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  const [error, setError] = useState<string>();

  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.setSelectionRange(selectionStart, value.length);
  }, [value, selectionStart]);

  function finish(draft: string, restoreFocus: boolean) {
    // 回车或 Esc 后焦点回到 Select，会同步触发一次 blur。
    if (finished.current) return;
    const reason = draft === value ? undefined : validate(draft);
    if (reason && restoreFocus) {
      setError(reason);
      return;
    }
    finished.current = true;
    if (reason) message.warning(reason);
    onFinish(reason ? value : draft, restoreFocus);
  }

  return (
    <Tooltip title={error} visible={!!error}>
      <input
        className='editable-tags-select-input'
        ref={input}
        defaultValue={value}
        aria-label={`${t('common:btn.edit')} ${value}`}
        aria-invalid={!!error}
        autoComplete='off'
        spellCheck={false}
        onChange={() => setError(undefined)}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          // 隔离 Select 的退格删除、分词、下拉选择和外层表单的提交事件。
          event.stopPropagation();
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault();
            finish(event.key === 'Escape' ? value : event.currentTarget.value, true);
          }
        }}
        onKeyUp={(event) => event.stopPropagation()}
        onBlur={(event) => finish(event.currentTarget.value, false)}
      />
    </Tooltip>
  );
}

const EditableTagsSelect = forwardRef<RefSelectProps, EditableTagsSelectProps>((props, ref) => {
  const { editable = true, mode = 'tags', getTagError, getEditSelectionStart, open, className, onInputKeyDown, onDeselect, onClear, options, fieldNames, ...rest } = props;
  const { t } = useTranslation('EditableTagsSelect');
  const [value, setValue] = useControllableValue<string[]>(props);
  const [editing, setEditing] = useState<string>();
  const select = useRef<RefSelectProps>(null);
  const pendingRemoval = useRef<string[]>();
  useImperativeHandle(ref, () => select.current!, []);
  const canEdit = editable && mode === 'tags' && !props.disabled;
  const { tagIndexes, duplicates, selectValue } = useMemo(() => {
    const tags = value ?? [];
    const tagIndexes = new Map<string, number>();
    const duplicates = new Set<string>();
    tags.forEach((tag, index) => {
      if (tagIndexes.has(tag)) duplicates.add(tag);
      tagIndexes.set(tag, index);
    });
    // 同值标签需要独立的渲染 key，实际值和回填顺序保持不变。
    const selectValue = duplicates.size ? tags.map((tag, index) => ({ key: `${index}:${tag}`, value: tag })) : tags;
    return { tagIndexes, duplicates, selectValue };
  }, [value]);
  const hasDuplicates = mode === 'tags' && duplicates.size > 0;
  const selectOptions = useMemo(() => {
    if (!hasDuplicates || open === false || rest.children) return options;
    // 未提供候选项时，rc-select 会为每个回填值补一项。同值标签只需一个候选项。
    const { value: valueKey = 'value', label: labelKey = 'label', options: groupKey = 'options' } = fieldNames ?? {};
    const missing = new Set(duplicates);
    for (const option of options ?? []) {
      for (const item of option[groupKey] ?? [option]) missing.delete(item[valueKey]);
    }
    return [...(options ?? []), ...Array.from(missing, (tag) => ({ label: tag, [valueKey]: tag, [labelKey]: tag }))];
  }, [hasDuplicates, duplicates, open, rest.children, options, fieldNames]);

  useEffect(() => {
    if (editing !== undefined && (!canEdit || !tagIndexes.has(editing) || duplicates.has(editing))) setEditing(undefined);
  }, [canEdit, editing, tagIndexes, duplicates]);

  function handleChange(next: string[]) {
    if (!hasDuplicates) {
      setValue(next);
      return;
    }
    // rc-select 在回车、失焦和分词时会去重整个数组，只追加真正新增的标签。
    const added = next.filter((tag) => !tagIndexes.has(tag));
    if (added.length) {
      setValue([...value, ...added]);
    } else {
      // 再次输入已有值也会触发 onChange，只有显式删除才会紧接着触发 onDeselect。
      pendingRemoval.current = next;
    }
  }

  function moveFocus(target: HTMLElement, offset: -1 | 1) {
    const buttons = Array.from(target.closest('.editable-tags-select')?.querySelectorAll<HTMLElement>('.editable-tags-select-label') ?? []);
    // 尾部的搜索框不在按钮列表中，从这里向左移动时选中最后一个标签。
    const index = buttons.indexOf(target);
    const next = (index === -1 ? buttons.length : index) + offset;
    if (next === buttons.length) select.current?.focus();
    else buttons[next]?.focus();
  }

  return (
    <Select<typeof selectValue>
      {...rest}
      ref={select}
      className={classNames('editable-tags-select', className)}
      mode={mode}
      value={selectValue}
      options={selectOptions}
      fieldNames={fieldNames}
      onChange={handleChange}
      onClear={() => {
        onClear?.();
        if (hasDuplicates) setValue([]);
      }}
      onDeselect={(tag: string, option) => {
        if (hasDuplicates && pendingRemoval.current) {
          const next = pendingRemoval.current;
          pendingRemoval.current = undefined;
          // 点击 × 和退格会给出准确位置，下拉取消选择则会移除全部同值项，此时只删最后一个。
          const lastIndex = tagIndexes.get(tag);
          setValue(next.length === value.length - 1 ? next : value.filter((_, index) => index !== lastIndex));
        }
        onDeselect?.(tag, option);
      }}
      open={editing !== undefined ? false : open}
      onInputKeyDown={(event) => {
        onInputKeyDown?.(event);
        if (!event.defaultPrevented && !event.nativeEvent.isComposing && event.key === 'ArrowLeft' && !event.currentTarget.value && canEdit) {
          moveFocus(event.currentTarget, -1);
        }
      }}
      tagRender={({ value: tag, label, closable, onClose }) => {
        const index = tagIndexes.get(tag);
        const duplicate = duplicates.has(tag);
        const editableTag = canEdit && closable && typeof tag === 'string' && index !== undefined;
        const enabled = editableTag && !duplicate;
        const error = getTagError?.(tag);
        if (enabled && editing === tag) {
          return (
            <TagEditor
              value={tag}
              selectionStart={getEditSelectionStart?.(tag) ?? 0}
              validate={(draft) => {
                if (!draft.trim()) return t('empty');
                if (draft.trim() !== draft) return t('spaces');
                if (tagIndexes.has(draft)) return t('duplicate');
                return getTagError?.(draft);
              }}
              onFinish={(draft, restoreFocus) => {
                setEditing(undefined);
                if (draft !== tag) {
                  const next = [...value];
                  next[index] = draft;
                  setValue(next);
                }
                if (restoreFocus) select.current?.focus();
              }}
            />
          );
        }
        return (
          <Tag
            className='editable-tags-select-tag'
            color={error ? 'error' : undefined}
            closable={closable}
            onClose={(event) => {
              // 由受控值决定显隐，避免删除后复用的同值 Tag 被隐藏。
              event.preventDefault();
              onClose(event);
            }}
            onMouseDown={editableTag ? (event) => event.stopPropagation() : undefined}
          >
            <Tooltip title={editableTag && duplicate ? t('duplicate_hint') : error || (enabled && t('edit'))}>
              {enabled ? (
                <button
                  type='button'
                  className='editable-tags-select-label'
                  onDoubleClick={() => setEditing(tag)}
                  onClick={(event) => {
                    event.stopPropagation();
                    // 键盘触发的 click 和触屏轻点都直接进入编辑。
                    const native = event.nativeEvent;
                    if (event.detail === 0 || ('pointerType' in native && native.pointerType === 'touch') || window.matchMedia('(pointer: coarse)').matches) setEditing(tag);
                  }}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                      event.preventDefault();
                      moveFocus(event.currentTarget, event.key === 'ArrowLeft' ? -1 : 1);
                    }
                  }}
                >
                  {label}
                </button>
              ) : (
                <span>{label}</span>
              )}
            </Tooltip>
          </Tag>
        );
      }}
    />
  );
});

export default EditableTagsSelect;
