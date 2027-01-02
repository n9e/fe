import type { JsonObject } from '@/pages/dashboard/types';
import type { DashboardVariablePlugin, QueryVariableContext } from '@/pages/dashboard/Variables/pluginTypes';
import replaceTemplateVariables from '@/pages/dashboard/Variables/utils/replaceTemplateVariables';

export const DEFAULT_RAW_LOG_LIMIT = 500;

export type LogDatasource = 'loki' | 'victorialogs';

export const multiValueExample = {
  loki: '{host=~"${host:regex}"}',
  victorialogs: 'host:in(${host:doublequote})',
};

const multiValuePattern = {
  loki: /\$\{([^}:]+):regex\}|\[\[([^\]:]+):regex\]\]/gi,
  victorialogs: /\$\{([^}:]+):doublequote\}|\[\[([^\]:]+):doublequote\]\]/gi,
};

// 只看模板本身，跳过注释、双引号字符串及其中的转义字符。
function isLogQLRawString(text: string, offset: number) {
  for (const token of text.matchAll(/#[^\n]*|"(?:\\.|[^"\\])*"|`[^`]*`/g)) {
    if (token.index! >= offset) break;
    if (offset < token.index! + token[0].length) return token[0][0] === '`';
  }
  return false;
}

export function interpolateLogQuery(cate: LogDatasource, text: string, context: QueryVariableContext) {
  let result = '';
  let start = 0;
  for (const match of text.matchAll(multiValuePattern[cate])) {
    const name = match[1] ?? match[2];
    const variable = context.variables.find((item) => item.name === name);
    const scoped = Object.prototype.hasOwnProperty.call(context.scopedVars ?? {}, name);
    if (!scoped && !variable) continue;
    // 自定义全选值由用户直接提供查询片段，保持仪表盘原有插值行为。
    const selected = variable?.value;
    if (!scoped && variable?.allValue && Array.isArray(selected) && selected.length === 1 && (selected[0] === 'all' || selected[0] === '__all__')) continue;

    // 只替换显式格式。普通变量和全选展开仍交给仪表盘，插入的值不再参与后续插值。
    result += replaceTemplateVariables(text.slice(start, match.index), context);
    if (cate === 'loki') {
      const regex = replaceTemplateVariables('${' + name + ':regex}', context);
      if (!regex) return undefined;
      // 反引号内直接用正则，值中的反引号用等价的正则十六进制写法表示。
      result += isLogQLRawString(text, match.index!) ? regex.replace(/`/g, '\\x60') : JSON.stringify(regex).slice(1, -1);
    } else {
      // LogsQL in() 需要逐项转义的字符串，取公共 json 格式的数组内容。
      const values = replaceTemplateVariables('${' + name + ':json}', context);
      if (!values.startsWith('[') || !values.endsWith(']') || values === '[]') return undefined;
      result += values.slice(1, -1);
    }
    start = match.index! + match[0].length;
  }
  return result + replaceTemplateVariables(text.slice(start), context);
}

export function createLogQueryPlugin(cate: LogDatasource): DashboardVariablePlugin {
  return {
    capabilities: () => ({ multi: true, all: true, allValuePlaceholder: cate === 'loki' ? '.+' : '*' }),
    transformQuery(payload, context): JsonObject | undefined {
      if (typeof payload.query !== 'string') return undefined;
      const query = interpolateLogQuery(cate, payload.query, context);
      if (!query?.trim()) return undefined;
      if (payload.mode === 'raw') return { mode: 'raw', query, limit: payload.limit ?? DEFAULT_RAW_LOG_LIMIT, ...(cate === 'loki' ? { skip_count: true } : {}) };
      return { mode: 'timeSeries', query, step: `${Math.ceil(context.step ?? 15)}s` };
    },
  };
}
