const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const generator = path.resolve(__dirname, '../bake-breakfast-note.py');
const licensedFont = path.resolve(__dirname, '../assets/long-cang/long-cang.ttf');

test('bakes a transparent local handwritten breakfast note without an installed font', () => {
    const output = path.join(mkdtempSync(path.join(tmpdir(), 'breakfast-note-')), 'note.png');
    const result = spawnSync('python3', [generator, '--font', licensedFont, '--output', output], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(output), true);
    const metadata = execFileSync('magick', [output, '-format', '%w %h %[channels] %A', 'info:'], { encoding: 'utf8' });
    assert.match(metadata, /^\d+ \d+ srgba (True|4\.0 Blend)$/);
    const [width, height] = metadata.split(' ').slice(0, 2).map(Number);
    assert.ok(width >= 256 && height >= 200 && width >= height, metadata);
    const corner = execFileSync('magick', [output, '-format', '%[pixel:p{0,0}]', 'info:'], { encoding: 'utf8' });
    assert.match(corner, /0\)$/, corner);
});

test('a missing local font fails rather than leaving a replacement-font artifact', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'breakfast-note-missing-'));
    const output = path.join(directory, 'note.png');
    const missing = path.join(directory, 'missing.ttf');
    const result = spawnSync('python3', [generator, '--font', missing, '--output', output], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /font|字体/i);
    assert.equal(existsSync(output), false);
});
