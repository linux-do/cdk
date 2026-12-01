import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {getSDK} from '@discourse-mini-app/sdk';
import apiClient from '@/lib/services/core/api-client';
import App from './App';
import {ErrorState, LoadingState} from './components/page-state';
import {createPlatform} from './lib/platform';
import {setLaunchProject} from './lib/runtime/navigation';
import {applyForumTheme} from './lib/runtime/theme';
import {loadPreferences, preview} from './lib/runtime/browser';
import {sdkAdapter} from './lib/runtime/transport';
import './globals.css';

const root = createRoot(document.getElementById('cdk-mapp')!);
async function start() {
  flushSync(() => root.render(<LoadingState message="正在读取 CDK 用户信息…" />));
  let unsubscribe: (() => void) | undefined;
  try {
    const platform = createPlatform();
    const theme = await platform.initialize();
    await loadPreferences().catch(() => {});
    applyForumTheme(theme);
    unsubscribe = platform.subscribeTheme(applyForumTheme);
    await platform.ready();
    if (!preview) apiClient.defaults.adapter = sdkAdapter(getSDK());
    const params = preview
      ? new URLSearchParams(location.search).get('project_id')
      : (await getSDK().launch.getParameters()).query.project_id?.[0];
    setLaunchProject(params || undefined);
    const user = await platform.getUserInfo();
    root.render(<App user={user} />);
    window.addEventListener('pagehide', unsubscribe, {once: true});
  } catch (error) {
    unsubscribe?.();
    const message = error instanceof Error ? error.message : '无法读取 CDK 用户信息';
    root.render(<ErrorState message={message} retry={start} />);
  }
}
void start();
