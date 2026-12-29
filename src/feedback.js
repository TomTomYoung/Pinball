// Presentation is a consumer of contacts, never a second collision detector.
// Times use the game's fixed-step clock. The first visible cut is the studio's
// chosen peak, so arbitrary impacts need no lookahead or delayed physics.
class PinballFeedback {
    // [picture, sound, diameter in board pixels, lifetime (s), source gain]
    static cues = {
        launch: ['launch','launch',145,.19,.46],
        rail:   ['tap','tap',62,.15,.34],
        paddle: ['paddle','paddle',137,.22,.52],
        bell:   ['bell','bell',164,.27,.46],
        heavy:  ['heavy','heavy',122,.23,.42],
        guard:  ['guard','guard',122,.26,.34],
        bore:   ['bore','bore',177,.22,.38],
        blast:  ['blast','blast',310,.48,.56],
        kill:   ['kill','kill',158,.34,.35],
        spark:  ['spark','spark',158,.36,.51],
        link:   ['arc',null,109,.29,0],
        upgrade:['arc','split',127,.34,.29],
        gold:   ['gold','gold',193,.46,.4],
        warp:   ['warp','warp',145,.35,.41],
        catch:  ['warp','warp',106,.27,.24],
        shards: ['shards','kill',154,.32,.42],
        split:  ['split','split',191,.38,.42],
        spring: ['pulse','paddle',160,.245,.43],
        spawn:  ['warp',null,114,.32,0]
    };
    static hop = .032;
    static picks(app) {
        const bar = $('fx-picks');
        for (const button of bar.querySelectorAll('[data-feature]')) {
            const id = 'fx-' + button.dataset.art, a = app.media.assets[id], img = app.media.images.get(id);
            if (img) {
                const c = document.createElement('canvas');
                c.width = a.width; c.height = a.height;
                c.getContext('2d').drawImage(img, a.peak % a.cols * a.width, Math.floor(a.peak/a.cols)*a.height,
                    a.width, a.height, 0, 0, a.width, a.height);
                button.style.setProperty('--art','url('+c.toDataURL()+')');
            }
            button.onclick = () => app.startTable(button.dataset.feature, button.dataset.feature==='action-spark' ? -1 : 0);
        }
        bar.hidden = false;
    }
    constructor(scene) {
        this.scene = scene;
        this.stage = new ImpactStage(this);
        this.layers = []; this.labels = []; this.bolts = [];
        this.wave = null;
        this.linkDelay = 0;
        this.lamps = scene.add.graphics().setDepth(-2);
        this.edges = scene.add.graphics().setDepth(70);
        this.rim = scene.add.graphics().setDepth(87);
        this.accent = parseInt((scene.table?.accent ?? '#80dcff').slice(1),16);
    }
    get time() { return this.scene.runtime?.time ?? 0; }
    get reduced() { return this.scene.app.reduceEffects; }

    chainTarget(index) { this.linkDelay=index*PinballFeedback.hop; }
    fire(name, point, opts={}) {
        if(this.linkDelay && (name==='kill'||name==='shards'))opts={...opts,delay:this.linkDelay};
        const {x,y} = point, {skin, board, app} = this.scene;
        const [picture, sound, size, duration, gain] = PinballFeedback.cues[name];
        const pan = Math.max(-.65, Math.min(.65,(x/board.width-.5)*1.3));
        if (sound && !opts.silent) {
            const key = 'se-'+sound;
            if (app.audio.buffers.has(key)) {
                const played=app.audio.cue(key,opts.delay??0,gain*(opts.volume??1),opts.rate??1,pan);
                if(played)this.accentSound(name,pan,opts);
            }
            else if (app.audio.ready && app.audio.buffers.size) app.audio.cue(name==='bell'?'bumper':'wall-soft');
        }
        if (this.reduced) return false;
        this.stage.hit(name,x,y,opts);
        const id = 'fx-'+picture;
        if (!skin.has(id)) { skin.hit(x,y); return false; }
        const a=skin.media.assets[id], start=this.time+(opts.delay??0);
        if (this.layers.length>=32) this.layers.shift().sprite.destroy();
        const sprite=this.scene.add.image(x,y,skin.media.key(id),a.peak)
            .setScale((opts.size??size)/a.width).setDepth(72).setRotation(opts.angle??0)
            .setAlpha(opts.alpha??.93).setVisible(start<=this.time);
        const end=a.ms.slice(a.peak).reduce((v,n)=>v+n,0);
        this.layers.push({name,sprite,start,duration,ms:a.ms,peak:a.peak,end,alpha:opts.alpha??.93});
        if (['launch','paddle','bell','spark','blast','split','gold','kill'].includes(name)) {
            const gold = name==='gold';
            if (gold || !this.wave?.gold || this.time-this.wave.t>.55)
                this.wave={y,t:this.time,gold,color:gold?0xffce59:name==='blast'||name==='kill'?0xff7e56:this.accent};
        }
        return true;
    }
    accentSound(name,pan,opts) {
        // Reuse the studio's transient and bass stems. Only a primary sound
        // admitted by the mixer may add a second layer to its eight voices.
        const audio=this.scene.app.audio;
        const layer=(id,level,rate,delay=0,side=pan)=>audio.cue('se-'+id,delay,level,rate,side);
        switch(name){
            case 'launch': layer('paddle',.3,.68);break;
            case 'bell': layer('heavy',.32,.87);break;
            case 'spring':
            case 'paddle': layer('heavy',.55,.7);break;
            case 'spark':
                layer('blast',.38,.76);
                if(opts.last)layer('guard',.29,1.62,opts.delayEnd,opts.last[0]/this.scene.board.width- .5);
                break;
            case 'blast': layer('heavy',.58,.63);layer('kill',.34,.83,.096,-pan);break;
            case 'gold': layer('bell',.32,1.28,.13,-pan);break;
            case 'bore': layer('guard',.25,1.5);break;
            case 'split': layer('bore',.28,.8);break;
        }
    }
    caption(text,point,color='#fff1ad') {
        if (this.reduced) return;
        const {x,y}=point, {width,height}=this.scene.board;
        const label=this.scene.add.text(0,0,text,{fontFamily:'system-ui,sans-serif',
            fontStyle:'italic bold',fontSize:'31px',color,stroke:'#081221',strokeThickness:6})
            .setOrigin(.5).setDepth(84);
        const half=label.width/2+8, left=Math.max(half,Math.min(width-half,x));
        let top=Math.max(57,Math.min(height-30,y));
        for (const other of this.labels) {
            if (Math.abs(other.label.x-left)<70 && Math.abs(other.label.y-top)<30) top=Math.max(55,top-34);
        }
        label.setPosition(left,top).setVisible(!this.linkDelay);
        if(this.labels.length>=12)this.labels.shift().label.destroy();
        this.labels.push({label,top,start:this.time+this.linkDelay,duration:.68});
    }
    award(text) {
        const x=this.scene.board.width/2;
        const prev=this.stage.sign;
        if (prev?.rank===4 && this.time-prev.t<.4) {
            this.stage.callout(prev.label.text+'　'+text,0xffc340,this.time,4); return;
        }
        this.fire('gold',{x:x-180,y:116},{size:134});
        this.fire('gold',{x:x+180,y:116},{size:134,silent:true});
        this.stage.callout(text,0xffc340,this.time,4);
    }
    bumper(o,repeat) {
        const {x,y}=o.gameObject;
        this.fire('bell',{x,y},{size:Math.min(220,o.radius*4.7),rate:(repeat?.93:1.04+Math.min(.23,o.score*.0005))+Math.min(.34,this.time-this.stage.lastBell<1.2?this.stage.streak*.08:0)});
        if (o.score) this.caption('+'+o.score,{x,y:y-o.radius-23});
    }
    contact(ball,other,pair) {
        if(other.type==='bumper')return;
        const rt=this.scene.runtime, p=pair.collision?.supports?.[0]??rt.position(ball);
        if (other.type==='flipper'&&other.isFlipping) {
            this.caption('+10',{x:p.x,y:p.y-40},'#abf0ff'); return;
        }
        const c=other.entity?.components;
        if (c?.health || c?.spring || c?.upgrade || c?.capture || c?.warp || c?.split || c?.absorber || pair.isSensor) return;
        const v=rt.velocity(ball), u=rt.surfaceVelocity(other,[p.x,p.y]), n=pair.collision?.normal;
        const speed=n?Math.abs((v[0]-u[0])*n.x+(v[1]-u[1])*n.y):Math.hypot(v[0]-u[0],v[1]-u[1]);
        if (speed<65)return;
        const power=Math.min(1,speed/780);
        this.fire('rail',p,{size:29+power*65,rate:.84+power*.39,volume:.38+.66*power,angle:Math.atan2(v[1],v[0])});
    }
    action(kind,p,size,points,angle) {
        if (kind==='lightning') {
            if (!this.reduced && points.length>1) {
                if(this.bolts.length>=6)this.bolts.shift();
                this.bolts.push({t:this.time,points});
                this.stage.callout(points.length+' CHAIN',0x48deff,this.time+(points.length-1)*PinballFeedback.hop,3);
                for(let i=1;i<points.length;i++)
                    this.fire('link',{x:points[i][0],y:points[i][1]},{delay:i*PinballFeedback.hop});
            }
            return this.fire('spark',p,{last:points.length>1?points.at(-1):null,delayEnd:(points.length-1)*PinballFeedback.hop});
        }
        if (kind==='blast') return this.fire('blast',p,{size:size*2});
        if (kind==='paddle') return this.fire('paddle',p,{size:105+size*.64,rate:.96+size*.0016});
        if (kind==='bore') return this.fire('bore',p,{angle});
        const cue={burst:'heavy',ring:'upgrade',shield:'guard',spawn:'spawn',spring:'spring',kill:'kill',shards:'shards'}[kind];
        return cue ? this.fire(cue,p) : false;
    }
    lightning(g,x,y,ex,ey,phase,power,steps) {
        const dx=ex-x,dy=ey-y,d=Math.hypot(dx,dy)||1,scale=Math.min(d*.13,32);
        const path=[{x,y}];
        for(let j=1;j<=steps;j++){
            const q=j/steps;
            const offset=j===steps?0:scale*(Math.sin(phase*3+j*7.1)+.62*Math.cos(phase+j*9.7));
            const u=x+q*dx-offset*dy/d,v=y+q*dy+offset*dx/d;
            path.push({x:u,y:v});
            if(j%4===2){
                const side=j%8===2?1:-1;
                const mx=u+dx*.09-side*dy*.13,my=v+dy*.09+side*dx*.13;
                g.lineStyle(2,0x58cfff,.92*power).beginPath().moveTo(u,v).lineTo(mx,my)
                    .lineTo(mx-dx*.055,my-dy*.055).lineTo(u-side*dy*.24,v+side*dx*.24).strokePath();
            }
        }
        for(const [w,c,a] of [[34,0x336aff,.19],[17,0x2a9fff,.39],[9,0x56dfff,.85],[4,0xffffff,1]]){
            g.lineStyle(w*(.53+.47*power),c,a*power).strokePoints(path);
        }
    }
    drawBolts(g,t) {
        this.bolts=this.bolts.filter(b=>t-b.t<.48);
        for(const b of this.bolts) {
            const elapsed=t-b.t,phase=Math.floor(elapsed*24);
            const [sx,sy]=b.points[0];
            if(elapsed<.21)this.lightning(g,sx+(sx>this.scene.board.width/2?-63:63),-12,sx,sy,
                phase,1-(elapsed/.21)**2,18);
            for(let i=1;i<b.points.length;i++){
                const age=elapsed-(i-1)*PinballFeedback.hop;
                if(age<0||age>.35)continue;
                const [x,y]=b.points[i-1],[ex,ey]=b.points[i];
                const k=Math.min(1,.22+age/PinballFeedback.hop);
                this.lightning(g,x,y,x+(ex-x)*k,y+(ey-y)*k,phase+i*11,1-(age/.35)**2,10);
            }
        }
    }
    drawLamps(t) {
        const g=this.lamps, {table,board}=this.scene;
        g.clear();
        if(!table)return;
        const w=this.wave;
        for(let i=0;i<36;i++){
            const y=166+i*19, distance=w?Math.abs(w.y-y):0;
            const pulse=w?Math.max(0,1-Math.abs((t-w.t)*1500-distance)/178):0;
            const color=pulse?w.color:this.accent;
            const power=.29+.22*(i%4===0)+pulse*.46;
            for(const x of [24,board.width-24]){
                if(pulse>0){
                    const side=x<board.width/2?1:-1;
                    g.fillStyle(color,.18*pulse).fillCircle(x,y,23);
                    g.fillStyle(color,.84*pulse).fillTriangle(x,y-7,x,y+7,x+side*53*pulse,y);
                    g.fillStyle(0xfffbd7,.91*pulse).fillRect(x-5,y-6,10,12);
                }
                g.fillStyle(color,.085+.13*pulse).fillRoundedRect(x-5,y-8,10,16,4);
                g.fillStyle(color,power).fillRoundedRect(x-2,y-5,4,10,2);
                if(pulse>.45)g.fillStyle(0xffffff,pulse*.94).fillRect(x-1,y-4,2,8);
            }
        }
    }
    draw() {
        const {runtime:rt,isGameOver}=this.scene,t=this.time;
        if(isGameOver||this.reduced)return;
        this.drawLamps(t);this.stage.draw(t);
        this.edges.clear();this.rim.clear();
        this.drawBolts(this.edges,t);
        for (const b of rt.liveBalls()){
            if(b.runtime.heldBy)continue;
            const {x,y}=rt.position(b),r=b.radius, kind=rt.action.kind(b);
            const color=kind==='normal'?this.accent:rt.action.color(kind);
            this.rim.fillStyle(color,.075).fillCircle(x,y,r+13);
            this.rim.fillStyle(color,.18).fillCircle(x,y,r+6);
            this.rim.lineStyle(2,0x041528,.94).strokeCircle(x,y,r+1);
            this.rim.lineStyle(1.6,0xffffff,.85).strokeCircle(x,y,r+2.6);
        }
        for(let i=this.layers.length-1;i>=0;i--){
            const e=this.layers[i], q=(t-e.start)/e.duration;
            if(q<0)continue;
            if(q>=1){e.sprite.destroy();this.layers.splice(i,1);continue;}
            let frame=e.peak, elapsed=q*e.end;
            while(frame+1<e.ms.length && elapsed>=e.ms[frame])elapsed-=e.ms[frame++];
            e.sprite.setVisible(true).setFrame(frame).setAlpha(e.alpha*Math.min(1,(1-q)*2.8));
            if(e.name==='blast'){
                // The unscaled limit is the same radius the damage test used.
                const {x,y,displayWidth}=e.sprite;
                this.rim.lineStyle(3,0xffb35f,.82*(1-q)).strokeCircle(x,y,displayWidth/2);
            }
        }
        for(let i=this.labels.length-1;i>=0;i--){
            const e=this.labels[i],q=(t-e.start)/e.duration;
            if(q>=1){e.label.destroy();this.labels.splice(i,1);continue;}
            if(q<0)continue;
            e.label.setVisible(true).setY(e.top-47*(1-(1-q)**2)).setScale(1+.34*Math.max(0,1-q*4)**2)
                .setAlpha(Math.min(1,(1-q)*3));
        }
    }
    clear() {
        this.stage.clear();this.linkDelay=0;
        for(const e of this.layers)e.sprite.destroy();
        for(const e of this.labels)e.label.destroy();
        this.layers=[]; this.labels=[]; this.bolts=[]; this.wave=null;
        for(const g of [this.lamps,this.rim,this.edges])if (g.scene)g.clear();
    }
    destroy() {
        this.clear(); this.stage.destroy(); this.lamps.destroy(); this.rim.destroy(); this.edges.destroy();
    }
}
