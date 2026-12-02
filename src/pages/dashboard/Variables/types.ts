import type { JsonObject } from '../types';

export interface IVariable<QueryType = JsonObject> {
  name: string;
  label?: string;
  definition: string;
  fullDefinition?: string; // 转换变量后的完整表达式
  reg?: string;
  regex?: string; // v6 新增，用于 datasource 的正则过滤
  multi?: boolean;
  allOption?: boolean;
  allValue?: string;
  options?: VariableOption[];
  type: 'query' | 'textbox' | 'custom' | 'constant' | 'datasource' | 'datasourceIdentifier' | 'hostIdent';
  defaultValue?: string | number; // textbox 和 datasource 的默认值
  datasource: {
    // v5.14.3 新增 datasource 储存数据源类型和名称
    // v6 必须有 datasource 字段
    cate: string;
    value?: number | string; // v6 之后改为用 datasourceId
  };
  config?: {
    // @deprecated 目前只有 ES 用到，后面改用标准的 query
    // v5.14.3 新增 config 字段，用于存储一些非常规的配置
    index: string; // elasticsearch 源的索引配置
    date_field?: string; // 早期 ES 变量只保存索引，查询时默认使用 @timestamp
  };
  width?: number; // v9 新增，设置变量宽度
  value?: number | string | Array<string | number>; // 变量的值, datasource 变量可使用数字 ID
  hide?: boolean; // v6 新增，用于隐藏变量
  query?: QueryType; // v8 新增，用于规范各类数据的查询条件
}

/** Returns the runtime variables with synchronized references when the dashboard rewrites its config. */
export type VariableRenameHandler = (oldName: string, newName: string, variables: IVariable[]) => IVariable[] | void;

export interface VariableExecutionMeta {
  name: string;
  dependencies: string[];
  executor: () => Promise<void>; // 执行函数，内部处理请求
  cleanup?: () => void; // 清理函数
}

// 依赖关系图
export interface DependencyGraph {
  [key: string]: string[]; // key: 变量名, value: 依赖它的变量列表
}

/** 查询插件返回的选项；业务对象须由插件转换为 label/value。 */
export interface QueryOptionMetadata {
  /** GCM 指标描述；仅运行时选项使用，不参与变量值或持久化配置。 */
  metricDescription?: string;
}

export interface VariableOption extends QueryOptionMetadata {
  label: string;
  value: string | number;
}

export type QueryOptionInput = string | number | boolean | VariableOption;

/** 查询变量的实际值统一为字符串，不影响其他变量类型的数字值。 */
export interface QueryOption extends VariableOption {
  value: string;
}
