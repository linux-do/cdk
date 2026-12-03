import type {BasicUserInfo} from '@/lib/services/core/types';

export interface PlatformTheme {
  mode: 'light' | 'dark';
  reducedMotion: boolean;
}

export type UserInfo = BasicUserInfo;

export interface AppPlatform {
  initialize(): Promise<PlatformTheme>;
  subscribeTheme(callback: (theme: PlatformTheme) => void): () => void;
  ready(): Promise<void>;
  getUserInfo(): Promise<UserInfo>;
}
