const { spawnSync } = require('node:child_process');
const { mkdtempSync, readdirSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const projectDir = path.resolve(__dirname, '..');
const sourceDir = path.join(projectDir, 'assets/magnetic');
const outDir = mkdtempSync(path.join(tmpdir(), 'magnetic-rules-'));
function checkSpawn(result, command) {
    if (result.error) {
        console.error(`${command} 启动失败：${result.error.message}`);
        return 1;
    }
    if (result.signal) {
        console.error(`${command} 被信号 ${result.signal} 终止。`);
        return 1;
    }
    return result.status ?? 1;
}
const listTs = (folder) => readdirSync(path.join(sourceDir, folder))
    .filter((file) => file.endsWith('.ts'))
    .map((file) => path.join(sourceDir, folder, file));
try {
    const runtimeModules = ['palette', 'suck/magnet-feel'];
    const sources = [
        path.join(projectDir, 'tests/types/cc.d.ts'),
        ...listTs('core'),
        ...listTs('levels'),
        ...runtimeModules.map((file) => path.join(sourceDir, 'runtime', `${file}.ts`)),
    ];
    const tsc = require.resolve('typescript/bin/tsc');
    let result = spawnSync(process.execPath, [
        tsc, '--strict', '--skipLibCheck', '--module', 'commonjs', '--target', 'ES2022',
        '--rootDir', sourceDir, '--outDir', outDir, ...sources,
    ], { stdio: 'inherit' });
    let exitCode = checkSpawn(result, 'TypeScript 编译');
    if (exitCode === 0) {
        const tests = readdirSync(path.join(projectDir, 'tests')).filter((file) => file.endsWith('.test.cjs'))
            .map((file) => path.join(projectDir, 'tests', file));
        if (tests.length === 0) {
            console.log('暂无测试文件，跳过。');
        } else {
            result = spawnSync(process.execPath, ['--test', ...tests], {
                stdio: 'inherit', env: { ...process.env, MAGNETIC_TEST_DIR: outDir },
            });
            exitCode = checkSpawn(result, 'Node 测试');
        }
    }
    process.exitCode = exitCode;
} finally {
    rmSync(outDir, { recursive: true, force: true });
}
