import { AggFuncExpr, AnonymousExpr, ColumnExpr, CubeExpr, GroupExpr, GroupingSetsExpr, ParenExpr, RollupExpr, SelectExpr, TupleExpr, parseOne, type Expression } from 'sqlingo';
import { ClickHouse } from 'sqlingo/clickhouse';
import { Doris } from 'sqlingo/doris';

interface ParseOptions {
  dialect?: 'clickhouse' | 'doris';
  preserveDottedFields?: boolean;
  timeField?: string;
  includeOutputNames?: boolean;
}

function isTimeField(name: string, timeField?: string) {
  return !!timeField && name.toLowerCase() === timeField.toLowerCase();
}

// 请求用空格分隔字段。仅过滤推断结果，不改写用户选择或后端返回的字段。
export function isLabelCandidate(name: string, timeField?: string) {
  return !!name && !/\s/.test(name) && !/^(?:time|__time__)$/i.test(name) && !isTimeField(name, timeField);
}

// 无别名时只推荐能在原文中确认的紧凑表达式，避免 SQLingo 改写函数名或空白。
function compactName(expr: Expression, sql: string) {
  const start = expr.meta.start;
  if (typeof start !== 'number' || !expr.find(AggFuncExpr)) return '';
  const rendered = expr.sql({ comments: false });
  const original = sql.slice(start, start + rendered.length);
  return original.toLowerCase() === rendered.toLowerCase() ? original : '';
}

export default function parseSqlTimeseriesKeys(
  sql = '',
  { dialect, preserveDottedFields, timeField, includeOutputNames }: ParseOptions = {},
): { value: string[]; label: string[]; outputNames?: Set<string> } {
  const empty = { value: [], label: [] };
  if (!sql) return empty;

  try {
    // ES/OpenSearch 使用通用方言。只在解析副本中等长替换宏前缀，保留原文位置。
    const read = preserveDottedFields ? undefined : dialect === 'doris' ? Doris : ClickHouse;
    const select = parseOne(sql.replace(/\$__(?=\w+\s*\(|interval\b)/gi, 'n__'), { read });
    if (!(select instanceof SelectExpr) || !select.args.from) return empty;

    const fieldName = (expr: Expression) => (expr instanceof ColumnExpr ? (preserveDottedFields ? expr.parts.map((part) => part.name).join('.') : expr.name) : '');
    const groupKey = (expr: Expression) => fieldName(expr).toLowerCase() || expr.sql({ comments: false });
    const groups = new Set<string>();
    // 只展开分组容器，保留 lower(host) 等表达式的完整结构。
    function addGroup(expr: Expression) {
      if (
        expr instanceof GroupExpr ||
        expr instanceof GroupingSetsExpr ||
        expr instanceof RollupExpr ||
        expr instanceof CubeExpr ||
        expr instanceof TupleExpr ||
        expr instanceof ParenExpr
      ) {
        for (const child of expr.iterExpressions()) addGroup(child);
      } else {
        groups.add(groupKey(expr));
      }
    }
    const group = select.args.group instanceof GroupExpr ? select.args.group : undefined;
    if (group) addGroup(group);

    const value = new Set<string>();
    const label = new Set<string>();
    // 普通列也可能被手动选中。只有能确定全部输出列时，才用它们校验旧配置。
    let outputNames = includeOutputNames ? new Set<string>() : undefined;
    select.selects.forEach((item, index) => {
      const expr = item.unalias();
      const field = fieldName(expr);
      const name = item.alias || field || compactName(expr, sql);
      if (expr.isStar || !name) outputNames = undefined;
      else outputNames?.add(name);
      if (!isLabelCandidate(name, timeField) || (item.alias && isTimeField(field, timeField))) return;
      const func = String(expr.meta.name || expr.name);
      if (!field && /^(?:n__(?:time|unixEpoch(?:Nano)?)Group(?:Alias)?|histogram|date_trunc|date_floor|time_bucket|toStartOf\w+)$/i.test(func)) return;

      // GROUP BY ALL 没有显式分组列表。未知函数（如 Doris ndv）按值推荐。
      const grouped = group?.args.all
        ? !(expr instanceof AnonymousExpr) && !expr.find(AggFuncExpr)
        : groups.has(name.toLowerCase()) || groups.has(String(index + 1)) || groups.has(groupKey(expr));
      if (grouped) label.add(name);
      else if (!field) value.add(name);
    });
    return { value: [...value], label: [...label], outputNames };
  } catch {
    // 编辑中的 SQL 可能不完整，保留手动输入能力。
    return empty;
  }
}
