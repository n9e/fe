interface SidebarProfile {
  nickname?: string;
  username?: string;
  email?: string;
  phone?: string;
}

export function getSidebarProfileDisplay(profile: SidebarProfile = {}) {
  const name = profile.nickname || profile.username || '-';
  const detail = profile.email || profile.phone || profile.username || '';
  const initialSource = name !== '-' ? name : detail;
  const initial = initialSource.trim().charAt(0).toUpperCase() || 'U';

  return {
    name,
    detail,
    initial,
  };
}

// rc-menu 将新打开的菜单追加到末尾。只保留当前一级菜单及其子菜单。
export function getProfileMenuOpenKeys(keys: string[]): string[] {
  const theme = keys.lastIndexOf('theme');
  const language = keys.lastIndexOf('language');
  if (language > theme) return ['language'];
  return theme < 0 ? [] : keys.slice(theme);
}
