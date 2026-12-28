> 本内容由前端规范仓库自动同步，禁止手动修改。下次同步将覆盖本地修改。

# 旧表格迁移至 EnhancedTable

仅用于将旧列表迁移到 EnhancedTable。适用范围、行操作分组和验收清单见[表格设计规范](./table.md)。

## 六步迁移

1. 替换普通 `Table` 为 `@/components/EnhancedTable`。保留 `rowKey`、原始列、自定义渲染、`rowSelection`、滚动、分页、加载、展开、排序过滤、`components` 和原有回调。
2. 删除手写操作列，改为 `rowActions` 和 `actionColumn`。保留原权限来源、条件项和只读状态。无权操作时依原设计隐藏或禁用。原本要隐藏整列操作的行可返回 `undefined`。权限检查不能因迁移而放宽。
3. 按表格设计规范第 7 节把特色操作映射到 `inline`，次级操作映射到 `menu`。危险项声明 `danger`，移除手写分割线。使用现有图标映射。只有组件支持时才使用 `collapsed`。保留已有业务弹窗或需要真实链接语义的操作时使用 `node`，核对键盘、中键和新窗口行为。
4. 形状一致时从 `@/components/EnhancedTable/columns` 复用 `tagsColumn`、`userColumn`、`dateColumn` 等助手。日期默认单行，明确需要双行且当前版本支持时再启用 `multiline`。状态或级别可复用语义色 `Tags`，启用列检查 `getEnabledStatusColumn`。复杂列保留手写渲染。
5. 备注使用有界宽度的 `EllipsisText`。依实际需求处理横滚与固定列。保留列内展开、链接、筛选、用户列昵称和时间单位。
6. 删除未使用的 `Table`、`Dropdown`、`Menu`、`MoreOutlined` 和旧 `TableActionDropdown`。复用已存在的国际化词条和项目格式化方式，按表格设计规范第 11 节复查。

## 组合示例

以下片段假设页面已提供数据、翻译、权限和业务回调。示例中的运行、编辑和删除仅适用于已有这些能力的列表。

```tsx
<EnhancedTable
  {...tableProps}
  rowKey='id'
  columns={[
    ...businessColumns,
    dateColumn({ title: updatedLabel, dataIndex: 'updated_at', unix: true, width: 160 }),
    {
      title: t('common:table.note'),
      dataIndex: 'description',
      render: (value) => <EllipsisText style={{ maxWidth: 280 }} text={value} />,
    },
  ]}
  actionColumn={{ title: t('common:table.operations') }}
  rowActions={(row) => ({
    inline: [{ key: 'run', icon: 'run', text: runLabel, visible: canRun(row), onClick: () => run(row) }],
    menu: [
      { key: 'edit', icon: 'edit', text: t('common:btn.edit'), visible: canEdit(row), onClick: () => edit(row) },
      {
        key: 'delete',
        icon: 'delete',
        text: t('common:btn.delete'),
        danger: true,
        visible: canDelete(row),
        disabled: isLocked(row),
        tooltip: isLocked(row) ? lockedReason : undefined,
        onClick: () => Modal.confirm({ title: t('common:confirm.delete'), onOk: () => remove(row) }),
      },
    ],
  })}
/>
```

## 验证边界

- 查看当前仓库实际的组件导出、类型、图标映射和主题入口。单表迁移不覆盖公共组件、主题、构建配置或全局词条。公共能力不足时写明影响、所需改动和未完成的验收项。
- 修改编译期主题变量或新增 Less 引用后重启开发服务。核对暗色、亮色下的表头、固定列、菜单、禁用提示和分页。验收仅依据实际已验证的表现。
- 对目标文件扫描 `<Table`、`TableActionDropdown`、列级 `ellipsis` 残留，区分应迁移与明确排除的表。保留行类型约束。遵循项目测试约定，只有用户明确要求时才运行全量类型检查。
