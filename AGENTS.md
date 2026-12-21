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

## Log explorer UX work

- All optimizations and fixes for the current `/log/explorer` UX task must be made on `feat/log-explorer-ux`. Check the branch before editing; do not perform this task on `main`, `pre`, or another branch.
- Shared background and regression requirements: [docs/log-explorer-ux.md](docs/log-explorer-ux.md). Change source files in `fe`, then sync to the generated `fe-merge-dev` workspace.
- Sync with `../dev-frontend.sh sync-srm`; do not directly rsync the Doris Query or LogsViewer files over generated output. Enterprise integration injects AI toolbar/row actions into those files, and a raw source copy removes those entry points. Verify both AI entries after syncing. For the current download-button dependency, copy `components/LogDownload/DownloadModal/index.tsx` from `../.worktrees/n9e-plus-fe-log-explorer-ux` into the ignored local `fe/src/plus/` integration cache before syncing, and into generated `src/plus/` if already running. Otherwise the background watcher copies the older cached component back over the new API. The canonical change remains in the plus feature worktree; never commit this ignored cache.

- Sync all changed plus adapter paths from the feature worktree into the ignored `src/plus` cache before `sync-srm`, not only the download component.
- `sync-srm` intentionally excludes integrated base files such as `src/utils/request.tsx`. Changes to those files require a full integration refresh before acceptance; a successful incremental sync alone does not prove that new exports reached the generated workspace. After a full sync copies the primary plus checkout, restore this task's changed plus adapter/component files from its canonical feature worktree into the ignored cache and run `sync-srm` again. Never patch generated files directly.

- Before pushing changes to FieldsList, field statistics/stacking providers, or filter editors, run `node --max-old-space-size=8192 scripts/check-log-explorer-types/index.js --with-plus` against the integrated source (or pass its workspace directory). Refresh the ignored plus cache from the canonical feature worktree first. This uses production TypeScript options, includes TSX tests and ambient declarations, and checks component/callback contracts; transpile-only Jest or `transpileModule` does not provide this assurance. The production config excludes `*.test.ts` but still compiles `*.test.tsx`; do not work around test fixture errors by disabling their checks.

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
