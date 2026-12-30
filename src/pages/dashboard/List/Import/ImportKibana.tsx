import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Checkbox, Collapse, Form, Select, Space, Table, Tag, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { v4 as uuid } from 'uuid';

import { createDashboard, getDashboard, getDashboards } from '@/services/dashboardV2';
import { getFullFields, getIndices } from '@/pages/explorer/Elasticsearch/services';
import { convertKibanaExport, KibanaFileError, MAX_KIBANA_EXPORT_BYTES, parseKibanaExport } from '@/pages/dashboard/utils/kibanaImport';
import type { IndexBinding, KibanaExport, KibanaImportDraft } from '@/pages/dashboard/utils/kibanaImport';

interface Props {
  busiId: number;
  datasources: Array<{ id: number; name: string }>;
  onOk: () => void;
}

interface Draft extends KibanaImportDraft {
  ident: string;
}

type SaveResult = { status: 'saved' } | { status: 'error'; detail: string };

const issueActions = {
  dropped: { order: 0, color: 'error' },
  converted: { order: 1, color: 'success' },
  degraded: { order: 2, color: 'warning' },
};

interface IndexMetadata {
  datasourceId: number;
  indices: string[] | null;
  timeFields: Map<string, string[] | null>;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

async function saveDashboard(busiId: number, draft: Draft) {
  const payload = { name: draft.name, tags: draft.tags, configs: JSON.stringify(draft.configs), note: draft.note, ident: draft.ident };
  try {
    await createDashboard(busiId, payload);
  } catch (error) {
    // Recover a creation whose response was lost. Retries keep the same unique identifier.
    try {
      const boards = await getDashboards(busiId);
      const existing = Array.isArray(boards) ? boards.find((board) => board.ident === draft.ident) : undefined;
      if (existing?.id) {
        const board = await getDashboard(existing.id);
        if (board?.configs === payload.configs) return;
      }
    } catch {
      // Surface the original creation error.
    }
    throw error;
  }
}

export default function ImportKibana({ busiId, datasources, onOk }: Props) {
  const { t } = useTranslation('kibana_import');
  const [source, setSource] = useState<KibanaExport>();
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [datasourceId, setDatasourceId] = useState<number>();
  const [bindings, setBindings] = useState(new Map<string, IndexBinding>());
  const [indexMetadata, setIndexMetadata] = useState<IndexMetadata>();
  const [drafts, setDrafts] = useState<Draft[]>();
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState(new Map<string, SaveResult>());
  const [saving, setSaving] = useState(false);
  const active = useRef(true);
  const sequence = useRef(0);
  const saveLock = useRef(false);

  const configuredDatasource = datasources.find(({ id }) => id === datasourceId)?.id ?? (datasources.length === 1 ? datasources[0].id : undefined);
  const metadata = indexMetadata?.datasourceId === configuredDatasource ? indexMetadata : undefined;
  const indices = metadata?.indices;

  const indexMappings = useMemo(() => {
    const available = new Set(indices);
    return (source?.views ?? []).map((view) => {
      const requested = bindings.get(view.id)?.index ?? view.index;
      return { view, index: available.has(requested) ? requested : undefined };
    });
  }, [source, bindings, indices]);

  const mappings = indexMappings.map(({ view, index }) => {
    const timeFields = index ? metadata?.timeFields.get(index) : undefined;
    const requested = bindings.get(view.id)?.timeField || view.timeField;
    const timeField = [requested, '@timestamp'].find((field) => timeFields?.includes(field)) ?? timeFields?.[0];
    return { view, index, timeFields, timeField };
  });
  const indexOptions = indices?.map((index) => ({ value: index }));
  const indicesLoading = !!configuredDatasource && !!source?.views.length && !metadata;
  const previewDisabled = !configuredDatasource || indicesLoading || mappings.some(({ index, timeFields }) => !!index && timeFields === undefined);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      sequence.current += 1;
    };
  }, []);

  useEffect(() => {
    setBindings(new Map());
    setIndexMetadata(undefined);
    if (!configuredDatasource || !source?.views.length) return;
    let current = true;
    const finish = (indices: string[] | null) => {
      if (current) setIndexMetadata({ datasourceId: configuredDatasource, indices, timeFields: new Map() });
    };
    void getIndices(configuredDatasource).then(finish, () => finish(null));
    return () => {
      current = false;
    };
  }, [configuredDatasource, source]);

  useEffect(() => {
    if (!metadata?.indices) return;
    const pending = new Set<string>();
    for (const { index } of indexMappings) {
      if (index && !metadata.timeFields.has(index)) pending.add(index);
    }
    if (!pending.size) return;
    let current = true;
    void Promise.all(
      Array.from(pending, (index) =>
        getFullFields(metadata.datasourceId, index, { type: 'date' }).then(
          ({ fields }) => [index, fields.map(({ name }) => name)] as const,
          () => [index, null] as const,
        ),
      ),
    ).then((entries) => {
      if (current) setIndexMetadata({ ...metadata, timeFields: new Map([...metadata.timeFields, ...entries]) });
    });
    return () => {
      current = false;
    };
  }, [metadata, indexMappings]);

  const updateBinding = (id: string, index: string, timeField = '') => {
    setBindings((current) => new Map(current).set(id, { index, timeField }));
  };

  const openFile = async (file: File) => {
    const current = ++sequence.current;
    setFilename(file.name);
    setSource(undefined);
    setError('');
    setReading(true);
    try {
      if (file.size > MAX_KIBANA_EXPORT_BYTES) throw new KibanaFileError('fileTooLarge');
      const parsed = parseKibanaExport(await readFile(file));
      if (sequence.current !== current) return;
      setSource(parsed);
      setDatasourceId(undefined);
    } catch (failure) {
      if (sequence.current !== current) return;
      setError(failure instanceof KibanaFileError ? t(`fileErrors.${failure.code}`, { detail: failure.detail }) : t('readError'));
    } finally {
      if (sequence.current === current) setReading(false);
    }
  };

  const preview = () => {
    if (!source || previewDisabled) return;
    const resolvedBindings = new Map<string, IndexBinding>();
    for (const { view, index, timeField } of mappings) {
      if (index && timeField) resolvedBindings.set(view.id, { index, timeField });
    }
    const candidates = convertKibanaExport(source, configuredDatasource, resolvedBindings, {
      datasource: t('sharedDatasource'),
      index: (view) => t('sharedIndex', { view }),
    }).map((draft) => ({ ...draft, ident: `kibana-${uuid()}` }));
    setDrafts(candidates);
    setResults(new Map());
    setSelected(candidates.filter((draft) => draft.configs.panels.length).map((draft) => draft.id));
  };

  const save = async () => {
    const batch = drafts?.filter(({ id, configs }) => selected.includes(id) && configs.panels.length && results.get(id)?.status !== 'saved');
    if (!batch?.length || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    const nextResults = new Map(results);
    for (const draft of batch) {
      if (!active.current) break;
      try {
        await saveDashboard(busiId, draft);
        nextResults.set(draft.id, { status: 'saved' });
      } catch (failure) {
        const detail = failure instanceof Error ? failure.message : typeof failure === 'string' ? failure : '';
        nextResults.set(draft.id, { status: 'error', detail });
      }
    }
    saveLock.current = false;
    if (!active.current) return;
    setResults(nextResults);
    setSaving(false);
  };

  if (drafts) {
    const completed = results.size > 0;
    const saved = Array.from(results.values()).filter(({ status }) => status === 'saved').length;
    const failed = results.size - saved;
    const unavailable = drafts.filter(({ configs }) => !configs.panels.length).length;
    const availablePanels = drafts.reduce((count, { configs }) => count + configs.panels.length, 0);
    const totalPanels = drafts.reduce((count, { panelCount }) => count + panelCount, 0);
    const visibleDrafts = completed ? drafts.filter(({ id, configs }) => results.has(id) || !configs.panels.length) : drafts;
    const reportItems = visibleDrafts
      .flatMap(({ id, name, issues }) => (results.get(id)?.status === 'error' ? [] : issues.map((issue, index) => ({ ...issue, dashboard: name, key: `${id}:${index}` }))))
      .sort((a, b) => issueActions[a.action].order - issueActions[b.action].order);
    const warnings = reportItems.filter(({ action }) => action !== 'converted').length;
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Alert
          type={failed && !saved ? 'error' : failed || unavailable || warnings ? 'warning' : 'success'}
          showIcon
          message={t(completed ? 'resultTitle' : 'reportTitle')}
          description={
            <Space wrap>
              {completed ? (
                <span>{t('saved', { count: saved })}</span>
              ) : (
                <>
                  <span>{t('previewSummary', { count: drafts.length })}</span>
                  <span>{t('panels', { available: availablePanels, total: totalPanels })}</span>
                </>
              )}
              {!!failed && <span>{t('failed', { count: failed })}</span>}
              {!!unavailable && <span>{t('unavailable', { count: unavailable })}</span>}
              {!!warnings && <span>{t('warnings', { count: warnings })}</span>}
            </Space>
          }
        />
        <Space direction='vertical' style={{ width: '100%', maxHeight: '50vh', overflowY: 'auto' }}>
          {visibleDrafts.map((draft) => {
            const result = results.get(draft.id);
            const available = draft.configs.panels.length;
            return (
              <section key={draft.id} className='fc-border rounded p-3'>
                <Space wrap>
                  {completed ? (
                    <strong>{draft.name}</strong>
                  ) : (
                    <Checkbox
                      checked={selected.includes(draft.id)}
                      disabled={!available || saving}
                      onChange={(event) => setSelected((previous) => (event.target.checked ? [...previous, draft.id] : previous.filter((id) => id !== draft.id)))}
                    >
                      {draft.name}
                    </Checkbox>
                  )}
                  {!completed && !!available && <Tag color={available < draft.panelCount ? 'warning' : undefined}>{t('panels', { available, total: draft.panelCount })}</Tag>}
                  {!available && <Tag>{t('unavailableLabel')}</Tag>}
                  {result?.status === 'saved' && <Tag color='success'>{t('savedPanels', { count: available })}</Tag>}
                </Space>
                {!completed && draft.savedRange && <div className='mt-2'>{t('savedRange', { start: draft.savedRange.start, end: draft.savedRange.end })}</div>}
                {result?.status === 'error' && <Alert className='mt-2' type='error' showIcon message={t('saveError')} description={result.detail || undefined} />}
              </section>
            );
          })}
          {!!reportItems.length && (
            <Collapse ghost defaultActiveKey={['details']}>
              <Collapse.Panel header={t('issues', { count: reportItems.length })} key='details'>
                <Table
                  size='small'
                  className='samll_table'
                  tableLayout='fixed'
                  pagination={false}
                  dataSource={reportItems}
                  columns={[
                    { title: t('reportDashboard'), dataIndex: 'dashboard', width: 180, className: 'break-words' },
                    { title: t('reportPanel'), dataIndex: 'panel', width: 200, className: 'break-words', render: (panel: string) => panel || '—' },
                    {
                      title: t('reportAction'),
                      key: 'action',
                      width: 100,
                      render: (_, { action }) => <Tag color={issueActions[action].color}>{t(`actions.${action}`)}</Tag>,
                    },
                    {
                      title: t('reportReason'),
                      key: 'reason',
                      className: 'break-words',
                      render: (_, { reason, detail }) => (
                        <>
                          {t(`reasons.${reason}`)}
                          {detail && <> · {detail}</>}
                        </>
                      ),
                    },
                  ]}
                />
              </Collapse.Panel>
            </Collapse>
          )}
        </Space>
        {completed ? (
          <Space>
            {!!failed && (
              <Button type='primary' loading={saving} onClick={save}>
                {t('retry', { count: failed })}
              </Button>
            )}
            <Button type={failed ? 'default' : 'primary'} disabled={saving} onClick={onOk}>
              {t('done')}
            </Button>
          </Space>
        ) : (
          <Space>
            <Button type='primary' loading={saving} disabled={!selected.length} onClick={save}>
              {t('confirm', { count: selected.length })}
            </Button>
            <Button disabled={saving} onClick={() => setDrafts(undefined)}>
              {t('back')}
            </Button>
          </Space>
        )}
      </Space>
    );
  }

  return (
    <Space direction='vertical' size='middle' style={{ width: '100%' }}>
      <div>{t('instructions')}</div>
      <Space>
        <Upload
          accept='.ndjson,application/x-ndjson'
          showUploadList={false}
          beforeUpload={(file) => {
            void openFile(file);
            return false;
          }}
        >
          <Button icon={<UploadOutlined />} loading={reading}>
            {t('chooseFile')}
          </Button>
        </Upload>
        {filename && <span>{filename}</span>}
      </Space>
      {error && <Alert type='error' showIcon message={error} />}
      {source && (
        <>
          <Form layout='vertical' component={false}>
            <Form.Item htmlFor='kibana-import-datasource' label={t('datasource')} required style={{ marginBottom: 0 }}>
              <Select
                id='kibana-import-datasource'
                aria-required
                showSearch
                optionFilterProp='label'
                placeholder={t('selectDatasource')}
                value={configuredDatasource}
                onChange={setDatasourceId}
                options={datasources.map(({ id, name }) => ({ value: id, label: name }))}
                style={{ width: 224 }}
              />
            </Form.Item>
          </Form>
          {!datasources.length && <Alert type='warning' showIcon message={t('noDatasource')} />}
          {!!mappings.length && <div className='font-medium'>{t('indexMappings')}</div>}
          {metadata && !indices?.length && <Alert type='warning' showIcon message={t(indices === null ? 'indicesLoadError' : 'noIndices')} />}
          {mappings.map(({ view, index, timeField, timeFields }, row) => {
            const sourceLabel = !view.dataView
              ? t('sourceIndex', { index: view.index })
              : view.dataView.name
              ? t('sourceDataView', { name: view.dataView.name })
              : t('sourceDataViewId', { id: view.id });
            const indexId = `kibana-import-index-${row}`;
            const timeFieldId = `kibana-import-time-field-${row}`;
            const timeFieldsLoading = !!index && timeFields === undefined;
            return (
              <section key={view.id} aria-label={sourceLabel} className='fc-border rounded p-2'>
                <div className='mb-2 break-all'>
                  <strong>{sourceLabel}</strong>
                  {view.missing && (
                    <Tag color='warning' className='ml-2'>
                      {t('missingView')}
                    </Tag>
                  )}
                  {view.dataView && view.index && <div style={{ color: 'var(--fc-text-3)' }}>{t('sourceIndex', { index: view.index })}</div>}
                </div>
                <Space wrap>
                  <div>
                    <label htmlFor={indexId} className='mb-1 block'>
                      {t('index')}
                    </label>
                    <Select
                      id={indexId}
                      showSearch
                      allowClear
                      disabled={!indices?.length}
                      loading={indicesLoading}
                      placeholder={t('selectIndex')}
                      value={index}
                      onChange={(index) => updateBinding(view.id, index ?? '')}
                      options={indexOptions}
                      style={{ width: 224 }}
                    />
                  </div>
                  <div>
                    <label htmlFor={timeFieldId} className='mb-1 block'>
                      {t('timeField')}
                    </label>
                    <Select
                      id={timeFieldId}
                      showSearch
                      disabled={!timeFields?.length}
                      loading={timeFieldsLoading}
                      placeholder={t(timeFields === null ? 'timeFieldsLoadError' : timeFields?.length === 0 ? 'noTimeFields' : 'selectTimeField')}
                      value={timeField}
                      onChange={(timeField) => index && updateBinding(view.id, index, timeField)}
                      options={timeFields?.map((field) => ({ value: field }))}
                      style={{ width: 224 }}
                    />
                  </div>
                </Space>
              </section>
            );
          })}
          <Button type='primary' disabled={previewDisabled} onClick={preview}>
            {t('preview')}
          </Button>
        </>
      )}
    </Space>
  );
}
