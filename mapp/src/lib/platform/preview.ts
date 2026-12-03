import apiClient from '@/lib/services/core/api-client';
import type {AppPlatform, PlatformTheme, UserInfo} from './types.ts';

export function createPreviewPlatform(): AppPlatform {
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const theme = (): PlatformTheme => ({
    mode: dark.matches ? 'dark' : 'light',
    reducedMotion: motion.matches,
  });
  return {
    async initialize() {
      return theme();
    },
    subscribeTheme(callback) {
      const changed = () => callback(theme());
      dark.addEventListener('change', changed);
      motion.addEventListener('change', changed);
      return () => {
        dark.removeEventListener('change', changed);
        motion.removeEventListener('change', changed);
      };
    },
    async ready() {},
    async getUserInfo() {
      const {data} = await apiClient.get<{data: UserInfo}>('/api/v1/oauth/user-info');
      return data.data;
    },
  };
}
