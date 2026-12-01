import {fileURLToPath} from 'node:url';
import manifest from './manifest.json' with {type: 'json'};
import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';

const resolvePath = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig(({command, mode}) => {
  const env = loadEnv(mode, resolvePath('.'), 'MINI_APP_');
  const dev = command === 'serve';
  const webOrigin = new URL(
    env.MINI_APP_WEB_ORIGIN || (dev ? 'http://localhost:3000' : 'https://cdk.linux.do'),
  ).origin;
  return {
    plugins: [react()],
    resolve: {alias: {'@': resolvePath('./src')}},
    define: {
      'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production'),
      __MINI_APP_VERSION__: JSON.stringify(env.MINI_APP_VERSION || manifest.version),
      __MINI_APP_ID__: JSON.stringify(manifest.id),
      __CDK_WEB_ORIGIN__: JSON.stringify(webOrigin),
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: {'/api': process.env.CDK_PREVIEW_API || 'http://localhost:8000'},
    },
    build: {
      outDir: 'dist/web',
      emptyOutDir: true,
      target: 'es2022',
      cssCodeSplit: false,
      sourcemap: false,
      lib: {
        entry: resolvePath('./src/main.tsx'),
        name: 'LinuxDoCdkMapp',
        formats: ['iife'],
        fileName: () => 'app.js',
        cssFileName: 'app',
      },
    },
  };
});
