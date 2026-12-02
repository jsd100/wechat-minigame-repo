const assert = require('node:assert/strict');
const { join } = require('node:path');
const { test } = require('node:test');
const { kraftBag } = require(join(process.env.BREAKFAST_TEST_DIR, 'runtime/BreakfastMesh.js'));

test('paper bag shading follows broad paper folds instead of random vertex noise', () => {
    const mesh = kraftBag();
    assert.ok(mesh.colors.every((channel) => channel >= 0 && channel <= 1));
    assert.equal(mesh.positions.length / 3, mesh.colors.length / 4);
    for (let vertex = 0; vertex < mesh.positions.length / 3; vertex++) {
        const y = mesh.positions[vertex * 3 + 1];
        const shade = mesh.colors[vertex * 4];
        if (y < .07 || y > .61) continue;
        const expected = .88 * (.94 + .09 * Math.cos(mesh.positions[vertex * 3] * 7) - .035 * y);
        assert.ok(Math.abs(shade - expected) < .00001, 'adjacent vertices must share a continuous paper-fold gradient');
    }
    assert.equal(new Set(mesh.colors.map((channel) => channel.toFixed(4))).size > 20, true);
});
