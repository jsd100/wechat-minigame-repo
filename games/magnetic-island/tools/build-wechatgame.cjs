const { spawnSync } = require('node:child_process');
const { readFileSync, statSync } = require('node:fs');
const path = require('node:path');

const projectDir = path.resolve(__dirname, '..');
// 默认调试包；COCOS_BUILD_CONFIG=build.wechatgame.playtest.json 生成试玩包（非 debug）
const configPath = path.resolve(projectDir, process.env.COCOS_BUILD_CONFIG || 'build.wechatgame.json');
const { buildPath, outputName, packages } = require(configPath);
const outputDir = path.resolve(projectDir, buildPath.replace(/^project:\/\//, ''), outputName);
const expectedAppid = packages?.wechatgame?.appid;
function findRepoRoot(start) {
    let current = start;
    while (true) {
        if (statSync(path.join(current, '.tooling'), { throwIfNoEntry: false })?.isDirectory()) return current;
        const parent = path.dirname(current);
        if (parent === current) throw new Error('无法从构建脚本向上找到包含 .tooling 的仓库根。');
        current = parent;
    }
}

const repoDir = findRepoRoot(__dirname);
const creator = process.env.COCOS_CREATOR_BIN || path.join(
    repoDir, '.tooling/apps/CocosCreator.app/Contents/MacOS/CocosCreator',
);

const result = spawnSync(creator, ['--project', projectDir, '--build', `configPath=${configPath}`], {
    cwd: projectDir,
    stdio: 'inherit',
});

if (result.error) {
    console.error(`无法启动 Cocos Creator。请检查 ${creator}，或用 COCOS_CREATOR_BIN 指定可执行文件。`);
    console.error(result.error.message);
    process.exit(1);
}

// Cocos Creator 3.8 uses 36 as its successful build exit code.
if (result.signal) {
    console.error(`微信小游戏构建被信号 ${result.signal} 终止。`);
    process.exit(1);
}
if (result.status !== 36) {
    console.error(`微信小游戏构建失败（Cocos 退出码 ${result.status}）。`);
    process.exit(result.status || 1);
}

for (const filename of ['game.js', 'game.json', 'project.config.json']) {
    const file = path.join(outputDir, filename);
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
        console.error(`微信小游戏构建产物缺少 ${file}`);
        process.exit(1);
    }
}

const projectConfig = JSON.parse(readFileSync(path.join(outputDir, 'project.config.json'), 'utf8'));
if (projectConfig.appid !== expectedAppid) {
    console.error(`构建产物 AppID ${projectConfig.appid} 与配置 ${expectedAppid} 不一致。`);
    process.exit(1);
}
if (projectConfig.appid === 'touristappid') {
    console.error('构建产物仍在使用测试号 touristappid，请检查构建配置。');
    process.exit(1);
}

console.log(`微信小游戏包已生成于 ${outputDir}（配置 ${path.basename(configPath)}，AppID ${projectConfig.appid}）`);
