import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Checkbox, Input, Select, Space, Tag, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { v4 as uuid } from 'uuid';

import { createDashboard, getDashboard, getDashboards } from '@/services/dashboardV2';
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
  const [drafts, setDrafts] = useState<Draft[]>();
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState(new Map<string, SaveResult>());
  const [saving, setSaving] = useState(false);
  const active = useRef(true);
  const sequence = useRef(0);
  const saveLock = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      sequence.current += 1;
    };
  }, []);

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
      setBindings(new Map(parsed.views.map(({ id, index, timeField }) => [id, { index, timeField }])));
      setDatasourceId(datasources.length === 1 ? datasources[0].id : undefined);
    } catch (failure) {
      if (sequence.current !== current) return;
      setError(failure instanceof KibanaFileError ? t(`fileErrors.${failure.code}`, { detail: failure.detail }) : t('readError'));
    } finally {
      if (sequence.current === current) setReading(false);
    }
  };

  const preview = () => {
    if (!source) return;
    const configuredDatasource = datasources.find((item) => item.id === datasourceId)?.id;
    const candidates = convertKibanaExport(source, configuredDatasource, bindings, { datasource: t('sharedDatasource'), index: (view) => t('sharedIndex', { view }) }).map(
      (draft) => ({ ...draft, ident: `kibana-${uuid()}` }),
    );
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
    const visibleDrafts = completed ? drafts.filter(({ id, configs }) => results.has(id) || !configs.panels.length) : drafts;
    const warnings = completed
      ? visibleDrafts.flatMap(({ id, issues }) => (results.get(id)?.status === 'error' ? [] : issues.filter(({ action }) => action !== 'converted'))).length
      : 0;
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        {completed ? (
          <Alert
            type={failed && !saved ? 'error' : failed || unavailable || warnings ? 'warning' : 'success'}
            showIcon
            message={t('resultTitle')}
            description={
              <Space wrap>
                <span>{t('saved', { count: saved })}</span>
                {!!failed && <span>{t('failed', { count: failed })}</span>}
                {!!unavailable && <span>{t('unavailable', { count: unavailable })}</span>}
                {!!warnings && <span>{t('warnings', { count: warnings })}</span>}
              </Space>
            }
          />
        ) : (
          <div>{t('previewSummary', { count: drafts.length })}</div>
        )}
        <Space direction='vertical' style={{ width: '100%', maxHeight: '50vh', overflowY: 'auto' }}>
          {visibleDrafts.map((draft) => {
            const result = results.get(draft.id);
            const available = draft.configs.panels.length;
            const notices = completed ? draft.issues : draft.issues.filter(({ reason }) => !available || reason === 'missingBinding');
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
                  {!completed && !!available && <Tag>{t('panels', { available, total: draft.panelCount })}</Tag>}
                  {!available && <Tag>{t('unavailableLabel')}</Tag>}
                  {result?.status === 'saved' && <Tag color='success'>{t('savedPanels', { count: available })}</Tag>}
                </Space>
                {!completed && draft.savedRange && <div className='mt-2'>{t('savedRange', { start: draft.savedRange.start, end: draft.savedRange.end })}</div>}
                {result?.status === 'error' && <Alert className='mt-2' type='error' showIcon message={t('saveError')} description={result.detail || undefined} />}
                {result?.status !== 'error' && !!notices.length && (
                  <details className='mt-2' open={completed && visibleDrafts.length === 1}>
                    <summary>{t('issues', { count: notices.length })}</summary>
                    <ul className='mt-2 mb-0 pl-4 break-words'>
                      {notices.map(({ panel, reason, detail, action }, index) => (
                        <li key={index} className='mb-1'>
                          {completed && <Tag color={action === 'converted' ? 'success' : action === 'dropped' ? 'error' : 'warning'}>{t(`actions.${action}`)}</Tag>}
                          {panel && <strong>{panel} · </strong>}
                          {t(`reasons.${reason}`)}
                          {detail && <> · {detail}</>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            );
          })}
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
          {source.views.length > 0 && (
            <>
              <label htmlFor='kibana-import-datasource'>{t('datasource')}</label>
              <Select
                id='kibana-import-datasource'
                aria-label={t('datasource')}
                showSearch
                optionFilterProp='label'
                placeholder={t('selectDatasource')}
                value={datasourceId}
                onChange={setDatasourceId}
                options={datasources.map(({ id, name }) => ({ value: id, label: name }))}
              />
              {source.views.map((view) => (
                <div key={view.id} className='fc-border rounded p-2'>
                  <div className='mb-2 break-all'>
                    {view.name}
                    {view.missing && (
                      <Tag color='warning' className='ml-2'>
                        {t('missingView')}
                      </Tag>
                    )}
                  </div>
                  <Space wrap>
                    {(['index', 'timeField'] as const).map((field) => (
                      <Input
                        key={field}
                        aria-label={`${t(field)} · ${view.name}`}
                        placeholder={t(field)}
                        value={bindings.get(view.id)?.[field] ?? ''}
                        onChange={(event) => {
                          const value = event.target.value;
                          setBindings((current) => {
                            const next = new Map(current);
                            next.set(view.id, { index: '', timeField: '', ...current.get(view.id), [field]: value });
                            return next;
                          });
                        }}
                      />
                    ))}
                  </Space>
                </div>
              ))}
            </>
          )}
          <Button type='primary' onClick={preview}>
            {t('preview')}
          </Button>
        </>
      )}
    </Space>
  );
}
