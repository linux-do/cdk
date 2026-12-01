import {getSDK} from '@discourse-mini-app/sdk';
import {toast} from 'sonner';
import manifest from '../../../manifest.json';
import {router} from './navigation';

export const preview = import.meta.env.DEV && !('miniApp' in window);
export const getReceiveLink = (id: string) =>
  'https://linux.do/apps/' + __MINI_APP_ID__ + '?project_id=' + encodeURIComponent(id);
export const openProjectDetail = (id: string) => router.push('/receive/' + encodeURIComponent(id));

export async function copyToClipboard(text: string) {
  if (preview) await navigator.clipboard.writeText(text);
  else await getSDK().clipboard.writeText(text);
}

export async function openExternal(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (preview) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    if (manifest.links.includes(url)) {
      await getSDK().links.open(url);
    } else {
      await copyToClipboard(url);
      toast.info('链接已复制，可在浏览器中打开');
    }
  } catch {
    toast.error('未能打开或复制链接');
  }
}

export async function shareProject(id: string) {
  const url = getReceiveLink(id);
  if (!preview && getSDK().permissions.has('sharing.share')) {
    try {
      await getSDK().sharing.share({title: 'LINUX DO CDK', url});
      return;
    } catch (error) {
      if ((error as {code?: string})?.code === 'USER_CANCELLED') return;
      // 部分桌面浏览器没有系统分享面板，仍可复制相同的帖子入口。
    }
  }
  try {
    await copyToClipboard(url);
    toast.success('项目链接已复制');
  } catch {
    toast.error('分享失败，请重试');
  }
}

export async function copyWebClaimLink(id: string) {
  const url = new URL('/receive/' + encodeURIComponent(id), __CDK_WEB_ORIGIN__).href;
  try {
    await copyToClipboard(url);
    toast.success('网页领取链接已复制，请粘贴到浏览器打开');
  } catch {
    toast.error('未能复制网页版领取链接');
  }
}

const saved = new Map<string, string>();
export async function loadPreferences() {
  if (preview || !getSDK().permissions.has('storage.read')) return;
  const snapshot = await getSDK().localStorage.exportData();
  for (const [key, value] of snapshot.entries) saved.set(key, value);
}
export const preferences = {
  getItem(key: string) {
    return preview ? localStorage.getItem(key) : (saved.get(key) ?? null);
  },
  setItem(key: string, value: string) {
    if (preview) localStorage.setItem(key, value);
    else {
      saved.set(key, value);
      void getSDK()
        .localStorage.setItem(key, value)
        .catch(() => {});
    }
  },
};
