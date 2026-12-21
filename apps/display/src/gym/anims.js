import * as THREE from 'three';
// Code-driven animation set for blocky characters. Pose clips: (J, t, baseY) -> sets joint rotations.
// Convention: character faces +z. rotation.x<0 swings an arm forward; out(J,a) raises both arms outward/up by angle a.
const sin=Math.sin, cos=Math.cos, PI=Math.PI;
const JOINTS=['armL','armR','legL','legR','torso','head','hips'];
const reset=(J,b)=>{for(const k of JOINTS)J[k].rotation.set(0,0,0);J.hips.position.set(0,b,0)};
const out=(J,a)=>{J.armL.rotation.z=-a;J.armR.rotation.z=a};
const legsOut=(J,a)=>{J.legL.rotation.z=-a;J.legR.rotation.z=a};
const ease=x=>x<0?0:x>1?1:x*x*(3-2*x);
const clamp01=x=>Math.min(1,Math.max(0,x));

export const ANIMS={
 idle:(J,t,b)=>{reset(J,b);J.hips.position.y=b+sin(t*2)*0.008;out(J,0.09+sin(t*2)*0.02);J.head.rotation.y=sin(t*0.7)*0.2;J.head.rotation.x=sin(t*0.5)*0.03},
 walk:(J,t,b)=>{reset(J,b);const s=sin(t*7);J.legL.rotation.x=s*0.7;J.legR.rotation.x=-s*0.7;J.armL.rotation.x=-s*0.6;J.armR.rotation.x=s*0.6;out(J,0.08);J.hips.position.y=b+Math.abs(s)*0.03;J.torso.rotation.y=s*0.08},
 run:(J,t,b)=>{reset(J,b);const s=sin(t*11);J.legL.rotation.x=s*1.0;J.legR.rotation.x=-s*1.0;J.armL.rotation.x=-s*1.1;J.armR.rotation.x=s*1.1;out(J,0.12);J.torso.rotation.x=0.2;J.hips.position.y=b+Math.abs(s)*0.07},
 wave:(J,t,b)=>{reset(J,b);J.armR.rotation.z=2.5+sin(t*9)*0.3;J.armL.rotation.z=-0.09;J.head.rotation.z=sin(t*3)*0.07;J.hips.position.y=b+sin(t*3)*0.01},
 goodbye:(J,t,b)=>{reset(J,b);J.armR.rotation.z=2.45+sin(t*7)*0.4;J.armL.rotation.z=-0.09;J.head.rotation.z=sin(t*3)*0.08;J.head.rotation.y=sin(t*1.5)*0.2;J.torso.rotation.z=sin(t*3.5)*0.05},
 flex:(J,t,b)=>{reset(J,b);const p=0.5+0.5*sin(t*4);out(J,1.35+0.1*p);J.armL.rotation.x=-0.25*p;J.armR.rotation.x=-0.25*p;J.torso.rotation.y=sin(t*2)*0.22;J.hips.position.y=b-0.03*p;legsOut(J,0.12);J.head.rotation.x=0.08},
 dance:(J,t,b)=>{reset(J,b);const s=sin(t*8);J.hips.position.y=b+Math.abs(s)*0.06;J.hips.rotation.y=s*0.35;J.armL.rotation.z=-(1.7+s*0.8);J.armR.rotation.z=1.7-s*0.8;J.legL.rotation.x=s*0.35;J.legR.rotation.x=-s*0.35;J.head.rotation.z=s*0.15},
 jump:(J,t,b)=>{reset(J,b);const p=(t*1.4)%1;const y=Math.max(0,sin(p*PI))*0.45;J.hips.position.y=b+y;const up=y>0.02;out(J,up?2.5:0.15);J.legL.rotation.x=up?-0.4:0;J.legR.rotation.x=up?0.4:0;J.torso.rotation.x=up?0:0.1},
 celebrate:(J,t,b)=>{reset(J,b);const s=sin(t*10);J.hips.position.y=b+Math.abs(s)*0.1;out(J,2.85);J.armL.rotation.x=s*0.25;J.armR.rotation.x=-s*0.25;J.head.rotation.x=-0.15},
 highfive:(J,t,b)=>{reset(J,b);J.armR.rotation.x=-2.7;J.armR.rotation.z=0.15;J.torso.rotation.y=0.2;J.hips.position.y=b+Math.max(0,sin(t*5))*0.02;J.armL.rotation.z=-0.1;J.head.rotation.x=-0.05},
 squat:(J,t,b)=>{reset(J,b);const d=0.5+0.5*sin(t*2.4);J.hips.position.y=b-0.15*d;J.legL.rotation.x=-0.95*d;J.legR.rotation.x=-0.95*d;J.torso.rotation.x=0.35*d;J.armL.rotation.x=-1.4*d;J.armR.rotation.x=-1.4*d;J.head.rotation.x=-0.2*d},
 curl:(J,t,b)=>{reset(J,b);const p=0.5+0.5*sin(t*3.2);J.armL.rotation.x=-1.9*p;J.armR.rotation.x=-1.9*(1-p);out(J,0.12);J.torso.rotation.y=(p-0.5)*0.1;J.hips.position.y=b+Math.abs(sin(t*3.2))*0.01},
 press:(J,t,b)=>{reset(J,b);const p=0.5+0.5*sin(t*2.8);out(J,0.25+2.55*p);J.hips.position.y=b-0.02*(1-p);J.torso.rotation.x=-0.05*p;legsOut(J,0.1)},
 punch:(J,t,b)=>{reset(J,b);const s=sin(t*9);J.armL.rotation.x=-1.6*Math.max(0,s);J.armR.rotation.x=-1.6*Math.max(0,-s);J.torso.rotation.y=-s*0.25;legsOut(J,0.16);J.hips.position.y=b-0.03+Math.abs(sin(t*4.5))*0.03;out(J,0.18)},
 jumpingjack:(J,t,b)=>{reset(J,b);const p=0.5+0.5*sin(t*6);out(J,0.1+2.7*p);legsOut(J,0.45*p);J.hips.position.y=b+Math.abs(sin(t*6))*0.1},
 stretch:(J,t,b)=>{reset(J,b);out(J,2.85);J.torso.rotation.z=sin(t*1.5)*0.3;J.armL.rotation.z-=sin(t*1.5)*0.1;J.hips.rotation.z=-sin(t*1.5)*0.05;J.head.rotation.z=sin(t*1.5)*0.15;J.hips.position.y=b+0.01},
 sit:(J,t,b)=>{reset(J,b);J.hips.position.y=b-0.17;J.legL.rotation.x=-1.5;J.legR.rotation.x=-1.5;J.armL.rotation.x=-0.75;J.armR.rotation.x=-0.75;out(J,0.05);J.head.rotation.y=sin(t*0.6)*0.3;J.torso.rotation.x=0.04+sin(t*1.8)*0.01},
 drink:(J,t,b)=>{reset(J,b);const g=Math.max(0,sin(t*1.6));J.armR.rotation.x=-2.3-0.2*g;J.armR.rotation.z=0.1;J.armL.rotation.z=-0.1;J.head.rotation.x=-0.28*g;J.torso.rotation.x=-0.04*g;J.hips.position.y=b+sin(t*2)*0.006},
 clap:(J,t,b)=>{reset(J,b);const c=0.5+0.5*sin(t*13);J.armL.rotation.x=-1.3;J.armR.rotation.x=-1.3;J.armL.rotation.z=0.45*c;J.armR.rotation.z=-0.45*c;J.hips.position.y=b+Math.abs(sin(t*6.5))*0.03;J.head.rotation.x=0.05},
 moonwalk:(J,t,b)=>{reset(J,b);const s=sin(t*6);J.legL.rotation.x=0.45*s;J.legR.rotation.x=-0.45*s;J.armL.rotation.x=-0.4*s;J.armR.rotation.x=0.4*s;out(J,0.1);J.hips.position.y=b+Math.abs(sin(t*6))*0.02;J.torso.rotation.x=-0.05},
 cycle:(J,t,b)=>{reset(J,b);J.hips.position.y=b-0.13;J.legL.rotation.x=-1.1+0.5*sin(t*5);J.legR.rotation.x=-1.1-0.5*sin(t*5);J.armL.rotation.x=-0.95;J.armR.rotation.x=-0.95;J.torso.rotation.x=0.3;J.head.rotation.x=-0.2;J.hips.position.x=0},
 spin:(J,t,b)=>{reset(J,b);J.hips.rotation.y=t*6;out(J,1.2);J.hips.position.y=b+0.02},
};
// Blended playback: when the clip changes, ease from the pose the joints are in now to the new clip over `dur` seconds.
const snapPose=J=>{const o={};for(const k of JOINTS)o[k]=[J[k].rotation.x,J[k].rotation.y,J[k].rotation.z];o.hips_p=[J.hips.position.x,J.hips.position.y,J.hips.position.z];return o};
export function playBlended(J,name,t,b,dt,dur=0.4){
 let s=J.__bl;
 if(!s||s.name!==name){s=J.__bl={name,snap:snapPose(J),k:0}}
 ANIMS[name](J,t,b);
 if(s.k<1){s.k=Math.min(1,s.k+(dt||0.016)/dur);const e=ease(s.k),f=s.snap;
  for(const k of JOINTS){const r=J[k].rotation,a=f[k];r.set(a[0]+(r.x-a[0])*e,a[1]+(r.y-a[1])*e,a[2]+(r.z-a[2])*e)}
  const p=J.hips.position,a=f.hips_p;p.set(a[0]+(p.x-a[0])*e,a[1]+(p.y-a[1])*e,a[2]+(p.z-a[2])*e)}
}
export const ANIM_NAMES=Object.keys(ANIMS);
export const GYM_ANIMS=['squat','curl','press','punch','jumpingjack','stretch','sit','drink','clap'];

// ------------------------------------------------------------------
// Entrance / departure timelines. fn(char,t,P) sets char position, facing, scale and pose for time t (seconds).
// P = {from:Vector3,to:Vector3,face:radians (where to look at the end, e.g. toward the camera)}
// ------------------------------------------------------------------
const dist=P=>P.from.distanceTo(P.to);
const dirAngle=P=>Math.atan2(P.to.x-P.from.x,P.to.z-P.from.z);
const lerpPos=(c,P,u)=>c.position.set(P.from.x+(P.to.x-P.from.x)*u,0,P.from.z+(P.to.z-P.from.z)*u);
const turn=(a,b,u)=>{let d=((b-a+PI)%(2*PI)+2*PI)%(2*PI)-PI;return a+d*u};
const pose=(c,name,t)=>{c.userData.J.__bl=null;ANIMS[name](c.userData.J,t,c.userData.baseY)};
const show=(c)=>{c.scale.set(c.userData.s0.x,c.userData.s0.y,c.userData.s0.z);c.visible=true};
const prep=(c)=>{if(!c.userData.s0)c.userData.s0=c.scale.clone();show(c);c.rotation.set(0,0,0)};

// move along path with a pose; returns progress u
function travel(c,P,t,speed,poseName,ease0){const L=dist(P);const u=ease0?ease0(clamp01(t*speed/L)):clamp01(t*speed/L);lerpPos(c,P,u);c.rotation.y=dirAngle(P);pose(c,poseName,t);return u}

export const ENTRANCES={
 walk:{label:'Walk in',dur:P=>dist(P)/1.4+1.2,fx:[{kind:'sparkle',at:P=>dist(P)/1.4+0.2}],fn:(c,t,P)=>{prep(c);const L=dist(P),T1=L/1.4;
  if(t<T1){travel(c,P,t,1.4,'walk')}else{lerpPos(c,P,1);const u=ease(clamp01((t-T1)/0.4));c.rotation.y=turn(dirAngle(P),P.face,u);pose(c,'wave',t)}}},
 run:{label:'Sprint in',dur:P=>dist(P)/3.4+1.3,fx:[{kind:'poof',at:P=>dist(P)/3.4}],fn:(c,t,P)=>{prep(c);const L=dist(P),T1=L/3.4;
  if(t<T1-0.25){travel(c,P,t,3.4,'run')}else if(t<T1+0.2){lerpPos(c,P,1);c.rotation.y=dirAngle(P);pose(c,'run',t*0.4);c.userData.J.torso.rotation.x=-0.35;c.userData.J.legL.rotation.x=-0.6;c.userData.J.legR.rotation.x=0.4}
  else{lerpPos(c,P,1);const u=ease(clamp01((t-T1-0.2)/0.4));c.rotation.y=turn(dirAngle(P),P.face,u);pose(c,'flex',t)}}},
 jump:{label:'Hop in',dur:P=>dist(P)/1.8+1.2,fx:[{kind:'confetti',at:P=>dist(P)/1.8}],fn:(c,t,P)=>{prep(c);const L=dist(P),T1=L/1.8;
  if(t<T1){travel(c,P,t,1.8,'jump',null);const J=c.userData.J;J.hips.position.y=c.userData.baseY+Math.abs(sin(t*PI*1.8))*0.4;const up=J.hips.position.y>c.userData.baseY+0.03;out(J,up?2.5:0.15)}
  else{lerpPos(c,P,1);const u=ease(clamp01((t-T1)/0.3));c.rotation.y=turn(dirAngle(P),P.face,u);pose(c,'celebrate',t)}}},
 dance:{label:'Dance in',dur:P=>dist(P)/1.1+1.4,fx:[{kind:'sparkle',at:P=>dist(P)/1.1}],fn:(c,t,P)=>{prep(c);const L=dist(P),T1=L/1.1;
  if(t<T1){lerpPos(c,P,clamp01(t*1.1/L));c.rotation.y=dirAngle(P)+sin(t*4)*0.5;pose(c,'dance',t)}else{lerpPos(c,P,1);const u=ease(clamp01((t-T1)/0.5));c.rotation.y=turn(dirAngle(P),P.face,u)+(1-u)*PI*2;pose(c,'dance',t)}}},
 slide:{label:'Slide in',dur:P=>1.1+1.2,fx:[{kind:'poof',at:P=>1.0}],fn:(c,t,P)=>{prep(c);const T1=1.0;
  if(t<T1){const u=1-Math.pow(1-clamp01(t/T1),3);lerpPos(c,P,u);c.rotation.y=dirAngle(P);pose(c,'idle',t);const J=c.userData.J;out(J,1.3);J.torso.rotation.x=-0.25*(1-u);J.legL.rotation.x=-0.3;J.legR.rotation.x=0.3;J.hips.position.y=c.userData.baseY-0.03}
  else{lerpPos(c,P,1);const u=ease(clamp01((t-T1)/0.3));c.rotation.y=turn(dirAngle(P),P.face,u);pose(c,'celebrate',t)}}},
 pop:{label:'Pop in',dur:P=>1.9,fx:[{kind:'confetti',at:P=>0.0}],fn:(c,t,P)=>{prep(c);lerpPos(c,P,1);c.rotation.y=P.face;
  const u=clamp01(t/0.55);const k=u<1?(1-Math.pow(1-u,3))*(1+0.25*sin(u*PI)):1;const sc=c.userData.s0;c.scale.set(sc.x*k,sc.y*k,sc.z*k);c.visible=t>0.01;
  if(t<0.55)pose(c,'jump',0.3+t);else pose(c,'wave',t)}},
};

export const EXITS={
 walk:{label:'Wave & walk out',dur:P=>1.6+dist(P)/1.4,fx:[],fn:(c,t,P)=>{prep(c);const L=dist(P),T0=1.6;
  if(t<T0){lerpPos(c,P,0);c.rotation.y=turn(P.face,dirAngle(P),0);c.rotation.y=P.face;pose(c,'goodbye',t)}
  else{const u=ease(clamp01((t-T0)/0.3));const tt=t-T0;lerpPos(c,P,clamp01(tt*1.4/L));c.rotation.y=turn(P.face,dirAngle(P),u);pose(c,'walk',t);c.visible=tt*1.4/L<1.0}}},
 run:{label:'Sprint out',dur:P=>0.8+dist(P)/3.4,fx:[],fn:(c,t,P)=>{prep(c);const L=dist(P),T0=0.8;
  if(t<T0){lerpPos(c,P,0);c.rotation.y=turn(P.face,dirAngle(P),ease(t/T0));pose(c,'flex',t)}
  else{const tt=t-T0;lerpPos(c,P,clamp01(tt*3.4/L));c.rotation.y=dirAngle(P);pose(c,'run',t);c.visible=tt*3.4/L<1}}},
 jump:{label:'Hop out',dur:P=>1.0+dist(P)/1.8,fx:[{kind:'confetti',at:P=>0.1}],fn:(c,t,P)=>{prep(c);const L=dist(P),T0=1.0;
  if(t<T0){lerpPos(c,P,0);c.rotation.y=P.face;pose(c,'celebrate',t)}
  else{const tt=t-T0;lerpPos(c,P,clamp01(tt*1.8/L));c.rotation.y=dirAngle(P);pose(c,'jump',t);const J=c.userData.J;J.hips.position.y=c.userData.baseY+Math.abs(sin(tt*PI*1.8))*0.4;const up=J.hips.position.y>c.userData.baseY+0.03;out(J,up?2.5:0.15);c.visible=tt*1.8/L<1}}},
 dance:{label:'Dance out',dur:P=>0.8+dist(P)/1.1,fx:[{kind:'sparkle',at:P=>0.2}],fn:(c,t,P)=>{prep(c);const L=dist(P),T0=0.8;
  if(t<T0){lerpPos(c,P,0);c.rotation.y=P.face+t*6;pose(c,'dance',t)}
  else{const tt=t-T0;lerpPos(c,P,clamp01(tt*1.1/L));c.rotation.y=dirAngle(P)+sin(t*4)*0.5;pose(c,'dance',t);c.visible=tt*1.1/L<1}}},
 moonwalk:{label:'Moonwalk out',dur:P=>0.8+dist(P)/1.0,fx:[],fn:(c,t,P)=>{prep(c);const L=dist(P),T0=0.8;
  if(t<T0){lerpPos(c,P,0);c.rotation.y=P.face;pose(c,'goodbye',t)}
  else{const tt=t-T0;lerpPos(c,P,clamp01(tt*1.0/L));c.rotation.y=P.face;pose(c,'moonwalk',t);c.visible=tt*1.0/L<1}}},
 pop:{label:'Poof out',dur:P=>1.9,fx:[{kind:'sparkle',at:P=>1.0}],fn:(c,t,P)=>{prep(c);lerpPos(c,P,0);c.rotation.y=P.face;
  if(t<1.0){pose(c,'goodbye',t)}else{const u=clamp01((t-1.0)/0.6);const k=1-u*u;const sc=c.userData.s0;c.scale.set(sc.x*k,sc.y*k,sc.z*k);c.rotation.y=P.face+u*PI*3;pose(c,'spin',t);c.position.y=u*0.4;c.visible=u<1}}},
};

// Pair interaction: two characters high-five. a and b are Object3D characters; mid is the meeting point.
export function highFivePair(a,b,mid,t){
 for(const c of [a,b])if(!c.userData.s0)c.userData.s0=c.scale.clone();
 const gap=1.2-0.35*ease(clamp01(t/0.8));  // walk toward each other
 a.position.set(mid.x-gap/2,0,mid.z);b.position.set(mid.x+gap/2,0,mid.z);a.rotation.y=PI/2;b.rotation.y=-PI/2;
 const hit=t>0.8;
 if(!hit){pose(a,'walk',t);pose(b,'walk',t+0.3)}else{pose(a,'highfive',t);pose(b,'highfive',t);const J=a.userData.J,K=b.userData.J;J.armR.rotation.set(0,0,-0.1);J.armL.rotation.set(-2.7,0,0.15);K.armR.rotation.set(-2.7,0,-0.15);
  const pop=Math.max(0,sin((t-0.8)*5))*0.1;a.userData.J.hips.position.y=a.userData.baseY+pop;b.userData.J.hips.position.y=b.userData.baseY+pop}
}

// ------------------------------------------------------------------
// Particle effects: createEffect(kind,color) -> {group,dur,update(t)} ; place group at the character's position.
// ------------------------------------------------------------------
const pgeo=new THREE.BoxGeometry(0.07,0.07,0.07);
const pmats=new Map();const pmat=c=>{if(!pmats.has(c))pmats.set(c,new THREE.MeshBasicMaterial({color:c}));return pmats.get(c)};
const CONF=[0xff5a5f,0xf5c542,0x3f8cff,0x2ecc71,0xab47bc,0xff7043];
export function createEffect(kind='sparkle',color=0xffd23f){
 const g=new THREE.Group();const N=kind==='poof'?10:16;const P=[];
 for(let i=0;i<N;i++){const a=(i/N)*PI*2+i*0.7;const m=new THREE.Mesh(pgeo,pmat(kind==='confetti'?CONF[i%CONF.length]:kind==='poof'?0xffffff:color));g.add(m);P.push({m,a,r:0.2+((i*37)%10)/40,h:((i*53)%10)/10,s:0.7+((i*29)%10)/20})}
 const dur=kind==='poof'?0.8:kind==='confetti'?1.5:1.2;
 return {group:g,dur,update(t){g.visible=t>=0&&t<dur;if(!g.visible)return;const u=t/dur;
  for(const p of P){const {m}=p;
   if(kind==='sparkle'){m.position.set(cos(p.a+t*2)*p.r*1.6,0.1+u*1.4*p.s+p.h*0.5,sin(p.a+t*2)*p.r*1.6);m.scale.setScalar(Math.max(0,(1-u))*(0.6+0.4*sin(t*14+p.a)));m.rotation.set(t*3,t*2,0)}
   else if(kind==='confetti'){const vx=cos(p.a)*0.9*p.s,vz=sin(p.a)*0.9*p.s,vy=2.0+p.h*1.2;m.position.set(vx*t,0.5+vy*t-4.5*t*t,vz*t);m.scale.setScalar(Math.max(0,1-u*u));m.rotation.set(t*8+p.a,t*6,t*5)}
   else{const rr=0.1+u*0.7*p.s;m.position.set(cos(p.a)*rr,0.08+u*0.25*p.h+0.05,sin(p.a)*rr);m.scale.setScalar(Math.max(0,(1-u))*(1.2+p.h));m.rotation.set(0,p.a,0)}}}};
}
