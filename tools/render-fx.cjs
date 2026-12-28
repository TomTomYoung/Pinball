// Optional re-render. Put Pinball, DotEditor and AIMusic beside one another.
// npm ci && npm i --no-save fflate@0.8.2 && node tools/render-fx.cjs
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const parent = path.resolve(__dirname,'../..');
const output = process.env.PINBALL_RENDER_DIR || path.join(__dirname,'../assets/fx');
const clips = {
    launch:['quickSlash',7], tap:['quickHit',0], paddle:['quickHit',1], bell:['quickHit',9],
    heavy:['quickHit',4], guard:['quickHit',6], bore:['quickSlash',0], blast:['explosions',1],
    kill:['explosions',4], spark:['lightning',2], arc:['lightning',4], gold:['lightning',8],
    warp:['slash',4], shards:['frost',8], split:['frost',7], pulse:['impact',2]
};
// Transients are used as sounds, never sequenced into a melody.
// [source, start Hz, end Hz, seconds, level, decay]
const sounds = {
    launch:['発射・プランジャー', ['noise',1400,4900,.15,.48,2],['sine',164,51,.13,.83,6],['triangle',256,1040,.19,.17,3]],
    tap:['レール・金属の縁',['noise',4900,1700,.047,.46,6],['sine',1980,1710,.071,.35,5],['sine',570,475,.082,.5,6]],
    paddle:['パドル・反発',['noise',3100,400,.08,.7,6],['sine',368,106,.116,.9,7],['triangle',430,1370,.105,.32,3]],
    bell:['バンパー・真鍮の鈴',['sine',1230,1140,.295,.74,5],['sine',2741,2700,.185,.28,6],['metal',509,170,.08,.52,6]],
    guard:['装甲・跳弾',['metal',830,580,.28,.41,4],['noise',4400,800,.07,.56,4],['sine',1930,1910,.23,.3,4]],
    bore:['貫通・切風',['noise',6600,410,.145,.68,4],['triangle',2160,270,.163,.4,5]],
    blast:['爆裂・圧力波',['noise',3100,127,.52,.8,5],['sine',170,35,.42,.94,4],['noise',420,85,.58,.9,5]],
    kill:['破壊・瓦解',['noise',5900,220,.22,.66,4],['metal',530,152,.22,.35,5],['sine',186,46,.208,.73,5]],
    warp:['転送・渦',['triangle',1350,166,.28,.39,3],['sine',264,1350,.265,.52,2],['noise',610,3200,.21,.15,2]],
    split:['分裂・氷片',['sine',806,2360,.204,.42,3],['metal',1030,2030,.215,.29,4],['noise',3830,5200,.138,.21,3]],
    gold:['全点灯・きらめき',['sine',580,1175,.47,.52,3],['sine',1160,2350,.455,.28,3],['metal',963,2090,.295,.17,4]]
};
async function run(){
    const browser=await chromium.launch({executablePath:process.env.PINBALL_BROWSER_EXECUTABLE});
    try{
        const p=await browser.newPage();
        await p.route('**/*', r=>{
            const u = new URL(r.request().url()), name = u.pathname.slice(1);
            if(u.origin!=='http://render.test')return r.abort();
            if(!name)return r.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"fflate":"/fflate.js"}}</script>'});
            const file=name==='fflate.js'?path.join(__dirname,'../node_modules/fflate/esm/browser.js'):path.resolve(parent,name);
            if(name!=='fflate.js'&&!['DotEditor','AIMusic'].some(d=>file.startsWith(path.join(parent,d)+path.sep)))return r.abort();
            return r.fulfill({path:file,contentType:name.endsWith('.png')?'image/png':'text/javascript'});
        });
        await p.goto('http://render.test/');
        const edit = process.env.PINBALL_EDIT_DIR;
        if (edit) {
            fs.mkdirSync(edit,{recursive:true});
            await p.exposeFunction('saveProject',(id,json)=>{
                if(!Object.hasOwn(clips,id))throw Error('Unknown clip');
                fs.writeFileSync(path.join(edit,id+'.dot.json'),json);
            });
        }
        const pack=await p.evaluate(async ({clips,sounds})=>{
            const base='/DotEditor/modules/board/animation/';
            const {pictures,preparePicture,pictureProject}=await import(base+'image-effects.js');
            const {paintedStrikes}=await import(base+'painted-strikes.js');
            const {visual,audio}=await import('/DotEditor/battle/src/media.js');
            const {se}=await import('/DotEditor/battle/src/sound.mjs');
            const {blankGraph,createNode,arrange,renderGraph,parseGraph}=await import('/AIMusic/src/sound-graph.mjs');
            const {encodeWAV}=await import('/AIMusic/src/audio.mjs');
            const img=async file=>{const i=new Image();i.src='/DotEditor/samples/'+file;await i.decode();return i;};
            const sheets=await Promise.all(['Battle-art.png','Strikes-art.png'].map(img));
            const media=[],graphs={};
            for(const [id,[group,n]] of Object.entries(clips)){
                const spec=(paintedStrikes[group]||pictures[group])[n];
                const project=pictureProject(preparePicture(sheets[+!!paintedStrikes[group]],spec));
                const {a,image,files}=await visual(id,project,spec.peak);
                if(window.saveProject)await window.saveProject(id,new TextDecoder().decode(files[a.src]));
                const {width,height,cols,ms,peak,title}=a;
                // Keep the original clock and contact frame. Encode only the flattened layers.
                media.push({id:'fx-'+id,group:7,format:'webp',title,width,height,cols,ms,peak,example:[group,n],
                    data:image.toDataURL('image/webp',.94).split(',')[1]});
            }
            for(const [id,[name,...layers]] of Object.entries(sounds)){
                const g=blankGraph(name), inputs={};
                layers.forEach(([wave,start,end,seconds,gain,decay],i)=>{
                    const node='s'+i;
                    g.nodes.push(createNode('osc',node,0,0,{wave,start,end,seconds,gain,decay,curve:.52,
                        attack:.001,release:Math.min(.06,seconds*.36)}));
                    inputs['abcd'[i]]=node;
                });
                g.nodes.push(createNode('mix','sum',0,0,{},inputs));
                g.nodes[0].inputs.sound='sum';arrange(g);graphs[id]=g;
            }
            graphs.heavy=se(2,false);
            graphs.spark=se(3,false);
            for(const [id,graph] of Object.entries(graphs)){
                const {pcm}=renderGraph(parseGraph(JSON.stringify(graph)));
                if(pcm.report.silent)throw Error(id);
                const bytes=encodeWAV(pcm,1), {a}=await audio(id,bytes,graph.title,graph);
                let data='';
                for(let j=0;j<bytes.length;j+=8192)data+=String.fromCharCode(...bytes.subarray(j,j+8192));
                media.push({id:'se-'+id,group:9,format:'wav',title:graph.title,onsetMs:a.onsetMs,lengthMs:a.lengthMs,data:btoa(data)});
            }
            return {media,graphs};
        },{clips,sounds});
        fs.mkdirSync(path.join(output,'edit'),{recursive:true});
        for(const [id,g] of Object.entries(pack.graphs))fs.writeFileSync(path.join(output,'edit',id+'.nodes.json'),JSON.stringify(g,null,2)+'\n');
        for(const item of pack.media){
            const bytes=Buffer.from(item.data,'base64');delete item.data;
            const file=item.id+'.'+item.format;
            item.path='fx/'+file; item.sha256=crypto.createHash('sha256').update(bytes).digest('hex');
            fs.writeFileSync(path.join(output,file),bytes);
            console.log(file,item.title,item.ms?item.peak+'/'+item.ms.length:Math.round(item.lengthMs)+'ms',bytes.length);
        }
        fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify({assets:pack.media},null,2)+'\n');
    }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
