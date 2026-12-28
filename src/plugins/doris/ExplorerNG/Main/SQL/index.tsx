import React, { useRef } from 'react';
import { Form } from 'antd';
import { useSize } from 'ahooks';

import useKeepMountedAfterFirstMeasure from '@/pages/logExplorer/utils/useKeepMountedAfterFirstMeasure';
import { SqlTimeseriesKeys, useSwitchToSqlTimeseries, type SqlTimeseriesWorkspace } from '@/pages/logExplorer/utils/useSqlTimeseriesKeys';

import Table from './Table';
import Timeseries from './Timeseries';
import type { QueryRequest } from '@/components/AiQueryDock/usePendingQuery';

interface Props {
  tableSelector: {
    antd: string;
    rgd: string;
  };
  setExecuteLoading: (loading: boolean) => void;
  executeQuery: () => void;
  workspace: SqlTimeseriesWorkspace;
  queryRequest?: QueryRequest;
}

export default function index(props: Props) {
  const { tableSelector, setExecuteLoading, executeQuery, workspace, queryRequest } = props;
  const onSwitchToTimeseries = useSwitchToSqlTimeseries(workspace);

  const sqlVizType = Form.useWatch(['query', 'sqlVizType']);
  const timeSeriesEleRef = useRef<HTMLDivElement>(null);
  const timeSeriesEleSize = useSize(timeSeriesEleRef);
  const shouldMountTimeseries = useKeepMountedAfterFirstMeasure(timeSeriesEleSize?.width, sqlVizType === 'timeseries');

  return (
    <>
      <Form.Item name={['query', 'sqlVizType']} initialValue='table' hidden>
        <div />
      </Form.Item>
      {sqlVizType === 'table' && (
        <Table
          tableSelector={tableSelector}
          setExecuteLoading={setExecuteLoading}
          sqlVizType={sqlVizType}
          executeQuery={executeQuery}
          queryRequest={queryRequest}
          onSwitchToTimeseries={onSwitchToTimeseries}
        />
      )}
      {sqlVizType === 'timeseries' && (
        <div ref={timeSeriesEleRef} className='w-full h-full min-h-0 flex flex-col'>
          {shouldMountTimeseries && (
            <SqlTimeseriesKeys workspace={workspace}>
              {(timeseriesKeys) => (
                <Timeseries width={timeSeriesEleSize?.width ?? 0} setExecuteLoading={setExecuteLoading} sqlVizType={sqlVizType} timeseriesKeys={timeseriesKeys} />
              )}
            </SqlTimeseriesKeys>
          )}
        </div>
      )}
    </>
  );
}
