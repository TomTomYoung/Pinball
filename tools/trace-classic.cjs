// Generate replay data for the Pinball Arcade article. No user or saved-game data.
const { loadApp, scene } = require('../tests/harness.cjs');
const a = loadApp();
const table = a.PINBALL_TABLES.find(t => t.id === 'classic');
const tick = 1000 / 60;
const hold = 15;

function trace(press) {
    const game = scene(new a.GameScene(a.app));
    game.init({ layoutData: table.layout, tableId: table.id });
    game.create();
    game.matter.world.autoUpdate = false;
    game.aim = -1;
    game.launchBall();
    const left = game.objects.find(o => o.type === 'flipper' && o.isLeft);
    const bumpers = game.objects.filter(o => o.type === 'bumper');
    const frames = [];
    for (let i = 0; i < 1800 && !game.waitingLaunch; i++) {
        const ball = game.ball.gameObject;
        const hits = bumpers.reduce((mask, o, n) => mask | (o.collected ? 1 << n : 0), 0);
        frames.push([Math.round(ball.x), Math.round(ball.y), Math.round(left.gameObject.angle * 10), game.score, hits]);
        const next = i + 1;
        game.keys.left.isDown = press !== null && next >= press && next < press + hold;
        game.update(next * tick, tick);
    }
    if (!game.waitingLaunch) throw Error('Ball did not drain');
    game.shutdown();
    return { press, frames };
}

const result = {
    table: table.id, fps: 60, hold,
    layout: table.layout.objects.filter(o => o.type !== 'ball'),
    runs: [124, 125, null].map(trace)
};
console.log('export const replay = ' + JSON.stringify(result) + ';');
