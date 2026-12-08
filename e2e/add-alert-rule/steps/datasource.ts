import { expect, type Page, Locator } from '@playwright/test';

import type { NormalizedAlertRuleConfig } from '../types';

/** 选择数据源类型按钮。 */
async function selectDatasourceCate(page: Page, cateName: string) {
  const cateOption = page.getByRole('radio', { name: cateName, exact: true });
  await expect(cateOption, `datasource cate option "${cateName}"`).toBeVisible({ timeout: 5000 });
  await cateOption.click();
}

/** 按名称选择数据源。选项还显示类型和默认标记，过滤结果也可能包含多个同前缀的实例。 */
export async function selectAntSelectMultipleOption(page: Page, select: Locator, optionText: string) {
  const selection = select.locator('.ant-select-selection-item').getByText(optionText, { exact: true });
  if (await selection.isVisible()) return;

  const input = select.getByRole('combobox');
  await select.locator('.ant-select-selector').click();
  await input.fill(optionText);
  const dropdown = page.locator('.ant-select-dropdown:visible');
  await dropdown.locator('.ant-select-item-option').getByText(optionText, { exact: true }).click();
  await expect(selection, `selected option ${optionText}`).toBeVisible();
  await input.press('Escape');
}

export async function fillDatasourceStep(page: Page, uiConfig: NormalizedAlertRuleConfig) {
  // 选择数据源类型（cate），Prometheus 是默认值无需切换
  if (uiConfig.cate !== 'prometheus') {
    await selectDatasourceCate(page, uiConfig.cateName);
  }
  await expect(page.getByText(uiConfig.cateName).first()).toBeVisible();

  // Host rules do not select datasource instances; their target filters live in rule_config.queries.
  if (uiConfig.cate === 'host') return;

  // 数据源筛选 — match type, op, datasource values
  const datasourceQuery = uiConfig.datasourceQueries[0];
  await expect(page.getByText(datasourceQuery.matchTypeName).first()).toBeVisible();
  await expect(page.getByText(datasourceQuery.opName).first()).toBeVisible();
  for (const datasourceName of datasourceQuery.datasourceNames) {
    const datasourceValuesSelect = page.locator('[data-section-key="datasource"] .ant-select-multiple').first();
    await expect(datasourceValuesSelect, 'datasource values select').toBeVisible();
    await selectAntSelectMultipleOption(page, datasourceValuesSelect, datasourceName);
  }
}
