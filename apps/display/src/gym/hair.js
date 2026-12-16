// Natural-looking hair: smooth domes + tapered strand clumps instead of boxes.
// buildHair(style, {head, hc, headS, part}) adds meshes (with userData.c) to the head group;
// mergeJoints in blocky.js then bakes them into the head's single vertex-coloured mesh.
import * as THREE from 'three';

const geos=new Map();
const sphere=(th)=>{const k='s'+th;if(!geos.has(k))geos.set(k,new THREE.SphereGeometry(1,24,16,0,Math.PI*2,0,th));return geos.get(k)};
const taper=(r0,r1)=>{const k='t'+r0+','+r1;if(!geos.has(k))geos.set(k,new THREE.CylinderGeometry(r0,r1,1,12,1));return geos.get(k)};
const dummy=new THREE.MeshBasicMaterial();
const UP=new THREE.Vector3(0,1,0);
function shade(c,k){const r=(c>>16&255),g=(c>>8&255),b=(c&255);const f=v=>Math.max(0,Math.min(255,Math.round(k>1?v+(255-v)*(k-1)*0.5:v*k)));return (f(r)<<16)|(f(g)<<8)|f(b)}

export const HAIR_IDS=['none','short','spiky','long','buns','mohawk','afro','ponytail','bob','curly','sideswept','pompadour','braids','messy','pigtails','topknot','undercut'];

export function buildHair(style,{head,hc,headS,part}){
 const cy=headS*0.46+0.02;            // head centre height
 const S=(k)=>shade(hc,k);
 const add=m=>{head.add(m);return m};
 // ellipsoid (full or dome of polar angle th)
 const E=(rx,ry,rz,x,y,z,col=hc,rot=[0,0,0],th=Math.PI)=>{const m=new THREE.Mesh(sphere(th),dummy);m.scale.set(rx,ry,rz);m.position.set(x,y,z);m.rotation.set(rot[0],rot[1],rot[2]);m.userData.c=col;return add(m)};
 // tapered strand clump from top point t along direction d
 const L=(t,d,len,r0,r1,col=hc)=>{const dir=new THREE.Vector3(...d).normalize();const m=new THREE.Mesh(taper(r0,r1),dummy);
   m.scale.set(1,len,1);m.position.set(t[0]+dir.x*len/2,t[1]+dir.y*len/2,t[2]+dir.z*len/2);m.quaternion.setFromUnitVectors(UP,dir.clone().negate());m.userData.c=col;return add(m)};
 const cap=(tilt=0.3,th=0.58*Math.PI,grow=0)=>E(0.435+grow,0.41+grow,0.415+grow,0,cy+0.01,-0.03,hc,[-tilt,0,0],th);
 const sideburns=(h=0.13)=>{for(const s of [-1,1])E(0.05,h,0.09,s*0.385,cy+0.1,0.06,S(0.92))};
 const nape=(h=0.16)=>E(0.38,h,0.2,0,cy+0.02,-0.25,S(0.9));
 // fringe: locks along the hairline, swept sideways by `sweep`
 const fringe=(n=9,len=0.17,sweep=0.35,y=0.67)=>{const k=Math.max(4,Math.round(n*0.55));for(let i=0;i<k;i++){const u=i/(k-1)*2-1;
   E(0.15+0.02*(1-Math.abs(u)),0.1+0.03*len*3,0.13,u*0.27+sweep*0.04,0.585-Math.abs(u)*0.04+(i%2?0.012:0),0.285-Math.abs(u)*0.1,S(i%2?1.08:0.94),[0.5,-u*0.5,-u*0.25+sweep*0.2])}};
 // back curtain of locks
 const curtain=(n,len,y0=0.4,spread=0.36,z=-0.36,sway=0)=>{for(let i=0;i<n;i++){const u=i/(n-1)*2-1;L([u*spread,y0-Math.abs(u)*0.03,z+Math.abs(u)*0.07],[u*0.07+sway,-1,-0.1],len*(1-Math.abs(u)*0.12)*(0.92+0.1*((i*37)%5)/4),0.11,0.018,S(i%3===0?1.1:i%3===1?0.95:1))}};
 const sides=(len,y=0.42)=>{for(const s of [-1,1]){L([s*0.4,y,0.12],[s*0.04,-1,0.1],len,0.09,0.016,S(1.05));L([s*0.41,y,-0.06],[s*0.03,-1,-0.05],len*1.05,0.1,0.018,S(0.93))}};
 switch(style){
  case 'none':break;
  case 'short':cap();sideburns();nape(0.14);fringe(9,0.15,0.3);break;
  case 'spiky':cap(0.3);sideburns();nape(0.13);fringe(7,0.1,0.15,0.55);
    for(const [x,z,t] of [[-0.24,0.12,0.5],[0,0.2,0.2],[0.24,0.12,-0.5],[-0.14,-0.12,0.3],[0.14,-0.12,-0.3],[0,0.0,0]])L([x,0.72,z],[Math.sin(t)*0.8,1,Math.sin(t)*0.3],0.26,0.11,0.015,S(1.08));break;
  case 'long':cap(0.34);nape(0.2);fringe(9,0.15,0.4);sides(0.55);curtain(9,0.8);break;
  case 'buns':cap();sideburns();nape(0.14);fringe(9,0.14,0.2);for(const s of [-1,1]){E(0.15,0.15,0.15,s*0.26,0.78,-0.02,S(1.05));E(0.1,0.1,0.1,s*0.26,0.9,-0.02,S(1.1))}break;
  case 'mohawk':E(0.395,0.37,0.375,0,cy+0.02,-0.03,S(0.55),[-0.25,0,0],0.55*Math.PI);for(let i=0;i<7;i++){const z=0.2-i*0.085;L([0,0.62+Math.sin(i/6*Math.PI)*0.06,z],[0,1,-0.15],0.18+Math.sin(i/6*Math.PI)*0.14,0.07,0.02,S(i%2?1.12:0.95))}break;
  case 'afro':E(0.52,0.46,0.5,0,cy+0.2,-0.05,hc);E(0.47,0.2,0.4,0,cy+0.05,-0.12,S(0.9));for(const [x,y,z,r] of [[-0.36,0.86,0.1,0.14],[0.36,0.86,0.1,0.14],[0,1.0,0.12,0.15],[-0.2,0.98,-0.1,0.14],[0.2,0.98,-0.1,0.14],[-0.45,0.62,-0.05,0.13],[0.45,0.62,-0.05,0.13]])E(r,r,r,x,y,z,S(1.08));break;
  case 'ponytail':cap();sideburns();nape(0.14);fringe(9,0.15,0.3);E(0.07,0.07,0.07,0,0.5,-0.45,S(0.6));L([0,0.5,-0.45],[0,-1,-0.45],0.55,0.13,0.035,hc);L([0.03,0.5,-0.47],[0.05,-1,-0.4],0.5,0.09,0.03,S(1.1));break;
  case 'bob':cap(0.32);nape(0.2);fringe(9,0.15,0.2);for(const s of [-1,1]){L([s*0.4,0.42,0.12],[s*0.1,-1,0.1],0.46,0.1,0.04,S(1.05));L([s*0.41,0.42,-0.06],[s*0.1,-1,-0.05],0.5,0.11,0.045,S(0.92))}curtain(7,0.45,0.4,0.33,-0.36);break;
  case 'curly':cap(0.3,0.58*Math.PI,0.03);{const pts=[[-0.34,0.58,0.12],[0,0.66,0.2],[0.34,0.58,0.12],[-0.4,0.42,-0.05],[0.4,0.42,-0.05],[-0.22,0.7,-0.12],[0.22,0.7,-0.12],[0,0.72,0],[-0.3,0.28,-0.22],[0.3,0.28,-0.22],[0,0.36,-0.3],[-0.42,0.3,0.04],[0.42,0.3,0.04],[-0.17,0.62,0.26],[0.17,0.62,0.26]];pts.forEach((p,i)=>E(0.13,0.13,0.13,p[0],p[1],p[2],S(i%2?1.1:0.92)))}break;
  case 'sideswept':cap(0.34);sideburns();nape(0.14);for(let i=0;i<6;i++){const u=i/5;L([-0.3+u*0.55,0.58,0.22+u*0.04],[0.75,-0.6,0.5],0.34-u*0.06,0.095,0.025,S(i%2?1.08:0.94))}L([-0.34,0.6,0.1],[0.2,0.3,0.3],0.1,0.08,0.03,S(1.1));break;
  case 'pompadour':cap(0.3);sideburns();nape(0.12);E(0.3,0.15,0.32,0,0.74,0.1,S(1.05),[0.3,0,0]);E(0.24,0.12,0.26,0,0.8,0.14,S(1.12),[0.35,0,0]);for(const s of [-1,1])E(0.06,0.16,0.18,s*0.37,0.5,0.0,S(0.88));break;
  case 'braids':cap();sideburns();nape(0.14);fringe(9,0.14,0.2);for(const s of [-1,1])for(let k=0;k<3;k++){const x=s*(0.3+k*0.05);for(let j=0;j<5;j++)E(0.07,0.09,0.07,x,0.34-j*0.12,-0.4+k*0.05,S(j%2?1.1:0.9))}break;
  case 'messy':cap(0.34,0.58*Math.PI,0.02);sideburns();nape(0.14);for(const [x,z,dx,dz,l] of [[-0.3,0.2,-0.5,0.5,0.2],[-0.1,0.28,-0.2,0.8,0.18],[0.15,0.27,0.4,0.7,0.22],[0.32,0.15,0.8,0.4,0.18],[-0.25,-0.1,-0.7,-0.2,0.2],[0.25,-0.15,0.6,-0.4,0.2],[0,0.05,0.1,0.1,0.22]])L([x,0.66,z],[dx,0.6,dz],l,0.085,0.015,S(1.1));fringe(7,0.13,0.45,0.55);break;
  case 'pigtails':cap();sideburns();nape(0.14);fringe(9,0.15,0.2);for(const s of [-1,1]){E(0.07,0.07,0.07,s*0.46,0.5,-0.05,0xc9a24b);L([s*0.46,0.48,-0.05],[s*0.4,-1,0.05],0.55,0.13,0.035,hc);L([s*0.45,0.46,-0.02],[s*0.5,-1,0.1],0.5,0.08,0.03,S(1.1))}break;
  case 'topknot':cap();sideburns();nape(0.14);fringe(9,0.14,0.2);E(0.06,0.06,0.06,0,0.72,-0.04,0xc9a24b);E(0.17,0.17,0.17,0,0.9,-0.04,S(1.05));E(0.11,0.11,0.11,0,0.97,-0.02,S(1.12));break;
  case 'undercut':E(0.385,0.3,0.36,0,cy+0.03,-0.03,S(0.8),[-0.3,0,0],0.62*Math.PI);E(0.34,0.2,0.4,0,0.66,0.04,hc,[0.15,0,0],0.7*Math.PI);fringe(9,0.17,0.45,0.58);break;
 }
}
