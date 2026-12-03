import {useSyncExternalStore} from 'react';
import {preferences} from './browser';
import type {PlatformTheme} from '../platform/types';

let forumTheme: PlatformTheme = {mode: 'light', reducedMotion: false};
const listeners = new Set<() => void>();
const mode = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function applyForumTheme(theme: PlatformTheme) {
  forumTheme = theme;
  const choice = preferences.getItem('theme');
  document.documentElement.classList.toggle('dark', (choice ?? theme.mode) === 'dark');
  document.documentElement.dataset.reducedMotion = String(theme.reducedMotion);
  listeners.forEach((listener) => listener());
}
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, mode);
  return {
    theme,
    resolvedTheme: theme,
    setTheme(value: string) {
      preferences.setItem('theme', value);
      applyForumTheme(forumTheme);
    },
  };
}
