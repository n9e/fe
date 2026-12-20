import _ from 'lodash';

import { IVariable } from '../types';

export type VariableQueryParam = string | (string | null)[] | null | undefined;
type VariableRuntimeValue = string | number | (string | null)[] | null | undefined;

/**
 * 初始化变量的值
 * 从 URL 参数、localStorage 中读取变量值
 * 除 textbox 外，未赋值的空值设置为 undefined，这里不设置为 null 是为了兼容 input 和 select 组件
 * localStorage 中的显式清空（原文为 '' 或 '[]'）按当前单选/多选恢复为 '' 或 []，不再当作未赋值
 * @param variables 变量列表
 * @param queryParams 查询参数
 * @param params 其他参数
 */
export default function initializeVariablesValue(
  variables: IVariable[],
  queryParams: Record<string, VariableQueryParam>,
  params: {
    dashboardId: number;
    persistState?: boolean;
  },
) {
  const { dashboardId, persistState = true } = params;

  // Some imported dashboards specify only the query category. In a drilldown
  // the URL must explicitly bind the one compatible dashboard variable.
  const sources = variables.filter((v) => v.type === 'datasource' && v.definition === 'prometheus');
  const sourceName = sources.length === 1 ? sources[0].name : '';
  const selected = queryParams[sourceName];
  const linked = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(sourceName) && typeof selected === 'string' && /^[1-9]\d*$/.test(selected) && Number.isSafeInteger(Number(selected));

  return _.map(variables, (variablesItem) => {
    if (linked && variablesItem.type === 'query' && variablesItem.datasource?.cate === 'prometheus' && variablesItem.datasource.value === undefined) {
      variablesItem = { ...variablesItem, datasource: { ...variablesItem.datasource, value: '${' + sourceName + '}' } };
    }
    if (variablesItem.type === 'constant') return variablesItem;
    const variableName = variablesItem.name;
    const isTextbox = variablesItem.type === 'textbox';
    let variableValue: VariableRuntimeValue = queryParams[variableName];
    // localStorage 原文为 '' 或 '[]' 时，表示用户明确清空过，需要和“从未赋值”区分开
    let explicitlyCleared = false;
    // 如果没有固定 URL 参数值，则从 localStorage 读取缓存值
    if (persistState && queryParams.__variable_value_fixed === undefined) {
      if (variableValue === undefined) {
        const cachedValue = localStorage.getItem(`dashboard_v6_${dashboardId}_${variableName}`);
        variableValue = cachedValue;
        if (cachedValue === '' || cachedValue === '[]') {
          explicitlyCleared = true;
        }
        if (cachedValue) {
          try {
            if (cachedValue.startsWith('[')) {
              const parsed = JSON.parse(cachedValue);
              if (Array.isArray(parsed)) {
                variableValue = parsed;
              }
            }
          } catch (e) {
            console.warn('parse error', e);
          }
        }
      }
    }
    if (isTextbox) {
      if (Array.isArray(variableValue)) {
        variableValue = variableValue[0] ?? variablesItem.defaultValue ?? '';
      }
      if (variableValue === null || variableValue === undefined) {
        variableValue = variablesItem.defaultValue ?? '';
      }
    } else if (explicitlyCleared && variablesItem.type !== 'datasource') {
      // 与当前单选/多选对齐，兼容清空后在编辑里切换了 multi
      variableValue = variablesItem.multi ? [] : '';
    } else if (variableValue === null || variableValue === undefined || variableValue === '' || (Array.isArray(variableValue) && variableValue.length === 0)) {
      // 如果值为空（null, undefined, '', []）则置为 undefined
      variableValue = undefined;
    } else if (variablesItem.type === 'datasource' && !Number.isNaN(Number(variableValue))) {
      variableValue = _.toNumber(variableValue);
    } else if (variablesItem.multi) {
      // 多选模式
      if (variableValue === 'all') {
        // 全选值（all）设置为 ['all']
        variableValue = ['all'];
      } else if (typeof variableValue === 'string') {
        // 单选值（string）转换为数组
        variableValue = [variableValue];
      }
    } else {
      // 单选模式，值为数组时取第一个
      if (Array.isArray(variableValue)) {
        variableValue = variableValue[0] ?? undefined;
      }
    }
    return {
      ...variablesItem,
      value: variableValue,
    };
  });
}
