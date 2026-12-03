// 把 art bundle 从主包挪进微信小游戏分包。
//
// 为什么必须挪：微信小游戏主包上限 4MB，引擎 + 场景脚本已经吃掉 3.4MB，
// 贴图音效（约 900KB）再放主包，主包就顶到 3.5MB，之后每加一张插画都在赌命。
// 分包上限 20MB，把美术资源整体挪出去，主包才有余量。
//
// 用法：node tools/subpackage-wechat.cjs [构建产物目录]
const fs = require('node:fs');
const path = require('node:path');

const projectDir = path.resolve(__dirname, '..');
const outDir = path.resolve(projectDir, process.argv[2] || 'build/wechatgame');

const assetsDir = path.join(outDir, 'assets');
const bundleDir = path.join(assetsDir, 'art');
if (!fs.existsSync(bundleDir)) {
    console.error(`没有找到 art bundle：${bundleDir}（先确认 assets/bundles/art 的 meta 里 isBundle=true）`);
    process.exit(1);
}

const subRoot = 'subpackages';
const subDir = path.join(outDir, subRoot);
fs.mkdirSync(subDir, { recursive: true });
const target = path.join(subDir, 'art');
fs.rmSync(target, { recursive: true, force: true });
fs.renameSync(bundleDir, target);
// 微信要求每个分包根目录有自己的入口 game.js：纯资源分包放一个空的即可，
// 缺这个文件开发者工具会直接报"未找到 /subpackages/art/game.js"
fs.writeFileSync(path.join(target, 'game.js'), '// 纯资源分包：贴图与音效，无独立入口逻辑\n');

// settings.json：告诉 Cocos 加载器 art 这个 bundle 在哪个目录
const settingsPath = path.join(outDir, 'src', 'settings.json');
const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
const assetsCfg = settings.assets || (settings.assets = {});
const subs = Array.isArray(assetsCfg.subpackages) ? assetsCfg.subpackages.filter((s) => s && s.name !== 'art') : [];
subs.push({ name: 'art', root: `${subRoot}/art`, bundle: 'art' });
assetsCfg.subpackages = subs;

// 主包不能预加载分包内容：预加载列表里去掉 art（如果有）
if (Array.isArray(assetsCfg.preloadBundles)) {
    assetsCfg.preloadBundles = assetsCfg.preloadBundles.filter((b) => b && b.bundle !== 'art');
}
fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

// game.json：微信侧的分包声明
const gamePath = path.join(outDir, 'game.json');
const game = JSON.parse(fs.readFileSync(gamePath, 'utf8'));
const gsubs = Array.isArray(game.subpackages) ? game.subpackages.filter((s) => s && s.name !== 'art') : [];
gsubs.push({ name: 'art', root: `${subRoot}/art` });
game.subpackages = gsubs;
fs.writeFileSync(gamePath, JSON.stringify(game, null, 2));

function dirSize(dir) {
    let total = 0;
    for (const name of fs.readdirSync(dir)) {
        const p = path.join(dir, name);
        const st = fs.statSync(p);
        total += st.isDirectory() ? dirSize(p) : st.size;
    }
    return total;
}

const mainBytes = dirSize(outDir) - dirSize(target);
console.log(`art 分包已生成：${path.relative(projectDir, target)}（${(dirSize(target) / 1024 / 1024).toFixed(2)}MB）`);
console.log(`主包体积：${(mainBytes / 1024 / 1024).toFixed(2)}MB（上限 4MB）`);
