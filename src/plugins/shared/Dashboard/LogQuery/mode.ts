import type { ITarget } from '@/pages/dashboard/types';
import { inferTargetResultType } from '@/pages/dashboard/Renderer/datasource/target';

export type Mode = 'raw' | 'timeSeries';

// 只有未填写的查询按图表类型选择初始模式。已有查询沿用请求的结果类型推断规则。
export function resolveLogQueryMode(target?: ITarget, emptyMode: Mode = 'timeSeries'): Mode {
  if (!target?.query?.mode && !target?.query?.query) return emptyMode;
  return inferTargetResultType(target) === 'logs' ? 'raw' : 'timeSeries';
}
