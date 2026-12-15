import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// Premium indoor gym: two floors side by side (floor 1 at x=0, floor 2 at x=FLOOR_GAP). Floor-local x in [-10,10], z in [-6,6].
export const FLOOR_GAP=64;
export const DIMS=[{hx:18,hz:10},{hx:16,hz:6}];
export const VIEW=[{zoom:27},{zoom:20}];
export const WH=3.6;
const rnd=(s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(7);

// ---- materials: matte (m), dark rubber/leather (k), brushed metal / gold (x), emissive (e), glass/mirror (g) ----
const MAT={
 m:new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.82,metalness:0.0}),
 k:new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.55,metalness:0.05}),
 x:new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.32,metalness:0.85}),
 e:new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.6,metalness:0,emissive:0xffffff,emissiveIntensity:1.0}),
 g:new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.06,metalness:0.95}),
};
function canvasTex(w,h,draw,rep){if(typeof document==='undefined')return null;const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(...rep);t.anisotropy=4;return t}
function oakTex(rep){return canvasTex(512,512,(g,w,h)=>{const n=8,ph=h/n;for(let i=0;i<n;i++){let off=(i*173)%w;const base=[196,146,98];const v=(Math.sin(i*12.9898)*43758.5453)%1;const k=0.9+Math.abs(v)*0.18;g.fillStyle=`rgb(${base[0]*k|0},${base[1]*k|0},${base[2]*k|0})`;g.fillRect(0,i*ph,w,ph);
  for(let s=0;s<60;s++){const y=i*ph+Math.random()*ph;g.strokeStyle=`rgba(90,55,25,${0.04+Math.random()*0.06})`;g.beginPath();g.moveTo(0,y);g.lineTo(w,y+(Math.random()-0.5)*6);g.stroke()}
  g.fillStyle='rgba(60,35,15,0.5)';g.fillRect(0,i*ph,w,1.5);g.fillRect(off,i*ph,1.5,ph);g.fillRect((off+w/2)%w,i*ph,1.5,ph)}},rep)}
function stoneTex(rep){return canvasTex(256,256,(g,w,h)=>{g.fillStyle='#2a2c30';g.fillRect(0,0,w,h);for(let i=0;i<500;i++){g.fillStyle=`rgba(255,255,255,${Math.random()*0.03})`;g.fillRect(Math.random()*w,Math.random()*h,2,2)}},rep)}

class Builder{
 constructor(){this.L={m:[],k:[],x:[],e:[],g:[]};this.cache=new Map()}
 box(w,h,d,color,x,y,z,r=0.03,ch='m',ry=0){ // y = bottom
  const k=[w,h,d,r].join();let g=this.cache.get(k);
  if(!g){g=(r>0.02&&Math.min(w,h,d)>r*2.2)?new RoundedBoxGeometry(w,h,d,1,r):new THREE.BoxGeometry(w,h,d);if(g.index)g=g.toNonIndexed();g.deleteAttribute('uv');this.cache.set(k,g)}
  const ge=g.clone();if(ry)ge.rotateY(ry);ge.translate(x,y+h/2,z);this.paint(ge,color,y,h,ch);this.L[ch].push(ge)}
 hex(r,h,color,x,y,z,ch='e'){const g0=new THREE.CylinderGeometry(r,r,h,6);const ge=g0.index?g0.toNonIndexed():g0;ge.deleteAttribute('uv');ge.translate(x,y+h/2,z);this.paint(ge,color,y,h,ch);this.L[ch].push(ge)}
 paint(ge,color,y,h,ch){const col=new THREE.Color(color),p=ge.attributes.position,n=p.count,a=new Float32Array(n*3);
  for(let i=0;i<n;i++){const t=Math.min(1,Math.max(0,(p.getY(i)-y)/Math.max(0.001,h)));const kk=ch==='e'?1:0.8+0.2*Math.min(1,t*1.6);a[i*3]=col.r*kk;a[i*3+1]=col.g*kk;a[i*3+2]=col.b*kk}
  ge.setAttribute('color',new THREE.BufferAttribute(a,3))}
 meshes(){const out=[];for(const ch of Object.keys(this.L)){if(!this.L[ch].length)continue;const m=new THREE.Mesh(mergeGeometries(this.L[ch]),MAT[ch]);m.castShadow=ch!=='e'&&ch!=='g';m.receiveShadow=true;out.push(m)}return out}
}
const C={oak:0xc89460,charcoal:0x26282c,charcoal2:0x34373c,base:0x17181b,black:0x1b1c1f,graphite:0x2f3237,gold:0xc9a24b,goldHi:0xe2bf6a,brass:0xb08a3a,steel:0x9aa1a9,rubber:0x232427,wood:0x9a6a3e,woodD:0x6d4a2c,leather:0x5b4030,cream:0xe9dfcb,sage:0x8da58a,sand:0xd2bf9c,terra:0xb8694a,slate:0x4d5b66,navy:0x23324a,mirror:0xaec6d4,
 leaf:0x3f7a4a,leaf2:0x2f6a3c,leaf3:0x5a9a5c,leaf4:0x7ab070,pot:0xe5dccb,potD:0x2c2d30,red:0xa5342f};

// ---- equipment (coordinates passed in are WORLD coords; each pushes obstacles {x,z,w,d}) ----
function treadmill(B,O,x,z){B.box(0.9,0.16,1.9,C.black,x,0,z,0.04,'k');B.box(0.1,0.52,1.55,C.graphite,x-0.44,0.16,z,0.03,'k');B.box(0.1,0.52,1.55,C.graphite,x+0.44,0.16,z,0.03,'k');B.box(0.7,0.04,1.65,0x15161a,x,0.16,z,0.01,'k');B.box(0.62,0.012,1.5,0x2a2c31,x,0.2,z,0.005,'k');
 B.box(0.07,1.05,0.07,C.steel,x-0.38,0.1,z-0.88,0.02,'x');B.box(0.07,1.05,0.07,C.steel,x+0.38,0.1,z-0.88,0.02,'x');B.box(0.86,0.4,0.12,C.black,x,1.08,z-0.88,0.04,'k');B.box(0.62,0.26,0.02,0x78d6ff,x,1.15,z-0.81,0.005,'e');B.box(0.86,0.03,0.04,C.gold,x,1.06,z-0.82,0.005,'x');
 O.push({x,z:z-0.1,w:1.0,d:2.0,spotFree:true})}
function bike(B,O,x,z){B.box(0.55,0.12,1.2,C.black,x,0,z,0.03,'k');B.box(0.12,0.62,0.12,C.steel,x,0.1,z+0.15,0.03,'x');B.box(0.32,0.1,0.34,C.leather,x,0.64,z+0.15,0.04,'k');B.box(0.1,0.9,0.1,C.steel,x,0.1,z-0.42,0.03,'x');B.box(0.46,0.1,0.1,C.black,x,0.95,z-0.42,0.03,'k');B.box(0.4,0.4,0.12,C.graphite,x,0.12,z-0.1,0.06,'k');B.box(0.3,0.3,0.14,C.gold,x,0.17,z-0.1,0.05,'x');
 O.push({x,z,w:0.75,d:1.3,spotFree:true})}
function rack(B,O,x,z){for(const sx of [-0.95,0.95])for(const sz of [-0.5,0.5])B.box(0.11,2.2,0.11,C.black,x+sx,0,z+sz,0.02,'k');B.box(0.07,0.07,1.1,C.black,x-0.95,2.12,z,0.01,'k');B.box(0.07,0.07,1.1,C.black,x+0.95,2.12,z,0.01,'k');B.box(2.0,0.07,0.07,C.black,x,1.35,z+0.5,0.02,'k');B.box(2.3,0.09,0.09,C.steel,x,1.05,z-0.5,0.02,'x');
 B.box(0.1,0.38,0.38,C.gold,x-1.05,0.82,z-0.5,0.05,'x');B.box(0.1,0.38,0.38,C.gold,x+1.05,0.82,z-0.5,0.05,'x');B.box(0.04,0.04,1.0,C.red,x+0.95,1.5,z,0.01,'m');B.box(2.4,0.04,1.4,C.rubber,x,0,z,0.01,'k');O.push({x,z:z-0.1,w:2.2,d:1.3})}
function bench(B,O,x,z,w=1.5,col=C.leather){B.box(w,0.15,0.52,col,x,0.12,z,0.06,'k');B.box(0.12,0.12,0.4,C.black,x-w/2+0.2,0,z,0.02,'k');B.box(0.12,0.12,0.4,C.black,x+w/2-0.2,0,z,0.02,'k');B.box(w,0.02,0.04,C.gold,x,0.27,z+0.24,0.005,'x');O.push({x,z,w:w+0.1,d:0.6,spotFree:true})}
function sofa(B,O,x,z,w=2.8){B.box(w,0.3,0.9,C.leather,x,0.1,z,0.1,'k');B.box(w,0.7,0.24,C.leather,x,0.3,z-0.34,0.1,'k');B.box(0.24,0.5,0.9,C.leather,x-w/2+0.12,0.1,z,0.09,'k');B.box(0.24,0.5,0.9,C.leather,x+w/2-0.12,0.1,z,0.09,'k');B.box(0.5,0.4,0.12,C.sand,x-0.6,0.38,z-0.12,0.08,'m',0.15);B.box(0.5,0.4,0.12,C.sage,x+0.5,0.38,z-0.12,0.08,'m',-0.1);O.push({x,z,w:w+0.1,d:1.0,spotFree:true})}
function dbRack(B,O,x,z){B.box(0.55,0.7,1.8,C.black,x,0,z,0.04,'k');B.box(0.66,0.06,1.9,C.steel,x,0.7,z,0.02,'x');for(let i=0;i<5;i++)B.box(0.32,0.22,0.2,i%2?C.graphite:C.gold,x-0.1,0.76,z-0.72+i*0.36,0.04,i%2?'k':'x');O.push({x,z,w:0.75,d:1.9})}
function mat(B,x,z,col,ry=0){B.box(0.95,0.035,1.9,col,x,0,z,0.01,'m',ry)}
function ball(B,O,x,z,col){B.box(0.62,0.62,0.62,col,x,0,z,0.3,'k');O.push({x,z,w:0.7,d:0.7,spotFree:true})}
function cooler(B,O,x,z){B.box(0.55,0.95,0.55,C.charcoal2,x,0,z,0.06,'k');B.box(0.44,0.5,0.44,0x9ad7ee,x,0.95,z,0.12,'g');B.box(0.14,0.08,0.1,C.gold,x,0.72,z+0.28,0.02,'x');O.push({x,z,w:0.65,d:0.65})}
function bag(B,O,x,z){B.box(0.1,2.4,0.1,C.black,x-0.65,0,z-0.4,0.02,'k');B.box(0.1,2.4,0.1,C.black,x+0.65,0,z-0.4,0.02,'k');B.box(1.4,0.1,0.1,C.black,x,2.3,z-0.4,0.02,'k');B.box(0.05,0.5,0.05,C.steel,x,1.8,z-0.4,0.01,'x');B.box(0.42,1.0,0.42,C.black,x,0.8,z-0.4,0.15,'k');B.box(0.44,0.12,0.44,C.gold,x,1.05,z-0.4,0.04,'x');O.push({x,z:z-0.4,w:1.5,d:0.5})}
function desk(B,O,x,z){B.box(2.5,1.05,0.95,C.woodD,x,0,z,0.06,'m');for(let i=0;i<9;i++)B.box(0.12,0.95,0.03,C.wood,x-1.0+i*0.25,0.05,z+0.49,0.01,'m');B.box(2.62,0.08,1.07,C.charcoal,x,1.05,z,0.03,'k');B.box(2.5,0.03,0.04,C.gold,x,0.98,z+0.5,0.005,'x');
 B.box(0.55,0.36,0.05,C.black,x-0.5,1.13,z-0.1,0.02,'k');B.box(0.3,0.04,0.2,C.black,x+0.5,1.13,z,0.01,'k');O.push({x,z,w:2.6,d:1.1,pad:0.05})}
function stairs(B,O,x,z,rise=1.3){const n=6;for(let i=0;i<n;i++){const h=rise*(i+1)/n;B.box(1.0,h,0.44,i%2?C.wood:C.woodD,x,0,z-i*0.44+0.4,0.02,'m')}B.box(0.06,1.6,2.9,C.gold,x-0.55,0,z-1.05,0.02,'x');O.push({x,z:z-1.05,w:1.15,d:2.95,stairs:true})}
function mirrorN(B,x,z,w,h=2.2,y=0.55){B.box(w,h,0.05,C.mirror,x,y,z,0.01,'g');B.box(w+0.16,0.09,0.09,C.gold,x,y+h,z,0.02,'x');B.box(w+0.16,0.09,0.09,C.gold,x,y-0.09,z,0.02,'x');B.box(0.09,h+0.18,0.09,C.gold,x-w/2-0.04,y-0.09,z,0.02,'x');B.box(0.09,h+0.18,0.09,C.gold,x+w/2+0.04,y-0.09,z,0.02,'x')}
function mirrorW(B,x,z,w,h=2.2,y=0.55){B.box(0.05,h,w,C.mirror,x,y,z,0.01,'g');B.box(0.09,0.09,w+0.16,C.gold,x,y+h,z,0.02,'x');B.box(0.09,0.09,w+0.16,C.gold,x,y-0.09,z,0.02,'x');B.box(0.09,h+0.18,0.09,C.gold,x,y-0.09,z-w/2-0.04,0.02,'x');B.box(0.09,h+0.18,0.09,C.gold,x,y-0.09,z+w/2+0.04,0.02,'x')}
// framed abstract painting (axis 'n' = on north wall facing +z, 'w' = on west wall facing +x)
const ARTP=[[0xd9822b,0x2f5d62,0xe9dfcb,0x8c2f39],[0x2f5d62,0xd2bf9c,0xc9a24b,0x23324a],[0x8c2f39,0xe9dfcb,0x4d6b4a,0xd9822b],[0xe9dfcb,0x23324a,0xb8694a,0x7ab070]];
function art(B,ax,pos,along,y,w,h,k){const pal=ARTP[k%ARTP.length];const t=0.05;
 const R=(ww,hh,off,yy,col,dz,ch='m')=>{if(ax==='n')B.box(ww,hh,0.03,col,along+off,yy,pos+dz,0.004,ch);else B.box(0.03,hh,ww,col,pos+dz,yy,along+off,0.004,ch)};
 R(w+0.12,h+0.12,0,y-0.06,C.black,0,'k');R(w,h,0,y,pal[2],0.025);
 const cols=3;for(let i=0;i<cols;i++){const ww=w/cols*(0.55+((i*37+k*11)%5)/10),hh=h*(0.35+(((i+k)*53)%6)/10);R(ww,hh,-w/2+w*(i+0.5)/cols,y+h*0.1+((i*29+k*7)%4)*0.08,pal[i%4===2?3:i%4],0.045)}
 R(w*0.7,0.06,0,y+h*0.55,pal[3],0.06);R(0.1,0.1,w*0.2,y+h*0.72,pal[1],0.065)}
function plantTall(B,O,x,z,s=1){B.box(0.55*s,0.5*s,0.55*s,C.pot,x,0,z,0.12,'m');B.box(0.5*s,0.06,0.5*s,0x3a2a1c,x,0.5*s,z,0.01,'m');B.box(0.07,1.0*s,0.07,C.woodD,x,0.5*s,z,0.02,'m');
 const cs=[C.leaf,C.leaf2,C.leaf3,C.leaf4];for(let i=0;i<9;i++){const a=i*2.4,hh=0.75*s+i*0.11*s,rr=0.18*s+((i%3))*0.07*s;B.box(0.42*s,0.1*s,0.3*s,cs[i%4],x+Math.cos(a)*rr,hh,z+Math.sin(a)*rr,0.05,'m',a)}O.push({x,z,w:0.7*s,d:0.7*s})}
function plantLow(B,O,x,z){B.box(0.5,0.38,0.5,C.potD,x,0,z,0.08,'m');const cs=[C.leaf,C.leaf3,C.leaf2,C.leaf4];for(let i=0;i<7;i++){const a=i*0.9;B.box(0.34,0.08,0.18,cs[i%4],x+Math.cos(a)*0.14,0.42+(i%3)*0.1,z+Math.sin(a)*0.14,0.04,'m',a+0.5)}O.push({x,z,w:0.6,d:0.6})}
function plantBig(B,O,x,z){B.box(0.8,0.55,0.8,C.pot,x,0,z,0.14,'m');const cs=[C.leaf,C.leaf2,C.leaf3,C.leaf4];for(let i=0;i<16;i++){const a=i*2.4,h=0.6+i*0.12,r=0.12+(i%5)*0.12;B.box(0.5,0.1,0.28,cs[i%4],x+Math.cos(a)*r,h,z+Math.sin(a)*r,0.05,'m',a)}O.push({x,z,w:1.0,d:1.0})}
function greenWallN(B,x,z,w,h,y0){const cs=[C.leaf,C.leaf2,C.leaf3,C.leaf4,0x2a5a35];B.box(w+0.2,h+0.2,0.1,C.black,x,y0-0.1,z-0.01,0.01,'k');const nx=Math.round(w/0.3),ny=Math.round(h/0.3);for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){B.box(0.3+rnd()*0.1,0.3+rnd()*0.08,0.1+rnd()*0.1,cs[Math.floor(rnd()*cs.length)],x-w/2+0.15+i*0.3,y0+j*0.3,z+0.05,0.05,'m',rnd()*0.7)}}
function slatsW(B,x,z,w,h,y0){for(let i=0;i<Math.round(w/0.22);i++)B.box(0.1,h,0.14,i%3?C.wood:C.woodD,x,y0,z-w/2+0.11+i*0.22,0.02,'m');B.box(0.16,0.06,w+0.1,C.gold,x,y0+h,z,0.01,'x')}
function slatsN(B,x,z,w,h,y0){for(let i=0;i<Math.round(w/0.22);i++)B.box(0.14,h,0.1,i%3?C.wood:C.woodD,x-w/2+0.11+i*0.22,y0,z,0.02,'m');B.box(w+0.1,0.06,0.16,C.gold,x,y0+h,z,0.01,'x')}
function latticeW(B,x,z,w,h,y0){B.box(0.06,h,w,0xcfe3ec,x,y0,z,0.0,'e');const n=Math.round(w/0.45),m=Math.round(h/0.45);for(let i=0;i<=n;i++)B.box(0.1,h,0.05,C.black,x+0.02,y0,z-w/2+i*w/n,0.005,'k');for(let j=0;j<=m;j++)B.box(0.1,0.05,w,C.black,x+0.02,y0+j*h/m,z,0.005,'k');B.box(0.12,h+0.12,0.1,C.gold,x+0.03,y0-0.06,z-w/2-0.05,0.01,'x');B.box(0.12,h+0.12,0.1,C.gold,x+0.03,y0-0.06,z+w/2+0.05,0.01,'x')}
const FONT={Z:'11111000010001000100010001000011111',I:'11111001000010000100001000010011111',V:'10001100011000110001100010101000100',O:'01110100011000110001100011000101110',N:'10001110011010110011100011000110001'};
function logo(B,x,y,z,px=0.15){const letters='ZIVON';let cx=x-((5*5+4)*px)/2;for(const L of letters){const bits=FONT[L];for(let r=0;r<7;r++)for(let c=0;c<5;c++)if(bits[r*5+c]==='1')B.box(px*0.9,px*0.9,0.1,C.goldHi,cx+c*px,y+(6-r)*px,z,0.01,'e');cx+=6*px}
 B.box(5*6*px+0.4,0.06,0.08,C.gold,x,y-0.3,z,0.01,'x')}
function hexLights(B,x0,x1,z,y,n){for(let i=0;i<n;i++){const x=x0+(x1-x0)*i/(n-1);B.hex(0.34,0.06,0xffe9bd,x,y,z);B.hex(0.4,0.03,C.charcoal2,x,y-0.02,z,'k')}}


// ---- extra machines (world coords; spotFree so users can stand at them) ----
function elliptical(B,O,x,z){B.box(0.8,0.16,1.6,C.black,x,0,z,0.05,'k');B.box(0.5,0.5,0.5,C.graphite,x,0.1,z+0.45,0.1,'k');B.box(0.09,1.5,0.09,C.steel,x-0.3,0.1,z-0.55,0.02,'x');B.box(0.09,1.5,0.09,C.steel,x+0.3,0.1,z-0.55,0.02,'x');B.box(0.8,0.34,0.12,C.black,x,1.5,z-0.6,0.04,'k');B.box(0.5,0.2,0.02,0x78d6ff,x,1.56,z-0.53,0.005,'e');B.box(0.74,0.04,0.04,C.gold,x,1.48,z-0.55,0.005,'x');O.push({x,z:z-0.1,w:0.95,d:1.8,spotFree:true})}
function smith(B,O,x,z){for(const sx of [-1.1,1.1])B.box(0.1,2.4,0.1,C.black,x+sx,0,z-0.4,0.02,'k');B.box(2.4,0.06,0.1,C.black,x,2.35,z-0.4,0.01,'k');B.box(2.1,0.06,0.06,C.steel,x,1.25,z-0.4,0.01,'x');B.box(0.1,0.34,0.34,C.gold,x-0.95,1.08,z-0.4,0.04,'x');B.box(0.1,0.34,0.34,C.gold,x+0.95,1.08,z-0.4,0.04,'x');B.box(1.4,0.16,0.5,C.leather,x,0.1,z+0.3,0.06,'k');B.box(2.6,0.04,1.7,C.rubber,x,0,z,0.01,'k');O.push({x,z:z-0.1,w:2.6,d:1.6})}
function cable(B,O,x,z){for(const sx of [-1.0,1.0]){B.box(0.22,2.5,0.3,C.black,x+sx,0,z-0.5,0.04,'k');B.box(0.12,0.5,0.04,C.gold,x+sx,1.2,z-0.33,0.01,'x')}B.box(2.2,0.14,0.3,C.black,x,2.4,z-0.5,0.03,'k');B.box(2.5,0.04,1.4,C.rubber,x,0,z,0.01,'k');O.push({x,z:z-0.2,w:2.5,d:1.2})}
function latpull(B,O,x,z){B.box(0.16,2.3,0.16,C.black,x,0,z-0.55,0.03,'k');B.box(1.2,0.1,0.1,C.steel,x,2.0,z-0.55,0.02,'x');B.box(0.55,0.15,0.5,C.leather,x,0.45,z+0.1,0.06,'k');B.box(0.12,0.45,0.12,C.black,x,0,z+0.1,0.02,'k');B.box(0.9,0.5,0.8,C.graphite,x,0,z-0.55,0.05,'k');O.push({x,z:z-0.1,w:1.1,d:1.5})}
function legpress(B,O,x,z){B.box(1.3,0.2,2.2,C.black,x,0,z,0.05,'k');B.box(0.9,0.55,0.12,C.leather,x,0.3,z+0.95,0.05,'k');B.box(0.9,0.12,0.7,C.leather,x,0.2,z+0.55,0.05,'k');B.box(1.0,0.12,0.7,C.gold,x,0.9,z-0.6,0.03,'x',0);B.box(0.1,0.8,0.1,C.steel,x-0.5,0.2,z-0.2,0.02,'x');B.box(0.1,0.8,0.1,C.steel,x+0.5,0.2,z-0.2,0.02,'x');O.push({x,z,w:1.5,d:2.4,spotFree:true})}
function plyo(B,O,x,z){B.box(0.8,0.5,0.8,C.black,x,0,z,0.06,'k');B.box(0.8,0.7,0.8,C.graphite,x+0.9,0,z,0.06,'k');B.box(0.8,0.9,0.8,C.black,x+1.8,0,z,0.06,'k');B.box(0.5,0.04,0.5,C.gold,x+1.8,0.9,z,0.01,'x');O.push({x:x+0.9,z,w:2.8,d:0.9})}
function kbRack(B,O,x,z){B.box(1.8,0.12,0.7,C.black,x,0.5,z,0.03,'k');B.box(1.8,0.5,0.06,C.black,x,0,z-0.28,0.01,'k');B.box(1.8,0.06,0.7,C.black,x,0,z,0.01,'k');for(let i=0;i<5;i++){B.box(0.26,0.26,0.26,i%2?C.gold:C.graphite,x-0.7+i*0.35,0.62,z,0.1,i%2?'x':'k');B.box(0.26,0.26,0.26,i%2?C.graphite:C.gold,x-0.7+i*0.35,0.12,z,0.1,i%2?'k':'x')}O.push({x,z,w:2.0,d:0.9})}
function barCounter(B,O,x,z,w=3.6){B.box(w,1.05,0.9,C.woodD,x,0,z,0.05,'m');for(let i=0;i<Math.round(w/0.25);i++)B.box(0.1,0.95,0.03,C.wood,x-w/2+0.15+i*0.25,0.05,z+0.47,0.01,'m');B.box(w+0.12,0.08,1.05,C.charcoal,x,1.05,z,0.03,'k');B.box(w,0.03,0.04,C.gold,x,0.98,z+0.5,0.005,'x');B.box(0.4,0.35,0.4,0xc9a24b,x-w/2+0.5,1.13,z,0.08,'x');B.box(0.3,0.22,0.3,C.leaf3,x+w/2-0.6,1.13,z,0.08,'m');O.push({x,z,w:w+0.1,d:1.1})}
function stool(B,O,x,z){B.box(0.4,0.07,0.4,C.leather,x,0.62,z,0.03,'k');B.box(0.07,0.6,0.07,C.gold,x,0,z,0.01,'x');B.box(0.34,0.04,0.34,C.black,x,0,z,0.01,'k');O.push({x,z,w:0.5,d:0.5,spotFree:true})}
function coffee(B,O,x,z,w=1.4){B.box(w,0.06,0.7,C.wood,x,0.38,z,0.02,'m');B.box(0.08,0.38,0.5,C.black,x-w/2+0.1,0,z,0.01,'k');B.box(0.08,0.38,0.5,C.black,x+w/2-0.1,0,z,0.01,'k');B.box(0.2,0.09,0.2,C.cream,x+0.2,0.44,z,0.04,'m');B.box(0.16,0.2,0.16,C.leaf2,x-0.3,0.44,z,0.06,'m');O.push({x,z,w:w+0.1,d:0.8})}
function lift(B,wx,z){const x=wx+0.06;B.box(0.14,2.75,0.14,C.gold,x,0,z-1.05,0.02,'x');B.box(0.14,2.75,0.14,C.gold,x,0,z+1.05,0.02,'x');B.box(0.14,0.14,2.24,C.gold,x,2.75,z,0.02,'x');B.box(0.08,2.55,1.0,C.steel,x+0.02,0,z-0.5,0.01,'x');B.box(0.08,2.55,1.0,C.steel,x+0.02,0,z+0.5,0.01,'x');B.box(0.1,0.03,0.04,C.black,x+0.06,0,z,0.0,'k');B.box(0.1,0.3,0.12,0xffe9bd,x+0.03,2.95,z,0.02,'e');B.box(0.1,0.3,0.14,C.charcoal2,x+0.04,1.15,z+1.5,0.03,'k');B.box(0.12,0.1,0.1,0xffe9bd,x+0.07,1.3,z+1.5,0.02,'e')}

function shell(B,ox,idx,hx,hz,dz){
 B.box(2*hx+1.0,0.5,2*hz+1.0,C.base,ox,-0.5,0,0.05,'k');
 if(idx===0){B.box(13.6,0.025,6.6,C.rubber,ox+10.3,0.005,-2.8,0.01,'k');B.box(20.4,0.02,3.9,0x2b2d32,ox-0.6,0.005,-8.05,0.01,'k');B.box(6.8,0.02,5.2,0x3a3d42,ox-6.6,0.005,7.1,0.01,'m');B.box(6.8,0.022,0.06,C.gold,ox-6.6,0.006,4.5,0,'x');B.box(6.8,0.022,0.06,C.gold,ox-6.6,0.006,9.7,0,'x')}
 else{B.box(2*hx-0.8,0.014,0.06,C.gold,ox,0.004,-hz+0.5,0,'x')}
 const t=0.3,wx=-hx-t/2,wz=-hz-t/2;
 if(idx===0){const a0=-hz-0.3,a1=dz-1.1,b0=dz+1.1,b1=hz;B.box(t,WH,a1-a0,C.charcoal,ox+wx,0,(a0+a1)/2,0,'m');B.box(t,WH,b1-b0,C.charcoal,ox+wx,0,(b0+b1)/2,0,'m');B.box(t,WH-2.4,2.2,C.charcoal,ox+wx,2.4,dz,0,'m')}
 else B.box(t,WH,2*hz+t,C.charcoal,ox+wx,0,0,0,'m');
 B.box(2*hx+t*2,WH,t,C.charcoal,ox,0,wz,0,'m');
 B.box(t+0.1,0.08,2*hz+0.5,C.gold,ox+wx,WH,0,0,'x');B.box(2*hx+0.6,0.08,t+0.1,C.gold,ox,WH,wz,0,'x');
 B.box(0.06,0.14,2*hz,C.black,ox-hx+0.01,0,0,0,'k');B.box(2*hx,0.14,0.06,C.black,ox,0,-hz+0.01,0,'k');
 if(idx===0){B.box(0.14,2.4,0.1,C.gold,ox-hx-0.15,0,dz-1.05,0.01,'x');B.box(0.14,2.4,0.1,C.gold,ox-hx-0.15,0,dz+1.05,0.01,'x');B.box(0.14,0.1,2.2,C.gold,ox-hx-0.15,2.4,dz,0.01,'x');B.box(1.8,0.02,2.5,C.charcoal2,ox-hx-1.8,0,dz,0.0,'k')}
}
function layoutFloor(B,ox,idx,spots,obst){
 const {hx,hz}=DIMS[idx],DZ=6.0;
 const O=obst,S=(kind,x,z,yaw,anims,props=[])=>spots.push({kind,x:ox+x,z,yaw,anims,props,floor:idx,occ:null,lx:x});
 shell(B,ox,idx,hx,hz,DZ);
 const hexN=(a,b,n)=>hexLights(B,ox+a,ox+b,-hz+0.4,WH-0.04,n);
 const artN=(x,y,w,h,k)=>art(B,'n',-hz+0.03,ox+x,y,w,h,k),artW=(z,y,w,h,k)=>art(B,'w',ox-hx+0.04,z,y,w,h,k);
 if(idx===0){
  // ---- walls ----
  logo(B,ox-13.5,1.95,-hz-0.02);slatsN(B,ox-13.5,-hz+0.07,6.4,1.7,0.1);
  [-8,-4.6,-1.2,2.2,5.6,9.0].forEach(x=>mirrorN(B,ox+x,-hz+0.03,3.2));
  greenWallN(B,ox+15.2,-hz+0.02,3.8,2.5,0.4);artN(11.9,1.0,1.7,1.5,2);
  lift(B,ox-hx,-6.0);
  artW(-8.7,1.2,1.5,1.4,3);artW(-3.3,1.2,2.4,1.5,0);artW(-0.2,1.2,1.5,1.4,2);artW(3.3,1.3,1.4,1.3,1);latticeW(B,ox-hx+0.04,1.6,1.2,1.5,1.2);
  artW(8.5,1.4,1.2,1.2,3);
  hexN(-16,16,9);
  // ---- reception ----
  desk(B,O,ox-13.5,-7.2);S('desk',-13.5,-8.4,0,['idle']);
  // ---- cardio along the north wall ----
  for(const x of [-9,-7.7,-6.4,-5.1,-3.8,-2.5]){treadmill(B,O,ox+x,-8.95);S('treadmill',x,-8.8,0,['run','walk'])}
  for(const x of [-0.6,0.6,1.8,3.0]){bike(B,O,ox+x,-9.0);S('bike',x,-8.85,0,['cycle'])}
  for(const x of [5.0,6.2,7.4]){elliptical(B,O,ox+x,-8.8);S('elliptical',x,-8.5,0,['run','walk'])}
  for(const x of [-6,-1,4]) S('mirror',x,-6.6,0,['flex','idle']);
  // ---- machine zone ----
  smith(B,O,ox-14.2,-2.6);S('smith',-14.2,-1.1,0,['squat','press'],['dumbbell']);
  cable(B,O,ox-10.6,-2.6);S('cable',-10.6,-1.3,0,['press','curl'],['dumbbell']);cable(B,O,ox-7.6,-2.6);S('cable',-7.6,-1.3,0,['curl','press']);
  latpull(B,O,ox-4.7,-2.6);S('lat',-4.7,-1.4,0,['sit','press']);latpull(B,O,ox-3.1,-2.6);S('lat',-3.1,-1.4,0,['sit','curl']);
  legpress(B,O,ox-14.2,2.0);S('legpress',-14.2,3.4,0,['squat','sit']);legpress(B,O,ox-11.2,2.0);S('legpress',-11.2,3.4,0,['sit','squat']);
  // ---- free weights ----
  for(const x of [6.5,10.5,14.5]){rack(B,O,ox+x,-3.7);S('rack',x-0.55,-2.2,0,['squat','press'],['dumbbell']);S('rack',x+0.55,-2.2,0,['curl','squat'],['dumbbell']);bench(B,O,ox+x,-0.2);S('bench',x,0.45,0,['sit','curl'],['dumbbell'])}
  dbRack(B,O,ox+17.2,-5.0);S('dumbbells',16.4,-5.6,Math.PI/2,['curl','press'],['dumbbell']);S('dumbbells',16.4,-4.4,Math.PI/2,['curl'],['dumbbell']);
  dbRack(B,O,ox+17.2,-1.2);S('dumbbells',16.4,-1.8,Math.PI/2,['curl','press'],['dumbbell']);S('dumbbells',16.4,-0.6,Math.PI/2,['curl'],['dumbbell']);
  smith(B,O,ox-7.0,2.4);S('smith',-7.0,3.9,0,['squat','press'],['dumbbell']);latpull(B,O,ox-3.6,2.2);S('lat',-3.6,3.6,0,['sit','press']);latpull(B,O,ox-2.0,2.2);S('lat',-2.0,3.6,0,['sit','curl']);
  bench(B,O,ox+0.6,1.2);S('bench',0.6,1.85,0,['sit','curl'],['dumbbell']);bench(B,O,ox+2.4,1.2);S('bench',2.4,1.85,0,['sit','curl'],['dumbbell']);
  // ---- functional ----
  plyo(B,O,ox+3.4,3.6);S('plyo',4.3,4.7,0,['squat','jumpingjack']);S('plyo',5.9,4.7,0,['jumpingjack','squat']);kbRack(B,O,ox+9.2,3.6);S('kb',8.6,4.6,0,['squat','press']);S('kb',9.8,4.6,0,['press','curl']);
  // ---- yoga corner ----
  let ki=0;for(const z of [6.0,8.2])for(const x of [-9.0,-7.8,-6.6,-5.4,-4.2]){const col=[C.sage,C.sand,C.terra,C.slate,C.cream][ki++%5];mat(B,ox+x,z,col);S('mat',x,z,0,['stretch','jumpingjack','squat','sit'])}
  // ---- bags ----
  for(const x of [-1.5,0.7,2.9]){bag(B,O,ox+x,9.1);S('bag',x,8.25,0,['punch'])}
  // ---- bar & lounge ----
  barCounter(B,O,ox+7.4,6.6,3.8);for(const x of [6.2,7.4,8.6]){stool(B,O,ox+x,7.6);S('bar',x,7.6,0,['sit','drink'])}
  sofa(B,O,ox+12.4,7.6,3.0);S('lounge',11.6,7.6,0,['sit','drink']);S('lounge',13.2,7.6,0,['sit']);coffee(B,O,ox+12.4,8.9);
  sofa(B,O,ox+16.2,7.6,2.6);S('lounge',15.6,7.6,0,['sit']);S('lounge',16.8,7.6,0,['sit','drink']);
  cooler(B,O,ox+17.4,4.6);S('cooler',16.8,4.6,Math.PI/2,['drink'],['bottle']);
  // ---- plants ----
  plantBig(B,O,ox-17.0,-9.2);plantTall(B,O,ox-17.0,9.0,1.3);plantTall(B,O,ox+17.4,-9.2,1.3);plantBig(B,O,ox+17.4,2.4);
  plantLow(B,O,ox-17.3,-3.9);plantLow(B,O,ox-17.3,-1.2);plantTall(B,O,ox-12.0,-5.2,1.0);plantTall(B,O,ox+0.4,-5.4,1.0);plantTall(B,O,ox+12.4,-5.4,0.9);plantLow(B,O,ox+4.2,5.8);plantTall(B,O,ox-2.4,5.2,1.1);plantLow(B,O,ox-12.4,5.2);plantTall(B,O,ox+5.2,9.6,0.9);plantTall(B,O,ox+17.6,9.4,1.2);plantLow(B,O,ox-10.4,9.6);plantLow(B,O,ox+10.3,5.5);plantLow(B,O,ox-16.4,5.6);
 }else{
  hexN(-14,14,8);
  [-12,-8,-4,0,4,8,12].forEach(x=>mirrorN(B,ox+x,-hz+0.03,3.8));
  slatsN(B,ox+15.2,-hz+0.07,1.4,2.8,0.1);
  lift(B,ox-hx,-3.0);
  artW(-5.2,1.1,1.5,1.4,3);artW(0.6,1.1,2.2,1.5,0);artW(4.6,1.1,1.6,1.5,1);latticeW(B,ox-hx+0.04,2.6,1.2,1.5,1.2);
  let k=0;for(const z of [-2.0,0.8])for(let i=0;i<9;i++){const x=-10.8+i*1.4;const col=[C.sage,C.sand,C.terra,C.slate,C.cream][k++%5];mat(B,ox+x,z,col);S('mat',x,z+0.1,0,['stretch','jumpingjack','squat','sit'])}
  [[5.6,-1.8,C.sage],[6.9,-0.8,C.sand],[5.9,0.3,C.terra],[7.2,1.3,C.slate],[8.6,-1.4,C.cream],[8.9,0.6,C.sage]].forEach(([x,z,col])=>{ball(B,O,ox+x,z,col);S('ball',x,z,0,['sit','drink'])});
  for(const x of [2.4,4.2,6.0]){bag(B,O,ox+x,4.5);S('bag',x,3.65,0,['punch'])}
  bench(B,O,ox-4.4,4.0,1.6);S('bench',-4.4,4.65,0,['sit','curl'],['dumbbell']);bench(B,O,ox-1.8,4.0,1.6);S('bench',-1.8,4.65,0,['sit','curl'],['dumbbell']);
  dbRack(B,O,ox+15.2,-2.6);S('dumbbells',14.4,-3.2,Math.PI/2,['curl','press'],['dumbbell']);S('dumbbells',14.4,-2.0,Math.PI/2,['curl'],['dumbbell']);
  kbRack(B,O,ox+11.0,4.4);S('kb',10.4,3.4,0,['squat','press']);S('kb',11.6,3.4,0,['press','curl']);
  for(const x of [-8,0,8]) S('mirror',x,-4.3,0,['flex','idle']);
  cooler(B,O,ox+14.6,4.7);S('cooler',14.0,4.7,Math.PI/2,['drink'],['bottle']);
  plantBig(B,O,ox-14.8,-4.8);plantTall(B,O,ox-14.8,4.6,1.2);plantTall(B,O,ox+14.6,-5.0,1.2);plantLow(B,O,ox-14.8,-1.2);plantTall(B,O,ox+14.8,2.2,1.1);plantLow(B,O,ox+0.2,5.2);plantTall(B,O,ox-7.6,5.2,1.0);plantLow(B,O,ox+9.6,4.4);plantTall(B,O,ox+4.0,-5.2,0.9);plantLow(B,O,ox-9.6,-5.2);
 }
}
// ---- navigation: small A* over a 0.5 grid (size per floor) ----
const CELL=0.5;
class Nav{
 constructor(obst,hx,hz){this.obst=obst;this.hx=hx;this.hz=hz;this.NX=Math.round(2*hx/CELL);this.NZ=Math.round(2*hz/CELL)}
 mask(goal){const {NX,NZ,hx,hz}=this;const m=new Uint8Array(NX*NZ);
  for(const o of this.obst){const pad=o.pad??0.25;if(goal&&o.spotFree&&Math.abs(goal[0]-o.x)<=o.w/2+0.05&&Math.abs(goal[1]-o.z)<=o.d/2+0.05)continue;
   const x0=Math.floor((o.x-o.w/2-pad+hx)/CELL),x1=Math.floor((o.x+o.w/2+pad+hx)/CELL),z0=Math.floor((o.z-o.d/2-pad+hz)/CELL),z1=Math.floor((o.z+o.d/2+pad+hz)/CELL);
   for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++)if(i>=0&&i<NX&&j>=0&&j<NZ)m[j*NX+i]=1}
  for(let i=0;i<NX;i++){m[i]=1;m[(NZ-1)*NX+i]=1}for(let j=0;j<NZ;j++){m[j*NX]=1;m[j*NX+NX-1]=1}return m}
 cell(x,z){return [Math.min(this.NX-1,Math.max(0,Math.floor((x+this.hx)/CELL))),Math.min(this.NZ-1,Math.max(0,Math.floor((z+this.hz)/CELL)))]}
 center(i,j){return [i*CELL-this.hx+CELL/2,j*CELL-this.hz+CELL/2]}
 free(i,j,g,s){if(!this.cur[j*this.NX+i])return true;return (Math.abs(i-g[0])<=1&&Math.abs(j-g[1])<=1)||(Math.abs(i-s[0])<=1&&Math.abs(j-s[1])<=1)}
 path(sx,sz,gx,gz){const NX=this.NX,NZ=this.NZ;this.cur=this.mask([gx,gz]);const s=this.cell(sx,sz),g=this.cell(gx,gz);const open=[[0,s[0],s[1]]];const came=new Map();const cost=new Map();const key=(i,j)=>j*NX+i;cost.set(key(...s),0);let found=false;
  while(open.length){let bi=0;for(let q=1;q<open.length;q++)if(open[q][0]<open[bi][0])bi=q;const [,i,j]=open.splice(bi,1)[0];if(i===g[0]&&j===g[1]){found=true;break}
   for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const ni=i+di,nj=j+dj;if(ni<0||nj<0||ni>=NX||nj>=NZ||!this.free(ni,nj,g,s))continue;if(di&&dj&&(!this.free(i+di,j,g,s)||!this.free(i,j+dj,g,s)))continue;const nc=cost.get(key(i,j))+(di&&dj?1.41:1);const nk=key(ni,nj);if(!cost.has(nk)||nc<cost.get(nk)){cost.set(nk,nc);came.set(nk,[i,j]);open.push([nc+Math.hypot(g[0]-ni,g[1]-nj),ni,nj])}}}
  if(!found)return [[gx,gz]];const pts=[];let cur=[g[0],g[1]];while(cur&&!(cur[0]===s[0]&&cur[1]===s[1])){pts.push(this.center(...cur));cur=came.get(key(...cur))}pts.reverse();pts.push([gx,gz]);
  const out=[];let a=[sx,sz],idx=0;while(idx<pts.length){let far=idx;for(let k=pts.length-1;k>idx;k--){if(this.los(a,pts[k],g,s)){far=k;break}}out.push(pts[far]);a=pts[far];idx=far+1}return out}
 los(a,b,g,s){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/0.15);for(let t=1;t<=n;t++){const x=a[0]+(b[0]-a[0])*t/n,z=a[1]+(b[1]-a[1])*t/n;const c=this.cell(x,z);if(!this.free(c[0],c[1],g,s))return false}return true}
}
export function buildWorld(){
 const group=new THREE.Group();const B=new Builder();const spots=[];const obst=[[],[]];
 layoutFloor(B,0,0,spots,obst[0]);layoutFloor(B,FLOOR_GAP,1,spots,obst[1]);
 const local=[obst[0].map(o=>({...o})),obst[1].map(o=>({...o,x:o.x-FLOOR_GAP}))];
 const navs=local.map((o,i)=>new Nav(o,DIMS[i].hx,DIMS[i].hz));
 for(const m of B.meshes())group.add(m);
 for(let i=0;i<2;i++){const {hx,hz}=DIMS[i];const tex=oakTex([hx*2/3.2,hz*2/3.2]);const fl=new THREE.Mesh(new THREE.PlaneGeometry(2*hx,2*hz),new THREE.MeshStandardMaterial({map:tex||null,color:tex?0xb89f82:C.oak,roughness:0.5,metalness:0.0}));fl.rotation.x=-Math.PI/2;fl.position.set(i*FLOOR_GAP,0.001,0);fl.receiveShadow=true;group.add(fl)}
 const h0=DIMS[0].hx;
 return {group,spots,navs,door:{out:new THREE.Vector3(-h0-2.2,0,6.0),in:new THREE.Vector3(-14.5,0,6.0),far:new THREE.Vector3(-h0-4.4,0,6.0)},lifts:[{x:-DIMS[0].hx+1.9,z:-6.0},{x:-DIMS[1].hx+1.9,z:-3.0}],floorX:i=>i*FLOOR_GAP};
}
