import { useSyncExternalStore } from 'react';

/** Keep in sync with the `md` tailwind breakpoint and the `max-width: 767px` media queries. */
const NARROW_SCREEN_QUERY = '(max-width: 767px)';

const subscribe = (onChange: () => void) => {
  const mediaQuery = window.matchMedia(NARROW_SCREEN_QUERY);
  mediaQuery.addEventListener('change', onChange);
  return () => mediaQuery.removeEventListener('change', onChange);
};

const getSnapshot = () => window.matchMedia(NARROW_SCREEN_QUERY).matches;

/** Whether the viewport is phone-sized. Based on width rather than the user agent, so it follows rotation and resizing. */
export default function useIsNarrowScreen() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
