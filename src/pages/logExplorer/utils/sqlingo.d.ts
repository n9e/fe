// 项目的 Node 模块解析模式不读取 SQLingo 子路径的 exports.types。
declare module 'sqlingo/clickhouse' {
  export { ClickHouse } from 'sqlingo/dist/dialects/clickhouse';
}

declare module 'sqlingo/doris' {
  export { Doris } from 'sqlingo/dist/dialects/doris';
}
