---
description: N9E 前端仓库结构、技术栈与全局编码约定（始终生效）
---

# N9E 前端项目

## 目录速览

```
src/
├── components/     # 通用 UI 与业务无关的基础组件
├── pages/          # 路由页面
├── plus/           # Plus 扩展（datasource、parcels 等，路径别名 plus:/*）
├── plugins/        # 数据源等插件化功能（含 Explorer/Dashboard 等）
├── store/          # Zustand 等状态
├── services/       # 接口与领域服务
├── utils/          # 工具函数
├── routers/        # 路由配置
├── theme/          # 主题与 CSS 变量（如 variable.css）
├── locales/        # 国际化资源
├── assets/         # 静态资源
├── types/          # 全局类型
├── App.tsx
└── main.tsx
```

## Pull Request

- 提交 PR 时，标题和描述都必须使用英文。

## 子仓库

- 在本项目的对话和任务中，“子仓库”默认指 `fe` 根目录下的 `src/plus/`，即 `n9e-plus-fe` 的独立 Git 仓库。涉及子仓库的 Git 操作以 `src/plus/` 为工作目录，例如从 `fe` 根目录运行 `git -C src/plus status`。任务明确指定其他仓库或工作区时，以任务指定的位置为准。

## 技术栈与风格

- TypeScript + React Hooks；优先函数组件，避免 class 组件。
- 组件 Props 使用 `interface` 显式声明，避免 `any`。
- 遵循仓库既有格式与 Prettier 配置；改动保持最小范围，不重写无关模块。
- 修改源码后，必须依据根目录 `.prettierrc.json` 对改动文件执行 `./node_modules/.bin/prettier --write`，并在交付前执行 `./node_modules/.bin/prettier --check`；不得遗留仅格式问题。
- 不臆测接口或业务逻辑；上下文不足时说明缺口或反问。
- 数据转换函数必须保持幂等性（相同输入多次调用产生相同输出），如果函数会修改入参对象，首行使用 `_.cloneDeep(values)` 保护原始引用不被污染。
- 同一组件中应避免多次调用同一有副作用的转换函数，优先提取变量复用计算结果。
- **类型收窄优先使用原生接口**：用 `Array.isArray` 代替 `_.isArray`，用 `typeof x === 'number'` 代替 `_.isNumber`，用 `x == null` 代替 `_.isNil`，以此类推。lodash 的类型守卫函数在缺少 `@types/lodash` 时不会被 TypeScript 识别为类型守卫，导致 `unknown` 类型无法收窄。

## React Router 路由与部署前缀

- 项目使用 React Router 的 `basename` 支持子路径部署。应用内路由路径应使用 Router 提供的路径：例如部署前缀为 `/flashcat` 时，`useLocation().pathname` 和 React Router `history.location.pathname` 是 `/dial-analysis`，而 `window.location.pathname` / 全局 `location.pathname` 是浏览器完整路径 `/flashcat/dial-analysis`。
- 构造应用内跳转、调用 React Router 的 `history.push` / `history.replace`，或保留当前路由路径时，使用 Router 的相对路径（如 `useLocation()` 或 `history.location`）。不要把全局 `location.pathname` 直接当作 Router 路径，也不要给 Router 路径手动再拼 `basename`，否则可能出现 `/flashcat/flashcat/polaris` 这样的重复前缀。
- `useLocation()` 是当前渲染对应的路由快照。异步请求等延迟回调需要读取执行时的最新路径或查询串时，使用对应 Router history 的 `history.location`，避免使用闭包中的旧值覆盖后来更新的路由状态。
- 只有确实需要浏览器完整 URL（例如整页跳转、刷新或生成带部署前缀的浏览器级地址）时才使用 `window.location` / 全局 `location`；注意它们与 Router 的路由路径语义不同。`window.history` 的原生 History API 也不等同于 React Router 的 `history`。
- 构造复制、分享、保存或自定义组件使用的 URL 时，先区分 Router 路径、应用相对 URL 和完整 URL；优先复用 `src/utils/appUrl.ts` 的 `getAppBaseUrl` / `addAppBasePrefix`，不要随手拼接 `basePrefix`。这些 helper 会避免重复前缀，并让绝对 URL 保持原样。
- `$local_url` 已包含协议、域名和部署前缀；替换后不要再给结果加前缀。Vite 前缀插件只处理它识别的浏览器 URL 接收点，不会处理复制到剪贴板、显示在输入框、存入对象或经自定义组件传递的 URL；这些场景需要显式构造。

## 数据与错误

- 异步请求须有错误处理（`try/catch`、`.catch`、`onError` 等，与现有模式一致）。

## 弹窗与表单状态

- 弹窗、抽屉等临时容器组件在卸载时，必须显式清理表单数据和本地状态（如 `form.resetFields()`、loading、临时选择值），避免再次打开时回显旧数据。
- 注意 `form.setFieldsValue` 是增量更新：未传入的字段会保留原值。需要全量覆盖场景时，先重置表单（如 `form.resetFields()`）再设置新值。
- `antd` 的 `Collapse.Panel` 初始折叠时不会挂载内容。若面板内的 `Form.Item` / `Form.List` 需要参与校验、回填或提交，必须添加 `forceRender`，确保字段注册到 Form；纯展示内容无需添加。

## 样式与颜色

- 颜色、主题相关值使用 `src/theme/variable.css`（及现有主题体系）中的变量，避免魔法色值。

## Tailwind 与 Less 的分工

### 原则

1. **能直接用 Tailwind 表达的**（布局、间距、排版、圆角、常见交互态）→ 用 Tailwind。
2. **Tailwind 不划算或做不到的** → 少量 Less/CSS，选择器尽量收束在页面/模块根类名下。
3. **同一视觉属性**不要同时被 Tailwind 与 Less 争抢（避免难排查的覆盖问题）。

### 优先用 Tailwind

- 容器布局：`flex` / `grid` / `gap` / 内外边距 / 对齐。
- 业务界面：按钮、表单外观、文案层级、状态色（需与主题变量一致时，用已有 Tailwind 主题映射或 CSS 变量类，不硬编码色值）。
- 局部状态：`hover` / `focus` / `disabled` 等。
- 仅当前组件使用的展示类样式。

### 用 Less / 普通 CSS 更合适的情况

- 覆盖第三方组件内部结构（如 antd 深层节点、复杂表格头）。
- 全局或跨多页复用的 token、keyframes、无法用工具类清晰表达的动画。
- 强依赖复杂选择器（深层后代、兄弟组合、兼容向 hack 等）。

Less/CSS 侧要求：

- 选择器尽量局部化；嵌套不宜过深（**≤3 层**为宜）。
- 不复制一套与 Tailwind 等价的冗长规则。

### 实践技巧

- 可在 `className` 中使用 antd 定向写法（如 `[&_.ant-input-affix-wrapper]`）以减少裸 Less。
- 单处 `className` 过长时，抽成本地常量字符串或小组件，**不要**为此回到大段 Less。
- 改旧页面时优先**增量迁移**：先动当前需求触及的区块（如工具栏、列表行），再逐步收拢公共块。

### 自检

- 是否出现 Tailwind 与 Less **同时控制同一属性**？
- 是否新增了大段可被 Tailwind 替代的 Less？
- 明暗主题下视觉是否与现有变量体系一致？

## 测试

- 使用 Jest。
- 测试文件命名：`*.test.ts` / `*.test.tsx` 或 `*.spec.ts` / `*.spec.tsx`，与待测文件同目录或约定目录即可。
- 测试中的数据字面量优先使用 `as const` 收窄类型，防止字符串/数值被扩宽，在 IDE 中捕获拼写错误：
  ```typescript
  const input = { name: 'test', count: 1 } as const;
  ```
- 避免在测试数据中使用 `as any`。如测试数据与函数签名不匹配，优先用 `satisfies` 验证结构。
- 测试数据中如含 mock 函数（`jest.fn()`），不适合加 `as const`，保持原样。
- 不要在测试文件中定义与源码重复的本地类型/接口。

### 告警规则表单 E2E

- 修改告警规则新增/编辑表单的字段、默认值、校验、序列化或回填行为时，必须同步更新 `e2e/add-alert-rule/` 下的 config-driven E2E 用例。
- `e2e/add-alert-rule/configs/*.json` 是用例输入；配置中的有效字段应贯穿 normalizer、对应的 step/query handler 和 API 持久化断言。涉及编辑回显时，也要验证回填结果。不要静默跳过配置字段或为了通过测试而删减断言；确属 UI/API 转换的差异，应在 expected-value builder 中说明。
- 必须保证 `base`、`prometheus-v1`、`prometheus-v2`、`es-index`、`es-index-pattern` 和 `host` 这组核心回归用例可运行且通过。其他数据源配置也应在条件允许时维护和运行，但由于测试数据源或数据可能不稳定，属于尽力维护，不作为强制门槛。
- 改完后检查 Playwright 用例收集，并运行核心配置：`E2E_CONFIGS=base,prometheus-v1,prometheus-v2,es-index,es-index-pattern,host npm run e2e-test`；其他数据源配置在测试数据稳定时再运行。
