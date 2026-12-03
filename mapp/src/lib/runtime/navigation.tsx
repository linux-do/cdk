import {useSyncExternalStore, type AnchorHTMLAttributes, type ImgHTMLAttributes} from 'react';
import {openExternal} from './browser';

const history: string[] = ['/dashboard'];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
export function setLaunchProject(id?: string) {
  history.splice(0, history.length, id ? '/receive/' + encodeURIComponent(id) : '/dashboard');
  notify();
}
export const router = {
  push(path: string) {
    if (path === history.at(-1)) return;
    history.push(path);
    notify();
  },
  back() {
    if (history.length > 1) history.pop();
    else history[0] = '/dashboard';
    notify();
  },
};
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function usePath() {
  return useSyncExternalStore(subscribe, () => history.at(-1)!);
}
export const useRouter = () => router;
export const useGoBack = () => router.back;
export function useParams() {
  return {projectId: decodeURIComponent(usePath().split('/')[2] || '')};
}
export function Link({href = '', onClick, ...props}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        if (href.startsWith('/') && !href.startsWith('//')) router.push(href);
        else void openExternal(href);
      }}
    />
  );
}
export function Image(props: ImgHTMLAttributes<HTMLImageElement>) {
  return <img {...props} />;
}
