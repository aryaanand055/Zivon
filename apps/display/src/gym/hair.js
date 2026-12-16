// Hair v4 "toy blend": bold bevelled slabs (base) + chunky clump accents + soft puffs.
// Rules: the front hairline stays above the brows (y>=0.53); hair never covers the face plane.
// buildHair(style, {head, hc, headS, part}) adds meshes (userData.c); mergeJoints bakes them.
import * as THREE from 'three';

const geos=new Map();
const sphere=(seg=12)=>{const k='s'+seg;if(!geos.has(k))geos.set(k,new THREE.SphereGeometry(1,seg,Math.max(8,seg*0.66|0)));return geos.get(k)};
const cone=()=>{if(!geos.has('c'))geos.set('c',new THREE.ConeGeometry(1,1,10,1));return geos.get('c')};
const dummy=new THREE.MeshBasicMaterial();
const UP=new THREE.Vector3(0,1,0);
function shade(c,k){const r=(c>>16&255),g=(c>>8&255),b=(c&255);const f=v=>Math.max(0,Math.min(255,Math.round(k>1?v+(255-v)*(k-1)*0.5:v*k)));return (f(r)<<16)|(f(g)<<8)|f(b)}

export const HAIR_IDS=['none','short','spiky','long','buns','mohawk','afro','ponytail','bob','curly','sideswept','pompadour','braids','messy','pigtails','topknot','undercut'];

export function buildHair(style,{head,hc,headS,part}){
 const S=k=>shade(hc,k);
 const W=headS+0.1, D=headS*0.9+0.1, ZC=-0.02;        // hair envelope around the head
 const add=m=>{head.add(m);return m};
 const B=(w,h,d,x,y,z,col=hc,r=0.1,rot)=>{const m=part(w,h,d,col,x,y,z,r);if(rot)m.rotation.set(...rot);return m};
 const E=(rx,ry,rz,x,y,z,col=hc,rot=[0,0,0],seg=12)=>{const m=new THREE.Mesh(sphere(seg),dummy);m.scale.set(rx,ry,rz);m.position.set(x,y,z);m.rotation.set(...rot);m.userData.c=col;return add(m)};
 const Cn=(base,dir,len,r,col=hc,flat=1)=>{const d=new THREE.Vector3(...dir).normalize();const m=new THREE.Mesh(cone(),dummy);m.scale.set(r,len,r*flat);m.position.set(base[0]+d.x*len/2,base[1]+d.y*len/2,base[2]+d.z*len/2);m.quaternion.setFromUnitVectors(UP,d);m.userData.c=col;return add(m)};
 const add_=(m)=>head.add(m);
 // chunky tapering bead chain hanging from p (A-style clumps)
 const beads=(x,y,z,n,r0,r1,dx=0,dz=0,col=hc)=>{for(let j=0;j<n;j++){const u=n>1?j/(n-1):0;const r=r0+(r1-r0)*u;E(r,r*1.1,r,x+dx*j,y-j*r0*1.25,z+dz*j,S(j%2?1.08:0.94),[0,0,0],10)}};
 // ---- slab shell (base) ----
 const shell=({sideLen=0.38,sideY=0.47,backLen=0.46,backY=0.46,top=true}={})=>{
   if(top)add_(B(W,0.27,D,0,0.665,ZC,hc,0.14));                              // crown slab (bottom y=0.53)
   add_(B(W-0.03,backLen,0.17,0,backY,ZC-D/2+0.03,S(0.9),0.08));             // back slab
   for(const s of [-1,1])add_(B(0.13,sideLen,D-0.2,s*(W/2-0.04),sideY,-0.07,S(0.95),0.065)); // side slabs
 };
 // stepped fringe: bold blocks above the brows (lengths vary; one swept)
 const fringe=(sweep=0.4)=>{[[-0.27,0.095,0.2],[-0.04,0.11,0.24],[0.2,0.09,0.2]].forEach(([x,h,w],i)=>add_(B(w,h,0.1,x+sweep*0.04,0.585-h/2+0.045,D/2+ZC-0.02,S(i%2?1.08:0.94),0.045,[0.25,0,-sweep*0.12*(i-1)])))};
 // soft puffs (C-style volume)
 const puffs=(k=1)=>{for(const s of [-1,1]){E(0.13*k,0.17*k,0.18*k,s*(W/2+0.02),0.52,-0.1,S(0.96),[0,0,0],12)};E(0.32,0.1,0.3,0,0.83,-0.06,S(1.08),[0,0,0],12)};
 const tie=(x,y,z,c=0xc9a24b)=>E(0.07,0.07,0.07,x,y,z,c,[0,0,0],10);
 switch(style){
  case 'none':break;
  case 'short':shell();fringe(0.4);puffs(0.8);break;
  case 'spiky':shell();fringe(0.2);for(const [x,z,t] of [[-0.28,0.1,0.55],[0,0.16,0.2],[0.28,0.1,-0.55],[-0.15,-0.16,0.35],[0.15,-0.16,-0.35],[0,0,0]])Cn([x,0.76,z],[Math.sin(t)*0.8,1,Math.sin(t)*0.3],0.28,0.12,S(1.08));break;
  case 'long':shell({sideLen:0.6,sideY:0.4,backLen:0.95,backY:0.22});fringe(0.3);puffs(1);for(const s of [-1,1]){add_(B(0.14,0.62,0.28,s*(W/2-0.02),0.16,-0.05,S(1.02),0.07));beads(s*(W/2-0.01),-0.17,-0.04,3,0.1,0.06)}beads(-0.26,-0.3,-D/2-0.02,3,0.1,0.06);beads(0,-0.3,-D/2-0.02,3,0.11,0.06);beads(0.26,-0.3,-D/2-0.02,3,0.1,0.06);break;
  case 'buns':shell();fringe(0.2);puffs(0.7);for(const s of [-1,1]){E(0.17,0.17,0.17,s*0.28,0.9,-0.03,S(1.05),[0,0,0],14);E(0.1,0.1,0.1,s*0.28,1.03,-0.03,S(1.12),[0,0,0],12)}break;
  case 'mohawk':add_(B(W-0.04,0.2,D-0.04,0,0.6,ZC,S(0.5),0.1));for(let i=0;i<7;i++){const z=0.2-i*0.085;Cn([0,0.7,z],[0,1,-0.2],0.2+Math.sin(i/6*Math.PI)*0.14,0.075,S(i%2?1.12:0.95))}break;
  case 'afro':E(0.53,0.46,0.5,0,0.56,-0.07,hc,[0,0,0],20);E(0.47,0.2,0.4,0,0.44,-0.14,S(0.9),[0,0,0],16);for(const [x,y,z,r] of [[-0.36,0.88,0.06,0.14],[0.36,0.88,0.06,0.14],[0,1.0,0.08,0.15],[-0.2,0.98,-0.12,0.14],[0.2,0.98,-0.12,0.14],[-0.46,0.66,-0.07,0.13],[0.46,0.66,-0.07,0.13]])E(r,r,r,x,y,z,S(1.08),[0,0,0],12);break;
  case 'ponytail':shell({backLen:0.4,backY:0.43});fringe(0.4);puffs(0.7);tie(0,0.54,-0.46);beads(0,0.46,-0.5,5,0.12,0.06,0,-0.02);break;
  case 'bob':shell({sideLen:0.5,sideY:0.34,backLen:0.62,backY:0.3});fringe(0.2);puffs(1);for(const s of [-1,1]){E(0.1,0.1,0.15,s*(W/2-0.03),0.08,-0.06,S(1.05),[0,0,0],12)}E(0.3,0.09,0.12,0,-0.02,-D/2,S(1.0),[0,0,0],12);break;
  case 'curly':add_(B(W,0.2,D,0,0.62,ZC,S(0.9),0.12));add_(B(W-0.03,0.4,0.17,0,0.42,ZC-D/2+0.03,S(0.85),0.08));for(const [x,y,z,r] of [[-0.3,0.8,0.04,0.15],[0,0.86,0.04,0.16],[0.3,0.8,0.04,0.15],[-0.42,0.66,-0.08,0.14],[0.42,0.66,-0.08,0.14],[-0.2,0.84,-0.16,0.15],[0.2,0.84,-0.16,0.15],[-0.46,0.44,-0.1,0.13],[0.46,0.44,-0.1,0.13],[-0.3,0.4,-0.38,0.14],[0.3,0.4,-0.38,0.14],[0,0.46,-0.44,0.15],[-0.2,0.62,-0.34,0.15],[0.2,0.62,-0.34,0.15]])E(r,r,r,x,y,z,S(0.92+((x*10|0)&1)*0.18),[0,0,0],12);for(const x of [-0.26,0,0.26])E(0.12,0.1,0.1,x,0.6,0.28,S(1.05),[0,0,0],12);break;
  case 'sideswept':shell();fringe(0);add_(B(0.34,0.1,0.12,0.14,0.64,D/2+ZC-0.03,S(1.1),0.05,[0.3,0,-0.45]));puffs(0.8);break;
  case 'pompadour':shell({sideLen:0.3,sideY:0.52,backLen:0.38,backY:0.5});add_(B(0.5,0.2,0.4,0,0.86,0.08,S(1.08),0.12,[0.28,0,0]));add_(B(0.36,0.14,0.3,0,0.95,0.12,S(1.14),0.09,[0.35,0,0]));break;
  case 'braids':shell({backLen:0.4,backY:0.43});fringe(0.2);puffs(0.7);for(const s of [-1,1]){for(let j=0;j<7;j++){const r=0.075-j/6*0.03;E(r,r*1.15,r*0.9,s*(W/2+0.01+(j%2?0.02:-0.02)),0.34-j*0.1,-0.13,S(j%2?1.12:0.88),[0,0,(j%2?0.45:-0.45)],10)}tie(s*(W/2+0.01),0.34-7*0.1+0.02,-0.13)}break;
  case 'messy':shell();fringe(0.6);puffs(0.8);for(const [x,z,dx,dz,l] of [[-0.3,0.18,-0.5,0.4,0.2],[-0.1,0.22,-0.2,0.8,0.18],[0.15,0.22,0.4,0.7,0.2],[0.32,0.14,0.8,0.4,0.18],[-0.26,-0.1,-0.7,-0.2,0.2],[0.26,-0.15,0.6,-0.4,0.2],[0,0.05,0.1,0.1,0.22]])Cn([x,0.78,z],[dx,0.7,dz],l,0.1,S(1.1));break;
  case 'pigtails':shell({backLen:0.4,backY:0.43});fringe(0.2);puffs(0.7);for(const s of [-1,1]){tie(s*(W/2+0.04),0.5,-0.08);beads(s*(W/2+0.05),0.42,-0.08,5,0.12,0.06,s*0.03,0)}break;
  case 'topknot':shell();fringe(0.2);puffs(0.7);tie(0,0.82,-0.04);E(0.17,0.17,0.17,0,0.98,-0.04,S(1.05),[0,0,0],14);E(0.11,0.11,0.11,0,1.06,-0.02,S(1.12),[0,0,0],12);break;
  case 'undercut':for(const s of [-1,1])add_(B(0.1,0.22,D-0.24,s*(W/2-0.04),0.46,-0.05,S(0.6),0.05));add_(B(W-0.12,0.27,D,0,0.675,ZC,hc,0.14));fringe(0.5);add_(B(0.46,0.14,0.3,0.08,0.82,0.05,S(1.1),0.08,[0.2,0,-0.2]));break;
 }
}
