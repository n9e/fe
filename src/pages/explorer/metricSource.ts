// Bare explorer pages can use the user's preference. Deep links must resolve before any panel mounts.
export function metricSource(search: string, sources: { id: number; plugin_type?: string; status?: unknown }[]) {
  const params = new URLSearchParams(search);
  const ids = params.getAll('data_source_id');
  if (!ids.length && !params.has('prom_ql')) return undefined;
  if (ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0]) || !Number.isSafeInteger(Number(ids[0]))) return null;
  const source = sources.find((item) => item.id === Number(ids[0]));
  const categories = params.getAll('data_source_name');
  if (!source?.plugin_type || source.status === 'disabled' || categories.length > 1 || (categories.length && categories[0] !== source.plugin_type)) return null;
  const queries = params.getAll('prom_ql');
  if (queries.length && (queries.length !== 1 || !queries[0].trim() || /\$(?:[A-Za-z_]|\{)/.test(queries[0]) || source.plugin_type !== 'prometheus')) return null;
  return source.plugin_type;
}
