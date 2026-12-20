// Bare explorer pages can use the user's preference. Deep links must resolve before any panel mounts.
export function metricSource(search: string, sources: { id: number; plugin_type?: string; status?: unknown }[]) {
  const params = new URLSearchParams(search);
  const ids = params.getAll('data_source_id');
  const signals = params.getAll('probe_signal');
  const events = params.getAll('__event_id');
  if (events.length) {
    if (
      events.length !== 1 ||
      !/^[1-9]\d*$/.test(events[0]) ||
      !Number.isSafeInteger(Number(events[0])) ||
      ids.length ||
      signals.length ||
      params.has('data_source_name') ||
      params.has('prom_ql')
    )
      return null;
    return undefined;
  }
  if (!ids.length && !params.has('prom_ql') && !signals.length) return undefined;
  if (ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0]) || !Number.isSafeInteger(Number(ids[0]))) return null;
  const source = sources.find((item) => item.id === Number(ids[0]));
  const categories = params.getAll('data_source_name');
  if (!source?.plugin_type || source.status === 'disabled' || categories.length > 1 || (categories.length && categories[0] !== source.plugin_type)) return null;
  const queries = params.getAll('prom_ql');
  if (queries.length && (queries.length !== 1 || !queries[0].trim() || /\$(?:[A-Za-z_]|\{)/.test(queries[0]) || source.plugin_type !== 'prometheus')) return null;
  if (signals.length) {
    const signal = signals[0];
    if (signals.length !== 1 || !['cdn_dns_request', 'cdn_probe_result_code', 'ping_probe_result_code', 'net_response_probe_result_code'].includes(signal)) return null;
    const prefix = 'last_over_time(' + signal + '{';
    const suffix = '}[10m])';
    if (!queries[0]?.startsWith(prefix) || !queries[0].endsWith(suffix)) return null;
    const filters = queries[0].slice(prefix.length, -suffix.length);
    const labels = new Map<string, string>();
    // Consume the entire selector, including separators. A second expression or
    // a regex matcher must never be mistaken for an exact task identity.
    const pair = /(probe_name|probe_busigroup|protocol)="((?:[^"\\]|\\.)+)"(?:,|$)/y;
    while (pair.lastIndex < filters.length) {
      const match = pair.exec(filters);
      if (!match || labels.has(match[1])) return null;
      labels.set(match[1], match[2]);
    }
    if (filters.endsWith(',') || !labels.has('probe_name') || !labels.has('probe_busigroup')) return null;
    const protocol = labels.get('protocol');
    if (
      signal === 'net_response_probe_result_code'
        ? !['tcp', 'udp'].includes(protocol || '')
        : protocol && !(signal === 'ping_probe_result_code' ? ['icmp'] : ['http', 'https']).includes(protocol)
    )
      return null;
  }
  return source.plugin_type;
}
