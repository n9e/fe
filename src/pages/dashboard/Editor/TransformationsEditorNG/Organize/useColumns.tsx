import { Form } from 'antd';

import { useGlobalState } from '@/pages/dashboard/globalState';
import normalizeData from '@/pages/dashboard/Renderer/Renderer/TableNG/utils/normalizeData';
import { hasActiveFieldNameFilter } from '@/pages/dashboard/transformations/FilterByNameTransformation';
import type { ITransformation } from '@/pages/dashboard/types';

export default function useColumns({ fieldName }: { fieldName: number }) {
  const [series] = useGlobalState('series');
  const transformations = Form.useWatch('transformationsNG') as ITransformation[] | undefined;
  // 等待查询和已保存的转换链就绪，再用实际输入更新字段。
  if (!series?.length || !transformations?.[fieldName]) return {};

  const precedingSteps = transformations.slice(0, fieldName);
  const data = normalizeData(series, precedingSteps);
  if (data.length > 1) {
    return {
      error: 'Organize fields only works with a single frame. Consider applying a join transformation or filtering the input first.',
    };
  }

  return {
    columns: data[0]?.columns ?? [],
    hasFieldFilter: precedingSteps.some((step) => step.id === 'filterFieldsByName' && !step.disabled && hasActiveFieldNameFilter(step.options)),
  };
}
