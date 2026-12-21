import * as THREE from 'three';
import {buildCharacter,randomOptions,ANIMS,playBlended,ENTRANCES,EXITS,createEffect} from './blocky.js';
import {EXPR,resolveFace} from './faces.js';
import {buildWorld,FLOOR_GAP,VIEW} from './scene.js';
const PI=Math.PI;
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const angTo=(dx,dz)=>Math.atan2(dx,dz);
const turn=(a,b,k)=>{let d=((b-a+PI)%(2*PI)+2*PI)%(2*PI)-PI;return a+d*k};
const pmat=new THREE.MeshLambertMaterial({color:0x2b2f3a});
function makeProp(kind){const g=new THREE.Group();const M=(w,h,d,c,x=0,y=0,z=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:c}));m.position.set(x,y,z);g.add(m)};
 if(kind==='dumbbell'){M(0.22,0.035,0.035,0x444b57);M(0.04,0.12,0.12,0xff5a5f,-0.09);M(0.04,0.12,0.12,0xff5a5f,0.09)}
 if(kind==='bottle'){M(0.06,0.14,0.06,0x3fb4ff,0,0.04);M(0.04,0.03,0.04,0xffffff,0,0.13)}
 return g}

export class Gym{
 constructor(scene,{seed=1,outline=true}={}){this.scene=scene;this.rnd=mulberry(seed);this.outline=outline;this.world=buildWorld();scene.add(this.world.group);
  this.people=new Map();this.fx=[];this.t=0;this.camX=0;this.focus='auto';this.notices=[];this.socialT=3;this.autoT=0;this.events=[]}
 R(a,b){return a+(b-a)*this.rnd()}
 // facial expressions: ex(p,list) shows a random one from the list, rest(p) goes back to the person's own resting face
 ex(p,list,instant){const f=p.c.userData.face;if(!f||!list||!list.length)return;f.set(this.pick(list),{instant})}
 restFace(p){const f=p.c.userData.face;if(f)f.set(p.rest)}
 pick(arr){return arr[Math.floor(this.rnd()*arr.length)]}
 // ---- public API ----
 addInside({id,role='member',options,floor=0}){const p=this.make(id,role,options);p.floor=floor;const sp=this.freeSpot(floor,p)||this.freeSpot(1-floor,p);if(!sp){this.dispose(p);return null}p.floor=sp.floor;this.occupy(p,sp);p.pos.set(sp.x,0,sp.z);p.c.position.copy(p.pos);p.state='do';p.t=this.R(0,10);p.stay=this.R(8,30);this.startActivity(p);return p}
 checkIn({id,role='member',options,entrance,notice}){const p=this.make(id,role,options);p.floor=0;const kind=entrance||this.pick(Object.keys(ENTRANCES));const d=this.world.door;
  p.P={from:d.out.clone(),to:d.in.clone(),face:PI/4};p.spec=ENTRANCES[kind];p.kind=kind;p.state='enter';p.t=0;p.fxList=p.spec.fx.map(f=>({kind:f.kind,at:f.at(p.P),done:false,where:'to'}));
  this.ex(p,EXPR.enter[kind],true);p.c.position.copy(p.P.from);if(notice){this.ex(p,EXPR.notice,true);this.notices.push({x:d.in.x,y:2.2,z:d.in.z,text:notice,ttl:4.5})}return p}
 checkOut(id,{exit}={}){const p=this.people.get(id);if(!p||p.state==='exit'||p.state==='leave')return;this.release(p);p.exitKind=exit||this.pick(Object.keys(EXITS));p.state='leave';this.goTo(p,this.world.door.in.x,this.world.door.in.z,0,()=>this.beginExit(p),true)}
 setFocus(f){this.focus=f}
 counts(){let m=[0,0],s=0;for(const p of this.people.values()){if(p.state==='exit')continue;if(p.role==='staff')s++;else m[p.floor]++}return {floor1:m[0],floor2:m[1],members:m[0]+m[1],staff:s}}
 // ---- internals ----
 make(id,role,options){const o={...(options||randomOptions(this.rnd,{premium:true}))};if(role==='staff'){o.staff=true;o.top='polo';o.topColor=0x111827;o.designColor=0xffd23f;o.topDesign='none';o.dress='none'}
  const c=buildCharacter(o,{outline:this.outline});c.traverse(m=>{if(m.isMesh&&m.name!=='outline'&&m.name!=='face')m.castShadow=true});this.scene.add(c);const fc=c.userData.face;const rest=role==='staff'?this.pick(EXPR.staff):fc.cur;fc.rest=rest;fc.set(rest,{instant:true});const p={id,role,rest,exprT:this.R(8,14),c,floor:0,pos:new THREE.Vector3(),state:'idle',t:0,ph:this.R(0,6),yaw:0,path:null,spot:null,anim:'idle',props:[],cb:null,stay:0,fxList:[],tagY:2.3*(o.height||1)};this.people.set(id,p);return p}
 dispose(p){this.scene.remove(p.c);this.release(p);this.people.delete(p.id)}
 occupy(p,sp){sp.occ=p.id;p.spot=sp}
 release(p){if(p.spot){p.spot.occ=null;p.spot=null}this.dropProps(p)}
 freeSpots(f){return this.world.spots.filter(s=>s.floor===f&&!s.occ&&s.kind!=='desk')}
 freeSpot(f,p,kinds){const L=this.freeSpots(f).filter(s=>!kinds||kinds.includes(s.kind));return L.length?this.pick(L):null}
 loc(p){return {x:p.pos.x-p.floor*FLOOR_GAP,z:p.pos.z}}
 goTo(p,lx,lz,floor,cb,quick){ // walk (via stairs if floor differs) then callback
  if(p.floor!==floor){const L=this.world.lifts,from=L[p.floor],to=L[floor];this.goTo(p,from.x,from.z,p.floor,()=>{this.fxAt(p.pos.x,p.pos.z,'poof');p.c.visible=false;p.hold=0.5;p.after=()=>{p.floor=floor;p.pos.set(to.x+floor*FLOOR_GAP,0,to.z);p.c.position.copy(p.pos);p.c.visible=true;this.fxAt(p.pos.x,p.pos.z,'poof');this.goTo(p,lx,lz,floor,cb,quick)}},quick);return}
  this.restFace(p);const l=this.loc(p);p.path=this.world.navs[floor].path(l.x,l.z,lx,lz).map(([x,z])=>new THREE.Vector3(x+floor*FLOOR_GAP,0,z));p.state=p.state==='leave'?'leave':'walk';p.cb=cb;p.speed=quick?1.7:1.4;p.walkT=0}
 fxAt(x,z,kind){const e=createEffect(kind);e.group.position.set(x,0,z);this.scene.add(e.group);this.fx.push({e,t:0})}
 attach(p,kind){const J=p.c.userData.J;for(const arm of [J.armL,J.armR]){const pr=makeProp(kind);pr.position.set(0,-0.37,0.05);pr.userData.arm=arm;arm.add(pr);p.props.push(pr)}}
 dropProps(p){for(const pr of p.props)pr.parent&&pr.parent.remove(pr);p.props=[]}
 startActivity(p){const sp=p.spot;p.anim=this.pick(sp.anims);p.targetYaw=sp.yaw;p.state='do';this.dropProps(p);
  const want=sp.props||[];if(want.includes('dumbbell')&&['curl','press'].includes(p.anim))this.attach(p,'dumbbell');if(want.includes('bottle')&&p.anim==='drink'){const J=p.c.userData.J;const pr=makeProp('bottle');pr.position.set(0,-0.37,0.08);J.armR.add(pr);p.props.push(pr)}
  p.stay=this.R(14,38);p.t=0;p.exprT=this.R(7,13);p.tiredShown=false;this.ex(p,EXPR[p.anim])}
 think(p){ // pick what to do next
  if(p.role==='staff'){if(p.deskStaff){const sp=this.world.spots.find(s=>s.kind==='desk');if(sp&&(!sp.occ||sp.occ===p.id)){this.occupy(p,sp);this.goTo(p,sp.lx,sp.z,0,()=>this.startActivity(p))}else{p.state='idle'}return}
   const f=0,pts=this.world.spots.filter(s=>s.floor===f&&s.kind!=='desk');const sp=this.pick(pts);p.wander=true;this.goTo(p,sp.lx+0.6,sp.z+0.2,f,()=>{p.anim=this.pick(['clap','wave','flex','idle']);p.state='do';p.t=0;p.stay=this.R(4,9);p.targetYaw=PI/4;p.spot=null});return}
  const full=this.freeSpots(p.floor).length<=2;let f=p.floor;if(full&&this.freeSpots(1-p.floor).length>0)f=1-p.floor;
  const kinds=this.rnd()<0.18?['lounge','cooler']:null;const sp=this.freeSpot(f,p,kinds)||this.freeSpot(f,p)||this.freeSpot(1-f,p);
  if(!sp){p.state='do';p.anim='idle';p.stay=4;p.t=0;return}this.release(p);this.occupy(p,sp);this.goTo(p,sp.lx,sp.z,sp.floor,()=>this.startActivity(p))}
 beginExit(p){const d=this.world.door;p.P={from:d.in.clone(),to:d.far.clone(),face:PI/4};p.spec=EXITS[p.exitKind];p.kind=p.exitKind;p.state='exit';p.t=0;this.ex(p,EXPR.exit[p.exitKind]);p.fxList=p.spec.fx.map(f=>({kind:f.kind,at:f.at(p.P),done:false,where:'from'}))}
 update(dt){this.t+=dt;
  for(const ev of this.events){if(!ev.done&&this.t>=ev.t){ev.done=true;ev.fn(this)}}
  for(const p of [...this.people.values()]){const c=p.c,J=c.userData.J,b=c.userData.baseY;if(c.userData.face)c.userData.face.update(dt);
   if(p.hold>0){p.hold-=dt;if(p.hold<=0&&p.after){const f=p.after;p.after=null;f()}continue}
   p.t+=dt;
   if(p.state==='enter'){p.spec.fn(c,p.t,p.P);this.fxCheck(p);p.pos.copy(c.position);if(p.t>=p.spec.dur(p.P)){p.state='idle';p.pos.copy(p.P.to);p.yaw=c.rotation.y;this.think(p)}}
   else if(p.state==='exit'){p.spec.fn(c,p.t,p.P);this.fxCheck(p);if(p.t>=p.spec.dur(p.P)){this.dispose(p)}}
   else if(p.state==='walk'||p.state==='leave'){
    let step=p.speed*dt;while(step>0&&p.path&&p.path.length){const tgt=p.path[0];const d=tgt.clone().sub(p.pos);d.y=0;const L=d.length();if(L<=step){p.pos.copy(tgt);p.path.shift();step-=L}else{d.multiplyScalar(step/L);p.pos.add(d);p.yaw=turn(p.yaw,angTo(d.x,d.z),Math.min(1,dt*10));step=0}}
    p.walkT+=dt;c.position.copy(p.pos);c.rotation.y=p.yaw;playBlended(J,'walk',p.walkT*(p.speed/1.4),b,dt);
    if(p.path&&!p.path.length){p.path=null;const cb=p.cb;p.cb=null;if(cb)cb()}}
   else if(p.state==='do'||p.state==='social'){
    c.position.copy(p.pos);if(p.state==='social'){p.yaw=turn(p.yaw,p.faceYaw,Math.min(1,dt*8));playBlended(J,p.socialAnim,p.t+p.ph,b,dt);p.socialT-=dt;if(p.socialT<=0){p.state='do';this.ex(p,EXPR[p.anim])}}
    else{p.yaw=turn(p.yaw,p.targetYaw??p.yaw,Math.min(1,dt*6));playBlended(J,p.anim,p.t+p.ph,b,dt);
     p.exprT-=dt;if(p.exprT<=0){p.exprT=this.R(8,14);const hard=['run','squat','press','curl','punch','cycle','jumpingjack'].includes(p.anim);if(!p.tiredShown&&hard&&p.t>p.stay*0.7){p.tiredShown=true;this.ex(p,EXPR.tired)}else this.ex(p,EXPR[p.anim])}
     if(p.t>p.stay&&p.role!=='staff'||p.role==='staff'&&p.t>p.stay){this.think(p)}}
    c.rotation.y=p.yaw}
   else if(p.state==='idle'){c.position.copy(p.pos);ANIMS.idle(J,p.t+p.ph,b)}
  }
  for(let i=this.fx.length-1;i>=0;i--){const f=this.fx[i];f.t+=dt;f.e.update(f.t);if(f.t>f.e.dur){this.scene.remove(f.e.group);this.fx.splice(i,1)}}
  for(let i=this.notices.length-1;i>=0;i--){this.notices[i].ttl-=dt;if(this.notices[i].ttl<=0)this.notices.splice(i,1)}
  this.arrival(dt);this.social(dt);this.camera(dt)}
 // Arrival spotlight: the newest person who is still coming in gets the camera; it eases off once they are inside.
 arrival(dt){let who=null;for(const p of this.people.values())if(p.state==='enter'&&(!who||p.t<who.t))who=p;
  const h=this.hl||(this.hl={w:0,x:0,z:0,id:null,p:null});
  if(who){if(h.id!==who.id){h.id=who.id;h.p=who;if(h.w<0.05){h.x=who.pos.x;h.z=who.pos.z}}h.hold=1.2}else if(h.hold>0){h.hold-=dt}
  const on=!!who||h.hold>0;const a=1-Math.exp(-dt*(on?1.7:0.9));h.w+=((on?1:0)-h.w)*a;
  const tp=who||h.p;if(tp){const k=1-Math.exp(-dt*3);h.x+=(tp.pos.x-h.x)*k;h.z+=(tp.pos.z-h.z)*k}
  if(h.w<0.01&&!on){h.w=0;h.id=null;h.p=null}}
 fxCheck(p){for(const f of p.fxList){if(!f.done&&p.t>=f.at){f.done=true;const pt=f.where==='to'?p.P.to:p.P.from;this.fxAt(pt.x,pt.z,f.kind)}}}
 social(dt){this.socialT-=dt;if(this.socialT>0)return;this.socialT=this.R(3,6);const L=[...this.people.values()].filter(p=>p.state==='do'&&p.role!=='staff'&&p.spot&&!['squat','press','run','cycle','punch','sit'].includes(p.anim));
  for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.floor!==b.floor||a.pos.distanceTo(b.pos)>2.6)continue;if(this.rnd()<0.5){const y=angTo(b.pos.x-a.pos.x,b.pos.z-a.pos.z);for(const [p,yy] of [[a,y],[b,y+PI]]){p.state='social';p.faceYaw=yy;p.socialAnim=this.pick(['highfive','wave','clap']);p.socialT=2.4;this.ex(p,EXPR.social)}return}}}
 camera(dt){let target=this.focus;const c=this.counts();if(this.hl&&this.hl.w>0.02&&this.hl.p&&this.hl.p.floor===0)target=0;else if(target==='auto'){this.autoT+=dt;const cyc=16;target=(c.floor2>0&&(this.autoT%cyc)>9)?1:0}const tx=target*FLOOR_GAP;this.camX+=(tx-this.camX)*(1-Math.exp(-dt*2.2));this.camZoom=(this.camZoom??VIEW[0].zoom);this.camZoom+=(VIEW[target].zoom-this.camZoom)*(1-Math.exp(-dt*2.2));this.camFloor=target}
 labels(){const L=[];for(const p of this.people.values()){if(p.role==='staff'&&p.c.visible&&p.state!=='exit'||(p.role==='staff'&&p.state==='exit'&&p.c.visible))L.push({x:p.c.position.x,y:p.tagY,z:p.c.position.z,text:p.tag||'STAFF',cls:'staff'})}
  for(const n of this.notices)L.push({x:n.x,y:n.y,z:n.z,text:n.text,cls:'notice'});return L}
}
