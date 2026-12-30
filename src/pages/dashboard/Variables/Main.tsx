import React, { useEffect, useRef } from 'react';
import _ from 'lodash';
import { Spin } from 'antd';
import queryString from 'query-string';
import { useHistory, useLocation } from 'react-router-dom';

import { useGlobalState } from '../globalState';
import { VariableManagerProvider } from './VariableManagerContext';
import Variable from './Variable';

interface Props {
  variableValueFixed: boolean;
  disabledVariableNames?: Set<string>;
  /** Keep only the specified deep-link values when the query returns no matching option. */
  fixedVariableNames?: Set<string>;
  loading: boolean;
  renderBtns?: () => React.ReactNode;
  persistState?: boolean;
}

export default function Main(props: Props) {
  const history = useHistory();
  const location = useLocation();
  const [dashboardMeta] = useGlobalState('dashboardMeta');
  const [variablesWithOptions, setVariablesWithOptions] = useGlobalState('variablesWithOptions');
  const { variableValueFixed, disabledVariableNames, loading, renderBtns, persistState = true } = props;
  const shouldUpdateUrl = useRef(false);

  // 只提取 name 和 value，用于优化 useEffect 依赖
  const variableNameValues = React.useMemo(() => _.map(variablesWithOptions, (item) => ({ name: item.name, value: item.value, type: item.type })), [variablesWithOptions]);

  // 监听变量 name-value 变化，更新 URL
  useEffect(() => {
    if (!persistState || !shouldUpdateUrl.current) return;

    let newQueryParams = location.search ? queryString.parse(location.search) : {};
    newQueryParams = _.omit(newQueryParams, _.map(variableNameValues, 'name')); // 先移除之前的变量参数

    const dataToQueryParams = _.reduce(
      _.filter(variableNameValues, (dataItem) => dataItem.type !== 'constant' && dataItem.value !== undefined && dataItem.value !== null && dataItem.value !== ''),
      (result, dataItem) => {
        result[dataItem.name] = dataItem.value;
        return result;
      },
      {},
    );

    history.replace({
      pathname: location.pathname,
      search: queryString.stringify(_.assign(newQueryParams, dataToQueryParams)),
    });

    shouldUpdateUrl.current = false;
  }, [variableNameValues, location.search, persistState]);

  return (
    <div className='flex flex-wrap items-center gap-2 px-2'>
      <VariableManagerProvider
        variables={variablesWithOptions}
        setVariables={(callback, partial) => {
          setVariablesWithOptions((prev) => {
            const newVariables = _.map(prev, (item) => {
              if (item.name === partial.name) {
                return { ...item, ...partial };
              }
              return item;
            });
            callback();
            // localStorage 本地保存
            if (persistState && dashboardMeta.dashboardId && partial.value !== undefined) {
              localStorage.setItem(`dashboard_v6_${dashboardMeta.dashboardId}_${partial.name}`, typeof partial.value === 'string' ? partial.value : JSON.stringify(partial.value));
            }

            // 标记需要更新 URL
            shouldUpdateUrl.current = persistState;
            return newVariables;
          });
        }}
      >
        {_.map(variablesWithOptions, (item) => {
          return (
            <Variable
              key={item.name}
              disabled={disabledVariableNames?.has(item.name) ?? false}
              variableValueFixed={variableValueFixed || !!props.fixedVariableNames?.has(item.name)}
              item={item}
              value={item.value}
            />
          );
        })}
      </VariableManagerProvider>
      {renderBtns && renderBtns()}
      <Spin spinning={loading} />
    </div>
  );
}
