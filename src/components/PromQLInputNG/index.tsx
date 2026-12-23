import React, { useContext, useState, useEffect, useLayoutEffect } from 'react';
import { Tooltip } from 'antd';
import { Globe } from 'lucide-react';
import { PromQLMonacoEditor } from '@fc-components/monaco-editor';
import _ from 'lodash';
import { useGetState } from 'ahooks';
import { useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import { N9E_PATHNAME } from '@/utils/constant';
import BuiltinMetrics from '@/components/PromQLInput/BuiltinMetrics';
import MetricsExplorer from '@/components/PromGraphCpt/components/MetricsExplorer';
import { useSharedRequestCache } from '@/components/SharedRequestCache';

import { interpolateString, instantInterpolateString, includesVariables, getRealStep } from './utils';
import { isValidPromQLDatasourceValue, requestPromQL } from './request';

import './style.less';

// editor 类型与 @fc-components/monaco-editor 同源，避免与其内部 monaco-editor 副本（版本不同）产生类型冲突
type PromQLEditorProps = React.ComponentProps<typeof PromQLMonacoEditor>;
type MonacoEditor = Parameters<NonNullable<PromQLEditorProps['editorDidMount']>>[0];

export { interpolateString, instantInterpolateString, includesVariables, getRealStep };

interface MonacoEditorPromQLProps {
  readOnly?: boolean;
  datasourceValue?: number;
  showBuiltinMetrics?: boolean;
  variablesNames?: string[];
  size?: 'small' | 'middle' | 'large';
  value?: string;
  placeholder?: string;
  maxHeight?: number | string;
  enableAutocomplete?: boolean;
  durationVariablesCompletion?: boolean;
  showGlobalMetrics?: boolean;
  /** Rendered inside the box at its left end, before the text (e.g. the AI trigger). */
  prefix?: React.ReactNode;
  onChangeTrigger?: string[]; // 触发 onChange 的事件
  interpolateString?: (query: string) => string;
  onChange?: (value?: string) => void;
  onDraftChange?: (value?: string) => void;
  onEnter?: (value?: string) => void;
  onBlur?: (value?: string) => void;
  onEditorDidMount?: (editor: MonacoEditor) => void;
  /** Changing this token resets Monaco's model for one external query fill. */
  modelResetToken?: number;
  onMetricUnitChange?: (unit: string) => void; // 用于内置指标启用时选择指标获取对应的 unit
}

const URL_PREFIX = `/api/${N9E_PATHNAME}/proxy`;

function MetricsButton({ explorerVisible, onOpen }: { explorerVisible: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState(false);
  const label = t('promQLInput:browseMetrics');

  return (
    <Tooltip title={label} trigger={[]} visible={hovered && !explorerVisible} transitionName='' destroyTooltipOnHide>
      <button
        type='button'
        aria-label={label}
        className='prom-graph-metrics-target inline-flex cursor-pointer items-center border-0 bg-transparent p-0'
        // 弹窗关闭时鼠标可能仍在原位，只有实际移动才重新显示提示。
        onMouseMove={() => {
          if (!explorerVisible && !hovered) setHovered(true);
        }}
        onMouseLeave={() => setHovered(false)}
        onClick={() => {
          setHovered(false);
          onOpen();
        }}
      >
        <Globe size={16} />
      </button>
    </Tooltip>
  );
}

export default function index(props: MonacoEditorPromQLProps) {
  const { t } = useTranslation();
  const { darkMode: appDarkMode } = useContext(CommonStateContext);
  // hoc打开的组件获取不到 App 中 useContext, 这里用localStorage兜底；无痕第一次登录时 兜不住，再拿body上的classname来兜底一下
  const darkMode = appDarkMode ?? (localStorage.getItem('darkMode') === 'true' || document.body.classList.contains('theme-dark'));
  const {
    readOnly,
    datasourceValue,
    showBuiltinMetrics,
    variablesNames,
    size,
    placeholder,
    maxHeight,
    enableAutocomplete,
    durationVariablesCompletion,
    showGlobalMetrics,
    prefix,
    onChangeTrigger,
    interpolateString,
    onChange,
    onDraftChange,
    onEnter,
    onBlur,
    onEditorDidMount,
    modelResetToken,
    onMetricUnitChange,
  } = props;
  const [metricsExplorerVisible, setMetricsExplorerVisible] = useState(false);
  const requestCache = useSharedRequestCache();
  const validDatasourceValue = isValidPromQLDatasourceValue(datasourceValue) ? datasourceValue : undefined;
  const enableRequests = validDatasourceValue !== undefined;
  const editorRef = React.useRef<MonacoEditor | null>(null);
  const syncingExternalValueRef = React.useRef(false);
  const lastModelResetTokenRef = React.useRef(modelResetToken);
  const [value, setValue, getValue] = useGetState<string | undefined>(props.value);

  useLayoutEffect(() => {
    if (modelResetToken === undefined || modelResetToken === lastModelResetTokenRef.current) return;
    lastModelResetTokenRef.current = modelResetToken;
    const editor = editorRef.current;
    const nextValue = props.value ?? '';
    // react-monaco-editor applies controlled changes with pushEditOperations.
    // A programmatic query fill can leave Monaco's tracked selection invalid
    // there; setValue resets the model before that passive effect runs.
    if (editor && editor.getValue() !== nextValue) {
      syncingExternalValueRef.current = true;
      try {
        editor.setValue(nextValue);
      } finally {
        syncingExternalValueRef.current = false;
      }
    }
  }, [props.value, modelResetToken]);

  useEffect(() => {
    if (props.value !== value) {
      setValue(props.value);
    }
  }, [props.value]);

  return (
    <>
      {/**
       * 把 Input.Group 改成 div { flex }
       * 解决 monaco-editor 在 Input.Group 下无法正常自动布局
       * https://github.com/microsoft/monaco-editor/issues/3393
       */}
      <div className={`promql-input-ng-container flex${showBuiltinMetrics ? ' has-builtin-metrics' : ''}`}>
        {showBuiltinMetrics && (
          <BuiltinMetrics
            addonClassName='flex-shrink-0 w-max flex'
            mode='dropdown'
            onSelect={(newValue, metric) => {
              onChange?.(newValue);
              onMetricUnitChange?.(metric.unit);
            }}
          />
        )}
        <span
          className='ant-input-affix-wrapper'
          style={
            maxHeight !== undefined
              ? {
                  maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight,
                  overflowY: 'auto',
                }
              : undefined
          }
        >
          {prefix ? <span className='ant-input-prefix'>{prefix}</span> : null}
          <PromQLMonacoEditor
            readOnly={readOnly}
            size={size}
            theme={darkMode ? 'dark' : 'light'}
            value={value ?? ''}
            placeholder={placeholder || t('promQLInput:placeholder')}
            variablesNames={variablesNames}
            apiPrefix={enableRequests ? `${URL_PREFIX}/${validDatasourceValue}/api/v1` : undefined}
            enableRequests={enableRequests}
            request={(resource, options) =>
              requestPromQL(resource, options, {
                accessToken: localStorage.getItem('access_token') || '',
                cache: requestCache,
              })
            }
            enableAutocomplete={enableAutocomplete}
            durationVariablesCompletion={durationVariablesCompletion}
            interpolateString={interpolateString}
            onChange={(newValue) => {
              if (syncingExternalValueRef.current) return;
              setValue(newValue);
              if (newValue !== props.value) onDraftChange?.(newValue);
              // 如果 onChangeTrigger 没有设置或为空，则直接触发 onChange
              if (!onChangeTrigger || onChangeTrigger?.length === 0) {
                onChange?.(newValue);
              }
            }}
            onEnter={() => {
              const currentValue = getValue();
              // 如果 onChangeTrigger 包含 'onEnter'，则触发 onChange
              if (_.includes(onChangeTrigger, 'onEnter')) {
                onChange?.(currentValue);
              }
              onEnter?.(currentValue);
            }}
            onBlur={() => {
              const currentValue = getValue();
              if (_.includes(onChangeTrigger, 'onBlur')) {
                onChange?.(currentValue);
              }
              onBlur?.(currentValue);
            }}
            editorDidMount={(editor) => {
              editorRef.current = editor;
              editor.onKeyDown((e) => {
                if (e.code === 'Escape') {
                  const suggestWidgetVisible = (editor as any)?._contextKeyService?.getContextKeyValue?.('suggestWidgetVisible');

                  if (suggestWidgetVisible) {
                    editor.trigger('keyboard', 'hideSuggestWidget', {});
                  }
                  e.stopPropagation();
                }
              });
              onEditorDidMount?.(editor);
            }}
          />
          {showGlobalMetrics && validDatasourceValue !== undefined && (
            <span className='ant-input-suffix'>
              <MetricsButton explorerVisible={metricsExplorerVisible} onOpen={() => setMetricsExplorerVisible(true)} />
            </span>
          )}
        </span>
      </div>
      {validDatasourceValue !== undefined && (
        <MetricsExplorer
          url={URL_PREFIX}
          datasourceValue={validDatasourceValue}
          show={metricsExplorerVisible}
          updateShow={setMetricsExplorerVisible}
          insertAtCursor={(val) => {
            if (editorRef.current) {
              const editor = editorRef.current;
              // Monaco 对 keyboard 来源逐字符处理，指标名应作为一次编辑插入。
              editor.trigger('metricsExplorer', 'type', { text: val });
              editor.focus();
            }
          }}
        />
      )}
    </>
  );
}
