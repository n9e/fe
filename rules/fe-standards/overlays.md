> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。

# Drawer / Modal 禁止随意加 z-index

在 Drawer、Modal（含 `Modal.confirm` / `Modal.info` 等静态方法，以及包裹它们的组件）上**新增或提高** `zIndex` / CSS `z-index`，必须先向前端说明原因，并经过前端 Review。说不清楚为什么，就不允许加。

- 代码里**已经存在**的 z-index 可以先不动，不要借机批量改掉，也不要在旁边再叠一层新的。
- 嵌套浮层被挡住时，优先复用当前项目已提供的 `getContainer` / `LayerOverlayScope` / `LayerModal` / `LayerSubDrawer` / `layerConfirm` 挂到父层，不要靠抬高 z-index 压过父层。父层一旦高于默认 `1000`，挂到 `body` 的子弹层（默认 `1000`）就会被盖住。
- 新增或提高 z-index 时，PR 里必须写清：为什么默认叠层不够、会压过哪些已有浮层、为什么不能用容器嵌套。没有说明、未经前端 Review 的，不允许合入。
