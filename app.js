'use strict';
/* Emberfall Tactics — a complete turn-based tactics battle in vanilla JS. */
const COLS=12,ROWS=8;
const MAP=[
'.F...^^...F.',
'..F..~~..F..',
'.^^..~~..^^.',
'..H.F..F.H..',
'..H.F..F.H..',
'.^^..FF..^^.',
'..F..~~..F..',
'.F...^^...F.'];
const TERRAIN={
 '.':{name:'Plains',icon:'',cost:1,def:0,cls:'plain',desc:'Open ground. No bonus.'},
 'F':{name:'Forest',icon:'🌲',cost:2,def:2,cls:'forest',desc:'+2 DEF. Costs 2 movement.'},
 '^':{name:'Mountain',icon:'⛰️',cost:3,def:3,cls:'mountain',desc:'+3 DEF. Costs 3 movement.'},
 '~':{name:'River',icon:'🌊',cost:99,def:0,cls:'water',desc:'Impassable.'},
 'H':{name:'Fort',icon:'🏰',cost:1,def:2,cls:'fort',desc:'+2 DEF. Heals 6 HP each turn.'}};
const CLASSES={
 knight:{label:'Knight',icon:'🛡️',hp:36,mov:4,rng:1,atk:12,def:6,desc:'Armoured wall of the line.'},
 cavalier:{label:'Cavalier',icon:'🐎',hp:30,mov:7,rng:1,atk:11,def:4,desc:'Fast lance, strikes anywhere.'},
 archer:{label:'Archer',icon:'🏹',hp:24,mov:5,rng:3,atk:10,def:2,desc:'Range 3. Fragile up close.'},
 mage:{label:'Mage',icon:'🔮',hp:22,mov:5,rng:2,atk:14,def:1,desc:'Magic ignores half of DEF.'},
 spearman:{label:'Spearman',icon:'🔱',hp:30,mov:5,rng:1,atk:11,def:4,desc:'Reliable front-line fighter.'},
 cleric:{label:'Cleric',icon:'✚',hp:24,mov:5,rng:2,atk:7,def:2,desc:'Click an ally to heal 14 HP.'},
 berserker:{label:'Berserker',icon:'🪓',hp:34,mov:5,rng:1,atk:14,def:2,desc:'Hits like a falling gate.'}};
let units=[],selected=null,reachable=new Map(),phase='select',turn=1,side='player',busy=false,uid=0,soundOn=true,floaters=[];
const $=id=>document.getElementById(id);
const key=(x,y)=>x+','+y;
const inB=(x,y)=>x>=0&&y>=0&&x<COLS&&y<ROWS;
const terr=(x,y)=>TERRAIN[MAP[y][x]];
const unitAt=(x,y)=>units.find(u=>u.hp>0&&u.x===x&&u.y===y);
const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const alive=s=>units.filter(u=>u.hp>0&&u.side===s);
function makeUnit(cls,side,name,x,y,bonusAtk){
  const c=CLASSES[cls];
  return{id:++uid,cls,side,name,x,y,hp:c.hp,maxHp:c.hp,atk:c.atk+(bonusAtk||0),
    def:c.def,mov:c.mov,rng:c.rng,level:1,xp:0,acted:false,moved:false,hitFlash:false};
}
function newGame(){
  uid=0;turn=1;side='player';busy=false;phase='select';floaters=[];
  const diff=$('difficulty')?$('difficulty').value:'normal';
  const eBonus=diff==='hard'?2:(diff==='easy'?-2:0);
  units=[
    makeUnit('knight','player','Ser Aldric',2,3),
    makeUnit('cavalier','player','Lyra',0,5),
    makeUnit('archer','player','Fenwick',1,1),
    makeUnit('mage','player','Mira',0,3),
    makeUnit('spearman','player','Bram',2,4),
    makeUnit('cleric','player','Sister Wren',1,6),
    makeUnit('knight','enemy','Dread Captain Voss',9,3,eBonus),
    makeUnit('berserker','enemy','Ghor the Ashen',10,4,eBonus),
    makeUnit('archer','enemy','Sable',10,1,eBonus),
    makeUnit('mage','enemy','Pyra',11,3,eBonus),
    makeUnit('spearman','enemy','Karg',9,4,eBonus),
    makeUnit('cavalier','enemy','Rook',11,6,eBonus),
    makeUnit('archer','enemy','Vex',10,6,eBonus)];
  $('log').innerHTML='';
  log('⚔ The Ashen Legion crosses the river. Hold the forts, protect Mira, and rout all seven of them!','system');
  log('Ser Aldric is selected — blue tiles are his movement, the fort beneath him grants +2 DEF.');
  selectUnit(units[0]);
  render();
}
function computeReachable(u){
  const best=new Map([[key(u.x,u.y),0]]),q=[[u.x,u.y,0]];
  while(q.length){
    q.sort((a,b)=>a[2]-b[2]);
    const[x,y,c]=q.shift();
    if(c>best.get(key(x,y)))continue;
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy;
      if(!inB(nx,ny))continue;
      const occ=unitAt(nx,ny);
      if(occ&&occ.side!==u.side)continue;
      const nc=c+terr(nx,ny).cost;
      if(nc>u.mov)continue;
      if(best.has(key(nx,ny))&&best.get(key(nx,ny))<=nc)continue;
      best.set(key(nx,ny),nc);q.push([nx,ny,nc]);
    }
  }
  for(const k of[...best.keys()]){
    const[x,y]=k.split(',').map(Number),occ=unitAt(x,y);
    if(occ&&occ!==u)best.delete(k);
  }
  return best;
}
function targetsFrom(u,x,y){
  return units.filter(t=>t.hp>0&&t.side!==u.side&&Math.abs(t.x-x)+Math.abs(t.y-y)<=u.rng&&Math.abs(t.x-x)+Math.abs(t.y-y)>=1);
}
function healTargetsFrom(u,x,y){
  if(u.cls!=='cleric')return[];
  return units.filter(t=>t.hp>0&&t.side===u.side&&t!==u&&t.hp<t.maxHp&&Math.abs(t.x-x)+Math.abs(t.y-y)<=u.rng);
}
function damageCalc(att,def){
  const tDef=terr(def.x,def.y).def;
  const effDef=att.cls==='mage'?Math.floor((def.def+tDef)/2):def.def+tDef;
  return Math.max(1,att.atk-effDef);
}
function selectUnit(u){
  selected=u;phase='select';
  reachable=u&&!u.acted?computeReachable(u):new Map();
  render();
}
function finishUnit(u){
  u.acted=true;u.moved=false;selected=null;reachable=new Map();phase='select';
  render();
  if(checkEnd())return;
  if(side==='player'&&alive('player').every(p=>p.acted)){
    log('All your units have acted — the Ashen Legion advances…','system');
    setTimeout(enemyTurn,650);
  }
}
function gainXp(u,amount){
  if(u.hp<=0)return;
  u.xp+=amount;
  if(u.xp>=100){
    u.xp-=100;u.level++;u.maxHp+=4;u.atk+=2;u.def+=1;
    u.hp=Math.min(u.maxHp,u.hp+8);
    addFloater(u,'LEVEL UP!','heal');
    log('⭐ '+u.name+' reaches level '+u.level+'! +4 HP, +2 ATK, +1 DEF.',u.side==='enemy'?'enemy':'system');
    beep(880,.16,'triangle');
  }
}
function strike(att,def,isCounter){
  const crit=Math.random()<0.12;
  let dmg=damageCalc(att,def)+Math.floor(Math.random()*5)-2;
  dmg=Math.max(1,crit?Math.round(dmg*1.5):dmg);
  def.hp-=dmg;def.hitFlash=true;
  addFloater(def,(crit?'CRIT ':'')+'-'+dmg,crit?'crit':'');
  log((isCounter?'↩ Counter! ':'')+CLASSES[att.cls].icon+' '+att.name+' hits '+def.name+' for '+dmg+(crit?' (critical!)':'')+'.',
      att.side==='enemy'?'enemy':'');
  beep(crit?180:240,.12,'sawtooth');
  gainXp(att,def.hp<=0?55:22);
  if(def.hp<=0){
    def.hp=0;
    log('💀 '+def.name+' ('+CLASSES[def.cls].label+') has fallen!',def.side==='enemy'?'system':'enemy');
    beep(110,.3,'sawtooth');
  }
  setTimeout(()=>{def.hitFlash=false;render();},480);
  return dmg;
}
function doAttack(att,def){
  strike(att,def,false);
  if(def.hp>0&&dist(att,def)<=def.rng&&def.cls!=='cleric'){
    strike(def,att,true);
  }
  render();
}
function doHeal(cleric,ally){
  const amount=Math.min(14,ally.maxHp-ally.hp);
  ally.hp+=amount;
  addFloater(ally,'+'+amount+' HP','heal');
  log('✚ Sister Wren mends '+ally.name+' for '+amount+' HP.','heal');
  beep(660,.18,'sine');
  gainXp(cleric,30);
  render();
}
function addFloater(u,text,cls){
  floaters.push({x:u.x,y:u.y,text,cls:cls||'',until:Date.now()+1150});
}
function log(msg,kind){
  const p=document.createElement('p');
  if(kind)p.className=kind+'-log';
  p.textContent=msg;
  const box=$('log');box.prepend(p);
  while(box.children.length>60)box.lastChild.remove();
}
let audioCtx=null;
function beep(freq,dur,type){
  if(!soundOn)return;
  try{
    audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=type||'sine';o.frequency.value=freq;
    g.gain.setValueAtTime(.07,audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+dur);
    o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);
  }catch(e){/* audio is a garnish, never a blocker */}
}
function checkEnd(){
  const p=alive('player').length,e=alive('enemy').length;
  if(p>0&&e>0)return false;
  busy=true;
  const win=e===0;
  $('endIcon').textContent=win?'🏆':'💀';
  $('endTitle').textContent=win?'Victory at Emberfall!':'The Crossing Has Fallen';
  $('endText').textContent=win
    ?'The Ashen Legion breaks and flees across the river. Your company holds the forts — songs will be sung of this day.'
    :'Your company is routed. Regroup, use the forest and mountain cover, guard your Mage, and try again, Commander.';
  const survivors=alive('player');
  $('endStats').innerHTML=
    '<div><label>Turns</label><strong>'+turn+'</strong></div>'+
    '<div><label>Survivors</label><strong>'+survivors.length+' / 6</strong></div>'+
    '<div><label>Highest Level</label><strong>'+(survivors.length?Math.max(...survivors.map(u=>u.level)):'—')+'</strong></div>'+
    '<div><label>Enemies Routed</label><strong>'+(7-e)+' / 7</strong></div>';
  setTimeout(()=>$('endModal').classList.remove('hidden'),700);
  beep(win?784:98,.5,'triangle');
  return true;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function enemyTurn(){
  if(checkEnd())return;
  side='enemy';busy=true;selected=null;reachable=new Map();
  log('— Turn '+turn+': Ashen Legion phase —','enemy');
  render();
  await sleep(600);
  for(const e of alive('enemy')){
    if(e.hp<=0||checkEnd())break;
    await aiAct(e);
    render();
    await sleep(420);
  }
  if(checkEnd())return;
  turn++;side='player';busy=false;
  for(const u of units){u.acted=false;u.moved=false;}
  for(const u of alive('player')){
    if(MAP[u.y][u.x]==='H'&&u.hp<u.maxHp){
      const healed=Math.min(6,u.maxHp-u.hp);u.hp+=healed;
      addFloater(u,'+'+healed+' HP','heal');
      log('🏰 '+u.name+' rests at the fort and recovers '+healed+' HP.','heal');
    }
  }
  log('— Turn '+turn+': your move, Commander —','system');
  const first=alive('player').find(u=>!u.acted);
  if(first)selectUnit(first);else render();
}
async function aiAct(e){
  const reach=computeReachable(e);
  let best=null;
  for(const k of reach.keys()){
    const[x,y]=k.split(',').map(Number);
    const cover=terr(x,y).def*2.2;
    const nearest=Math.min(...alive('player').map(p=>Math.abs(p.x-x)+Math.abs(p.y-y)));
    let score=cover-nearest*1.6+(e.hp<e.maxHp*0.35&&MAP[y][x]==='H'?14:0);
    let target=null;
    for(const t of targetsFrom(e,x,y)){
      const dmg=damageCalc(e,t);
      const kill=dmg>=t.hp?60:0;
      const weak=(1-t.hp/t.maxHp)*16;
      const counter=(t.cls!=='cleric'&&Math.abs(t.x-x)+Math.abs(t.y-y)<=t.rng&&dmg<t.hp)?damageCalc(t,e)*0.75:0;
      const s=dmg*2.4+kill+weak-counter;
      if(!target||s>target.s)target={t,s};
    }
    if(target)score+=target.s;
    score+=Math.random()*2;
    if(!best||score>best.score)best={x,y,score,target:target?target.t:null};
  }
  if(!best)return;
  if(best.x!==e.x||best.y!==e.y){
    e.x=best.x;e.y=best.y;beep(330,.06,'sine');render();
    await sleep(380);
  }
  if(best.target&&best.target.hp>0){
    doAttack(e,best.target);
    await sleep(520);
  }else{
    log(CLASSES[e.cls].icon+' '+e.name+' advances to '+terr(e.x,e.y).name.toLowerCase()+' ground.','enemy');
  }
  e.acted=true;
}
function attackTiles(){
  const set=new Set();
  if(!selected||selected.acted||busy||side!=='player')return set;
  for(const t of targetsFrom(selected,selected.x,selected.y))set.add(key(t.x,t.y));
  return set;
}
function healTiles(){
  const set=new Set();
  if(!selected||selected.acted||busy||side!=='player')return set;
  for(const t of healTargetsFrom(selected,selected.x,selected.y))set.add(key(t.x,t.y));
  return set;
}
function render(){
  $('turnNum').textContent=turn;
  $('playerCount').textContent=alive('player').length;
  $('enemyCount').textContent=alive('enemy').length;
  $('phaseLabel').textContent=side==='player'?'Your Move':'Enemy Phase';
  const banner=$('banner');
  banner.textContent=side==='player'?'♞ Your Turn':'⚔ Enemy Turn';
  banner.className='banner'+(side==='enemy'?' enemy':'');
  $('endTurnBtn').disabled=busy||side!=='player';
  $('waitBtn').disabled=!(selected&&!selected.acted&&side==='player'&&!busy);
  const atk=attackTiles(),heal=healTiles();
  const now=Date.now();
  floaters=floaters.filter(f=>f.until>now);
  let html='';
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
    const t=terr(x,y),u=unitAt(x,y),k=key(x,y);
    const cls=['tile',t.cls,((x+y)%2?'alt':'')];
    if(selected&&phase==='select'&&reachable.has(k)&&!(u&&u!==selected))cls.push('move-hint');
    if(atk.has(k))cls.push('attack-hint');
    if(heal.has(k))cls.push('heal-hint');
    if(selected&&selected.x===x&&selected.y===y)cls.push('selected-tile');
    html+='<div class="'+cls.join(' ')+'" data-x="'+x+'" data-y="'+y+'">';
    if(t.icon)html+='<span class="terr-icon">'+t.icon+'</span>';
    if(u){
      const pct=Math.max(0,Math.round(u.hp/u.maxHp*100));
      const hpCls=pct<=30?'low':(pct<=60?'mid':'');
      html+='<div class="unit '+u.side+(u.acted&&u.side==='player'?' acted':'')+(u.hitFlash?' hit':'')+'" title="'+u.name+'">'+CLASSES[u.cls].icon+
        (u.level>1?'<span class="lvl">Lv'+u.level+'</span>':'')+'</div>'+
        '<div class="hpnum">'+u.hp+'/'+u.maxHp+'</div>'+
        '<div class="hpbar"><div class="hpfill '+hpCls+'" style="width:'+pct+'%"></div></div>';
    }
    for(const f of floaters)if(f.x===x&&f.y===y)
      html+='<div class="floater '+f.cls+'">'+f.text+'</div>';
    html+='</div>';
  }
  $('board').innerHTML=html;
  renderUnitPanel();renderRoster();
}
function renderUnitPanel(){
  const box=$('unitPanel'),u=selected;
  if(!u){box.innerHTML='<p class="muted">Select one of your blue units to see its stats and movement.</p>';return;}
  const c=CLASSES[u.cls],pct=Math.round(u.hp/u.maxHp*100);
  const status=u.side==='enemy'
    ?'<span class="status-tag enemy-tag">Ashen Legion</span>'
    :(u.acted?'<span class="status-tag done">✓ Has acted</span>':'<span class="status-tag">● Ready to act</span>');
  box.innerHTML=
    '<div class="unit-head"><div class="unit-avatar '+u.side+'">'+c.icon+'</div><div>'+
    '<h3>'+u.name+'</h3><div class="sub">'+c.label+' · Level '+u.level+' — '+c.desc+'</div></div></div>'+
    '<div class="big-hp"><div style="width:'+pct+'%"></div></div>'+
    '<div class="hp-text"><span>HP '+u.hp+' / '+u.maxHp+'</span><span>on '+terr(u.x,u.y).name+' (+'+terr(u.x,u.y).def+' DEF)</span></div>'+
    '<div class="stat-grid">'+
    '<div><label>Attack</label><strong>'+u.atk+'</strong></div>'+
    '<div><label>Defence</label><strong>'+u.def+'</strong></div>'+
    '<div><label>Move</label><strong>'+u.mov+'</strong></div>'+
    '<div><label>Range</label><strong>'+u.rng+'</strong></div></div>'+
    '<div class="xp-line">XP '+u.xp+' / 100<div class="xp-bar"><div style="width:'+u.xp+'%"></div></div></div>'+
    status;
}
function renderRoster(){
  $('roster').innerHTML=units.filter(u=>u.side==='player').map(u=>{
    const c=CLASSES[u.cls],pct=Math.max(0,Math.round(u.hp/u.maxHp*100));
    return '<button class="roster-card'+(u.hp<=0?' dead':(u.acted?' acted':''))+'" data-unit="'+u.id+'">'+
      '<span class="ric">'+c.icon+'</span><strong>'+u.name+'</strong>'+
      '<small>'+c.label+' · Lv'+u.level+' · ATK '+u.atk+' DEF '+u.def+' MOV '+u.mov+' RNG '+u.rng+'</small>'+
      '<small>'+(u.hp<=0?'💀 Fallen':'HP '+u.hp+'/'+u.maxHp+(u.acted?' · acted':' · ready'))+'</small>'+
      '<div class="mini-hp"><div style="width:'+pct+'%"></div></div></button>';
  }).join('');
  document.querySelectorAll('[data-unit]').forEach(el=>el.onclick=()=>{
    const u=units.find(x=>x.id==el.dataset.unit);
    if(u&&u.hp>0&&!busy&&side==='player'){selectUnit(u);beep(520,.05,'sine');}
  });
}
function showForecast(def){
  const box=$('forecast');
  if(!selected||!def||def.side!=='enemy'){return;}
  const dmg=damageCalc(selected,def);
  const counter=(def.hp>dmg&&dist(selected,def)<=def.rng&&def.cls!=='cleric')?damageCalc(def,selected):0;
  box.innerHTML='<div class="forecast-vs">'+
    '<div class="side"><div class="fic">'+CLASSES[selected.cls].icon+'</div><strong>'+selected.name+'</strong>'+
    '<div class="dmg">'+dmg+'<small>DMG (±2, 12% crit)</small></div></div>'+
    '<div class="vs">vs</div>'+
    '<div class="side"><div class="fic">'+CLASSES[def.cls].icon+'</div><strong>'+def.name+'</strong>'+
    '<div class="dmg">'+(counter||'—')+'<small>'+(counter?'COUNTER DMG':'NO COUNTER')+'</small></div></div></div>'+
    (dmg>=def.hp?'<p class="kill-note">☠ Lethal blow — '+def.name+' would fall!</p>':
      '<p class="muted" style="text-align:center;margin-top:8px">'+def.name+' would be left on ~'+Math.max(0,def.hp-dmg)+' HP'+(counter?', you on ~'+Math.max(0,selected.hp-counter)+' HP':'')+'.</p>');
}
function onTileClick(x,y){
  if(busy||side!=='player')return;
  const u=unitAt(x,y);
  if(selected&&!selected.acted){
    if(u&&u.side==='enemy'&&dist(selected,u)<=selected.rng){
      const att=selected;doAttack(att,u);finishUnit(att);return;
    }
    if(u&&u.side==='player'&&u!==selected&&healTargetsFrom(selected,selected.x,selected.y).includes(u)){
      const cleric=selected;doHeal(cleric,u);finishUnit(cleric);return;
    }
    if(phase==='select'&&reachable.has(key(x,y))&&!(u&&u!==selected)){
      if(x!==selected.x||y!==selected.y){
        selected.x=x;selected.y=y;selected.moved=true;beep(440,.06,'sine');
        log(CLASSES[selected.cls].icon+' '+selected.name+' moves onto '+terr(x,y).name.toLowerCase()+
            (terr(x,y).def?' (+'+terr(x,y).def+' DEF)':'')+'.');
      }
      phase='moved';reachable=new Map();render();
      const foes=targetsFrom(selected,x,y);
      if(foes.length)log('🎯 '+selected.name+' can strike '+foes.map(f=>f.name).join(', ')+' — click a red tile, or Wait.');
      return;
    }
  }
  if(u&&u.side==='player'){selectUnit(u);beep(520,.05,'sine');}
  else if(u&&u.side==='enemy'){selected=u;phase='inspect';reachable=new Map();render();}
}
$('board').addEventListener('click',e=>{
  const tile=e.target.closest('.tile');
  if(tile)onTileClick(+tile.dataset.x,+tile.dataset.y);
});
$('board').addEventListener('mouseover',e=>{
  const tile=e.target.closest('.tile');
  if(!tile)return;
  const x=+tile.dataset.x,y=+tile.dataset.y,t=terr(x,y),u=unitAt(x,y);
  $('terrainPanel').innerHTML='<strong>'+(t.icon?t.icon+' ':'')+t.name+'</strong>'+
    '<p class="muted">'+t.desc+(u?'<br>Occupied by <strong>'+u.name+'</strong> ('+CLASSES[u.cls].label+', HP '+u.hp+'/'+u.maxHp+').':'')+'</p>';
  if(u&&u.side==='enemy'&&selected&&selected.side==='player'&&!selected.acted&&dist(selected,u)<=selected.rng)
    showForecast(u);
});
$('waitBtn').onclick=()=>{
  if(selected&&!selected.acted){log(CLASSES[selected.cls].icon+' '+selected.name+' holds position.');finishUnit(selected);}
};
$('endTurnBtn').onclick=()=>{
  if(busy||side!=='player')return;
  for(const u of alive('player'))u.acted=true;
  selected=null;reachable=new Map();
  log('You sound the horn — enemy phase begins.','system');
  enemyTurn();
};
$('restartBtn').onclick=()=>{$('endModal').classList.add('hidden');newGame();};
$('playAgainBtn').onclick=()=>{$('endModal').classList.add('hidden');newGame();};
$('difficulty').onchange=()=>{newGame();log('Difficulty set to '+$('difficulty').value+'. New battle begun.','system');};
$('soundBtn').onclick=()=>{soundOn=!soundOn;$('soundBtn').textContent=soundOn?'🔊':'🔇';if(soundOn)beep(660,.1,'sine');};
$('helpBtn').onclick=()=>$('helpModal').classList.remove('hidden');
$('closeHelp').onclick=$('closeHelp2').onclick=()=>$('helpModal').classList.add('hidden');
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){$('helpModal').classList.add('hidden');}
  if((e.key==='e'||e.key==='E')&&!busy&&side==='player')$('endTurnBtn').click();
  if((e.key==='w'||e.key==='W')&&selected&&!selected.acted)$('waitBtn').click();
});
newGame();
