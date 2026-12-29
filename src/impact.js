// All positions are board pixels. The display reads the fixed-step clock, even
// for camera movement. It never consumes the table's seeded random sequence.
class ImpactStage {
    // [light, reach, particle count, camera recoil, seconds]
    static style = {
        launch:  ['gold',140,24,2,.36],
        rail:    ['ice',68,8,0,.22],
        paddle:  ['ice',179,31,4,.36],
        spring:  ['mint',137,20,2,.35],
        bell:    ['gold',161,26,3,.42],
        heavy:   ['red',111,17,2,.33],
        guard:   ['ice',90,10,0,.28],
        bore:    ['violet',144,19,2,.31],
        shards:  ['ice',104,16,1,.43],
        kill:    ['red',151,25,3,.46],
        spark:   ['blue',192,30,5,.47],
        link:    ['ice',104,11,0,.32],
        blast:   ['red',265,56,7,.63],
        split:   ['violet',193,32,4,.54],
        upgrade: ['violet',108,13,0,.34],
        gold:    ['gold',177,34,4,.71],
        catch:   ['mint',75,8,0,.29],
        warp:    ['mint',134,18,1,.48],
        spawn:   ['mint',77,7,0,.34]
    };
    static colors = {
        blue:0x337bff, ice:0x38dcff, red:0xff481e, gold:0xffb21b,
        mint:0x23ffad, violet:0xb864ff, white:0xfff1bc
    };
    constructor(fx) {
        this.fx=fx;
        this.scene=fx.scene;
        this.floor=this.scene.add.graphics().setDepth(-1);
        this.ink=this.scene.add.graphics().setDepth(66);
        this.hot=this.scene.add.graphics().setDepth(74).setBlendMode(Phaser.BlendModes.ADD);
        this.plate=this.scene.add.graphics().setDepth(81);
        this.flippers=this.scene.objects.filter(o=>o.type==='flipper');
        this.lights=[];
        this.makeAtlas();
        this.clear();
    }
    makeAtlas() {
        // An atlas works in Canvas mode too, where Phaser tint is unavailable.
        const textures=this.scene.textures;
        this.key='pinball-impact-lights';
        if(textures.exists(this.key))return;
        const palette=Object.entries(ImpactStage.colors), size=128;
        const texture=textures.createCanvas(this.key,size*palette.length,size);
        const ctx=texture.context;
        palette.forEach(([name,color],i)=>{
            const x=i*size+64,hex='#'+color.toString(16).padStart(6,'0');
            const light=ctx.createRadialGradient(x,64,0,x,64,63);
            for(const [at,a] of [[0,'ff'],[.16,'c5'],[.4,'60'],[.68,'21'],[1,'00']])
                light.addColorStop(at,hex+a);
            ctx.fillStyle=light;ctx.fillRect(i*size,0,size,size);
            texture.add(name,0,i*size,0,size,size);
        });
        texture.refresh();
    }
    glow(key,x,y,w,h,alpha,rotation=0) {
        if(this.used>=48||alpha<.015)return;
        if(this.used===this.lights.length)
            this.lights.push(this.scene.add.image(0,0,this.key,key).setDepth(65).setBlendMode(Phaser.BlendModes.ADD));
        this.lights[this.used++].setVisible(true).setFrame(key).setPosition(x,y)
            .setDisplaySize(w,h).setAlpha(Math.min(1,alpha)).setRotation(rotation);
    }
    hit(name,x,y,opts) {
        const [light,reach,count,kick,life]=ImpactStage.style[name];
        const t=this.fx.time+(opts.delay??0);
        const power=name==='rail'?(opts.size??65)/92:1;
        const range=name==='blast'?(opts.size??310)*.86:reach*power;
        const e={name,t,x,y,light,range,life,color:ImpactStage.colors[light],angle:opts.angle??0};
        if(this.events.length>=22)this.events.shift();
        this.events.push(e);
        if(kick && t<=this.fx.time && (!this.pulse || t-this.pulse.t>.22 || kick>this.pulse.kick))
            this.pulse={...e,kick};
        // Stratified spokes, analytically damped. Drawing twice at the same
        // time (or rendering at half rate) cannot change the spray.
        let seed=++this.serial*2791;
        const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
        const n=Math.ceil(count*power);
        for(let i=0;i<n;i++){
            let a=(i+rnd())/n*2*Math.PI;
            if(name==='paddle')a=-Math.PI/2+(rnd()-.5)*2.9;
            if(name==='launch'||name==='bore')a=e.angle+(i%4===0?Math.PI:0)+(rnd()-.5)*1.15;
            const r=range*(.44+rnd()*.9);
            const start=t+Math.pow(rnd(),3)*life*.24;
            this.chips.push({x,y,t:start,dx:r*Math.cos(a),dy:r*Math.sin(a),
                size:(1.5+rnd()*3.8)*(i%6===0?1.7:1),life:life*(.6+rnd()*.73),
                color:i%3===0?0xfff1c3:e.color,angle:a,fall:light==='gold'||light==='red'?range*.29:18});
        }
        if(this.chips.length>220)this.chips.splice(0,this.chips.length-220);
        if(name==='split')this.callout('MULTIBALL',e.color,t,2);
        if(name==='blast')this.callout('BLAST',0xff8642,t,2);
        if(name==='bell'){
            this.streak=t-this.lastBell<1.2?this.streak+1:1;
            this.lastBell=t;
            if(this.streak>=3)this.callout(this.streak+' HITS',e.color,t,1);
        }
    }
    callout(text,color,t,rank) {
        if(this.fx.reduced)return;
        const prev=this.sign;
        if(prev && t-prev.t<.55 && rank<prev.rank)return;
        if(prev)prev.label.destroy();
        const label=this.scene.add.text(0,0,text,{
            fontFamily:'"Arial Black",system-ui,sans-serif',fontStyle:'italic bold',
            fontSize:rank===4?'43px':'54px',color:'#ffffff',stroke:'#061120',strokeThickness:7,
            padding:{left:9,right:10,top:2,bottom:2}
        }).setOrigin(.5).setDepth(82).setVisible(false).setAngle(-4);
        this.sign={label,color,t,rank};
    }
    drawSign(t) {
        const s=this.sign;
        if(!s||t<s.t)return;
        const g=this.plate,{width,height}=this.scene.board;
        const age=t-s.t,duration=s.rank===4?1.15:.79;
        if(age>=duration){s.label.destroy();this.sign=null;return;}
        const a=Math.min(1,(duration-age)*5);
        const scale=Math.min(1,(width-122)/s.label.width)*(1+.25*Math.max(0,1-age/.14)**2);
        const w=scale*s.label.width/2+12,h=35*scale;
        const x=width/2-83*Math.max(0,1-age/.105)**3+38*(1-a)**2,y=Math.min(102,height*.14);
        s.label.setPosition(x,y).setScale(scale).setAlpha(a).setVisible(true);
        g.save().translateCanvas(x,y).rotateCanvas(-.07);
        const stripe=(x1,x2,y1,y2,color,alpha)=>{
            g.fillStyle(color,alpha*a).beginPath().moveTo(x1-y1*.4,y1).lineTo(x2-y1*.4,y1)
                .lineTo(x2-y2*.4,y2).lineTo(x1-y2*.4,y2).closePath().fillPath();
        };
        stripe(-w,w,-h,h,0x030b1e,.9);
        stripe(-w-20,w+49,h-4,h+2,s.color,1);
        stripe(-w-52,w+15,-h-1,-h+2,s.color,1);
        stripe(-w+26,w+7,h-1,h+2,0xffffff,.9);
        for(const side of [-1,1])for(let i=0;i<3;i++){
            const d=side*(w+11+i*16);
            stripe(d-5,d+5,-h+5,h-8,s.color,1-.26*i);
        }
        g.restore();
    }
    drawChip(g,p,t) {
        const q=(t-p.t)/p.life;
        if(q<0)return;
        const a=1-q,b=1-a*a*a,tail=Math.min(b,.018+.23*a*a);
        const x=p.x+p.dx*b,y=p.y+p.dy*b+p.fall*q*q;
        const u=x-p.dx*tail,v=y-p.dy*tail-2*p.fall*q*.07;
        const r=p.size*(.26+.74*a),sx=r*Math.sin(p.angle),sy=r*Math.cos(p.angle);
        g.fillStyle(p.color,Math.min(1,2.2*a)).fillTriangle(u,v,x+sx,y-sy,x-sx,y+sy);
        g.lineStyle(Math.max(1,r*.64),0xffffff,a).lineBetween(u,v,x,y);
    }
    drawHit(e,t) {
        const q=(t-e.t)/e.life;
        if(q<0)return;
        const {x,y,range:r,color,light,name}=e,g=this.hot;
        const a=1-q,k=1-a**3,diam=r*(1.9+k*1.2);
        this.glow(light,x,y,diam,diam,a**1.6*.94);
        if(r>100)this.glow(light,x,y,r*(1.6+k*2.7),r*.25,1.3*a**3,e.angle);
        if(name==='blast'||name==='kill'){
            // A short white core breaks up into rolling orange lobes. The
            // thin, fixed damage boundary is drawn separately by feedback.
            const f=name==='blast'?1:.7;
            for(let i=0;i<9;i++){
                const angle=i*2.4,d=r*(.13+.035*(i%4))*k*2.1;
                const u=x+Math.cos(angle)*d,v=y+Math.sin(angle)*d-41*q*q;
                const size=f*r*(.28+.12*Math.cos(5*i+q*4))*Math.sqrt(a);
                this.ink.fillStyle(0x500d19,.69*a).fillCircle(u,v,size*1.13);
                g.fillStyle(0xff4613,.64*a).fillCircle(u,v,size);
                g.fillStyle(0xffb11c,.75*a*a).fillCircle(u,v,size*.78);
            }
            this.glow('gold',x,y,r*1.9,r*1.9,1.65*a*a);
        }
        if(name==='warp'||name==='catch'||name==='spawn'){
            const radius=(name==='warp'&&e.angle===0?1-k*.76:.27+.73*k)*r;
            for(let i=0;i<6;i++){
                const theta=i*Math.PI/3+4*q;
                g.lineStyle(6*a+1,i%2?color:0xeefffb,a).beginPath()
                    .arc(x,y,radius*(i%2?.87:1),theta,theta+.83).strokePath();
            }
        }else if(name!=='rail'){
            const radius=r*(.14+.86*k);
            g.lineStyle(13*a,color,.28*a).strokeCircle(x,y,radius);
            g.lineStyle(2.8*a+.7,color,a).strokeCircle(x,y,radius);
            for(let i=0;i<3;i++){
                const start=i*2*Math.PI/3+q*2;
                g.lineStyle(5*a,0xfffbea,a*a).beginPath().arc(x,y,radius*.84,start,start+1.1).strokePath();
            }
        }
        if(q<.34){
            const f=1-q/.34;
            const angle=name==='paddle'?-Math.PI/2:e.angle;
            for(let i=0;i<8;i++){
                const b=angle+i*Math.PI/4,dx=Math.cos(b),dy=Math.sin(b);
                const length=r*f*(i%4===0?1.22:i%2?.42:.65),w=r*.075*f;
                g.fillStyle(i%2?color:0xfff6df,.9*f).fillTriangle(x-w*dy,y+w*dx,x+w*dy,y-w*dx,x+dx*length,y+dy*length);
            }
        }
    }
    recoil(t) {
        const p=this.pulse,cam=this.scene.cameras?.main;
        if(!p||!cam)return;
        const age=t-p.t;
        if(age>=.24){cam.setScroll(0,0).setZoom(1);this.pulse=null;return;}
        const f=(1-age/.24)**2*p.kick;
        cam.setZoom(1+f*.0036).setScroll(f*Math.sin(85*age+1),f*Math.cos(101*age));
        if(p.kick<3)return;
        const g=this.floor,{width:w,height:h}=this.scene.board;
        const a=f/p.kick;
        g.fillStyle(0x020418,a*.52).fillRect(0,0,w,h);
        // Tapered lines start at the cabinet and point towards this strike.
        for(let i=0;i<38;i++){
            const x=i%2?w:0,y=(i+.5)*h/38;
            const k=(.1+.22*(.5+.5*Math.cos(i*9.51)))*a;
            g.fillStyle(p.color,a*.47).fillTriangle(x,y-5,x,y+5,x+(p.x-x)*k,y+(p.y-y)*k);
        }
    }
    paddles(t) {
        // Sweep from the authored rest angle to the actual hinge angle.
        const g=this.floor;
        for(const f of this.flippers){
            if(!f.runtime?.active)continue;
            let sweep=this.swings.get(f);
            if(f.isFlipping&&!sweep?.down){
                sweep={start:t,turn:0};
                this.swings.set(f,sweep);
            }
            if(!sweep)continue;
            sweep.down=f.isFlipping;
            const a=1-(t-sweep.start)/.19;
            if(a<=0)continue;
            const start=f.restAngle*Math.PI/180+(f.isLeft?0:Math.PI);
            const angle=f.gameObject.rotation-f.restAngle*Math.PI/180;
            if(f.isFlipping&&Math.abs(angle)>Math.abs(sweep.turn))sweep.turn=angle;
            const turn=sweep.turn;
            if(Math.abs(turn)<.02)continue;
            const r=f.width;
            for(let i=1;i<=9;i++){
                const u=start+turn*(i-1)/9,v=u+turn/9;
                const dx=r*Math.cos(u),dy=r*Math.sin(u),ex=r*Math.cos(v),ey=r*Math.sin(v);
                g.fillStyle(0x36d8ff,a*i*.047).fillTriangle(f.x,f.y,f.x+dx,f.y+dy,f.x+ex,f.y+ey);
                g.lineStyle(6,0xaafaff,a*i*.1).lineBetween(f.x+dx,f.y+dy,f.x+ex,f.y+ey);
            }
        }
    }
    draw(t) {
        for(const g of [this.ink,this.hot,this.plate,this.floor])g.clear();
        this.used=0;
        this.recoil(t);
        this.paddles(t);
        this.events=this.events.filter(e=>t-e.t<e.life);
        for(const e of this.events)this.drawHit(e,t);
        this.chips=this.chips.filter(p=>t-p.t<p.life);
        for(const p of this.chips)this.drawChip(this.hot,p,t);
        this.drawSign(t);
        for(const ball of this.scene.runtime.liveBalls()){
            if(ball.runtime.heldBy)continue;
            const {x,y}=this.scene.runtime.position(ball);
            const kind=this.scene.runtime.action.kind(ball);
            const light=({power:'gold',blast:'red',pierce:'violet',spark:'ice'})[kind]??'ice';
            this.glow(light,x,y,ball.radius*11,ball.radius*11,.62);
        }
        for(let i=this.used;i<this.lights.length;i++)this.lights[i].setVisible(false);
    }
    clear() {
        this.events=[];this.chips=[];this.pulse=null;
        this.serial=0;this.streak=0;this.lastBell=-Infinity;
        this.swings=new Map();
        this.sign?.label.destroy();this.sign=null;
        for(const l of this.lights)if(l.scene)l.setVisible(false);
        for(const g of [this.ink,this.hot,this.plate,this.floor])if(g.scene)g.clear();
        this.scene.cameras?.main?.setZoom(1).setScroll(0,0);
    }
    destroy() {
        for(const g of [this.ink,this.hot,this.plate,this.floor,...this.lights])g.destroy();
        this.lights=[];
    }
}
