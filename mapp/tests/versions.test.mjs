import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {test} from 'node:test';

const mapp = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const sdk = JSON.parse(readFileSync(new URL('../sdk/package.json', import.meta.url), 'utf8'));
const mappLock = readFileSync(new URL('../pnpm-lock.yaml', import.meta.url), 'utf8');

function importerVersions(lock) {
    const section = lock.split('\npackages:')[0];
    const versions = new Map();
    let name;
    for (const line of section.split('\n')) {
        const dependency = line.match(/^ {6}(['"]?)([^:'"]+)\1:$/);
        if (dependency) name = dependency[2];
        const version = line.match(/^ {8}version: ([^\s(]+)/);
        if (version && name) versions.set(name, version[1]);
    }
    return versions;
}

test(
    '微应用与 frontend 使用相同 Node.js、pnpm 和公共直接依赖锁定版本',
    {
        skip: existsSync(new URL('../../frontend/package.json', import.meta.url))
            ? false
            : '独立目录中未提供网页版版本基准',
    },
    () => {
        const frontend = JSON.parse(
            readFileSync(new URL('../../frontend/package.json', import.meta.url), 'utf8'),
        );
        const frontendLock = readFileSync(
            new URL('../../frontend/pnpm-lock.yaml', import.meta.url),
            'utf8',
        );
        assert.equal(mapp.engines.node, frontend.engines.node);
        assert.equal(mapp.packageManager, frontend.packageManager);
        const original = importerVersions(frontendLock);
        const actual = importerVersions(mappLock);
        const common = {...frontend.dependencies, ...frontend.devDependencies};
        for (const [name, version] of Object.entries({
            ...mapp.dependencies,
            ...mapp.devDependencies,
        })) {
            if (Object.hasOwn(common, name)) {
                assert.equal(version, original.get(name), name + ' package.json version');
                assert.equal(actual.get(name), original.get(name), name + ' lockfile version');
            }
        }
    },
);

test('微应用使用独立的 Vite 和 SDK 工程', () => {
    assert.equal(sdk.version, '0.4.0');
    assert.equal(mapp.devDependencies.vite, '8.3.5');
    assert.equal(mapp.dependencies.next, undefined);
    assert.equal(mapp.dependencies.bun, undefined);
});
