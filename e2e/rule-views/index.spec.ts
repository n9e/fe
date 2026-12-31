import { test, expect } from '@playwright/test';

const routes = ['/alert-rules', '/alert-mutes', '/alert-subscribes', '/dashboards'];
for (const dark of [false, true]) {
  test.describe(dark ? 'dark' : 'light', () => {
    for (const path of routes) {
      test(path, async ({ page }) => {
        test.setTimeout(90000);
        page.setDefaultTimeout(10000);
        const alert = path === '/alert-rules';
        const dashboard = path === '/dashboards';
        const visibleColumns = [alert || dashboard ? 'name' : 'note', 'update_at'];
        const localColumns = [...visibleColumns, 'update_by', 'retired_column'];
        const columnKey = dashboard
          ? 'dashboard_columns_configs'
          : alert
          ? 'alertRules_columns_configs'
          : path === '/alert-mutes'
          ? 'alert_mutes_columns_configs'
          : 'alert_subscribes_columns_configs_01';
        const readColumns = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), columnKey);
        const longGroup = dark && alert;
        const filters = dashboard ? { keyword: 'CPU' } : { keyword: 'CPU', disabled: 0, datasourceIds: [7], ...(alert ? { severities: [1, 2], triggerType: 'threshold' } : {}) };
        const views = [
          { id: 1, name: 'Team CPU', filter: JSON.stringify({ businessGroupKey: 'group,42', filters, visibleColumns, businessGroupSearch: 'pay' }) },
          ...(dashboard
            ? [
                { id: 8, name: 'Null JSON', filter: 'null' },
                { id: 9, name: 'Broken JSON', filter: '{invalid' },
                { id: 7, name: 'Invalid filters', filter: JSON.stringify({ businessGroupKey: '1', businessGroupSearch: 'bad', visibleColumns: [], filters: { keyword: 123 } }) },
              ]
            : []),
          { id: 6, name: 'Public boards', filter: JSON.stringify({ businessGroupKey: 'group,-1', filters: { keyword: 'Memory', publicGroupIds: [42] } }) },
          { id: 4, name: 'Missing group', filter: JSON.stringify({ businessGroupKey: 'group,42,99', filters }) },
          { id: 5, name: 'All groups', filter: JSON.stringify({ businessGroupKey: 'group,-2', filters: { keyword: '' } }) },
          { id: 2, name: 'Deleted source', filter: JSON.stringify({ businessGroupKey: '1', filters: { datasourceIds: [7, 99] } }) },
        ];
        await page.setViewportSize({ width: dark ? 1024 : 1440, height: 850 });
        await page.addInitScript(
          ({ dark, columnKey, localColumns }) => {
            if (!localStorage.getItem(columnKey)) localStorage.setItem(columnKey, JSON.stringify(localColumns));
            localStorage.setItem('access_token', 'mock');
            localStorage.setItem('darkMode', String(dark));
            localStorage.setItem('n9e-dark-mode', dark ? '1' : '0');
          },
          { dark, columnKey, localColumns },
        );
        let releaseGroups: () => void;
        const groupsResponse = new Promise<void>((resolve) => {
          releaseGroups = resolve;
        });
        let firstGroupRequest = true;
        const isAllGroups = (url: URL) => url.pathname.endsWith('/busi-groups') && url.searchParams.get('all') === 'true';
        let failPublicRequest: () => void;
        const publicResponse = new Promise<void>((resolve) => {
          failPublicRequest = resolve;
        });
        let failNextPublicRequest = true;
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
          if (endpoint.endsWith('/self/perms')) dat = [...routes, '/public-dashboards'];
          if (dashboard && isAllGroups(url) && firstGroupRequest) {
            firstGroupRequest = false;
            await groupsResponse;
            if (dark) return route.fulfill({ json: { err: 'Test group list failure' } });
          }
          if (endpoint.endsWith('/busi-groups'))
            dat = [
              { id: 1, name: 'Default' },
              { id: 42, name: longGroup ? `${'Payments'.repeat(24)}-Web` : 'Pay-Web' },
            ];
          if (endpoint.endsWith('/datasource/brief')) dat = [{ id: 7, name: 'Prom', plugin_type: 'prometheus', is_default: true }];
          if (dashboard && /\/(public-)?boards$/.test(endpoint)) {
            if (endpoint.endsWith('/public-boards') && failNextPublicRequest) {
              failNextPublicRequest = false;
              await publicResponse;
              return route.fulfill({ json: { err: 'Test public dashboard load failure' } });
            }
            dat = ['CPU active', 'Memory'].map((name, i) => ({ id: i + 1, group_id: 42, name, tags: 'test' }));
          } else if (endpoint.endsWith('/busi-groups' + path)) {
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
        await page.goto((process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8765') + path + (dashboard ? '?__page' : '?page') + '=3&ids=1&isLeaf=true');
        const select = page.locator('.n9e-view-select');
        await expect(select).toBeVisible({ timeout: 45000 });
        await expect(page.locator('body')).toHaveClass(dark ? /theme-dark/ : /theme-light/);
        const choose = async (name: string) => {
          await select.click();
          await page.locator('.ant-select-item-option').getByText(name, { exact: true }).click();
        };
        const actions = page.locator('.best-looking-scroll .flex.items-start > .shrink-0');
        if (alert || dashboard) {
          const buttons = actions.locator('button');
          await expect(buttons).toHaveCount(4);
          for (const [index, icon] of [undefined, 'ellipsis', 'import', 'settings-2'].entries()) {
            const button = buttons.nth(index);
            if (icon) await expect(button.locator('svg.lucide-' + icon)).toBeVisible();
            await expect(button).toHaveAccessibleName(/.+/);
            await expect(button).toHaveCSS('height', '32px');
          }
          const boxes = await buttons.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()));
          expect(boxes[2].left - boxes[1].right).toBeCloseTo(8, 1);
          expect(boxes[3].left - boxes[2].right).toBeCloseTo(8, 1);
          const importLabel = await buttons.nth(2).getAttribute('aria-label');
          await buttons.nth(2).click();
          const modal = page.getByRole('dialog');
          await expect(modal.getByRole('tab').first()).toBeVisible();
          await modal.locator('.ant-modal-close').click();
          await expect(modal).toBeHidden();
          await buttons.nth(1).click();
          const menu = page.locator('.ant-dropdown:visible .ant-dropdown-menu');
          await expect(menu).toBeVisible();
          await expect(menu.getByText(importLabel!, { exact: true })).toHaveCount(0);
          await page.mouse.click(1, 1);
          await expect(menu).toBeHidden();
        }
        const headers = page.locator('.ant-table-thead:visible').first().locator('th');
        await choose('Team CPU');
        await expect(select).toContainText('Team CPU');
        await expect(page.locator('input[value="CPU"]')).toBeVisible();
        const savedCount = await headers.count();
        if (dashboard) {
          // 视图先到，公开业务组仍在请求中。普通视图可用，切换到受影响的视图时保留当前选择。
          const previousUrl = page.url();
          await choose('Public boards');
          await expect(page.locator('.ant-message-info').first()).toBeVisible();
          await expect(select).toContainText('Team CPU');
          await expect(page).toHaveURL(previousUrl);
          const waitForGroups = () => page.waitForResponse((res) => isAllGroups(new URL(res.url())));
          const initialGroups = waitForGroups();
          releaseGroups!();
          await initialGroups;
          if (dark) {
            await choose('Public boards');
            await expect(page.locator('.ant-message-warning').first()).toBeVisible();
            await expect(select).toContainText('Team CPU');
            await expect(page).toHaveURL(previousUrl);
            const retriedGroups = waitForGroups();
            await page.locator('.dashboards-v2 .reload-icon').click();
            await retriedGroups;
          }
        }
        expect(await readColumns()).toEqual(localColumns);
        await select.hover();
        await select.locator('.ant-select-clear').click();
        await expect(headers).toHaveCount(savedCount + 1);
        expect(await readColumns()).toEqual(localColumns);
        await choose('Team CPU');
        await expect(headers).toHaveCount(savedCount);
        if (alert || dashboard) await expect(actions.locator('svg.lucide-import')).toHaveCount(0);
        await expect(select).toContainText('Team CPU');
        await expect(page).toHaveURL(/ids=42&isLeaf=false$/);
        const groupSearch = page.locator('.n9e-biz-group-container-group-search input');
        await expect(groupSearch).toHaveValue('pay');
        await expect(page.locator('.n9e-biz-group-container')).not.toContainText('Default');
        const readFilters = () =>
          dashboard
            ? page.evaluate(() => ({ query: sessionStorage.getItem('n9e_dashboard_search') }))
            : page.evaluate((path) => JSON.parse(sessionStorage.getItem(path.slice(1) + '-filter') || '{}'), path);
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
        const filtersBar = await panel.locator('.flex.items-start').first().boundingBox();
        const ruleTable = await panel.locator('.fc-enhanced-table').first().boundingBox();
        // The alert rules page starts with its metrics, the others with the toolbar.
        const firstRegion = alert ? await panel.locator('button[aria-pressed]').first().locator('..').boundingBox() : filtersBar;
        const groupGap = groupCard!.y - viewBar!.y - viewBar!.height;
        expect(groupGap).toBe(8);
        expect(firstRegion!.y).toBe(viewBar!.y);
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
        await groupSearch.fill('WEB');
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
        const savedFilter = JSON.parse(views[views.length - 1].filter);
        expect(savedFilter).toMatchObject({ businessGroupKey: 'group,42', filters, businessGroupSearch: 'WEB' });
        expect(savedFilter.visibleColumns).toEqual(visibleColumns);
        const dot = toolbar.locator('.ant-badge-dot:visible');
        await expect(dot).toHaveCount(0);
        await panel.locator('button:has(svg.lucide-settings-2)').click();
        await page.locator('.table-column-select-item:not(.select-all-item) label:has(input:checked)').last().click();
        await groupSearch.click();
        await expect(headers).toHaveCount(savedCount - 1);
        await expect(dot).toHaveCount(1);
        const manualColumns = [visibleColumns[0]];
        expect(await readColumns()).toEqual(manualColumns);
        await groupSearch.fill('Default');
        await page.locator('input[value="CPU"]').fill('temporary');
        const more = page.locator('.ant-input-group').filter({ has: select }).locator('.anticon-more');
        await more.hover();
        await page.locator('.ant-dropdown:visible .anticon-reload').click();
        await expect(page.locator('input[value="CPU"]')).toBeVisible();
        await expect(groupSearch).toHaveValue('WEB');
        await expect(headers).toHaveCount(savedCount);
        await expect(dot).toHaveCount(0);
        expect(await readColumns()).toEqual(manualColumns);
        if (dashboard) {
          const previousUrl = page.url();
          for (const name of ['Null JSON', 'Broken JSON', 'Invalid filters']) {
            await choose(name);
            const warning = page.locator('.ant-message-warning').first();
            await expect(warning).toBeVisible();
            await expect(select).toContainText('My copy');
            await expect(page).toHaveURL(previousUrl);
            await expect(groupSearch).toHaveValue('WEB');
            await expect(headers).toHaveCount(savedCount);
            await expect(table).toContainText('CPU active');
            await expect(warning).toBeHidden();
          }
        }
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
        if (!dashboard) await expect(table).toContainText('CPU inactive');
        await expect(table).toContainText('Memory');
        await expect(groupSearch).toHaveValue('');
        await expect(headers).toHaveCount(savedCount - 1);
        expect(await readColumns()).toEqual(manualColumns);
        if (dashboard) {
          await choose('Public boards');
          await expect(page).toHaveURL(/ids=-1&isLeaf=false$/);
          await expect(panel.locator('.ant-select-selection-item').first()).toContainText('Pay-Web');
          await expect(panel.locator('.ant-spin-spinning').first()).toBeVisible();
          await expect(table).not.toContainText('Memory');
          failPublicRequest!();
          await expect(panel.getByRole('alert')).toBeVisible();
          await expect(table).not.toContainText('Memory');
          await panel.locator('.reload-icon').click();
          await expect(table).toContainText('Memory');
          await expect(panel.getByRole('alert')).toHaveCount(0);
          await expect(table).not.toContainText('CPU active');
        }
        await choose('All groups');
        await expect(page).toHaveURL(/ids=-2&isLeaf=false$/);
        await choose('Team CPU');
        await expect(headers).toHaveCount(savedCount);
        await choose('All groups');
        await expect(headers).toHaveCount(savedCount - 1);
        await expect(dot).toHaveCount(0);
        await choose('My copy');
        await expect(headers).toHaveCount(savedCount);
        await expect(table).toContainText('CPU active');
        await expect(table).not.toContainText('CPU inactive');
        await page.locator('input[value="CPU"]').fill('Memory');
        await page.locator('input[value="Memory"]').press('Enter');
        await expect(table).toContainText('Memory');
        await page.reload();
        await expect(page.locator('input[value="Memory"]')).toBeVisible({ timeout: 20000 });
        await expect(select).not.toContainText('My copy');
        await expect(headers).toHaveCount(savedCount - 1);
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
          await expect(headers).toHaveCount(savedCount - 1);
          expect(views.some((v) => v.id === 3)).toBe(false);
        }
        expect(errors).toEqual([]);
      });
    }
  });
}
