import { expect, type Page } from '@playwright/test';

import { antFormItem, fillAntFormItemInput, fillAntFormItemTags, selectAntFormItemOption } from '../../helpers';
import type { AiTap } from '../../types';
import type { NormalizedAlertRuleConfig } from '../types';

/**
 * 填写基础配置步骤：规则名称、业务组、备注、附加标签。
 */
export async function fillBasicStep(page: Page, uiConfig: NormalizedAlertRuleConfig, aiTap: AiTap) {
  // 规则名称
  await fillAntFormItemInput(page, '规则名称', uiConfig.name);

  // 业务组
  if (
    !(await page
      .getByText(uiConfig.groupName)
      .isVisible()
      .catch(() => false))
  ) {
    await selectAntFormItemOption(aiTap, '业务组', uiConfig.groupName);
  }

  // 备注
  if (uiConfig.note) {
    await fillAntFormItemInput(page, '备注', uiConfig.note);
  }

  const tags = uiConfig.appendTagStrings;
  if (tags.length > 0) {
    // 先填入临时值，再原位修改。最终顺序和值仍按原配置做 API 回查。
    const index = Math.floor(tags.length / 2);
    const original = tags[index] + '_draft';
    await fillAntFormItemTags(
      page,
      '附加标签',
      tags.map((tag, i) => (i === index ? original : tag)),
    );
    const field = antFormItem(page, '附加标签');
    await field.getByRole('button', { name: original, exact: true }).dblclick();
    const editor = field.getByRole('textbox');
    await expect(editor).toHaveValue(original);
    await editor.fill(tags[index]);
    await editor.press('Enter');
    await expect(field.locator('.ant-tag')).toHaveText(tags);
  }
}
