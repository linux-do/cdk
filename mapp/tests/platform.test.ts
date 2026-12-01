import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {MiniAppSDK, MiniAppTheme} from '@discourse-mini-app/sdk';
import {createCommunityPlatform} from '../src/lib/platform/community.ts';

const dark: MiniAppTheme = {
  mode: 'dark',
  background: '#18181b',
  text: '#fafafa',
  accent: '#f4f4f5',
  border: '#27272a',
  reducedMotion: true,
  viewport: {width: 360, height: 640},
  locale: 'zh_CN',
};

test('社区框架同步主题并通知宿主页面已就绪', async () => {
  let readyCalls = 0;
  let themeListener: ((theme: MiniAppTheme) => void) | undefined;
  const sdk = {
    ready: Promise.resolve(),
    permissions: {has: (permission: string) => permission === 'theme.read'},
    theme: {
      get: async () => dark,
      onChange: (listener: typeof themeListener) => {
        themeListener = listener;
        return () => {
          themeListener = undefined;
        };
      },
    },
    lifecycle: {
      ready: async () => {
        readyCalls++;
      },
    },
  } as unknown as MiniAppSDK;
  const platform = createCommunityPlatform(sdk);
  assert.deepEqual(await platform.initialize(), {mode: 'dark', reducedMotion: true});
  const unsubscribe = platform.subscribeTheme((theme) => assert.equal(theme.mode, 'light'));
  assert.ok(themeListener);
  themeListener({...dark, mode: 'light'});
  unsubscribe();
  assert.equal(themeListener, undefined);
  await platform.ready();
  assert.equal(readyCalls, 1);
});

test('使用 CDK 账号资料和 SDK 会话头像，保留后端登录错误', async () => {
  const account = {
    id: 48750,
    username: 'saved-name',
    nickname: 'CDK 账号',
    avatar_url: 'https://avatar.example.org/cdk.png',
  };
  let status = 200;
  let avatarUrl: string | null = 'blob:forum-avatar';
  const sdk = {
    user: {getCurrent: async () => ({username: 'forum-name', avatarUrl})},
    http: {
      request: async (endpoint: string, options: unknown) => {
        assert.equal(endpoint, 'userInfo');
        assert.deepEqual(options, {query: {username: 'forum-name'}});
        const body =
          status === 200 ? {error_msg: '', data: account} : {error_msg: '账号已被封禁', data: null};
        return {status, body};
      },
    },
  } as unknown as MiniAppSDK;
  const {getUserInfo} = createCommunityPlatform(sdk);
  assert.ok(getUserInfo);
  assert.deepEqual(await getUserInfo(), {...account, avatar_url: avatarUrl});
  avatarUrl = null;
  assert.deepEqual(await getUserInfo(), {...account, avatar_url: ''});
  status = 403;
  await assert.rejects(getUserInfo, {message: '账号已被封禁'});
});
