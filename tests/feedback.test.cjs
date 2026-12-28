const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const portable = process.env.PINBALL_PORTABLE;
const url = pathToFileURL(path.resolve(portable || path.join(__dirname,'../index.html'))).href;
const bundle = require('../assets/fx/manifest.json').assets;
test('作例16点、打点と音源13点を照合',()=>{
    const sheets = bundle.filter(a=>a.ms), sounds = bundle.filter(a=>a.format==='wav');
    assert.equal(sheets.length,16);assert.equal(sounds.length,13);
    assert.equal(sheets.reduce((n,s)=>n+s.ms.length,0),540);
    for(const a of sheets) {
        assert(a.ms.every(ms=>ms>0));assert(a.peak>=0&&a.peak<a.ms.length);
    }
    for(const a of sounds){
        const data=fs.readFileSync(path.join(__dirname,'../assets',a.path));
        assert.equal(data.toString('ascii',0,4),'RIFF');
        assert.equal(data.readUInt32LE(24),48000);
        assert(a.onsetMs>=0 && a.onsetMs<a.lengthMs && a.lengthMs>40);
        const g=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/fx/edit',a.id.slice(3)+'.nodes.json')));
        assert.equal(g.format,'aimusic-nodes');assert.equal(g.title,a.title);
    }
});

test('台選択から発射、実衝突、軽減、次球、ミュートと画面切替',async t=>{
    const browser=await chromium.launch({executablePath:process.env.PINBALL_BROWSER_EXECUTABLE});
    t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1,hasTouch:true});
    const errors=[];
    page.setDefaultTimeout(90000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{
        const dest=r.request().url();
        if(dest===url || dest.startsWith('data:'))return r.continue();
        if(!portable && dest.endsWith('/phaser.min.js'))return r.fulfill({path:require.resolve('phaser/dist/phaser.min.js')});
        errors.push(dest.slice(0,100));return r.abort();
    });
    await page.goto(url);
    await page.waitForSelector('[data-feature=action-spark]');
    await page.evaluate(()=>{
        window.travel=[];window.count=0;window.taps=0;window.scrolls=0;
        addEventListener('pointermove',e=>{if(e.pointerType==='mouse')travel.push([e.clientX,e.clientY])},true);
        addEventListener('click',()=>count++,true);
        addEventListener('touchstart',()=>taps++,true);
        addEventListener('scroll',()=>scrolls++,true);
    });
    await page.mouse.move(640,450);
    const center=async sel=>{const b=await page.locator(sel).boundingBox();return [b.x+b.width/2,b.y+b.height/2];};
    for(const selector of ['[data-feature=action-spark]','#launch-button']){
        await page.waitForSelector(selector);
        if(selector==='#launch-button'){
            await page.waitForFunction(()=>pinballGame.mode==='play'&&pinballGame.audio.musicNode);
            await page.evaluate(()=>pinballGame.game.loop.sleep());
        }
        const [x,y]=await center(selector);
        await page.mouse.move(x,y,{steps:8});
        await page.mouse.click(x,y);
    }
    const trace=await page.evaluate(()=>{
        const app=pinballGame,g=app.play,fx=g.feedback,a=app.audio;
        const step=n=>{for(let i=0;i<n;i++)g.update(0,1000/60);};
        const distance=travel.slice(1).reduce((s,[x,y],i)=>s+Math.hypot(x-travel[i][0],y-travel[i][1]),0);
        const out={count,scrolls,distance,first:travel[0],mid:travel[8],last:travel.at(-1),aim:g.aim,
            started:!g.waitingLaunch,images:app.media.images.size,sounds:a.buffers.size};
        step(103);
        const spark=fx.layers.find(e=>e.name==='spark');
        Object.assign(out,{tick:g.runtime.frame,peak:spark?.peak,firstFrame:Number(spark?.sprite.frame.name),
            chains:fx.bolts[0]?.points.length,sound:a.history.filter(x=>x==='se-spark').length,
            foreground:spark?.sprite.depth<g.ball.gameObject.depth});
        step(5);
        const f=spark?.sprite.frame.name;
        app.pauseRound(); step(14);
        out.frozen=f===spark?.sprite.frame.name && g.runtime.frame===108;
        app.resumeRound();
        step(88);
        out.hit=g.score;out.path=fx.bolts[0]?.points.length;
        out.drops=fx.labels.filter(l=>l.label.text==='+200').length;
        const nodes=a.nodes.size;
        a.setMuted(true);
        for(let i=0;i<80;i++)fx.fire('kill',{x:100,y:200});
        out.limits=fx.layers.length===32&&a.nodes.size===nodes;
        g.ball.setPosition(400,1100);g.update();
        out.cleared=g.waitingLaunch&&!fx.bolts.length&&!fx.layers.length&&!fx.labels.length;
        document.querySelector('#reduce-effects').click();
        g.launchBall(); step(108);
        out.reduced=app.reduceEffects&&!fx.layers.length&&!fx.bolts.length&&!fx.labels.length;
        document.querySelector('#reduce-effects').click();
        app.game.loop.wake();
        return out;
    });
    console.log('desktop',trace);
    assert.equal(trace.count,2);assert.equal(trace.scrolls,0);
    assert(trace.started&&trace.foreground&&trace.frozen&&trace.limits&&trace.cleared&&trace.reduced);
    assert.equal(trace.tick,103);assert.equal(trace.aim,-1);
    assert.equal(trace.images,55);assert.equal(trace.sounds,23);
    assert.equal(trace.peak,trace.firstFrame);assert.equal(trace.sound,1);assert.equal(trace.chains,3);
    assert.equal(trace.hit,560);assert.equal(trace.path,5);assert.equal(trace.drops,2);
    await page.click('#tables-button');
    await page.waitForFunction(()=>pinballGame.mode==='edit'&&!pinballGame.play.feedback);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{scrolls=0;taps=0});
    await page.tap('[data-feature=lab-prisms]');
    await page.waitForFunction(()=>pinballGame.mode==='play');
    await page.evaluate(()=>pinballGame.game.loop.sleep());
    await page.tap('#launch-button');
    const touch=await page.evaluate(()=>{
        const g=pinballGame.play;
        for(let i=0;i<84;i++)g.update(0,1000/60);
        const out={taps,scrolls,width:document.documentElement.scrollWidth,
            balls:g.runtime.liveBalls().length,award:g.sweepAwarded,frames:g.feedback.layers.map(e=>e.name)};
        pinballGame.game.loop.wake();
        return out;
    });
    console.log('mobile',touch);
    assert.equal(touch.taps,2);assert.equal(touch.scrolls,0);assert.equal(touch.width,390);
    assert(touch.award&&touch.balls===3&&touch.frames.includes('split')&&touch.frames.includes('gold'));
    assert.deepEqual(errors,[]);
});
