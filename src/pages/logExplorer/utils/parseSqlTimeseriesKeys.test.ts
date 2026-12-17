import parseSqlTimeseriesKeys from './parseSqlTimeseriesKeys';

it('separates Doris aggregates from grouped output fields and excludes the time bucket', () => {
  const sql =
    'SELECT $__timeGroup(`timestamp`, $__interval) AS time, COUNT(*) AS cnt, AVG(duration) AS avg_duration, host, service ' +
    'FROM logs WHERE $__timeFilter(`timestamp`) GROUP BY time, host, service ORDER BY time';
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['cnt', 'avg_duration'], label: ['host', 'service'] });
});

it('handles ClickHouse parameterized functions, quoted identifiers and positional grouping', () => {
  const sql =
    'select $__unixEpochGroup(ts, $__interval) as bucket, round(quantileTDigest(0.95)(duration), 2) as p95, ' +
    'uniq(user_id) users, `service.name`, t.host as machine from db.logs t group by 1, 4, t.host limit 50';
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['p95', 'users'], label: ['service.name', 'machine'] });
});

it('keeps Elasticsearch dotted names and excludes HISTOGRAM and unselected groups', () => {
  const sql =
    'SELECT HISTOGRAM("@timestamp", INTERVAL 1 MINUTE) AS "__time__", COUNT(DISTINCT "id") AS "PV", "host.name" AS "主机" ' +
    'FROM "logs-*" GROUP BY "__time__", "host.name", "other";';
  expect(parseSqlTimeseriesKeys(sql, { preserveDottedFields: true })).toEqual({ value: ['PV'], label: ['主机'] });
});

it('matches grouped expressions to their output aliases and ignores comments', () => {
  const sql = 'SELECT COUNT(*) AS hits, lower(host) AS machine, service /* remark */ FROM logs GROUP BY lower(host), service -- ORDER BY hits';
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['hits'], label: ['machine', 'service'] });
});

it.each([
  ['lower(host)', 'lower( host )'],
  ['lower(trim(host))', 'lower (trim(\n  host\n))'],
  ["concat(host, 'a b')", "concat(host,'a b')"],
])('matches %s across formatting differences without changing label order', (expression, group) => {
  const sql = `SELECT COUNT(*) AS hits, ${expression} AS machine, service FROM logs GROUP BY ${group}, service`;
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['hits'], label: ['machine', 'service'] });
});

it.each([
  ["concat(host, 'a b')", "concat(host, 'ab')"],
  ['lower("host name")', 'lower("hostname")'],
  ['lower(`host name`)', 'lower(`hostname`)'],
])('preserves spaces inside quoted tokens in %s', (expression, group) => {
  const sql = `SELECT ${expression} AS machine FROM logs GROUP BY ${group}`;
  expect(parseSqlTimeseriesKeys(sql).label).toEqual([]);
});

it('uses only outer projections and ignores commas and SQL keywords in strings', () => {
  const sql =
    "SELECT COUNT(*) AS total, CAST(tags['env'] AS STRING) AS env, other FROM (SELECT SUM(x) AS inner_sum FROM logs GROUP BY id) t " +
    "WHERE message = 'GROUP BY other, x' GROUP BY env HAVING COUNT(*) > 0";
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['total'], label: ['env'] });
});

it.each(['', 'select * from logs', 'SELECT host FROM logs', 'select count(', 'SELECT count(*) AS x FROM a UNION SELECT sum(x) FROM b'])(
  'does not guess candidates for %s',
  (sql) => {
    expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: [], label: [] });
  },
);

it('keeps Elasticsearch paths distinct even when their last segments match', () => {
  const sql = 'SELECT host.name, service.name, host.os.name, host.ip AS address FROM logs GROUP BY "host.name", host.os.name, host.ip';
  expect(parseSqlTimeseriesKeys(sql, { preserveDottedFields: true }).label).toEqual(['host.name', 'host.os.name', 'address']);
});

it('strips table qualifiers for Doris and ClickHouse', () => {
  expect(parseSqlTimeseriesKeys('SELECT t.host FROM logs t GROUP BY t.host').label).toEqual(['host']);
});

it('skips unaliased aggregates with whitespace but keeps compact expressions and aliases', () => {
  const sql = 'SELECT COUNT(DISTINCT user_id), SUM(\nbytes), COUNT(*), COUNT(DISTINCT user_id) AS users, AVG( duration ) latency FROM logs';
  expect(parseSqlTimeseriesKeys(sql).value).toEqual(['COUNT(*)', 'users', 'latency']);
});

it('skips whitespace in output names but allows safe aliases for fields with spaces', () => {
  const sql = 'SELECT COUNT(*) AS "total hits", SUM(bytes) total, host AS "host name", "region code", "service name" AS svc FROM logs GROUP BY host, "region code", "service name"';
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['total'], label: ['svc'] });
});

it.each(['time', 'ts AS TIME', 'toDate(ts) AS time', 'ts AS "__time__"', 't.created_at', 't.created_at AS bucket'])(
  'excludes the time column %s while preserving the next group',
  (column) => {
    const sql = `SELECT COUNT(*) AS hits, ${column}, host, runtime FROM logs t GROUP BY 2, host, runtime`;
    expect(parseSqlTimeseriesKeys(sql, { timeField: 'created_at' })).toEqual({ value: ['hits'], label: ['host', 'runtime'] });
  },
);

it.each(['TS', 't.TS AS bucket', 'created_at AS TS'])('excludes %s when the configured Doris time field is ts', (column) => {
  const sql = `SELECT COUNT(*) AS cnt, ${column}, Host FROM logs t GROUP BY 2, Host`;
  expect(parseSqlTimeseriesKeys(sql, { dialect: 'doris', timeField: 'ts' })).toEqual({ value: ['cnt'], label: ['Host'] });
});

it.each(['SETTINGS max_threads = 4', 'format JSON', 'QUALIFY cnt > 1', 'WINDOW w AS (ORDER BY host)', 'DISTRIBUTE BY host', 'SORT BY host'])(
  'ends the group list before %s',
  (clause) => {
    expect(parseSqlTimeseriesKeys(`SELECT COUNT(*) AS cnt, host FROM logs GROUP BY host ${clause}`)).toEqual({ value: ['cnt'], label: ['host'] });
  },
);

it('keeps clause names used as fields or functions in the group list', () => {
  const sql = 'SELECT settings, "window", format, format(host) AS formatted FROM logs GROUP BY settings, "window", format, format(host) FORMAT JSON';
  expect(parseSqlTimeseriesKeys(sql).label).toEqual(['settings', 'window', 'format', 'formatted']);
});

it.each(['ALL', 'GROUPING SETS ((host, service), (host), ())', 'ROLLUP(host, service)', 'CUBE(host, service)'])('extracts grouped outputs for GROUP BY %s', (group) => {
  const sql = `SELECT host, service AS app, COUNT(*) AS cnt FROM logs GROUP BY ${group}`;
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['cnt'], label: ['host', 'app'] });
});

it('uses the ClickHouse AST for nested aggregates and scalar expressions under GROUP BY ALL', () => {
  const sql = 'SELECT toStartOfMinute(ts) AS bucket, lower(host) AS machine, round(median(duration), 2) AS p50, argMax(cpu, ts) AS latest_cpu FROM logs GROUP BY ALL';
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['p50', 'latest_cpu'], label: ['machine'] });
});

it.each(['argMax(cpu, ts)', 'argMin(cpu, ts)', 'median(cpu)', 'topK(3)(cpu)', 'any(cpu)', 'groupArray(cpu)', 'someCustomFunc(cpu)'])(
  'recommends the alias of %s without checking its return type',
  (expression) => {
    expect(parseSqlTimeseriesKeys(`SELECT host, ${expression} AS metric FROM logs GROUP BY host`)).toEqual({ value: ['metric'], label: ['host'] });
  },
);

it.each(['approx_count_distinct', 'ndv'])('supports Doris %s with time macros and a duration literal', (func) => {
  const sql = `SELECT $__timeGroup(timestamp, 1m) AS bucket, host, ${func}(user_id) AS users FROM logs WHERE $__timeFilter(timestamp) GROUP BY bucket, host`;
  expect(parseSqlTimeseriesKeys(sql, { dialect: 'doris' })).toEqual({ value: ['users'], label: ['host'] });
});

it('preserves the spelling of compact unaliased expressions', () => {
  expect(parseSqlTimeseriesKeys('SELECT count(*), SUM(bytes), AVG( duration ) FROM logs').value).toEqual(['count(*)', 'SUM(bytes)']);
});

it('ignores multiple statements instead of combining their fields', () => {
  expect(parseSqlTimeseriesKeys('SELECT count(*) AS n FROM logs; SELECT sum(x) AS s FROM logs')).toEqual({ value: [], label: [] });
});

it('keeps quoted names containing a dollar prefix when parsing a query with macros', () => {
  const sql = 'SELECT COUNT(*) AS "$__total", host AS Machine FROM logs WHERE $__timeFilter(ts) GROUP BY machine';
  expect(parseSqlTimeseriesKeys(sql)).toEqual({ value: ['$__total'], label: ['Machine'] });
});

it('recommends an unknown Doris aggregate as a value with GROUP BY ALL', () => {
  expect(parseSqlTimeseriesKeys('SELECT host, ndv(user_id) AS users FROM logs GROUP BY ALL', { dialect: 'doris' })).toEqual({ value: ['users'], label: ['host'] });
});
