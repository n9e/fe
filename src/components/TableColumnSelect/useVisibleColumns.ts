import { useState } from 'react';
import { DefaultColumnConfig, getDefaultColumnsConfigs, setDefaultColumnsConfigs } from './utils';

export default function useVisibleColumns(config: DefaultColumnConfig[], storageKey: string) {
  const supportedColumns = (values: string[]) => values.filter((value) => config.some(({ name }) => name === value));
  const resolveColumns = (values?: string[]) => {
    if (!Array.isArray(values)) return undefined;
    const columns = supportedColumns(values);
    // 空数组表示主动清空；非空配置中的列已全部下线时，交给调用方选择回退值。
    return values.length > 0 && columns.length === 0 ? undefined : columns;
  };

  const [localColumns, setLocalColumns] = useState(() => {
    const saved = getDefaultColumnsConfigs(config, storageKey, { migrateLegacy: false });
    return resolveColumns(saved) ?? config.filter((column) => column.visible).map((column) => column.name);
  });
  const [viewColumns, setViewColumns] = useState<string[]>();

  // 只有手动勾选才写入本地偏好。切换、重置视图只更新临时显示的列。
  const setVisibleColumns = (values: string[]) => {
    const columns = supportedColumns(values);
    setLocalColumns(columns);
    setViewColumns(undefined);
    setDefaultColumnsConfigs(columns, storageKey);
  };
  return { visibleColumns: viewColumns ?? localColumns, setVisibleColumns, localColumns, setViewColumns, resolveViewColumns: resolveColumns };
}
