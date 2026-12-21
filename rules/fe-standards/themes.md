> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。

# 样式改动须在明暗主题下都验证

改动 UI 或样式后，必须分别在暗色和亮色主题下验证，只验证一种主题不能算验证通过；无法验证某个主题时要明确说明，而不是默认没问题。

- 手动切换主题时先按下表设置 `localStorage`，再刷新并检查 `document.body.className`。`n9e-dark-mode` 的 `'3'` 和 `'2'` 优先于 `darkMode`。

  | 目标主题 | `darkMode`       | `n9e-dark-mode` | 刷新后的 `body` 类名           |
  | -------- | ---------------- | --------------- | ------------------------------ |
  | 暗色     | `'true'`         | `'1'`           | `theme-dark`                   |
  | 普通亮色 | `'false'` 或删除 | `'0'`           | `theme-light`                  |
  | 蓝色亮色 | `'false'`        | `'3'`           | `theme-light theme-light-blue` |
  | 金色亮色 | `'false'`        | `'2'`           | `theme-light theme-light-gold` |

- 主题文件用 `.theme-dark`、`.theme-light-blue`、`.theme-light-gold` 等类包裹 antd 规则。在同一层叠层且重要性相同的情况下，选择器优先级打平时，最终 CSS 中靠后的声明生效。本地开发与生产构建的样式顺序可能不同。
- 覆盖 antd 样式时使用页面作用域，并逐项核对命中同一元素、设置同一属性的主题规则，确保页面选择器的优先级更高。例如，覆盖 `.theme-dark .ant-alert` 的 `margin` 可用三类选择器 `.page-root .ant-alert.my-alert`。覆盖 `.theme-dark .ant-alert-with-description .ant-alert-icon` 的图标字号时，可用四类选择器 `.page-root .ant-alert.my-alert .ant-alert-icon`。
- 用 `getComputedStyle` 和 `getBoundingClientRect` 核对实际生效的样式和尺寸。可在 DevTools 中将页面样式放到主题样式之前，检查覆盖是否依赖声明顺序。
- 深色模式下额外检查输入框长度，避免输入框过宽、挤压相邻控件或打乱布局。
