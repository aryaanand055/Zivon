// Stylised chunky hair: smooth domes + rounded ellipsoid masses (no thin strands, no boxes).
// Rule: nothing in front of the face plane below y=0.54, so hair never covers eyes/brows.
// buildHair(style, {head, hc, headS, part}) adds meshes (userData.c) to the head group;
// mergeJoints in blocky.js bakes them into the head's single vertex-coloured mesh.
import * as THREE from 'three';

const geos=new Map();
const sphere=(th)=>{const k='s'+th;if(!geos.has(k))geos.set(k,new THREE.SphereGeometry(1,24,16,0,Math.PI*2,0,th));return geos.get(k)};
const cone=()=>{if(!geos.has('c'))geos.set('c',new THREE.ConeGeometry(1,1,10,1));return geos.get('c')};
const dummy=new THREE.MeshBasicMaterial();
const UP=new THREE.Vector3(0,1,0);
function shade(c,k){const r=(c>>16&255),g=(c>>8&255),b=(c&255);const f=v=>Math.max(0,Math.min(255,Math.round(k>1?v+(255-v)*(k-1)*0.5:v*k)));return (f(r)<<16)|(f(g)<<8)|f(b)}

export const HAIR_IDS=['none','short','spiky','long','buns','mohawk','afro','ponytail','bob','curly','sideswept','pompadour','braids','messy','pigtails','topknot','undercut'];

export function buildHair(style,{head,hc,headS,part}){
 const cy=headS*0.46+0.02;
 const S=k=>shade(hc,k);
 const add=m=>{head.add(m);return m};
 // ellipsoid / dome
 const E=(rx,ry,rz,x,y,z,col=hc,rot=[0,0,0],th=Math.PI)=>{const m=new THREE.Mesh(sphere(th),dummy);m.scale.set(rx,ry,rz);m.position.set(x,y,z);m.rotation.set(rot[0],rot[1],rot[2]);m.userData.c=col;return add(m)};
 // rounded hanging lock: ellipsoid whose long axis runs from t along direction d
 const K=(t,d,len,r,col=hc,flat=0.8)=>{const dir=new THREE.Vector3(...d).normalize();const m=new THREE.Mesh(sphere(Math.PI),dummy);
   m.scale.set(r,len/2,r*flat);m.position.set(t[0]+dir.x*len/2,t[1]+dir.y*len/2,t[2]+dir.z*len/2);m.quaternion.setFromUnitVectors(UP,dir.clone().negate());m.userData.c=col;return add(m)};
 const C=(base,dir,len,r,col=hc)=>{const d=new THREE.Vector3(...dir).normalize();const m=new THREE.Mesh(cone(),dummy);m.scale.set(r,len,r);m.position.set(base[0]+d.x*len/2,base[1]+d.y*len/2,base[2]+d.z*len/2);m.quaternion.setFromUnitVectors(UP,d);m.userData.c=col;return add(m)};
 const cap=(tilt=0.5,th=0.6*Math.PI,grow=0)=>E(0.44+grow,0.41+grow,0.415+grow,0,cy+0.02,-0.03,hc,[-tilt,0,0],th);
 const sideburns=()=>{for(const s of [-1,1])E(0.05,0.12,0.1,s*0.39,cy+0.12,0.03,S(0.92))};
 const nape=(h=0.16)=>E(0.39,h,0.2,0,cy+0.03,-0.25,S(0.9));
 // bangs: soft rounded masses on the forehead, always above the brows (y>=0.55)
 const bangs=(sweep=0,n=4,drop=0)=>{for(let i=0;i<n;i++){const u=i/(n-1)*2-1;
   E(0.15,0.085,0.12,u*0.26+sweep*0.05,0.64-drop-Math.abs(u)*0.045,0.27-Math.abs(u)*0.07,S(i%2?1.07:0.95),[0.62,-u*0.5,-u*0.2+sweep*0.25])}};
 // long hair: big soft slabs behind/beside the face (never in front of it)
 const longBack=(len)=>{E(0.42,len/2+0.14,0.14,0,0.4-len/2+0.06,-0.37,S(0.96));for(const s of [-1,1]){E(0.1,len/2,0.2,s*0.43,0.4-len/2+0.1,-0.12,S(1.04));E(0.07,len/2-0.1,0.13,s*0.4,0.28-len/2+0.2,0.1,S(1.1))}};
 switch(style){
  case 'none':break;
  case 'short':cap();sideburns();nape(0.14);bangs(0.4,4);break;
  case 'spiky':cap();sideburns();nape(0.13);bangs(0.2,3);for(const [x,z,t] of [[-0.26,0.1,0.55],[0,0.18,0.2],[0.26,0.1,-0.55],[-0.14,-0.14,0.35],[0.14,-0.14,-0.35],[0,0.0,0]])C([x,0.72,z],[Math.sin(t)*0.8,1,Math.sin(t)*0.3],0.26,0.11,S(1.08));break;
  case 'long':cap();nape(0.18);bangs(0.3,4);longBack(0.85);break;
  case 'buns':cap();sideburns();nape(0.14);bangs(0.2,4);for(const s of [-1,1]){E(0.16,0.16,0.16,s*0.26,0.8,-0.02,S(1.05));E(0.1,0.1,0.1,s*0.26,0.93,-0.02,S(1.1))}break;
  case 'mohawk':E(0.395,0.37,0.375,0,cy+0.02,-0.03,S(0.55),[-0.25,0,0],0.55*Math.PI);for(let i=0;i<7;i++){const z=0.18-i*0.085;const hgt=0.2+Math.sin(i/6*Math.PI)*0.12;C([0,0.66+Math.sin(i/6*Math.PI)*0.03,z],[0,1,-0.2],hgt,0.075,S(i%2?1.12:0.95))}break;
  case 'afro':E(0.53,0.46,0.5,0,cy+0.2,-0.07,hc);E(0.47,0.2,0.4,0,cy+0.08,-0.14,S(0.9));for(const [x,y,z,r] of [[-0.36,0.88,0.06,0.14],[0.36,0.88,0.06,0.14],[0,1.0,0.08,0.15],[-0.2,0.98,-0.12,0.14],[0.2,0.98,-0.12,0.14],[-0.46,0.66,-0.07,0.13],[0.46,0.66,-0.07,0.13]])E(r,r,r,x,y,z,S(1.08));break;
  case 'ponytail':cap();sideburns();nape(0.14);bangs(0.4,4);E(0.07,0.07,0.07,0,0.52,-0.46,0xc9a24b);K([0,0.52,-0.46],[0,-1,-0.5],0.6,0.12,hc);K([0.03,0.52,-0.48],[0.1,-1,-0.4],0.5,0.08,S(1.1));break;
  case 'bob':cap();nape(0.2);bangs(0.2,4);E(0.42,0.3,0.14,0,0.3,-0.37,S(0.96));for(const s of [-1,1]){E(0.1,0.24,0.2,s*0.43,0.3,-0.08,S(1.04));E(0.06,0.18,0.12,s*0.41,0.22,0.1,S(1.1))}break;
  case 'curly':cap(0.5,0.6*Math.PI,0.03);{const pts=[[-0.36,0.6,0.1],[0,0.7,0.14],[0.36,0.6,0.1],[-0.42,0.44,-0.06],[0.42,0.44,-0.06],[-0.22,0.72,-0.12],[0.22,0.72,-0.12],[0,0.74,0],[-0.3,0.3,-0.24],[0.3,0.3,-0.24],[0,0.38,-0.32],[-0.44,0.3,0.0],[0.44,0.3,0.0],[-0.2,0.66,0.2],[0.2,0.66,0.2]];pts.forEach((p,i)=>E(0.13,0.13,0.13,p[0],p[1],p[2],S(i%2?1.1:0.92)))}break;
  case 'sideswept':cap();sideburns();nape(0.14);for(let i=0;i<4;i++){const u=i/3;E(0.17,0.085,0.13,-0.2+u*0.36,0.65-u*0.03,0.26-u*0.04,S(i%2?1.08:0.95),[0.65,-0.5,-0.3-u*0.3])}break;
  case 'pompadour':cap();sideburns();nape(0.12);E(0.3,0.15,0.32,0,0.76,0.1,S(1.05),[0.3,0,0]);E(0.24,0.12,0.26,0,0.82,0.14,S(1.12),[0.35,0,0]);break;
  case 'braids':cap();sideburns();nape(0.14);bangs(0.2,4);
    for(const s of [-1,1]){const n=7;for(let j=0;j<n;j++){const t=j/(n-1);const r=0.075-t*0.03;
      E(r,r*1.15,r*0.9,s*(0.42+(j%2?0.02:-0.02)),0.36-j*0.1,-0.13,S(j%2?1.12:0.88),[0,0,(j%2?0.45:-0.45)])}
      E(0.045,0.045,0.045,s*0.42,0.36-n*0.1+0.02,-0.13,0xc9a24b)}break;
  case 'messy':cap(0.5,0.6*Math.PI,0.02);sideburns();nape(0.14);bangs(0.5,3);for(const [x,z,dx,dz,l] of [[-0.3,0.18,-0.5,0.4,0.2],[-0.1,0.22,-0.2,0.8,0.18],[0.15,0.22,0.4,0.7,0.2],[0.32,0.14,0.8,0.4,0.18],[-0.26,-0.1,-0.7,-0.2,0.2],[0.26,-0.15,0.6,-0.4,0.2],[0,0.05,0.1,0.1,0.22]])C([x,0.68,z],[dx,0.7,dz],l,0.1,S(1.1));break;
  case 'pigtails':cap();sideburns();nape(0.14);bangs(0.2,4);for(const s of [-1,1]){E(0.07,0.07,0.07,s*0.47,0.5,-0.08,0xc9a24b);K([s*0.47,0.5,-0.08],[s*0.35,-1,0.05],0.6,0.13,hc);K([s*0.49,0.48,-0.05],[s*0.5,-1,0.1],0.5,0.08,S(1.1))}break;
  case 'topknot':cap();sideburns();nape(0.14);bangs(0.2,4);E(0.07,0.07,0.07,0,0.72,-0.04,0xc9a24b);E(0.17,0.17,0.17,0,0.9,-0.04,S(1.05));E(0.11,0.11,0.11,0,0.98,-0.02,S(1.12));break;
  case 'undercut':E(0.385,0.3,0.36,0,cy+0.03,-0.03,S(0.8),[-0.3,0,0],0.62*Math.PI);E(0.34,0.2,0.4,0,0.68,0.02,hc,[0.15,0,0],0.7*Math.PI);for(let i=0;i<3;i++){const u=i-1;E(0.14,0.08,0.12,u*0.24,0.66,0.26,S(i%2?0.95:1.07),[0.6,-u*0.4,0])}break;
 }
}
