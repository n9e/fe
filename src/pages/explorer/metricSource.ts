// Bare explorer pages can use the user's preference. Deep links must resolve before any panel mounts.
export function metricSource(search: string, sources: { id: number; plugin_type?: string; status?: unknown }[]) {
  const params = new URLSearchParams(search);
  const ids = params.getAll('data_source_id');
  const signals = params.getAll('probe_signal');
  if (!ids.length && !params.has('prom_ql') && !signals.length) return undefined;
  if (ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0]) || !Number.isSafeInteger(Number(ids[0]))) return null;
  const source = sources.find((item) => item.id === Number(ids[0]));
  const categories = params.getAll('data_source_name');
  if (!source?.plugin_type || source.status === 'disabled' || categories.length > 1 || (categories.length && categories[0] !== source.plugin_type)) return null;
  const queries = params.getAll('prom_ql');
  if (queries.length && (queries.length !== 1 || !queries[0].trim() || /\$(?:[A-Za-z_]|\{)/.test(queries[0]) || source.plugin_type !== 'prometheus')) return null;
  if (signals.length) {
    if (signals.length !== 1 || !['cdn_dns_request', 'cdn_probe_result_code', 'ping_probe_result_code', 'net_response_probe_result_code'].includes(signals[0])) return null;
    if (!queries[0]?.startsWith('last_over_time(' + signals[0] + '{') || !queries[0].endsWith('}[10m])')) return null;
    const labels = new Map<string, string>();
    for (const [, key, value] of queries[0].matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)) {
      if (!value || labels.has(key)) return null;
      labels.set(key, value);
    }
    if (!labels.has('probe_name') || !labels.has('probe_busigroup') || (signals[0] === 'net_response_probe_result_code' && !['tcp', 'udp'].includes(labels.get('protocol') || '')))
      return null;
  }
  return source.plugin_type;
}
