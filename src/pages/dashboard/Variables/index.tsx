import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import _ from 'lodash';
import { EditOutlined } from '@ant-design/icons';

import type { IVariable, VariableRenameHandler } from './types';
import { useGlobalState } from '../globalState';
import EditModal from './EditModal';
import Main from './Main';
import type { VariableQueryParam } from './utils/initializeVariablesValue';
import parseVariableNames from './utils/getDisabledVariableNames';

import './style.less';

export type { IVariable } from './types';

interface Props {
  queryParams: Record<string, VariableQueryParam>;
  editable: boolean;
  onChange: (newVariables: IVariable[]) => void;
  /** Applies an atomic config rewrite when a variable name changes. */
  onRename?: VariableRenameHandler;
  /** Returns the number of saved dashboard references for rename and deletion prompts. */
  getReferenceCount?: (name: string) => number;
  onInitialized?: () => void;
  /** 嵌入实例的变量不向页面 URL 或普通仪表盘缓存同步。 */
  persistState?: boolean;
}

export default function index(props: Props) {
  const { t } = useTranslation('dashboard');
  const { queryParams, editable, onChange, onRename, getReferenceCount, onInitialized } = props;
  const [variablesWithOptions] = useGlobalState('variablesWithOptions');
  const [editing, setEditing] = useState<boolean>(false);
  const hasCalledInitializedRef = React.useRef<boolean>(false);
  const disabledVariableNames = React.useMemo(() => parseVariableNames(queryParams.__disable_variables), [queryParams.__disable_variables]);
  const fixedVariableNames = React.useMemo(() => parseVariableNames(queryParams.__fixed_variables), [queryParams.__fixed_variables]);

  // 追踪 Query 变量的初始化状态
  React.useEffect(() => {
    if (hasCalledInitializedRef.current || !onInitialized || _.isEmpty(variablesWithOptions)) return;

    const queryVariables = _.filter(variablesWithOptions, (item) => item.type === 'query');

    // 如果没有 query 类型的变量，立即触发回调
    if (queryVariables.length === 0) {
      hasCalledInitializedRef.current = true;
      onInitialized();
      return;
    }

    // 检查所有 query 变量是否都已初始化（有 options 属性，注意是检查属性存在，不是检查值）
    const allInitialized = _.every(queryVariables, (variable) => {
      return variable.options !== undefined; // 只要 options 属性存在就算初始化完成，可以是空数组
    });

    if (allInitialized) {
      hasCalledInitializedRef.current = true;
      onInitialized();
    }
  }, [variablesWithOptions, onInitialized]);

  const renderBtns = () => {
    if (editable) {
      if (_.isEmpty(variablesWithOptions)) {
        return (
          <a
            onClick={() => {
              setEditing(true);
            }}
          >
            {t('var.btn')}
          </a>
        );
      } else if (_.isEmpty(_.filter(variablesWithOptions, (item) => !item.hide && item.type !== 'constant'))) {
        return (
          <a
            onClick={() => {
              setEditing(true);
            }}
          >
            {t('var.title.edit')}
          </a>
        );
      } else {
        return (
          <EditOutlined
            className='n9e-dashboard-variable-edit-icon'
            onClick={() => {
              setEditing(true);
            }}
          />
        );
      }
    }
    return null;
  };

  return (
    <div className='n9e-dashboard-variables-container'>
      <Main
        persistState={props.persistState}
        variableValueFixed={Boolean(queryParams.__variable_value_fixed)}
        disabledVariableNames={disabledVariableNames}
        fixedVariableNames={fixedVariableNames}
        loading={false}
        renderBtns={renderBtns}
      />
      <EditModal visible={editing} setVisible={setEditing} onChange={onChange} onRename={onRename} getReferenceCount={getReferenceCount} />
    </div>
  );
}
