import _ from 'lodash';
import { useRef } from 'react';
import { dateTimeFormat } from '@/utils/datetime/formatter';
import type { IOverride, IStandardOptions, IValueMapping } from '@/pages/dashboard/types';
import getOverridePropertiesByName from '../../utils/getOverridePropertiesByName';
import { getSerieTextObj } from '../../utils/getCalculatedValuesBySeries';

export function transformColumns(columns: any[], transformations?: any[]): any[] {
  let newColumns: any[] = columns;
  if (!transformations) {
    return newColumns;
  }
  const organizeOptions = transformations[0]?.options;
  if (organizeOptions) {
    const { excludeByName, indexByName, renameByName } = organizeOptions;
    if (indexByName) {
      newColumns = _.map(newColumns, (column) => {
        const index = indexByName[column.title];
        return {
          ...column,
          sort: index,
        };
      });
      newColumns = _.sortBy(newColumns, 'sort');
    }
    if (excludeByName) {
      newColumns = _.filter(newColumns, (column) => !excludeByName[column.title]);
    }
    if (renameByName) {
      newColumns = _.map(newColumns, (column) => {
        const newName = renameByName[column.title];
        if (newName) {
          return { ...column, title: newName };
        }
        return column;
      });
    }
  }
  return newColumns;
}

export function arrayToCsv(data: any[]) {
  return _.chain(data)
    .map((row) => {
      return _.chain(row)
        .map(_.toString)
        .map((v) => v.replaceAll('"', '""'))
        .map((v) => `"${v}"`)
        .join(',')
        .value();
    })
    .join('\r\n')
    .value();
}

export function downloadCsv(data: any[], filename: string) {
  const csv = arrayToCsv(data);
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function useDeepCompareWithRef(value) {
  const ref = useRef();
  if (!_.isEqual(value, ref.current)) {
    ref.current = value; //ref.current contains the previous object value
  }

  return ref.current;
}

/**
 * 判断是否为 raw 数据（一般为日志或是mysql数据）
 * 用途：表格图里如果是 raw 数据，则在标签模式下不显示 value 列
 * @param data series data || raw data
 * @returns boolean
 */
export function isRawData(data: any[]) {
  const head = _.head(data);
  if (head && head?.target?.query?.mode === 'raw') {
    return true;
  }
  return false;
}

export function formatTableTimestamp(value: string | number, timezone?: string) {
  if (value == null || value === '') return '';
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return String(value);
  return dateTimeFormat(seconds * 1000, { timeZone: timezone, format: 'YYYY-MM-DD HH:mm:ss' });
}

export function ajustFiledValue(
  record: {
    stat?: number;
    text?: string;
    color?: string;
  },
  overrides: IOverride[],
  match: {
    type: 'byName' | 'byFrameRefID';
    value: string;
    forExport?: boolean;
  },
  timezone?: string,
) {
  const override = getOverridePropertiesByName(overrides, match.type, match.value);
  if (_.isEmpty(override)) return { text: record?.text ?? '', color: record?.color };
  const standardOptions = override.standardOptions as IStandardOptions | undefined;
  const isValue = match.type === 'byFrameRefID';
  const isTimestamp = standardOptions?.unit === 'datetimeSeconds' || standardOptions?.unit === 'datetimeMilliseconds';
  // 普通标签只在 CSV 导出时转换数值单位，日期单位在表格与导出中均生效。
  const formatNumericLabel = (isTimestamp || match.forExport) && Number.isFinite(Number(record?.text));
  return getSerieTextObj(
    isValue ? record?.stat : record?.text,
    { ...standardOptions, timezone },
    override.valueMappings as IValueMapping[] | undefined,
    undefined,
    undefined,
    isValue || !!formatNumericLabel,
  );
}
