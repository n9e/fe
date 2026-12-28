# Codex Instructions

- After making code changes, do not run `npm run build` or `npx tsc` unless the user explicitly asks for it.
- If verification is useful, prefer lighter checks that are relevant to the changed files, or ask before running expensive project-wide commands.
- After modifying source files, run `./node_modules/.bin/prettier --write` on the changed files and verify them with `./node_modules/.bin/prettier --check` before delivery. Follow `.prettierrc.json`; do not leave formatting-only violations in changed files.
- Prefer native type-checking APIs over lodash for type narrowing: use `Array.isArray` instead of `_.isArray`, `typeof x === 'number'` instead of `_.isNumber`, `x == null` instead of `_.isNil`, etc. Lodash type guard functions are not recognized by TypeScript when `@types/lodash` is unavailable, leaving `unknown` types un-narrowed.

## Pull requests

- Both the title and description of every pull request must be in English.

## Subrepository

- In project conversations and tasks, “subrepository” or “subrepo” refers by default to `src/plus/` under the `fe` root, the separate `n9e-plus-fe` Git repository. Run Git commands for the subrepository in `src/plus/`. From the `fe` root, for example, run `git -C src/plus status`. Use the location specified by the task if it explicitly names a different repository or workspace.

## Alert rule form E2E

- When changing alert-rule form fields, defaults, validation, serialization, or edit-time restoration, update the config-driven E2E coverage under `e2e/add-alert-rule/` in the same change.
- Keep each meaningful non-default field in the JSON config, normalization, UI step/query handler, and persisted API assertions. Do not weaken or remove assertions just to make a test pass; document real UI/API transformations in the expected-value builder.
- The required regression set is `base`, `prometheus-v1`, `prometheus-v2`, `es-index`, `es-index-pattern`, and `host`; keep these cases runnable and passing when changing alert-rule forms or shared E2E behavior. Other datasource configs should be maintained and run when practical, but are best-effort because their test datasource instances or data may be unstable, and are not mandatory gates.
- After changing the coverage, verify test collection and run the required configs with `E2E_CONFIGS=base,prometheus-v1,prometheus-v2,es-index,es-index-pattern,host npm run e2e-test`. Run additional affected datasource configs when their test data is stable.

<!-- FE-STANDARDS:START -->

## 前端产品规范

> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。版本 `4e6e125adb08`。

修改前必须阅读并遵循所有相关主题。整个 `rules/fe-standards/` 目录由同步程序维护，项目补充要求写在标记区外。

- [页面设计审查、视觉对齐与新页面搭建](rules/fe-standards/cat-ui-rule.md)
- [页面视觉与通用交互](rules/fe-standards/design-system.md)
- [新增、修改、迁移或审查表格时必读](rules/fe-standards/table.md)
- [旧表格迁移至 EnhancedTable 时加读](rules/fe-standards/table-migration.md)
- [页面、选择器与 Tooltip](rules/fe-standards/page.md)
- [UI 与样式（明暗主题都须验证）](rules/fe-standards/themes.md)
- [详情页 Tabs](rules/fe-standards/tabs.md)
- [Drawer、Modal 与浮层层级](rules/fe-standards/overlays.md)
- [表单回填、重开与折叠面板](rules/fe-standards/forms.md)
- [路由跳转、分享链接与部署前缀](rules/fe-standards/routing.md)
- [日志检索与数据源适配](rules/fe-standards/log-explorer.md)

<!-- FE-STANDARDS:END -->
