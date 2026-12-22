import { test, expect } from '@playwright/test';

const routes = ['/alert-rules', '/alert-mutes', '/alert-subscribes'];
for (const dark of [false, true]) {
  test.describe(dark ? 'dark' : 'light', () => {
    for (const path of routes) {
      test(path, async ({ page }) => {
        test.setTimeout(90000);
        page.setDefaultTimeout(10000);
        const alert = path === '/alert-rules';
        const longGroup = dark && alert;
        const filters = { keyword: 'CPU', disabled: 0, datasourceIds: [7], ...(alert ? { severities: [1, 2], triggerType: 'threshold' } : {}) };
        const views = [
          { id: 1, name: 'Team CPU', filter: JSON.stringify({ businessGroupKey: 'group,42', filters }) },
          { id: 4, name: 'Missing group', filter: JSON.stringify({ businessGroupKey: 'group,42,99', filters }) },
          { id: 5, name: 'All groups', filter: JSON.stringify({ businessGroupKey: 'group,-2', filters: { keyword: '' } }) },
          { id: 2, name: 'Deleted source', filter: JSON.stringify({ businessGroupKey: '1', filters: { datasourceIds: [7, 99] } }) },
        ];
        await page.setViewportSize({ width: dark ? 1024 : 1440, height: 850 });
        await page.addInitScript((dark) => {
          localStorage.setItem('access_token', 'mock');
          localStorage.setItem('darkMode', String(dark));
          localStorage.setItem('n9e-dark-mode', dark ? '1' : '0');
        }, dark);
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.route('**/api/**', async (route) => {
          const url = new URL(route.request().url());
          const endpoint = url.pathname;
          if (endpoint === '/api/n9e-plus/license') {
            return route.fulfill({ json: { data: { plugins: ['prometheus'], expire: Math.floor(Date.now() / 1000) + 86400 * 90 }, err: '' } });
          }
          let dat: unknown = [];
          if (endpoint === '/api/n9e-plus/notification') dat = { items: [], total: 0 };
          if (endpoint.endsWith('/self/profile')) dat = { id: 1, username: 'tester', roles: ['Admin'], admin: true };
          if (endpoint.endsWith('/self/perms')) dat = routes;
          if (endpoint.endsWith('/busi-groups'))
            dat = [
              { id: 1, name: 'Default' },
              { id: 42, name: longGroup ? `${'Payments'.repeat(24)}-Web` : 'Pay-Web' },
            ];
          if (endpoint.endsWith('/datasource/brief')) dat = [{ id: 7, name: 'Prom', plugin_type: 'prometheus', is_default: true }];
          if (endpoint.endsWith('/busi-groups' + path)) {
            dat = ['CPU active', 'CPU inactive', 'Memory'].map((name, index) => ({
              id: index + 1,
              name,
              note: name,
              group_id: 42,
              cate: 'prometheus',
              prod: 'metric',
              append_tags: [],
              tags: [],
              rule_config: { queries: [] },
              severities: [1],
              datasource_ids: [7],
              disabled: index === 1 ? 1 : 0,
            }));
          }
          if (endpoint.endsWith('/user-groups')) dat = [{ id: 81, name: 'On call' }];
          if (endpoint.endsWith('/saved-views')) {
            if (route.request().method() === 'POST') {
              const saved = route.request().postDataJSON();
              views.push({ ...saved, id: 3 });
              dat = 3;
            } else if (url.searchParams.get('page') === path) dat = views;
          }
          if (endpoint.endsWith('/saved-view/3/favorite')) {
            Object.assign(views.find((v) => v.id === 3)!, { is_favorite: route.request().method() === 'POST' });
          }
          if (endpoint.endsWith('/saved-view/3')) {
            if (route.request().method() === 'PUT') Object.assign(views.find((v) => v.id === 3)!, route.request().postDataJSON());
            if (route.request().method() === 'DELETE')
              views.splice(
                views.findIndex((v) => v.id === 3),
                1,
              );
          }
          if (endpoint.endsWith('/site-info')) dat = '{}';
          await route.fulfill({ json: { dat, err: '' } });
        });
        await page.goto((process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8765') + path + '?page=3&ids=1&isLeaf=true');
        const select = page.locator('.n9e-view-select');
        await expect(select).toBeVisible({ timeout: 45000 });
        await expect(page.locator('body')).toHaveClass(dark ? /theme-dark/ : /theme-light/);
        const choose = async (name: string) => {
          await select.click();
          await page.locator('.ant-select-item-option').getByText(name, { exact: true }).click();
        };
        await choose('Team CPU');
        await expect(select).toContainText('Team CPU');
        await expect(page).toHaveURL(/ids=42&isLeaf=false$/);
        const readFilters = () => page.evaluate((path) => JSON.parse(sessionStorage.getItem(path.slice(1) + '-filter') || '{}'), path);
        const { keyword, ...rest } = filters;
        const searchKey = alert ? 'search' : 'query';
        expect(await readFilters()).toEqual({ ...rest, [searchKey]: keyword });
        await expect(page.locator('input[value="CPU"]')).toBeVisible();
        const table = page.locator('.ant-table-tbody').first();
        await expect(table).toContainText('CPU active');
        await expect(table).not.toContainText('CPU inactive');
        await expect(table).not.toContainText('Memory');
        const bounds = await select.evaluate((el) => {
          const { width, height, right } = el.getBoundingClientRect();
          const style = getComputedStyle(el.querySelector('.ant-select-selector')!);
          return { width, height, inViewport: right <= window.innerWidth, color: style.color, background: style.backgroundColor };
        });
        const toolbar = page.locator('.n9e-business-group-toolbar');
        await expect(toolbar.locator('.n9e-view-select')).toHaveCount(1);
        const panel = page.locator('.n9e-business-group-sidebar + .best-looking-scroll');
        await expect(panel).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        const groupCard = await page.locator('.n9e-biz-group-container').boundingBox();
        const viewBar = await toolbar.boundingBox();
        const filtersBar = await panel.locator(':scope > .flex.items-start').boundingBox();
        const ruleTable = await panel.locator(':scope > .fc-enhanced-table').boundingBox();
        const groupGap = groupCard!.y - viewBar!.y - viewBar!.height;
        expect(groupGap).toBe(8);
        expect(filtersBar!.y).toBe(viewBar!.y);
        expect(ruleTable!.y - filtersBar!.y - filtersBar!.height).toBeCloseTo(groupGap, 1);
        expect(bounds.width).toBeGreaterThan(100);
        expect(bounds.height).toBe(32);
        expect(bounds.inViewport).toBe(true);
        expect(bounds.color).not.toBe(bounds.background);
        const toggle = toolbar.locator('button[aria-expanded]');
        const view = toolbar.locator('.ant-input-group');
        const toggleBox = (await toggle.boundingBox())!;
        const viewBox = (await view.boundingBox())!;
        expect(toggleBox.x).toBeLessThan(viewBox.x);
        const tip = page.getByRole('tooltip').filter({ hasText: (await toggle.getAttribute('aria-label'))! });
        await toggle.hover();
        await expect(tip).toBeVisible();
        await toggle.click();
        await expect(page.getByRole('tooltip')).toHaveCount(0);
        expect(await toggle.evaluate((el) => el.matches(':hover'))).toBe(true);
        expect(await toggle.boundingBox()).toEqual(toggleBox);
        expect(await view.boundingBox()).toEqual(viewBox);
        await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0);
        await toggle.click();
        await expect(page.getByRole('tooltip')).toHaveCount(0);
        await page.mouse.move(0, 0);
        await toggle.click();
        // 让 Tooltip 和更多菜单的悬停延迟到期，验证鼠标不动时两者都不会弹出。
        await page.waitForTimeout(450);
        await expect(page.locator('.ant-dropdown:visible, .ant-tooltip:visible')).toHaveCount(0);
        await toggle.click();
        await page.mouse.move(0, 0);
        await toggle.hover();
        await expect(tip).toBeVisible();
        await toggle.press('Enter');
        await expect(toggle).toBeFocused();
        expect((await toggle.boundingBox())!.x).toBeLessThan((await view.boundingBox())!.x);
        await expect(page.locator('.n9e-business-group-sidebar--collapsed')).toHaveCSS('margin-bottom', '8px');
        await expect(select).toContainText('Team CPU');
        await expect(view).toHaveCSS('width', `${viewBox.width}px`);
        await expect(select).toHaveCSS('height', '32px');
        await expect(toggle).toHaveCSS('height', '32px');
        const collapsedBar = (await toolbar.boundingBox())!;
        const collapsedView = (await select.boundingBox())!;
        const dividerBottom = collapsedBar.y + collapsedBar.height;
        const dividerWidth = await toolbar.evaluate((el) => parseFloat(getComputedStyle(el).borderBottomWidth));
        expect(dividerWidth).toBe(1);
        expect(dividerBottom - dividerWidth - collapsedView.y - collapsedView.height).toBeCloseTo(8, 1);
        expect((await panel.boundingBox())!.y - dividerBottom).toBeCloseTo(8, 1);
        const selection = toolbar.locator('.n9e-business-group-header__selection');
        const groupName = (await selection.innerText()).trim();
        expect(groupName).not.toBe('');
        if (longGroup) {
          expect(await selection.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
          await expect(selection).toHaveCSS('text-overflow', 'ellipsis');
        }
        const selectionTip = page.getByRole('tooltip').filter({ hasText: groupName });
        await selection.hover();
        await expect(selectionTip).toBeVisible();
        await toolbar.hover({ position: { x: collapsedBar.width - 12, y: longGroup ? 2 : 16 } });
        await expect(selectionTip).toBeHidden();
        await page.keyboard.press('Space');
        await expect(toggle).toBeFocused();
        await expect(page.locator('.n9e-biz-group-container')).toBeVisible();
        await select.click();
        await page.locator('.ant-select-dropdown:visible .ant-btn-dashed').click();
        const dialog = page.getByRole('dialog');
        await dialog.locator('input#name').fill('My copy');
        const visibility = alert ? 0 : path === '/alert-mutes' ? 1 : 2;
        await dialog.locator('.ant-radio-wrapper').nth(visibility).click();
        if (visibility === 1) {
          await dialog.locator('.ant-select').click();
          await page.locator('.ant-select-item-option').getByText('On call', { exact: true }).click();
          await page.keyboard.press('Escape');
        }
        await dialog.locator('.ant-modal-footer .ant-btn-primary').click();
        await expect(select).toContainText('My copy');
        expect(views[views.length - 1]).toMatchObject({ page: path, public_cate: visibility, ...(visibility === 1 ? { gids: [81] } : {}) });
        expect(JSON.parse(views[views.length - 1].filter)).toMatchObject({ businessGroupKey: 'group,42', filters });
        await page.locator('input[value="CPU"]').fill('temporary');
        const more = page.locator('.ant-input-group').filter({ has: select }).locator('.anticon-more');
        await more.hover();
        await page.locator('.ant-dropdown:visible .anticon-reload').click();
        await expect(page.locator('input[value="CPU"]')).toBeVisible();
        await choose('Missing group');
        await expect(page.locator('.ant-message-warning').first()).toBeVisible();
        await expect(select).toContainText('My copy');
        await choose('Deleted source');
        await expect(page.locator('.ant-message-warning').last()).toBeVisible();
        await expect(select).toContainText('My copy');
        expect(await readFilters()).toEqual({ ...rest, [searchKey]: keyword });
        await select.hover();
        await select.locator('.ant-select-clear').click();
        await expect(page).toHaveURL(/ids=42&isLeaf=false$/);
        expect(await readFilters()).toEqual({ [searchKey]: '' });
        await expect(table).toContainText('CPU inactive');
        await expect(table).toContainText('Memory');
        await choose('All groups');
        await expect(page).toHaveURL(/ids=-2&isLeaf=false$/);
        await choose('My copy');
        await expect(table).toContainText('CPU active');
        await expect(table).not.toContainText('CPU inactive');
        await page.locator('input[value="CPU"]').fill('Memory');
        await page.locator('input[value="Memory"]').press('Enter');
        await expect(table).toContainText('Memory');
        await page.reload();
        await expect(page.locator('input[value="Memory"]')).toBeVisible({ timeout: 20000 });
        await expect(select).not.toContainText('My copy');
        // 共享组件的管理操作在一个页面验证，其他页面复用相同接口。
        if (alert && !dark) {
          await select.click();
          const copy = page.locator('.ant-select-item-option').filter({ hasText: 'My copy' });
          const favorite = copy.locator('.anticon-star');
          await favorite.click();
          await expect(favorite).toContainClass('text-amber-400');
          await favorite.click();
          await expect(favorite).not.toContainClass('text-amber-400');
          await copy.click();
          await page.locator('input[value="CPU"]').fill('Memory');
          await expect(table).toContainText('Memory');
          await more.hover();
          await page.locator('.ant-dropdown:visible .anticon-save').click();
          await expect.poll(() => JSON.parse(views[views.length - 1].filter).filters.keyword).toBe('Memory');
          await more.hover();
          await page.locator('.ant-dropdown:visible .anticon-delete').click();
          await page.locator('.ant-modal-confirm .ant-btn-primary').click();
          await expect(select).not.toContainText('My copy');
          expect(views.some((v) => v.id === 3)).toBe(false);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}
