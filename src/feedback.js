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
        this.layers = []; this.labels = []; this.bolts = [];
        this.wave = null;
        this.lamps = scene.add.graphics().setDepth(-2);
        this.edges = scene.add.graphics().setDepth(70);
        this.rim = scene.add.graphics().setDepth(87);
        this.accent = parseInt((scene.table?.accent ?? '#80dcff').slice(1),16);
    }
    get time() { return this.scene.runtime?.time ?? 0; }
    get reduced() { return this.scene.app.reduceEffects; }

    fire(name, point, opts={}) {
        const {x,y} = point, {skin, board, app} = this.scene;
        const [picture, sound, size, duration, gain] = PinballFeedback.cues[name];
        const pan = Math.max(-.65, Math.min(.65,(x/board.width-.5)*1.3));
        if (sound && !opts.silent) {
            const key = 'se-'+sound;
            if (app.audio.buffers.has(key)) app.audio.cue(key,0,gain*(opts.volume??1),opts.rate??1,pan);
            else if (app.audio.ready && app.audio.buffers.size) app.audio.cue(name==='bell'?'bumper':'wall-soft');
        }
        if (this.reduced) return false;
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
    caption(text,point,color='#fff1ad',banner=false) {
        if (this.reduced) return;
        const {x,y}=point, {width,height}=this.scene.board;
        const label=this.scene.add.text(0,0,text,{fontFamily:'system-ui,sans-serif',
            fontStyle:'bold',fontSize:banner?'32px':'25px',color,stroke:'#081221',strokeThickness:6})
            .setOrigin(.5).setDepth(84);
        const half=label.width/2+8, left=Math.max(half,Math.min(width-half,x));
        let top=Math.max(57,Math.min(height-30,y));
        if (!banner) for (const other of this.labels) {
            if (Math.abs(other.label.x-left)<70 && Math.abs(other.label.y-top)<30) top=Math.max(55,top-34);
        }
        label.setPosition(left,top);
        if(this.labels.length>=12)this.labels.shift().label.destroy();
        this.labels.push({label,top,start:this.time,duration:banner?1.1:.62,banner});
    }
    award(text) {
        const x=this.scene.board.width/2;
        const prev=this.labels.find(l=>l.banner && this.time-l.start<.4);
        if (prev) { prev.label.setText(prev.label.text+'　'+text); return; }
        this.fire('gold',{x:x-180,y:116},{size:134});
        this.fire('gold',{x:x+180,y:116},{size:134,silent:true});
        this.caption(text,{x,y:119},'#ffe293',true);
    }
    bumper(o,repeat) {
        const {x,y}=o.gameObject;
        this.fire('bell',{x,y},{size:Math.min(220,o.radius*4.7),rate:repeat?.93:1.04+Math.min(.23,o.score*.0005)});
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
                for(let i=1;i<points.length;i++)
                    this.fire('link',{x:points[i][0],y:points[i][1]},{delay:i*.032});
            }
            return this.fire('spark',p);
        }
        if (kind==='blast') return this.fire('blast',p,{size:size*2});
        if (kind==='paddle') return this.fire('paddle',p,{size:105+size*.64,rate:.96+size*.0016});
        if (kind==='bore') return this.fire('bore',p,{angle});
        const cue={burst:'heavy',ring:'upgrade',shield:'guard',spawn:'spawn',spring:'spring',kill:'kill',shards:'shards'}[kind];
        return cue ? this.fire(cue,p) : false;
    }
    drawBolts(g,t) {
        this.bolts=this.bolts.filter(b=>t-b.t<.39);
        for(const b of this.bolts) for(let i=1;i<b.points.length;i++){
            const age=t-b.t-(i-1)*.032;
            if(age<0||age>.28)continue;
            const [x,y]=b.points[i-1], [ex,ey]=b.points[i], dx=ex-x,dy=ey-y;
            const d=Math.hypot(dx,dy)||1,alpha=1-(age/.28)**2;
            const phase=Math.floor(age*28)+i*11;
            let px=x,py=y;
            for(let j=1;j<=10;j++){
                if(j/10>Math.min(1,.4+age/.032))break;
                const q=j/10, offset=j===10?0:Math.sin(phase*3+j*7.1)*6+Math.cos(phase+j*9.7)*5;
                const tx=x+q*dx-offset*dy/d, ty=y+q*dy+offset*dx/d;
                g.lineStyle(15,0x228dff,.2*alpha).lineBetween(px,py,tx,ty);
                g.lineStyle(6,0x36ddff,.7*alpha).lineBetween(px,py,tx,ty);
                g.lineStyle(2.5,0xf2ffff,alpha).lineBetween(px,py,tx,ty);
                px=tx;py=ty;
            }
        }
    }
    drawLamps(t) {
        const g=this.lamps, {table,board}=this.scene;
        g.clear();
        if(!table)return;
        const w=this.wave;
        for(let i=0;i<24;i++){
            const y=166+i*19, distance=w?Math.abs(w.y-y):0;
            const pulse=w?Math.max(0,1-Math.abs((t-w.t)*1500-distance)/178):0;
            const color=pulse?w.color:this.accent;
            const power=.29+.22*(i%4===0)+pulse*.46;
            for(const x of [24,board.width-24]){
                if(pulse>0)g.fillStyle(color,.14*pulse).fillCircle(x,y,16);
                g.fillStyle(color,.085+.13*pulse).fillRoundedRect(x-5,y-8,10,16,4);
                g.fillStyle(color,power).fillRoundedRect(x-2,y-5,4,10,2);
                if(pulse>.45)g.fillStyle(0xffffff,pulse*.94).fillRect(x-1,y-4,2,8);
            }
        }
    }
    draw() {
        const {runtime:rt,isGameOver}=this.scene,t=this.time;
        if(isGameOver||this.reduced)return;
        this.drawLamps(t);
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
                this.edges.lineStyle(3,0xffb35f,.82*(1-q)).strokeCircle(x,y,displayWidth/2);
            }
        }
        for(let i=this.labels.length-1;i>=0;i--){
            const e=this.labels[i],q=(t-e.start)/e.duration;
            if(q>=1){e.label.destroy();this.labels.splice(i,1);continue;}
            e.label.setY(e.top-(e.banner?9:37)*(1-(1-q)**2)).setAlpha(Math.min(1,(1-q)*3));
        }
    }
    clear() {
        for(const e of this.layers)e.sprite.destroy();
        for(const e of this.labels)e.label.destroy();
        this.layers=[]; this.labels=[]; this.bolts=[]; this.wave=null;
        for(const g of [this.lamps,this.rim,this.edges])if (g.scene)g.clear();
    }
    destroy() {
        this.clear(); this.lamps.destroy(); this.rim.destroy(); this.edges.destroy();
    }
}
