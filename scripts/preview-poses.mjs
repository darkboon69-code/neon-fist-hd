import {createRequire} from 'module';import fs from 'fs';const {chromium}=createRequire('/')(process.argv[2]+'/playwright');const out=process.argv[3];const b=await chromium.launch();
const html=fs.readFileSync('dist/index.html','utf8');const p=await b.newPage({viewport:{width:960,height:540}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>console.log(m.text().slice(0,200)));await p.route('**/*',r=>r.request().url()==='http://g.test/'?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort());await p.goto('http://g.test/');await p.waitForFunction(()=>window.__game?.sceneName==='title');
const r=await p.evaluate(async()=>{window.requestAnimationFrame=()=>0;await new Promise(r=>setTimeout(r,60));const g=__game,c=document.getElementById('game'),x=c.getContext('2d');const res={};
 const none={atk:0,jmp:0,sp:0,dash:0,pause:0,start:0,awake:0};
 g.goto('stage',{id:1});let w=g.scene.world,m=w.player;for(let i=0;i<4;i++)g.scene.update(none);
 const sheet=(n,cells,cols,cw,ch,cy)=>{const o=document.createElement('canvas');o.width=cols*cw;o.height=Math.ceil(cells.length/cols)*ch;const q=o.getContext('2d');cells.forEach(([label,fn],i)=>{fn();g.scene.render(x);q.drawImage(c,160*3-cw/2,cy,cw,ch,i%cols*cw,(i/cols|0)*ch,cw,ch);q.fillStyle='#fff';q.font='14px sans-serif';q.fillText(label,i%cols*cw+6,(i/cols|0)*ch+16)});res[n]=o.toDataURL('image/jpeg',.85)};
 // 主人公
 const set=(st,t,atk,aw)=>()=>{Object.assign(m,{x:160,z:150,y:0,state:st,t,face:1,invuln:0,flash:0,attack:null,vy:0,awakeT:aw?1000:0,held:null});if(atk){m.attack={name:atk[0],t:atk[1],hit:new Set(),move:{startup:4,active:6,recovery:9,box:{ox:0,oy:0,w:10,h:10},every:/ush$/.test(atk[0])?6:undefined}}}if(st==='jump'||st==='air')m.y=20};
 const L=[];for(const aw of[0,1])for(const [l,...a] of [['idle','idle',0],['walk a','walk',2],['walk b','walk',10],['dash','dash',3],['jab','attack',5,['jab',5]],['straight','attack',5,['straight',5]],['highKick','attack',5,['highKick',5]],['upper','attack',5,['upper',5]],['tatsumaki','jump',5,['tatsumaki',5]],['jump','jump',5],['rush','sp',6,['rush',6]],['rush2','sp',8,['rush',8]],['finish','sp',6,['rushFinish',6]],['grab','grab',20],['throw','throw',4],['hurt','hurt',4],['air','air',4],['lie','lie',4],['getup','getup',4],['awaken','awaken',12]])L.push([l+(aw?' *':''),set(a[0],a[1],a[2],aw)]);
 sheet('player',L.filter(l=>/^(lie|highKick)/.test(l[0])),4,240,270,240);
 // 敵: 実際に出現させてクラスの参照を得る
 const bot=(f)=>{const e=w.enemies();let n=e[0];m.hp=m.maxHp;__input.dx=n?(Math.abs(n.x-m.x)>26?Math.sign(n.x-m.x):0):1;__input.dz=n&&Math.abs(n.z-m.z)>4?Math.sign(n.z-m.z):0;g.scene.update({...none,atk:n&&Math.abs(n.x-m.x)<50&&f%9==0?1:0})};
 const cls={};for(const id of[1,2,3])for(const sw of[0,2,3,4]){try{g.goto('stage',{id,startWave:sw})}catch(e){continue}w=g.scene.world;m=w.player;for(let f=0;f<900&&g.sceneName==='stage';f++){bot(f);for(const e of w.enemies())cls[e.type]??=e}}
 const E=[];g.goto('stage',{id:2});w=g.scene.world;m=w.player;for(let i=0;i<4;i++)g.scene.update(none);__input.dx=__input.dz=0;m.x=40;
 for(const [k,e] of Object.entries(cls)){const boss=e.isBoss;const mv=(o)=>({startup:2,active:6,recovery:9,box:{ox:0,oy:0,w:10,h:10},frame:5,...o});
  const S=(st,t,move,y=0)=>()=>{w.fighters=[m,e];w.boss=null;Object.assign(e,{x:160,z:150,y,state:st,t,face:1,invuln:0,flash:0,dead:false,remove:false,vy:0,form:1,attack:move?{name:'',t:4,hit:new Set(),move:mv(move)}:null})};
  E.push([k+' idle',S('idle',0)],['walk',S('walk',5)],['windup',S('windup',4)],['attack',S('attack',4,{})],['slam/kick',S('attack',4,{frame:6})],['hurt',S('hurt',3)],['lie',S('lie',9)],boss?['charge',S('charge',4)]:['grabbed',S('grabbed',9)])}
 sheet('enemies',E,8,240,300,210);
 return res});
for(const[k,v]of Object.entries(r))fs.writeFileSync(`${out}/pose_${k}.jpg`,Buffer.from(v.split(',')[1],'base64'));
await b.close();
