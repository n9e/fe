import { useCanAccessFiremap } from '@/components/FiremapAccess';
import React, { useCallback, useEffect, useMemo, useRef, useState, useContext } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import { Dropdown, Menu } from 'antd';
import { LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Menu as MenuIcon, Settings, Sun } from 'lucide-react';
import _ from 'lodash';
import querystring from 'query-string';
import { useTranslation } from 'react-i18next';

import { ScrollArea } from '@/components/ScrollArea';
import { CommonStateContext } from '@/App';
import { DarkModeMenuItems } from '@/components/DarkModeSelect';
import { getSideMenuBgColor } from '@/components/pageLayout/SideMenuColorSetting';
import LanguageIcon from '@/components/pageLayout/icons/LanguageIcon';
import { Logout } from '@/services/login';
import { beforeLogout } from '@/utils/authSession';
import { AccessTokenKey, IS_ENT, IS_PLUS } from '@/utils/constant';
import LayoutHeaderAiBtn from '@/components/AiChat/AiBtn/LayoutHeaderAiBtn';
import useIsNarrowScreen from '@/utils/useIsNarrowScreen';
import { getEmbeddedProducts } from '@/pages/embeddedProduct/services';
import { eventBus, EVENT_KEYS } from '@/pages/embeddedProduct/eventBus';
import { DETAIL_PATH as embeddedProductDetailPath } from '@/pages/embeddedProduct/constants';
import { V8_BETA_14_TS } from '@/utils/constant';

import { cn, getCurrentMenuList } from './utils';
import SideMenuHeader, { getLogoSrc } from './Header';
import MenuList from './MenuList';
// @ts-ignore
import QuickStart from 'plus:/components/quickStart';
import QuickMenu from './QuickMenu';
import OnboardingProgressBadge from '@/components/OnboardingProgress';
import { MenuItem, DefaultLogos } from './types';
import { useCanAccessFlashAiChat } from '@/components/AiChat/hooks/useFlashAiAccess';
import { getProfileMenuOpenKeys, getSidebarProfileDisplay } from './profile';
import './menu.less';
import './locale';
import '@/components/pageLayout/locale';

// Pages that frame another product have no permission point here: that product enforces its own
// permissions. `/duty-embed/` is the page that frames the duty console.
const isFramedPageKey = (key: string) => key.startsWith(`${embeddedProductDetailPath}/`) || key.startsWith('/duty-embed/');

const calcUrlPath = (url: string) => {
  const urlPath = url.split('?')[0];
  return urlPath;
};

/** 侧栏展开宽度（px），持久化 localStorage */
const SIDE_MENU_WIDTH_STORAGE_KEY = 'sideMenuWidthPx-1';
const SIDE_MENU_MIN_WIDTH = 170;
const SIDE_MENU_MAX_WIDTH = 400;
const i18nMap: Record<string, string> = {
  zh_CN: '简体中文',
  zh_HK: '繁體中文',
  en_US: 'English',
  ja_JP: '日本語',
  ru_RU: 'Русский',
  id_ID: 'Bahasa Indonesia',
  es_ES: 'Español',
  pt_BR: 'Português',
  ko_KR: '한국어',
  fr_FR: 'Français',
};

/** 侧栏语言菜单展示顺序（不依赖 Object.keys 插入顺序） */
const SIDE_MENU_I18N_ORDER = ['zh_CN', 'zh_HK', 'en_US', 'ja_JP', 'ru_RU', 'pt_BR', 'es_ES', 'id_ID', 'ko_KR', 'fr_FR'] as const;

function clampSideMenuWidth(px: number): number {
  return Math.min(SIDE_MENU_MAX_WIDTH, Math.max(SIDE_MENU_MIN_WIDTH, Math.round(px)));
}

/**
 * Default expanded width per language, sized so the longest open-source menu label fits.
 * A sub item's label gets the width minus 70px, a group's minus 91px (icon and chevron).
 * Russian needs 220: "Правила уведомлений" is ~145px wide in Windows fonts.
 * Portuguese/Spanish/French labels reach ~145px in Inter (e.g. "Modelos de notificação"), Indonesian ~125px,
 * Japanese is 8 CJK characters (104px). Unlisted languages get 172.
 */
const SIDE_MENU_DEFAULT_WIDTH: Record<string, number> = {
  en_US: 200,
  ru_RU: 220,
  pt_BR: 220,
  es_ES: 220,
  fr_FR: 220,
  id_ID: 200,
  ja_JP: 180,
};

function getDefaultSideMenuWidthByLang(lang: string): number {
  return clampSideMenuWidth(SIDE_MENU_DEFAULT_WIDTH[lang] ?? 172);
}

/** 用户手动拖拽后才会写入 localStorage；无值时表示未自定义 */
function readCustomSideMenuWidth(): number | null {
  try {
    const raw = localStorage.getItem(SIDE_MENU_WIDTH_STORAGE_KEY);
    if (raw == null) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return clampSideMenuWidth(n);
  } catch {
    return null;
  }
}

function persistCustomSideMenuWidth(px: number): void {
  try {
    localStorage.setItem(SIDE_MENU_WIDTH_STORAGE_KEY, String(clampSideMenuWidth(px)));
  } catch {
    /* ignore */
  }
}

function readInitialSideMenuWidth(): number {
  const custom = readCustomSideMenuWidth();
  if (custom != null) return custom;
  const lang = localStorage.getItem('language') || 'zh_CN';
  return getDefaultSideMenuWidthByLang(lang);
}

interface SideMenuProps {
  topExtra?: React.ReactElement;
  defaultLogos?: DefaultLogos;
  getMenuList?: (embeddedProductMenu?: MenuItem[], hideDeprecatedMenus?: boolean) => MenuItem[];
  onMenuClick?: (key: string) => void;
  isGoldTheme?: boolean;
}

/** Render the resizable navigation and its hover-accessible account menu. */
const SideMenu = (props: SideMenuProps) => {
  const { i18n, t } = useTranslation(['sideMenu', 'pageLayout', 'DarkModeSelect']);
  const history = useHistory();
  const commonState = useContext(CommonStateContext);
  const { darkMode, perms, installTs, profile, i18nList } = commonState;
  const canAccessFlashAi = useCanAccessFlashAiChat();
  const canAccessFiremap = useCanAccessFiremap();
  let { sideMenuBgMode } = commonState;
  if (darkMode) {
    sideMenuBgMode = 'dark';
  }
  const {
    topExtra,
    defaultLogos = {
      light_menu_big_logo_url: '/image/logo-light-l.png',
      light_menu_small_logo_url: '/image/logo-light.png',
      menu_big_logo_url: '/image/logo-l.png',
      menu_small_logo_url: '/image/logo.png',
    },
    getMenuList = getCurrentMenuList,
    onMenuClick,
    isGoldTheme,
  } = props;
  const effectiveSideMenuBgMode = isGoldTheme ? 'dark' : sideMenuBgMode;
  const sideMenuBgColor = getSideMenuBgColor(effectiveSideMenuBgMode as any);
  const location = useLocation();
  const query = querystring.parse(location.search);
  const [selectedKeys, setSelectedKeys] = useState<string[]>();
  const isNarrow = useIsNarrowScreen();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(Number(localStorage.getItem('menuCollapsed')) === 1);
  // On a phone the menu is an overlay that is either closed or fully expanded.
  const collapsed = !isNarrow && desktopCollapsed;
  const [menuWidthPx, setMenuWidthPx] = useState<number>(readInitialSideMenuWidth);
  const [isResizingMenu, setIsResizingMenu] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileMenuOpenKeys, setProfileMenuOpenKeys] = useState<string[]>([]);
  const quickMenuRef = useRef<{ open: () => void }>({ open: () => {} });
  const resizeActiveRef = useRef(false);
  const isCustomBg = effectiveSideMenuBgMode !== 'light';
  const [embeddedProductMenu, setEmbeddedProductMenu] = useState<MenuItem[]>([]);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const hideSideMenu = useMemo(() => {
    if (
      sessionStorage.getItem('menuHide') === '1' ||
      query?.menu === 'hide' ||
      location.pathname === '/login' ||
      location.pathname === '/oauth-consent' ||
      location.pathname.startsWith('/chart/') ||
      location.pathname.startsWith('/events/screen/') ||
      location.pathname.startsWith('/dashboards/share/') ||
      location.pathname.startsWith('/callback') || // match /callback or /callback/${type}
      location.pathname.indexOf('/polaris/screen-v2/detail') === 0 ||
      location.pathname.indexOf('/polaris/screen/detail') === 0 ||
      location.pathname.indexOf('/firemap/screen/') === 0 ||
      location.pathname.indexOf('/firemap/screen-detail') === 0 ||
      location.pathname.indexOf('/topology-v2/detail') === 0 ||
      location.pathname.indexOf('/jiesuan/detail') === 0 ||
      location.pathname.indexOf('/template/screens/detail') === 0
    ) {
      return true;
    }
    if (
      location.pathname.indexOf('/dashboard') === 0 ||
      location.pathname.indexOf('/embedded-dashboards') === 0 ||
      location.pathname.indexOf('/components/dashboard/detail') === 0
    ) {
      const query = querystring.parse(location.search);
      if (query?.viewMode === 'fullscreen') {
        return true;
      }
      return false;
    }
    return false;
  }, [location.pathname, location.search]);

  const fetchEmbeddedProducts = () => {
    if (hideSideMenu) return;
    getEmbeddedProducts().then((res) => {
      if (res) {
        const items = res
          .filter((product) => !(product.hide ?? true))
          .map((product) => ({
            key: `${embeddedProductDetailPath}/${product.id}`,
            label: product.name,
            children: [],
          }));
        setEmbeddedProductMenu(items);
      }
    });
  };

  useEffect(() => {
    fetchEmbeddedProducts();
    eventBus.on(EVENT_KEYS.EMBEDDED_PRODUCT_UPDATED, fetchEmbeddedProducts);
    return () => {
      eventBus.off(EVENT_KEYS.EMBEDDED_PRODUCT_UPDATED, fetchEmbeddedProducts);
    };
  }, [hideSideMenu]);

  useEffect(() => {
    const filteredMenus = menuList
      .map((menu) => {
        if (menu.key === 'firemap' && !canAccessFiremap) return null;
        // Top-level leaf (no children): keep by its own key so MenuItem is clickable
        // (e.g. FlashAI). Do not treat it as an empty group to drop.
        if (!menu.children || menu.children.length === 0) {
          if (menu.key === '/nightingale-ai') return menu;
          if (menu.key === '/flashai') return canAccessFlashAi ? menu : null;
          return perms?.includes(calcUrlPath(menu.key)) ? menu : null;
        }
        const filteredChildren = menu.children
          .map((child) => {
            // Admin 保留灭火图入口；其它角色继续遵守各子菜单权限。
            if (menu.key === 'firemap' && (profile?.admin || profile?.roles?.includes('Admin'))) return child;
            // Before the framed-page pass: the On-call Center group's pages may be framed, yet the group
            // stays behind its own permission point.
            if (menu.key === '/flashduty') {
              return perms?.includes('/flashduty') ? child : null;
            }
            if (isFramedPageKey(child.key)) {
              return child;
            }
            // External links have no permission point in this app; the menu definition decides whether they are shown.
            if (child.pathType === 'absolute') return child;
            if (child.type === 'tabs' && child.children) {
              const filteredTabs = child.children.filter((tab) => perms?.includes(tab.key));
              if (filteredTabs.length > 0) {
                return { ...child, children: filteredTabs };
              }
              return null;
            }
            return perms?.includes(calcUrlPath(child.key)) ? child : null;
          })
          .filter(Boolean);

        if (filteredChildren.length > 0) {
          return { ...menu, children: filteredChildren };
        }
        return null;
      })
      .filter(Boolean) as MenuItem[];

    setMenus(filteredMenus);
    // getMenuList must stay in deps: ENT builds recreate it when async inputs
    // (e.g. aiStatus) arrive; without it the FlashAI entry can be missed forever.
    // perms is also async after login — leaf visibility depends on it.
  }, [i18n.language, embeddedProductMenu, getMenuList, perms, canAccessFlashAi, canAccessFiremap, profile]);

  const menuPaths = useMemo(
    () =>
      menus
        .filter((item) => !!item)
        .map((item) => {
          // Top-level leaf (e.g. /flashai): selectable by its own key.
          if (!item.children || item.children.length === 0) {
            return calcUrlPath(item.key);
          }
          return item
            .children!.filter((child) => {
              if (isFramedPageKey(child.key)) {
                return child;
              }
              if (child.type === 'tabs' && child.children && child.children.length > 0) {
                return child.children.some((tabChild) => _.includes(perms, calcUrlPath(tabChild.key)));
              }
              return child && _.includes(perms, child.key);
            })
            .map((c) => {
              if (c.type === 'tabs' && c.children && c.children.length) {
                return c.children.map((g) => `${calcUrlPath(item.key)}|${calcUrlPath(g.key)}`);
              }
              return `${calcUrlPath(item.key)}|${calcUrlPath(c.key)}`;
            });
        })
        .filter(Boolean)
        .flat(2),
    [menus, perms],
  );

  useEffect(() => {
    let finalPath = ['', ''];
    menuPaths.forEach((path) => {
      if (!path) return;
      const pathArr = path.split('|');
      const realPath = pathArr ? pathArr[pathArr.length - 1] : '';
      const curPathname = location.pathname;

      if (pathArr && curPathname.startsWith(realPath) && realPath.length > finalPath[finalPath.length - 1].length) {
        finalPath = pathArr;
      }
    });

    if (selectedKeys?.join('|') !== finalPath.join('|')) {
      setSelectedKeys(finalPath);
    }
  }, [menuPaths, location.pathname, selectedKeys]);

  const hideDeprecatedMenus = installTs > V8_BETA_14_TS;
  const menuList = getMenuList(embeddedProductMenu, hideDeprecatedMenus);

  useEffect(() => {
    if (readCustomSideMenuWidth() != null) return;
    setMenuWidthPx(getDefaultSideMenuWidthByLang(i18n.language));
  }, [i18n.language]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location]);

  const onResizeHandleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (collapsed) return;
      e.preventDefault();
      e.stopPropagation();
      resizeActiveRef.current = true;
      setIsResizingMenu(true);
      const startX = e.clientX;
      const startW = menuWidthPx;
      let finalW = startW;
      const onMove = (ev: MouseEvent) => {
        if (!resizeActiveRef.current) return;
        const delta = ev.clientX - startX;
        finalW = clampSideMenuWidth(startW + delta);
        setMenuWidthPx(finalW);
      };
      const onUp = () => {
        resizeActiveRef.current = false;
        setIsResizingMenu(false);
        persistCustomSideMenuWidth(finalW);
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.body.style.removeProperty('cursor');
        document.body.style.removeProperty('user-select');
      };
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    },
    [collapsed, menuWidthPx],
  );

  const expandedMenuWidth = collapsed ? 56 : menuWidthPx;

  const visibleLocaleCodes = useMemo(() => {
    const ordered = SIDE_MENU_I18N_ORDER.filter((code) => i18nMap[code] != null);
    if (i18nList == null || i18nList.length === 0) {
      return ordered;
    }
    const allowed = new Set(i18nList);
    return ordered.filter((code) => allowed.has(code));
  }, [i18nList]);

  const toggleCollapsed = () => {
    if (isNarrow) {
      setMobileMenuOpen(false);
      return;
    }
    const nextCollapsed = !collapsed;
    setDesktopCollapsed(nextCollapsed);
    localStorage.setItem('menuCollapsed', nextCollapsed ? '1' : '0');
  };
  const profileDisplay = getSidebarProfileDisplay(profile);
  const profilePopupThemeClassName =
    effectiveSideMenuBgMode === 'theme' ? 'side-menu-profile-menu-on-theme' : effectiveSideMenuBgMode === 'dark' ? 'side-menu-profile-menu-on-dark' : '';
  const profileMenuClassName = cn('side-menu-profile-menu', profilePopupThemeClassName);
  const profileSubmenuClassName = cn('side-menu-profile-submenu', profilePopupThemeClassName);
  const profileMenuAlign = { points: ['bl', 'br'] as [string, string], offset: [8, 0] as [number, number] };
  const handleProfileMenuVisibleChange = (open: boolean) => {
    setProfileMenuOpen(open);
    if (!open) {
      setProfileMenuOpenKeys([]);
    }
  };
  const profileMenu = (
    <Menu
      className={profileMenuClassName}
      selectable={false}
      openKeys={profileMenuOpenKeys}
      onOpenChange={(keys) => setProfileMenuOpenKeys(getProfileMenuOpenKeys(keys))}
      onClick={({ key }) => {
        if (!['theme', 'language'].includes(String(key))) {
          handleProfileMenuVisibleChange(false);
        }
      }}
    >
      <Menu.Item
        key='profile'
        icon={<UserOutlined />}
        onClick={() => {
          history.push('/account/profile/info');
        }}
      >
        {t('profile', { ns: 'pageLayout' })}
      </Menu.Item>
      <Menu.Divider />
      <Menu.SubMenu
        key='theme'
        popupClassName={profileSubmenuClassName}
        icon={<Sun size={14} strokeWidth={1.8} />}
        title={t('themeSetting', { ns: 'pageLayout' })}
        onTitleClick={({ domEvent }) => domEvent.stopPropagation()}
      >
        <DarkModeMenuItems popupClassName={profileSubmenuClassName} />
      </Menu.SubMenu>
      <Menu.SubMenu
        key='language'
        popupClassName={profileSubmenuClassName}
        icon={
          <span className='side-menu-profile-language-icon'>
            <LanguageIcon />
          </span>
        }
        title={t('language', { ns: 'pageLayout' })}
        onTitleClick={({ domEvent }) => domEvent.stopPropagation()}
      >
        {visibleLocaleCodes.map((code) => (
          <Menu.Item
            key={code}
            onClick={() => {
              i18n.changeLanguage(code);
              localStorage.setItem('language', code);
            }}
          >
            {i18nMap[code]}
          </Menu.Item>
        ))}
      </Menu.SubMenu>
      <Menu.Divider />
      <Menu.Item
        key='logout'
        icon={<LogoutOutlined />}
        onClick={() => {
          // End bundled products' sessions first, while this one is still valid; never hold up
          // signing out for long.
          const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1500));
          Promise.race([beforeLogout().catch(() => undefined), timeout])
            .then(() => Logout())
            .then((res) => {
              localStorage.removeItem(AccessTokenKey);
              localStorage.removeItem('refresh_token');
              localStorage.removeItem('curBusiId');
              if (res.dat && typeof res.dat === 'string') {
                window.location.href = res.dat;
              } else {
                history.push('/login');
              }
            });
        }}
      >
        {t('logout', { ns: 'pageLayout' })}
      </Menu.Item>
    </Menu>
  );

  return (
    <div
      id='#tailwind'
      style={{
        display: hideSideMenu ? 'none' : 'flex',
      }}
    >
      {isNarrow && (
        <div
          className='flex h-12 w-full shrink-0 items-center gap-2 border-0 border-b border-solid px-2'
          style={{ background: sideMenuBgColor, borderColor: 'var(--fc-border-color)' }}
        >
          <button
            type='button'
            aria-label={t('expand')}
            aria-expanded={mobileMenuOpen}
            className={cn('flex h-10 w-10 cursor-pointer items-center justify-center border-0 bg-transparent p-0', isCustomBg ? 'text-[#fff]' : 'text-title')}
            onClick={() => setMobileMenuOpen(true)}
          >
            <MenuIcon size={20} strokeWidth={1.8} />
          </button>
          <img src={getLogoSrc(false, effectiveSideMenuBgMode, defaultLogos, commonState.siteInfo)} height={24} className='max-w-[120px] object-contain' />
          {IS_ENT && (
            <div className='ml-auto'>
              <LayoutHeaderAiBtn />
            </div>
          )}
        </div>
      )}
      {isNarrow && mobileMenuOpen && <div className='fixed inset-0 z-[998] bg-[rgba(0,0,0,0.45)]' onClick={() => setMobileMenuOpen(false)} />}
      <div
        className={cn(
          'flex shrink-0',
          isNarrow ? 'fixed inset-y-0 left-0 z-[999] transition-transform duration-200' : 'relative h-screen',
          isNarrow && !mobileMenuOpen && 'invisible -translate-x-full',
          collapsed && 'w-[56px]',
        )}
      >
        <aside
          className={cn(
            'relative z-20 flex h-full shrink-0 select-none flex-col justify-between border-0 border-r border-solid bg-sidebar',
            collapsed ? 'side-menu-collapsed-panel' : '',
            !isResizingMenu && 'transition-all duration-300 ease-smooth',
            !IS_ENT ? 'border-fc-300' : '',
          )}
          style={{
            width: expandedMenuWidth,
            minWidth: expandedMenuWidth,
            maxWidth: expandedMenuWidth,
            background: sideMenuBgColor,
            borderColor: isCustomBg ? 'var(--fc-border-color)' : 'var(--fc-sidemenu-border)',
          }}
        >
          {!collapsed && !isNarrow && (
            <div
              role='separator'
              aria-orientation='vertical'
              aria-label={t('resizeWidth')}
              title={t('resizeWidth')}
              className={cn('absolute right-0 top-0 z-30 h-full w-1 cursor-col-resize touch-none', 'hover:bg-[var(--fc-text-link)]/25 active:bg-[var(--fc-text-link)]/35')}
              onMouseDown={onResizeHandleMouseDown}
            />
          )}
          <div className='flex flex-1 flex-col justify-between gap-0 overflow-hidden'>
            <SideMenuHeader
              collapsed={collapsed}
              sideMenuBgMode={effectiveSideMenuBgMode}
              defaultLogos={defaultLogos}
              onToggleCollapse={toggleCollapsed}
              toggleTitle={collapsed ? t('expand') : t('collapse')}
            />
            {/* 新手引导徽标：开源版与专业版展示，企业版另有接入体系 */}
            {!hideSideMenu && !IS_ENT && <OnboardingProgressBadge collapsed={collapsed} isCustomBg={isCustomBg} />}
            <div className={cn('shrink-0 -mt-px h-px', collapsed ? 'mx-2' : 'mx-3', isCustomBg ? 'bg-[rgba(255,255,255,0.12)]' : 'bg-[hsla(240,5%,92%,0.7)]')} />
            <ScrollArea className='-mr-2 mt-3 flex-1'>
              <MenuList
                list={menus}
                collapsed={collapsed}
                selectedKeys={selectedKeys}
                sideMenuBgColor={sideMenuBgColor}
                isCustomBg={isCustomBg}
                quickMenuRef={quickMenuRef}
                topExtra={topExtra}
                onClick={onMenuClick}
                isGoldTheme={isGoldTheme}
              />
            </ScrollArea>
          </div>
          <div
            className={cn('side-menu-footer shrink-0 border-0 border-t border-solid px-2', isCustomBg ? 'border-[rgba(255,255,255,0.12)]' : 'border-[var(--fc-sidemenu-border)]')}
          >
            <Dropdown
              overlay={profileMenu}
              trigger={isNarrow ? ['click'] : ['hover']}
              mouseLeaveDelay={0.35}
              placement='topLeft'
              align={isNarrow ? undefined : profileMenuAlign}
              visible={profileMenuOpen}
              onVisibleChange={handleProfileMenuVisibleChange}
              destroyPopupOnHide
            >
              <div className={cn('side-menu-profile-row rounded transition-colors', collapsed ? 'justify-center' : '', isCustomBg ? 'text-[#fff]' : 'text-title hover:bg-fc-200')}>
                <button
                  type='button'
                  className={cn(
                    'side-menu-profile-trigger flex cursor-pointer items-center border-0 bg-transparent p-0 text-left',
                    collapsed ? 'h-10 justify-center' : 'h-12 gap-2 px-2',
                    isCustomBg ? 'text-[#fff]' : 'text-title',
                  )}
                >
                  <span className={cn('side-menu-profile-avatar', isCustomBg ? 'side-menu-profile-avatar-on-dark' : 'side-menu-profile-avatar-on-light')}>
                    {profile?.portrait ? <img src={profile.portrait} /> : <span>{profileDisplay.initial}</span>}
                  </span>
                  {!collapsed && (
                    <span className='min-w-0 flex-1'>
                      <span className='block truncate text-[13px] font-medium leading-5'>{profileDisplay.name}</span>
                      {profileDisplay.detail && (
                        <span className={cn('block truncate text-[11px] leading-4', isCustomBg ? 'side-menu-profile-detail-on-dark' : 'text-hint')}>{profileDisplay.detail}</span>
                      )}
                    </span>
                  )}
                </button>
                {!collapsed && (
                  <button
                    type='button'
                    className={cn(
                      'side-menu-profile-setting-button flex shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0',
                      isCustomBg ? 'text-[#fff]' : 'text-hint',
                    )}
                    aria-label={t('menu.setting')}
                    onClick={() => setProfileMenuOpen(true)}
                  >
                    <Settings size={16} strokeWidth={1.8} />
                  </button>
                )}
              </div>
            </Dropdown>
          </div>
        </aside>
      </div>

      {IS_ENT ? <QuickStart ref={quickMenuRef} items={menus} /> : <QuickMenu ref={quickMenuRef} menuList={menus} />}
    </div>
  );
};

export default SideMenu;
