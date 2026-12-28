import { getProfileMenuOpenKeys, getSidebarProfileDisplay } from './profile';

describe('getSidebarProfileDisplay', () => {
  it('uses nickname, email, and nickname initial when they are available', () => {
    expect(
      getSidebarProfileDisplay({
        nickname: 'Admin user',
        username: 'admin',
        email: 'admin@flashcat.cloud',
      }),
    ).toEqual({
      name: 'Admin user',
      detail: 'admin@flashcat.cloud',
      initial: 'A',
    });
  });

  it('falls back to username and phone when profile fields are sparse', () => {
    expect(
      getSidebarProfileDisplay({
        username: 'operator',
        phone: '13800138000',
      }),
    ).toEqual({
      name: 'operator',
      detail: '13800138000',
      initial: 'O',
    });
  });
});

describe('getProfileMenuOpenKeys', () => {
  it('switches between language and theme without keeping the previous popup', () => {
    const language = getProfileMenuOpenKeys(['language']);
    const theme = getProfileMenuOpenKeys([...language, 'theme']);
    expect(theme).toEqual(['theme']);
    expect(getProfileMenuOpenKeys([...theme, 'language'])).toEqual(['language']);
  });

  it('keeps the light mode submenu only while theme is active', () => {
    expect(getProfileMenuOpenKeys(['theme', 'light'])).toEqual(['theme', 'light']);
    expect(getProfileMenuOpenKeys(['theme', 'light', 'language'])).toEqual(['language']);
    expect(getProfileMenuOpenKeys(['language', 'light'])).toEqual(['language']);
    expect(getProfileMenuOpenKeys(['light'])).toEqual([]);
    expect(getProfileMenuOpenKeys([])).toEqual([]);
  });
});
