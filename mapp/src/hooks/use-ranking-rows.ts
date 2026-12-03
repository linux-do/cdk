import {useEffect, useMemo, useState} from 'react';
import {getSDK, type MiniAppUser} from '@discourse-mini-app/sdk';
import {preview} from '@/lib/runtime/browser';
import {useAuth} from '@/lib/runtime/user';
import type {ListItemData} from '@/lib/services/dashboard/types';

// 两个榜单可能出现同一成员。会话头像只在本次运行内有效，进行中的查询也共用。
const lookups = new Map<number, Promise<MiniAppUser | null>>();

export function useRankingRows(list: ListItemData[]) {
  const {user} = useAuth();
  const selfId = user?.id;
  const [profiles, setProfiles] = useState<Record<number, MiniAppUser>>({});
  const rows = useMemo(() => list.slice(0, 10), [list]);

  useEffect(() => {
    if (preview) return;
    const sdk = getSDK();
    if (!sdk.permissions.has('user.lookup')) return;

    let subscribed = true;
    for (const item of rows) {
      if (!('id' in item) || !item.id || item.id === selfId) continue;
      const id = item.id;
      let lookup = lookups.get(id);
      if (!lookup) {
        lookup = sdk.user.getById(id, {timeoutMs: 5000}).catch(() => {
          lookups.delete(id);
          return null;
        });
        lookups.set(id, lookup);
      }
      void lookup.then((profile) => {
        if (subscribed && profile) setProfiles((previous) => ({...previous, [id]: profile}));
      });
    }
    return () => {
      subscribed = false;
    };
  }, [rows, selfId]);

  return rows.map((item) => {
    if (!('username' in item) || preview) return item;
    if (user && item.id === user.id) return {...item, avatar: user.avatar_url};
    const profile = profiles[item.id];
    return {
      ...item,
      name: profile?.name || profile?.username || item.name,
      username: profile?.username || item.username,
      avatar: profile?.avatarUrl ?? null,
    };
  });
}
