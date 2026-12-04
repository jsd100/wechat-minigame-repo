const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');

const game = path.resolve(__dirname, '..');
const read = (relative) => readFileSync(path.join(game, relative), 'utf8');
const manifest = JSON.parse(read('package.json'));
assert.match(manifest.uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, '工程 package.json 必须持有规范 UUID');
assert.equal(manifest.creator.version, '3.8.8');
const APP_ID = 'wxfe75abd39720dee6';
for (const file of [
    'build.wechatgame.json',
    'build.wechatgame.playtest.json',
    'build.wechatgame.release.json',
    'build.wechatgame.engine-plugin.json',
]) {
    if (!existsSync(path.join(game, file))) continue;
    const config = JSON.parse(read(file));
    assert.equal(config.platform, 'wechatgame', `${file} 必须是微信小游戏构建`);
    assert.equal(config.packages.wechatgame.appid, APP_ID, `${file} 必须使用正式 AppID ${APP_ID}`);
    assert.equal(config.packages.wechatgame.orientation, 'portrait', `${file} 必须保持竖屏`);
}

for (const relative of [
    'package.json', 'tsconfig.json', 'build.wechatgame.json',
    'assets.meta', 'assets/magnetic.meta',
    'assets/magnetic/core.meta', 'assets/magnetic/runtime.meta', 'assets/magnetic/levels.meta',
    'tests/types/cc.d.ts',
]) assert.ok(existsSync(path.join(game, relative)), `missing magnetic-island project file ${relative}`);

for (const relative of ['package.json', 'tsconfig.json', 'build.wechatgame.json', 'README.md']) {
    if (!existsSync(path.join(game, relative))) continue;
    const content = read(relative);
    assert.ok(!content.includes('breakfast'), `${relative} 不得引用早餐工程`);
    assert.ok(!content.includes('wx136b6cd4db8ee9c0'), `${relative} 不得包含早餐 AppID`);
}
console.log(`Magnetic Island project checks passed. uuid=${manifest.uuid}`);
