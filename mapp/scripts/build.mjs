import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build, loadEnv} from 'vite';
import {pack} from '@discourse-mini-app/sdk/pack';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const env = loadEnv('production', root, 'MINI_APP_');
const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
const test = process.argv.includes('--test');
const testId = '00000000-0000-7000-8000-000000000001';
const id = test ? testId : manifest.id;
const uuidV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
if (!uuidV7.test(id) || (!test && id === testId)) {
    console.error('请在 manifest.json 的 id 中填写 Linux DO 管理页分配的 UUIDv7。');
    process.exit(1);
}
const version = env.MINI_APP_VERSION ?? manifest.version;
if (!/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(version) || version.length > 64) {
    throw new Error('MINI_APP_VERSION 必须是 x.y.z 格式');
}
manifest.id = id;
manifest.version = version;
const apiOrigin = env.MINI_APP_API_ORIGIN?.trim();
if (apiOrigin) {
    for (const endpoint of Object.values(manifest.endpoints)) {
        endpoint.url = new URL(new URL(endpoint.url).pathname, apiOrigin).href;
    }
}

await build({root, configFile: 'vite.config.ts', define: {__MINI_APP_ID__: JSON.stringify(id)}});
const files = {
    'index.html': await readFile('src/template.html'),
    'app.js': await readFile('dist/web/app.js'),
    'app.css': await readFile('dist/web/app.css'),
    'strings.json': await readFile('src/strings.json'),
};
const result = await pack({
    manifest,
    files,
    outputDirectory: test ? 'dist/package-test' : 'dist/package',
});
console.log('Created ' + result.file + ' (' + result.size + ' bytes), SHA-256 ' + result.zipSha256);
if (test) console.log('仅用于本地 ZIP 格式验证，非正式平台包。');
