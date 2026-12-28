> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。

# 路由、分享链接与子路径部署

- React Router 通过 `basename` 处理部署前缀。部署在 `/flashcat` 时，`useLocation().pathname` 和路由的 `history.location.pathname` 为 `/dial-analysis`，浏览器的 `window.location.pathname` 则为 `/flashcat/dial-analysis`。
- 站内跳转、保留当前路由、调用 `history.push` 或 `history.replace` 都使用路由相对路径。不要把全局 `location.pathname` 当成路由路径，也不要手工拼 `basename`，避免生成 `/flashcat/flashcat/polaris`。
- `useLocation()` 是本次渲染的快照。异步回调需要执行时的最新路径或查询参数时，读取对应路由的 `history.location`，避免使用闭包中的旧值。
- 整页跳转、刷新、生成含部署前缀的浏览器 URL 时才用 `window.location`。浏览器原生 `window.history` 和路由的 history 对象不可混用。
- 复制、分享、保存和自定义生成链接时，区分路由路径、应用相对 URL 与完整 URL。复用项目的 URL 工具（如 `src/utils/appUrl.ts` 中的 `getAppBaseUrl`、`addAppBasePrefix`），保留绝对 URL，避免重复添加已有前缀。不要自行拼接 `basePrefix`。
- `$local_url` 展开后已含来源和部署前缀，`window.location.pathname` 也已含前缀，均不得再次添加。
- Vite 前缀插件仅改写能识别的浏览器调用（如直接调用 `window.open`）。剪贴板、输入框、配置、数据对象以及自定义组件透传的 URL 需显式用项目工具处理。
