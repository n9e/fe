> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。

# 详情页 Tabs 布局规范

- 详情页的 Tabs 采用紧凑布局，不直接使用 Ant Design Tabs 的默认间距。
- Tab 导航项统一使用 `margin: 0`、`padding: 12px 20px`；`.ant-tabs-tab-btn` 和自定义 Tab label 使用 `line-height: 1`，图标设为 `display: block; flex-shrink: 0`，图标与文字间距为 `8px`。
- Tab 导航条相对页面内容区左右保留 `16px`。如果 `PageLayout` 内容区仍有默认 `12px` padding，可仅对导航条使用 `margin-top/right/left: -12px` 和 `padding: 0 16px` 抵消；如果页面容器已经清除了 padding，则不得再次负边距补偿。
- 普通内容 Tab（概览、运行时、错误等）必须保留导航条与内容之间的 `16px` 间距，不得为了某个贴边页面全局清除 `.ant-tabs-nav` 的下边距。
- 左右分栏、全高滚动等确实需要贴边的 Tab（例如接口、Traces）应通过页面局部 modifier class 单独处理：导航条 `margin-bottom: 0`，内容容器按外层 padding 做水平负边距；不得影响其他 Tab。
- Tabs 样式必须挂在页面自己的作用域 class 下，禁止新增全局 `.ant-tabs*` 覆盖。右侧时间范围等 `tabBarExtraContent` 应与页面右边缘保持同样的 `16px` 视觉间距。
