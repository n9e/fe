import React, { useState } from 'react';
import { Button, Form, InputNumber, Modal, Popconfirm, Segmented, Space, Tooltip } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

import type { IRawTimeRange } from '@/components/TimeRangePicker/types';
import QueryExtraActions from '@/pages/dashboard/Components/QueryExtraActions';
import LegendInput from '@/pages/dashboard/Components/LegendInput';
import { getTargetRefId, isExpressionTarget } from '@/pages/dashboard/Renderer/datasource/target';
import { DEFAULT_RAW_LOG_LIMIT, multiValueExample, type LogDatasource } from './logQuery';
import { resolveLogQueryMode, type Mode } from './mode';
import QueryInput from '@/pages/logExplorer/components/QueryInput';
import LokiBuilder from '@/plugins/loki/ExplorerNG/Builder';
import LogQLInput from '@/plugins/loki/ExplorerNG/Main/LogQLInput';
import { MAX_RAW_LOG_LIMIT } from '@/plugins/loki/ExplorerNG/constants';
import VictoriaLogsBuilder from '@/plugins/victorialogs/ExplorerNG/Builder';

import AddQueryButtons from '@/pages/dashboard/Editor/Components/AddQueryButtons';
import Collapse, { Panel } from '@/pages/dashboard/Editor/Components/Collapse';
import ExpressionPanel from '@/pages/dashboard/Editor/Components/ExpressionPanel';

interface Props {
  cate: LogDatasource;
  datasourceValue: number;
  range: IRawTimeRange;
}

type LokiConfig = Parameters<React.ComponentProps<typeof LokiBuilder>['onExecute']>[1];
type VictoriaLogsConfig = Parameters<React.ComponentProps<typeof VictoriaLogsBuilder>['onExecute']>[1];

interface LogQuery {
  editMode?: 'code' | 'builder';
  mode?: Mode;
  query?: string;
  limit?: number;
  builderConfig?: LokiConfig | VictoriaLogsConfig;
}

function ModeSwitch({ value, onChange }: { value: Mode; onChange: (mode: Mode) => void }) {
  const { t } = useTranslation('log_explorer');
  return (
    <Segmented
      size='small'
      value={value}
      options={[
        { label: t('mode.statistical_charts'), value: 'timeSeries' },
        { label: t('mode.raw_logs'), value: 'raw' },
      ]}
      onChange={(next) => onChange(next === 'raw' ? 'raw' : 'timeSeries')}
    />
  );
}

function RawLogLimit({ value, onChange }: { value: number; onChange: (limit: number) => void }) {
  // 清空是编辑中的临时状态，失焦仍为空才把默认条数写入查询。
  const [empty, setEmpty] = useState(false);
  return (
    <InputNumber<number>
      size='small'
      min={1}
      max={MAX_RAW_LOG_LIMIT}
      precision={0}
      value={empty ? null : value}
      onChange={(next) => {
        setEmpty(next === null);
        if (next !== null) onChange(next);
      }}
      onBlur={() => {
        if (!empty) return;
        setEmpty(false);
        onChange(DEFAULT_RAW_LOG_LIMIT);
      }}
    />
  );
}

function QueryFields({ cate, datasourceValue, range, mode, value = {}, onChange }: Props & { mode: Mode; value?: LogQuery; onChange?: (query: LogQuery) => void }) {
  const { t } = useTranslation('dashboard');
  const [draftMode, setDraftMode] = useState<Mode>();
  const { editMode = 'code', query = '', limit = DEFAULT_RAW_LOG_LIMIT, builderConfig } = value;
  const update = (changes: Partial<LogQuery>) => onChange?.({ ...value, mode, editMode, ...changes });
  const switchEditor = (next: string | number) => {
    if (next === 'code') return update({ editMode: 'code' });
    const reset = () => update({ editMode: 'builder', query: '', builderConfig: undefined });
    if (query) {
      Modal.confirm({ title: t('query.reset_log_builder'), onOk: reset });
    } else reset();
  };

  const closeBuilder = () => setDraftMode(undefined);
  const embedded = {
    datasourceValue,
    range,
    limit,
    render: (fields: React.ReactElement, submit: () => void) => (
      <Modal title='Builder' visible width={960} onCancel={closeBuilder} onOk={submit} destroyOnClose>
        <ModeSwitch value={draftMode ?? mode} onChange={setDraftMode} />
        {fields}
      </Modal>
    ),
  };
  const builderProps = { visible: true, mode: draftMode === 'raw' ? ('raw' as const) : ('metric' as const), onClose: closeBuilder };
  const hint = cate === 'loki' ? (mode === 'raw' ? '{job="api"}' : 'count_over_time({job="api"}[5m])') : mode === 'raw' ? '*' : '* | stats count() as count';
  return (
    <>
      <div className='flex flex-wrap items-center justify-between gap-2 mb-3'>
        <Segmented
          size='small'
          options={[
            { label: 'Builder', value: 'builder' },
            { label: 'Code', value: 'code' },
          ]}
          value={editMode}
          onChange={switchEditor}
        />
        <Space wrap>
          {mode === 'raw' && (editMode === 'code' || cate === 'victorialogs') && (
            <label className='flex items-center gap-2'>
              {t(`${cate}:builder.limit`)}
              <RawLogLimit value={limit} onChange={(limit) => update({ limit })} />
            </label>
          )}
          {editMode === 'code' && <ModeSwitch value={mode} onChange={(next) => update({ mode: next })} />}
        </Space>
      </div>
      {editMode === 'builder' ? (
        <>
          {query && <pre className='best-looking-scroll bg-fc-200 rounded-lg p-3 max-h-[160px] overflow-auto whitespace-pre-wrap break-all'>{query}</pre>}
          <Button size='small' onClick={() => setDraftMode(mode)}>
            {t('query.open_log_builder')}
          </Button>
          {draftMode &&
            (cate === 'loki' ? (
              <LokiBuilder
                {...builderProps}
                embedded={{ ...embedded, builder: builderConfig as LokiConfig }}
                onExecute={(text, config) => update({ query: text, builderConfig: config, mode: draftMode, limit: config.raw?.limit })}
              />
            ) : (
              <VictoriaLogsBuilder
                {...builderProps}
                embedded={{ ...embedded, builder: builderConfig as VictoriaLogsConfig }}
                onExecute={(text, config) => update({ query: text, builderConfig: config, mode: draftMode })}
              />
            ))}
        </>
      ) : (
        <>
          {cate === 'loki' ? (
            <LogQLInput value={query} datasourceValue={datasourceValue} range={range} placeholder={hint} onChange={(text) => update({ query: text })} />
          ) : (
            <QueryInput value={query} placeholder={hint} onEnterPress={(text) => update({ query: text })} onChange={(text) => update({ query: text })} />
          )}
          <div className='text-hint text-xs mt-1 break-all'>
            {t('var.multi')} <code>{multiValueExample[cate]}</code>
          </div>
        </>
      )}
    </>
  );
}

export default function LogQueryEditor(props: Props) {
  const { t } = useTranslation('dashboard');
  const targets = Form.useWatch('targets');
  const type = Form.useWatch('type');
  const defaultMode = type === 'table' || type === 'tableNG' ? 'raw' : 'timeSeries';
  return (
    <Form.List name='targets'>
      {(fields, { add, remove }, { errors }) => (
        <>
          <Collapse>
            {fields.map((field) => {
              const target = targets?.[field.name];
              if (isExpressionTarget(target)) return <ExpressionPanel key={field.key} fields={fields} field={field} remove={remove} />;
              const mode = resolveLogQueryMode(target, defaultMode);
              return (
                <Panel
                  key={field.key}
                  header={target?.refId || getTargetRefId(field.name)}
                  extra={
                    <Space>
                      <QueryExtraActions field={field} add={add} />
                      {fields.length > 1 && (
                        <Popconfirm title={t('common:confirm.delete')} onConfirm={() => remove(field.name)}>
                          <Tooltip title={t('common:btn.delete')}>
                            <DeleteOutlined />
                          </Tooltip>
                        </Popconfirm>
                      )}
                    </Space>
                  }
                >
                  <Form.Item name={[field.name, 'refId']} hidden>
                    <input type='hidden' />
                  </Form.Item>
                  <Form.Item
                    name={[field.name, 'query']}
                    rules={[{ validator: (_, value?: LogQuery) => (value?.query?.trim() ? Promise.resolve() : Promise.reject(new Error(t('log_explorer:query_is_required')))) }]}
                  >
                    <QueryFields {...props} mode={mode} />
                  </Form.Item>
                  <Form.Item name={[field.name, 'legend']} label='Legend' hidden={mode === 'raw'}>
                    <LegendInput />
                  </Form.Item>
                </Panel>
              );
            })}
          </Collapse>
          <Form.ErrorList errors={errors} />
          <AddQueryButtons add={add} addQuery={(refId) => add({ refId, query: { mode: defaultMode, editMode: 'code' } })} />
        </>
      )}
    </Form.List>
  );
}
