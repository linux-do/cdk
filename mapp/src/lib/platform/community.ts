import {getSDK, type MiniAppSDK, type MiniAppTheme} from '@discourse-mini-app/sdk';
import type {AppPlatform, UserInfo} from './types.ts';

const adaptTheme = ({mode, reducedMotion}: MiniAppTheme) => ({mode, reducedMotion});

function bounded<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('社区 API 响应超时')), 5000);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export function createCommunityPlatform(sdk: MiniAppSDK = getSDK()): AppPlatform {
  return {
    async initialize() {
      await bounded(sdk.ready);
      if (sdk.permissions.has('theme.read')) {
        try {
          return adaptTheme(await bounded(sdk.theme.get()));
        } catch {
          // The app shell can render with its default theme even if the host theme is unavailable.
        }
      }
      return {mode: 'light', reducedMotion: false};
    },
    subscribeTheme(callback) {
      if (!sdk.permissions.has('theme.read')) return () => {};
      return sdk.theme.onChange((theme) => callback(adaptTheme(theme)));
    },
    async ready() {
      await bounded(sdk.lifecycle.ready());
    },
    async getUserInfo() {
      const user = await sdk.user.getCurrent();
      if (!user) throw new Error('请登录 Linux DO 后再打开微应用');

      const {status, body} = await sdk.http.request('userInfo', {query: {username: user.username}});
      const result = body as {error_msg: string; data: UserInfo | null} | null;
      if (status !== 200 || !result?.data) {
        throw new Error(result?.error_msg || `读取 CDK 用户信息失败（HTTP ${status}）`);
      }
      // SDK 返回的是本次微应用运行内可显示的头像地址。
      return {...result.data, avatar_url: user.avatarUrl ?? ''};
    },
  };
}
