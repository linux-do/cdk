import {useEffect, useRef} from 'react';
import Layout from '@/components/common/layout/AppLayout';
import {DashboardMain} from '@/components/common/dashboard';
import {ProjectMain} from '@/components/common/project';
import {ReceivedMain} from '@/components/common/received';
import {ReceiveMain} from '@/components/common/receive';
import {RiskBlockDialog} from '@/components/common/risk/risk-block-dialog';
import {Toaster} from '@/components/ui/sonner';
import {router, usePath} from './lib/runtime/navigation';
import {openExternal} from './lib/runtime/browser';
import {Account} from './lib/runtime/user';
import type {UserInfo} from './lib/platform/types';

export default function App({user}: {user: UserInfo}) {
  const path = usePath();
  const viewport = useRef<HTMLElement>(null);
  const previousPath = useRef(path);
  useEffect(() => {
    if (previousPath.current !== path) {
      viewport.current?.scrollIntoView({block: 'start'});
      previousPath.current = path;
    }
  }, [path]);
  // Markdown 和挂载到 body 的弹窗也会渲染普通链接。
  useEffect(() => {
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const href = event.target.closest('a')?.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      event.preventDefault();
      if (href.startsWith('/') && !href.startsWith('//')) router.push(href);
      else void openExternal(href);
    };
    document.addEventListener('click', follow);
    return () => document.removeEventListener('click', follow);
  }, []);
  return (
    <Account.Provider value={user}>
      <main ref={viewport} className="font-sans antialiased">
        <Layout>
          {path === '/dashboard' ? (
            <DashboardMain />
          ) : path === '/project' ? (
            <ProjectMain />
          ) : path === '/received' ? (
            <ReceivedMain />
          ) : path.startsWith('/receive/') ? (
            <ReceiveMain key={path} />
          ) : (
            <p>页面不存在</p>
          )}
        </Layout>
      </main>
      <RiskBlockDialog />
      <Toaster />
    </Account.Provider>
  );
}
