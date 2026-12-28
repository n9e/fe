import moment from 'moment';
import React, { useState, useContext, useEffect, useRef } from 'react';
import { Form, Row, Col, Button, Segmented } from 'antd';
import { Trans, useTranslation } from 'react-i18next';

import { CommonStateContext } from '@/App';
import { SIZE } from '@/utils/constant';
import TimeRangePicker from '@/components/TimeRangePicker';
import LogRefresh from '@/pages/logExplorer/components/LogRefresh';
import DocumentDrawer from '@/components/DocumentDrawer';
import { useShowUsageDocs } from '@/components/UsageDocs';
import { NAME_SPACE as logExplorerNS } from '@/pages/logExplorer/constants';

import { DORIS_SQL_MODE_DOC_URL, NAME_SPACE } from '../../constants';
import QueryWorkspace from '@/pages/logExplorer/components/QueryWorkspace';
import QueryBuilder from '../components/QueryBuilder';
import type { DorisQueryWorkspace } from '../useQueryWorkspace';
import { Field } from '../types';
import MainMoreOperations from '../components/MainMoreOperations';
import SQLFormatButton from '../components/SQLFormatButton';
import { HandleValueFilterParams } from '../types';
import getErrorMessage from '@/pages/logExplorer/components/QueryWorkspace/getErrorMessage';
import QueryMain from './Query';
import SQLMain from './SQL';
import SQLQueryInput from './SQL/QueryInput';
import QueryQueryInput from './Query/QueryInput';
import type { QueryRequest } from '@/components/AiQueryDock/usePendingQuery';

interface Props {
  tabKey: string;
  datasourceValue?: number;
  indexData: Field[];

  organizeFields: string[];
  setOrganizeFields: (value: string[]) => void;
  executeQuery: () => void;
  handleValueFilter: HandleValueFilterParams;

  stackByField?: string;
  setStackByField: (field?: string) => void;
  defaultSearchField?: string;
  setDefaultSearchField: (field?: string) => void;

  /** The AI dock, when this build hosts one: trigger in the SQL box, dock under it. */
  queryExtra?: React.ReactNode;
  noticeBanner?: React.ReactNode;
  queryBoxRef?: React.Ref<HTMLDivElement>;
  queryButtonRef?: React.Ref<HTMLButtonElement>;
  queryRequest?: QueryRequest;
  onQueryEdit?: (sql?: string) => void;
  workspace: DorisQueryWorkspace;
}

/** Render doris query controls and the active result mode inside the pinned page region. */
export default function index(props: Props) {
  const { t, i18n } = useTranslation(NAME_SPACE);
  const showUsageDocs = useShowUsageDocs();
  const { logsDefaultRange, darkMode, showLogExplorerAutoRefresh } = useContext(CommonStateContext);

  const {
    tabKey,
    datasourceValue,
    indexData,
    organizeFields,
    setOrganizeFields,
    executeQuery,
    handleValueFilter,
    stackByField,
    setStackByField,
    defaultSearchField,
    setDefaultSearchField,
    queryExtra,
    noticeBanner,
    queryBoxRef,
    queryButtonRef,
    queryRequest,
    onQueryEdit,
    workspace,
  } = props;
  const logsAntdTableSelector = `.explorer-container-${tabKey} .n9e-event-logs-table .ant-table-body`;
  const logsRgdTableSelector = `.explorer-container-${tabKey} .n9e-event-logs-table`;

  const form = Form.useFormInstance();
  // const navMode = Form.useWatch(['query', 'navMode']);
  const navMode = 'fields';
  const syntax = Form.useWatch(['query', 'syntax']);
  const database = Form.useWatch(['query', 'database']);
  const table = Form.useWatch(['query', 'table']);
  const time_field = Form.useWatch(['query', 'time_field']);

  const [executeLoading, setExecuteLoading] = useState(false);
  const queryInputRef = useRef<any>(null);

  // 用于显示展示的时间范围
  const rangeRef = useRef<{
    from: number;
    to: number;
  }>();
  // 点击直方图某个柱子时，设置的时间范围
  const snapRangeRef = useRef<{
    from?: number;
    to?: number;
  }>({
    from: undefined,
    to: undefined,
  });

  // 切换模式时，原结果组件已卸载，无法再通知查询结束。
  useEffect(() => {
    setExecuteLoading(false);
  }, [syntax]);

  const sqlPreview = syntax === 'query' && (
    <SQLFormatButton
      rangeRef={rangeRef}
      defaultSearchField={defaultSearchField}
      onClick={(values) => {
        workspace.enterManual();
        snapRangeRef.current = {
          from: undefined,
          to: undefined,
        };
        form.setFieldsValue({
          refreshFlag: undefined,
          query: values,
        });
        executeQuery();
      }}
    />
  );

  return (
    <div data-log-query-main className='flex flex-col h-full'>
      <div className='log-explorer-query-row flex-shrink-0 relative'>
        <Row className='log-refresh-header' gutter={SIZE} wrap>
          <Col flex='none'>
            <Form.Item name={['query', 'syntax']} initialValue='query' noStyle>
              <Segmented
                onChange={showLogExplorerAutoRefresh ? () => form.setFieldsValue({ refreshFlag: undefined }) : undefined}
                options={
                  navMode === 'fields'
                    ? [
                        {
                          label: t('query.syntax.query'),
                          value: 'query',
                        },
                        {
                          label: t('query.syntax.sql'),
                          value: 'sql',
                        },
                      ]
                    : [{ label: t('query.syntax.sql'), value: 'sql' }]
                }
              />
            </Form.Item>
          </Col>
          <Col flex='auto' />
          <LogRefresh
            before={sqlPreview}
            loading={executeLoading || workspace.generating}
            snapRangeRef={snapRangeRef}
            builderDirty={syntax === 'sql' && workspace.assistEnabled && workspace.dirty}
          />
          <Col flex='none'>
            <Form.Item name={['query', 'range']} initialValue={logsDefaultRange} noStyle>
              <TimeRangePicker
                resolvedRange={
                  rangeRef.current?.from != null && rangeRef.current?.to != null ? { start: moment(rangeRef.current.from), end: moment(rangeRef.current.to) } : undefined
                }
                showMillisecond
                timeRangeTooltipInteractive={syntax === 'sql' && showUsageDocs}
                timeRangeTooltip={
                  syntax === 'sql' ? (
                    showUsageDocs ? (
                      <Trans
                        ns={NAME_SPACE}
                        i18nKey='query.time_field_tip'
                        components={{
                          span: <span style={{ color: 'var(--fc-fill-gold, #ffbc0d)' }} />,
                          br: <br />,
                          a: (
                            <a
                              href={DORIS_SQL_MODE_DOC_URL}
                              style={{ color: 'var(--fc-text-link-light, #a186f4)' }}
                              onClick={(event) => {
                                event.preventDefault();
                                DocumentDrawer({
                                  language: i18n.language === 'zh_CN' ? 'zh_CN' : 'en_US',
                                  darkMode,
                                  title: t('common:document_link'),
                                  type: 'iframe',
                                  documentPath: DORIS_SQL_MODE_DOC_URL,
                                  anchor: '#2-时间宏',
                                });
                              }}
                            />
                          ),
                        }}
                      />
                    ) : (
                      <span style={{ color: 'var(--fc-fill-gold, #ffbc0d)' }}>
                        {t('query.time_field_tip')
                          .split(/<br\s*\/?\s*>/i)[0]
                          .replace(/<[^>]+>/g, '')}
                      </span>
                    )
                  ) : undefined
                }
                onChange={() => {
                  snapRangeRef.current = {
                    from: undefined,
                    to: undefined,
                  };
                  executeQuery();
                }}
              />
            </Form.Item>
          </Col>
          <Col flex='none'>
            <MainMoreOperations />
          </Col>
        </Row>
        <Form.Item name={['query', 'query']} hidden noStyle>
          <div />
        </Form.Item>
        {syntax === 'query' && (
          <Row gutter={SIZE} wrap={false}>
            <Col flex='1 1 0' className='min-w-0'>
              <QueryQueryInput
                snapRangeRef={snapRangeRef}
                executeQuery={executeQuery}
                defaultSearchField={defaultSearchField}
                setDefaultSearchField={setDefaultSearchField}
                queryExtra={queryExtra}
                noticeBanner={noticeBanner}
                queryBoxRef={queryBoxRef}
                onQueryEdit={onQueryEdit}
              />
            </Col>
            <Col flex='none'>
              <Button
                ref={queryButtonRef}
                type='primary'
                onClick={() => {
                  snapRangeRef.current = {};
                  executeQuery();
                }}
                loading={executeLoading}
              >
                {t(`${logExplorerNS}:execute`)}
              </Button>
            </Col>
          </Row>
        )}
        <div style={{ display: syntax === 'sql' ? undefined : 'none' }}>
          <QueryWorkspace
            assistEnabled={workspace.assistEnabled}
            preview={workspace.preview?.statement}
            dirty={workspace.dirty}
            generating={workspace.generating}
            executeLoading={executeLoading}
            darkMode={darkMode}
            error={workspace.error ? getErrorMessage(workspace.error, t('query.editMode.build_sql_failed')) : undefined}
            queryButtonRef={syntax === 'sql' ? queryButtonRef : undefined}
            onAssistChange={(enabled) => {
              onQueryEdit?.();
              workspace.setAssistEnabled(enabled);
            }}
            onReset={() => {
              onQueryEdit?.();
              workspace.reset();
            }}
            onConvert={() => {
              void workspace.convert();
            }}
            onExecute={() => {
              snapRangeRef.current = {};
              executeQuery();
            }}
            onContinueWriting={() => {
              workspace.continueWriting();
              requestAnimationFrame(() => queryInputRef.current?.focus());
            }}
            builder={
              <QueryBuilder
                explorerForm={form}
                form={workspace.builderForm}
                datasourceValue={datasourceValue}
                database={database}
                table={table}
                time_field={time_field}
                indexData={indexData}
                onChange={() => {
                  onQueryEdit?.();
                  workspace.markDirty();
                }}
              />
            }
            editor={
              <SQLQueryInput
                ref={queryInputRef}
                executeQuery={executeQuery}
                onSelectSQL={workspace.enterManual}
                queryExtra={syntax === 'sql' && !workspace.assistEnabled ? queryExtra : undefined}
                queryBoxRef={queryBoxRef}
                onQueryEdit={onQueryEdit}
              />
            }
            below={
              syntax === 'sql' && noticeBanner ? (
                // The assistant belongs to the hand-written box: with the builder open the panel takes the room,
                // so the dock stays mounted (its conversation lives in it) but off screen.
                <div hidden={workspace.assistEnabled}>{noticeBanner}</div>
              ) : undefined
            }
          />
        </div>
      </div>
      {syntax === 'query' && (
        <QueryMain
          tableSelector={{
            antd: logsAntdTableSelector,
            rgd: logsRgdTableSelector,
          }}
          indexData={indexData}
          rangeRef={rangeRef}
          snapRangeRef={snapRangeRef}
          organizeFields={organizeFields}
          setOrganizeFields={setOrganizeFields}
          handleValueFilter={handleValueFilter}
          executeQuery={executeQuery}
          setExecuteLoading={setExecuteLoading}
          stackByField={stackByField}
          setStackByField={setStackByField}
          defaultSearchField={defaultSearchField}
          queryRequest={queryRequest}
        />
      )}
      {syntax === 'sql' && (
        <SQLMain
          tableSelector={{
            antd: logsAntdTableSelector,
            rgd: logsRgdTableSelector,
          }}
          setExecuteLoading={setExecuteLoading}
          executeQuery={executeQuery}
          workspace={workspace}
          queryRequest={queryRequest}
        />
      )}
    </div>
  );
}
