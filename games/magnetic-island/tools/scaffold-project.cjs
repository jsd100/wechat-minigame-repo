// 生成 magnetic-island 工程骨架。幂等：已存在的 package.json 保留其 uuid，其余文件缺失才写入。
const { randomUUID } = require('node:crypto');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const game = path.resolve(__dirname, '..');
const write = (relative, content) => {
    const file = path.join(game, relative);
    if (existsSync(file)) return;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
    console.log(`create ${relative}`);
};
const dirMeta = () => JSON.stringify({
    ver: '1.2.0', importer: 'directory', imported: true,
    uuid: randomUUID(), files: [], subMetas: {}, userData: {},
}, null, 2) + '\n';

let uuid;
const manifestPath = path.join(game, 'package.json');
if (existsSync(manifestPath)) {
    uuid = JSON.parse(readFileSync(manifestPath, 'utf8')).uuid;
} else {
    uuid = randomUUID();
}

write('package.json', JSON.stringify({
    name: 'magnetic-island',
    uuid,
    scripts: {
        'build:wechatgame': 'node tools/build-wechatgame.cjs',
        test: 'node tools/test-rules.cjs',
        typecheck: 'node tools/typecheck.cjs',
        check: 'node tools/check-project.cjs',
        'dev:cocos': 'node tools/open-creator.cjs',
    },
    creator: { version: '3.8.8' },
}, null, 2) + '\n');

write('tsconfig.json', `{
  /* Base configuration. Do not edit this field. */
  "extends": "./temp/tsconfig.cocos.json",

  /* Add your custom configuration here. */
  "compilerOptions": {
    "strict": false
  }
}
`);

write('build.wechatgame.json', JSON.stringify({
    platform: 'wechatgame',
    outputName: 'wechatgame',
    buildPath: 'project://build',
    debug: true,
    packages: {
        wechatgame: {
            appid: 'wxfe75abd39720dee6',
            orientation: 'portrait',
        },
    },
}, null, 2) + '\n');

for (const dir of ['assets', 'assets/magnetic', 'assets/magnetic/core', 'assets/magnetic/runtime', 'assets/magnetic/levels']) {
    mkdirSync(path.join(game, dir), { recursive: true });
    write(`${dir}.meta`, dirMeta());
}

for (const [file, version] of [
    ['builder.json', '1.3.9'],
    ['cocos-service.json', '3.0.9'],
    ['device.json', '1.0.1'],
    ['engine.json', '1.0.12'],
    ['information.json', '1.0.4'],
    ['program.json', '1.0.4'],
    ['project.json', '1.0.6'],
]) {
    write(`settings/v2/packages/${file}`, JSON.stringify({ __version__: version }, null, 2) + '\n');
}

write('tests/types/cc.d.ts', 'export {};\n');

console.log(`magnetic-island 工程骨架就绪，UUID ${uuid}`);
