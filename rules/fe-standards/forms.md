> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。

# 表单状态与折叠面板

- 关闭 Modal、Drawer 等临时容器时，显式调用 `form.resetFields()` 并清理加载状态、临时选中项等局部状态，重新打开时不得残留上次数据。
- `form.setFieldsValue()` 是增量更新。切换编辑对象或完整回填表单时，先 `form.resetFields()`，再 `form.setFieldsValue()`，避免旧对象独有的字段被带入。
- Ant Design 的 `Collapse.Panel` 初始折叠时不挂载内容。如果内部 `Form.Item` 或 `Form.List` 需要校验、回填或提交，给面板加 `forceRender` 确保注册。纯展示内容不需要。
