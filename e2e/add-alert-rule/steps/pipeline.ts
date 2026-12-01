import { expect, type Page } from '@playwright/test';

import { BASE_URL } from '../../fixture';
import { selectAntSelectOption } from '../../helpers';
import type { AiTap, AiWaitFor } from '../../types';
import type { NormalizedAlertRuleConfig, NormalizedRelabelConfig } from '../types';
import { openFormNgSection } from '../helpers';

async function selectPipeline(page: Page, pipelineName: string) {
  await page.getByRole('button', { name: /选择已有处理器/ }).click();
  const menu = page.locator('.ant-dropdown:not(.ant-dropdown-hidden)').last();
  await expect(menu, `pipeline dropdown for ${pipelineName}`).toBeVisible();
  await menu.getByText(pipelineName, { exact: true }).click();
  await expect(page.getByText(pipelineName).first(), `selected pipeline ${pipelineName}`).toBeVisible();
}

async function saveRuleAndCheckPipelines(page: Page, groupId: number, ruleId: number, headers: Record<string, string>, expected: Record<string, unknown>[]) {
  const [saved] = await Promise.all([
    page.waitForResponse((res) => res.request().method() === 'PUT' && new URL(res.url()).pathname.endsWith(`/busi-group/${groupId}/alert-rule/${ruleId}`)),
    page.getByRole('button', { name: /^保\s*存$/ }).click(),
  ]);
  expect(saved.ok()).toBeTruthy();
  expect((await saved.json()).err).toBeFalsy();
  expect(saved.request().postDataJSON().pipeline_configs).toMatchObject(expected);
  const rule = await page.request.get(`${BASE_URL}/api/n9e/alert-rule/${ruleId}`, { headers });
  expect(rule.ok()).toBeTruthy();
  expect((await rule.json()).dat.pipeline_configs).toMatchObject(expected);
}

/** 检查已有规则的空处理器编辑器，再添加、更新处理器并回读整条规则。 */
export async function assertInlineProcessorSave(page: Page, groupId: number, ruleId: number) {
  const section = await openFormNgSection(page, 'pipeline', '事件处理');
  const saveProcessor = section.getByRole('button', { name: '保存处理器', exact: true });
  const saveRule = page.getByRole('button', { name: /^保\s*存$/ });
  const headers = { Authorization: `Bearer ${await page.evaluate(() => localStorage.getItem('access_token'))}` };
  let workflowId: number | undefined;

  const addProcessor = section.getByRole('button', { name: /添加处理器/ });
  await expect(addProcessor).toBeVisible();
  await expect(saveProcessor).toBeDisabled();
  await expect(section.getByRole('switch')).not.toBeChecked();
  await saveRuleAndCheckPipelines(page, groupId, ruleId, headers, []);

  await page.goto(`${BASE_URL}/alert-rules/edit/${ruleId}`);
  await openFormNgSection(page, 'pipeline', '事件处理');
  await addProcessor.click();
  try {
    for (const [typ, label] of [
      ['event_update', '事件更新'],
      ['callback', 'Webhook 回调'],
    ]) {
      const url = `https://example.invalid/${typ}`;
      const workflowName = `e2e-inline-${ruleId}-${typ}`;
      await selectAntSelectOption(page, section.getByRole('combobox', { name: /类型/ }), label);
      const urlInput = section.getByRole('textbox', { name: /URL$/ });
      await urlInput.fill(url);
      await expect(saveProcessor).toBeEnabled();
      await saveRule.click();
      await expect(page.getByText('处理器配置未保存', { exact: true })).toBeVisible();

      await saveProcessor.click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox').fill(workflowName);
      const method = workflowId === undefined ? 'POST' : 'PUT';
      const [saved] = await Promise.all([
        page.waitForResponse((res) => res.request().method() === method && new URL(res.url()).pathname.endsWith('/event-pipeline')),
        dialog.getByRole('button', { name: /确\s*定/ }).click(),
      ]);
      const body = await saved.json();
      if (method === 'POST') workflowId = body.dat?.id ?? body.dat;
      expect(saved.ok()).toBeTruthy();
      expect(body.err).toBeFalsy();
      expect(typeof workflowId).toBe('number');
      // 每次保存使用新名称，等引用标签刷新后再检查按钮，避免在接口回填前提前通过。
      await expect(section.getByText(workflowName, { exact: false })).toBeVisible();
      await expect(saveProcessor).toBeDisabled();
      const workflow = await page.request.get(`${BASE_URL}/api/n9e/event-pipeline/${workflowId}`, { headers });
      expect((await workflow.json()).dat).toMatchObject({ name: workflowName, processors: [{ typ, config: { url, timeout: 10000 } }] });

      await urlInput.fill(url + '/changed');
      await expect(saveProcessor).toBeEnabled();
      await urlInput.fill(url);
      await expect(saveProcessor).toBeDisabled();
    }

    await saveRuleAndCheckPipelines(page, groupId, ruleId, headers, [{ pipeline_id: workflowId, enable: true }]);
  } finally {
    if (typeof workflowId === 'number') {
      const removed = await page.request.delete(`${BASE_URL}/api/n9e/event-pipelines`, { headers, data: { ids: [workflowId] } });
      expect(removed.ok()).toBeTruthy();
      expect((await removed.json()).err).toBeFalsy();
    }
  }
}

async function fillRelabelConfig(page: Page, relabel: NormalizedRelabelConfig, index: number) {
  const list = page.locator('.n9e-alert-relabel-list');
  await expect(list, 'Relabel list').toBeVisible();
  await list.getByRole('button').last().click();

  const item = page.locator('.n9e-alert-relabel-item').nth(index);
  await expect(item, `Relabel item ${index}`).toBeVisible();

  if (
    !(await item
      .locator('.ant-select-selection-item')
      .filter({ hasText: relabel.action })
      .isVisible()
      .catch(() => false))
  ) {
    await selectAntSelectOption(page, item.getByRole('combobox', { name: /^action$/ }), relabel.action);
  }
  await item.getByRole('textbox', { name: /target_label/ }).fill(relabel.targetLabel);
  await item.getByRole('textbox', { name: /replacement/ }).fill(relabel.replacement);
  await item.getByRole('textbox', { name: /separator/ }).fill(relabel.separator);
  await item.getByRole('textbox', { name: /regex/ }).fill(relabel.regex);

  const sourceLabels = item.getByRole('combobox', { name: /source_labels/ });
  for (const label of relabel.sourceLabels) {
    await sourceLabels.click();
    await sourceLabels.fill(label);
    await page.keyboard.press('Enter');
    await expect(item.getByText(label).first(), `source label ${label}`).toBeVisible();
  }
}

async function addAnnotation(page: Page, key: string, value: string, index: number) {
  const pipelineSection = page.locator('[data-section-key="pipeline"]');
  // 附加信息标题所在的 ant-space 容器内的加号图标（PlusCircleOutlined → .anticon-plus-circle）
  const annotationsSpace = pipelineSection
    .getByText('附加信息', { exact: true })
    .locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " ant-space ")][1]');
  const addIcon = annotationsSpace.locator('.anticon-plus-circle').first();
  await expect(addIcon, 'annotations add icon').toBeVisible();
  await addIcon.click();
  const combobox = pipelineSection.locator(`xpath=(.//*[normalize-space(.)="附加信息"]/following::*[@role="combobox"])[${index + 1}]`);
  await expect(combobox, `annotation key ${index}`).toBeVisible();
  await combobox.fill(key);
  await page.keyboard.press('Enter');

  const textarea = pipelineSection.locator(`xpath=(.//*[normalize-space(.)="附加信息"]/following::textarea)[${index + 1}]`);
  await expect(textarea, `annotation value ${index}`).toBeVisible();
  await textarea.fill(value);
}

/**
 * 填写事件处理卡片步骤：选择事件处理器、填写 Relabel 配置、填写附加信息（annotations）。
 *
 * 仅在 uiConfig.pipelineNames 或 eventRelabelConfigs 或 annotations 有内容时执行。
 */
export async function fillPipelineStep(page: Page, uiConfig: NormalizedAlertRuleConfig, _aiTap: AiTap, _aiWaitFor: AiWaitFor) {
  const hasPipeline = uiConfig.pipelineNames.length > 0;
  const hasRelabel = uiConfig.eventRelabelConfigs.length > 0;
  const hasAnnotations = Object.keys(uiConfig.annotations).length > 0;

  if (!hasPipeline && !hasRelabel && !hasAnnotations) {
    // 无事件处理配置，跳过此步骤
    return;
  }

  await openFormNgSection(page, 'pipeline', '事件处理');

  // 选择事件处理器
  if (hasPipeline) {
    for (const pipelineName of uiConfig.pipelineNames) {
      await selectPipeline(page, pipelineName);
    }
  }

  if (hasRelabel) {
    const pipelineSection = page.locator('[data-section-key="pipeline"]');
    const relabelTitle = pipelineSection.getByText('事件 Relabel', { exact: true }).filter({ visible: true }).last();
    if (await relabelTitle.isVisible().catch(() => false)) {
      await relabelTitle.click();
      for (const [index, relabel] of uiConfig.eventRelabelConfigs.entries()) {
        await fillRelabelConfig(page, relabel, index);
      }
    }
    // Add page does not render this section unless initialValues already has relabel config.
  }

  // 填写附加信息 (annotations)
  if (hasAnnotations) {
    for (const [index, annotation] of uiConfig.annotationEntries.entries()) {
      if (!annotation.value) continue;
      await addAnnotation(page, annotation.key, annotation.value, index);
    }
  }
}
