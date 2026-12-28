import { FilterOptions, Transformation, TimeSeries, TableData, QueryResult } from '../types';
import { isTableData, isTimeSeriesArray } from '../utils';

type NameSelection = { names: string[] };
export type FilterFieldsByNameOptions = { include?: NameSelection; exclude?: never } | { exclude: NameSelection; include?: never };

export function hasActiveFieldNameFilter(options?: unknown): boolean {
  if (!options || typeof options !== 'object') return false;
  const { exclude, include } = options as FilterFieldsByNameOptions;
  const names = (exclude ?? include)?.names;
  return Array.isArray(names) && names.length > 0;
}

function filterTableFields(table: TableData, keep: (name: string) => boolean): TableData {
  return { ...table, fields: table.fields.filter((field) => keep(field.state?.displayName || field.name)) };
}

export class FilterFieldsByNameTransformation implements Transformation {
  name = 'Filter fields by name';

  constructor(private options: FilterFieldsByNameOptions = {}) {}

  apply(input: QueryResult[]): QueryResult[] {
    const exclude = this.options?.exclude;
    const names = (exclude ?? this.options?.include)?.names;
    if (!Array.isArray(names) || names.length === 0) return input;

    const selected = new Set(names);
    const keepSelected = !exclude;
    return input.flatMap((frame): QueryResult[] => {
      if (!isTableData(frame)) return [frame];
      const result = filterTableFields(frame, (name) => selected.has(name) === keepSelected);
      return result.fields.length ? [result] : [];
    });
  }
}

export default class FilterTransformation implements Transformation {
  name = 'Filter Data by Name';
  constructor(private options: FilterOptions) {}

  apply(input: QueryResult[]): QueryResult[] {
    if (isTimeSeriesArray(input)) {
      return this.filterTimeSeries(input as TimeSeries[]);
    } else {
      return this.filterTableData(input as TableData[]);
    }
  }

  // 过滤时间序列数据
  private filterTimeSeries(data: TimeSeries[]): TimeSeries[] {
    const { labelName, pattern, include } = this.options;
    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;

    return data.filter((series) => {
      if (labelName) {
        // 过滤标签
        const labelValue = series.labels[labelName];
        const isMatch = labelValue && regex.test(labelValue);
        return include ? isMatch : !isMatch;
      } else {
        // 过滤名称
        const isMatch = regex.test(series.name);
        return include ? isMatch : !isMatch;
      }
    });
  }

  // 过滤表格数据
  private filterTableData(data: TableData[]): TableData[] {
    const { fieldName, pattern, include } = this.options;
    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;

    return data
      .map((table) => {
        if (fieldName) {
          // 根据字段名过滤字段
          return filterTableFields(table, (name) => regex.test(name) === Boolean(include));
        } else {
          // 根据 refId 过滤表格
          const isMatch = regex.test(table.refId);
          return include && isMatch ? table : null;
        }
      })
      .filter((table) => table !== null) as TableData[];
  }
}
