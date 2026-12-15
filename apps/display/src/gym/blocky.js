import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

// ---- shared caches ----
const geoCache=new Map();
const box=(w,h,d,r=0.03,seg=1)=>{const k=[w,h,d,r,seg].join();if(!geoCache.has(k)){const small=Math.min(w,h,d)<0.07;geoCache.set(k,small?new THREE.BoxGeometry(w,h,d):new RoundedBoxGeometry(w,h,d,r>0.08?2:seg,r))}return geoCache.get(k)};
const dummy=new THREE.MeshBasicMaterial();
const part=(w,h,d,color,x=0,y=0,z=0,r=0.03)=>{const m=new THREE.Mesh(box(w,h,d,r),dummy);m.position.set(x,y,z);m.userData.c=color;return m};
const vmat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.78,metalness:0.0});
// cartoon outline: back-faced hull pushed out along smoothed normals (1 extra draw call per joint; optional)
export const outlineMat=new THREE.MeshBasicMaterial({color:0x1b1a20,side:THREE.BackSide});
outlineMat.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position+normal*0.011;')};

// merge every joint's parts into ONE mesh with vertex colours (+ soft bottom-darkening "AO"), optional outline mesh
function mergeJoints(root,outline){const joints=[];root.traverse(o=>{if(o.isGroup)joints.push(o)});
 for(const g of joints){const meshes=g.children.filter(c=>c.isMesh&&c.userData.c!==undefined);if(!meshes.length)continue;
  const geos=meshes.map(m=>{m.updateMatrix();let ge=m.geometry.clone();if(ge.index)ge=ge.toNonIndexed();ge.applyMatrix4(m.matrix);ge.deleteAttribute('uv');
   const p=ge.attributes.position,n=p.count;let y0=1e9,y1=-1e9;for(let i=0;i<n;i++){const y=p.getY(i);if(y<y0)y0=y;if(y>y1)y1=y}
   const col=new THREE.Color(m.userData.c);const a=new Float32Array(n*3);
   for(let i=0;i<n;i++){const t=y1>y0?(p.getY(i)-y0)/(y1-y0):1;const k=0.82+0.18*Math.min(1,t*1.6);a[i*3]=col.r*k;a[i*3+1]=col.g*k;a[i*3+2]=col.b*k}
   ge.setAttribute('color',new THREE.BufferAttribute(a,3));return ge});
  meshes.forEach(m=>g.remove(m));
  const mg=mergeGeometries(geos);const merged=new THREE.Mesh(mg,vmat);merged.name='merged';g.add(merged);
  if(outline){let og=mg.clone();og.deleteAttribute('color');og.deleteAttribute('normal');og=mergeVertices(og,1e-4);og.computeVertexNormals();const om=new THREE.Mesh(og,outlineMat);om.name='outline';g.add(om)}}}

export const SKINS=[0xffdbb4,0xf1c27d,0xe0ac69,0xc68642,0x8d5524,0x5c3a21];
export const HAIR_STYLES=['none','short','spiky','long','buns','mohawk','afro','ponytail'];
export const FACES=['dots','tall','happy','wink','wide','cool','sleepy','lashes','sparkle','angry','heart','calm'];
export const TOPS=['tee','tank','crop','polo','jersey','longsleeve','hoodie','zip'];
export const TOP_DESIGNS=['none','stripes','block','racing','logo','star','heart','pocket','sleeves'];
export const BOTTOMS=['shorts','bike','capri','pants','joggers','tights','skirt'];
export const BOTTOM_DESIGNS=['none','stripe','cuff','pocket','twotone','knee'];
export const DRESSES=['none','aline','sporty','overalls','jumpsuit'];
export const SHOES=['sneaker','hightop','boots','sandals','slides','barefoot'];
export const ACCESSORIES=['headband','glasses','sunglasses','chain','cap','beanie','headphones','bandana','earrings','towel','belt','sweatband','gloves','watch','backpack'];

const darker=(c,f=0.78)=>new THREE.Color(c).multiplyScalar(f).getHex();
const SLEEVE={tee:0.16,crop:0.16,polo:0.15,jersey:0.12,longsleeve:0.34,hoodie:0.34,zip:0.34,tank:0};

export function buildCharacter(o={},{merge=true,outline=true}={}){
 const O={skin:SKINS[1],build:'regular',hair:'short',hairColor:0x3b2a20,face:'dots',top:'tee',topColor:0x3f8cff,topDesign:'none',designColor:0xffffff,bottom:'shorts',bottomColor:0x2b2f3a,bottomDesign:'none',bottomDesignColor:0xffffff,dress:'none',shoes:'sneaker',shoeColor:0xf5f5f5,soleColor:0xffffff,accessories:[],accColor:0xff5a5f,staff:false,height:1,width:1,...o};
 if(O.accessory&&O.accessory!=='none')O.accessories=[...O.accessories,O.accessory];
 const AC=new Set(O.accessories);
 const B={slim:{w:0.9,a:0.85},regular:{w:1,a:1},broad:{w:1.12,a:1.2}}[O.build]||{w:1,a:1};
 // dresses override top/bottom
 let topKind=O.top,botKind=O.bottom,topColor=O.topColor,botColor=O.bottomColor,skirtColor=O.bottomColor;
 if(O.dress==='aline'){topKind='tee';botKind='skirt';skirtColor=O.topColor}
 if(O.dress==='sporty'){topKind='tank';botKind='skirt';skirtColor=O.bottomColor}
 if(O.dress==='overalls'){topKind='tee';botKind='pants'}
 if(O.dress==='jumpsuit'){topKind='tee';botKind='pants';botColor=O.topColor}
 const root=new THREE.Group();root.name='char';
 const J={};
 const legH=0.36, torsoH=0.42, headS=0.74;
 const hips=new THREE.Group();hips.position.y=legH+0.02;J.hips=hips;root.add(hips);
 const tw=0.42*B.w, td=0.25;
 const lw=0.17*B.w;
 // ---------- legs, bottoms, shoes ----------
 const longLeg=['pants','joggers','tights'].includes(botKind);
 const cover={shorts:0.175,bike:0.22,capri:0.25}[botKind]||0; // covered length for short bottoms
 for(const s of [-1,1]){
  const leg=new THREE.Group();leg.position.set(s*0.12*B.w,0,0);hips.add(leg);J[s<0?'legL':'legR']=leg;
  const slim=botKind==='tights'||botKind==='bike'?0.012:0.026;
  leg.add(part(lw,legH-0.06,0.19,longLeg?botColor:O.skin,0,-(legH-0.06)/2,0,0.07));
  let reg=0; // length of region covered by bottoms, for designs
  if(cover){leg.add(part(lw+slim,cover,0.19+slim,botColor,0,-cover/2-0.004,0,0.05));reg=cover}
  if(longLeg)reg=legH-0.06;
  if(botKind==='joggers')leg.add(part(lw+0.03,0.06,0.215,darker(botColor,0.7),0,-0.27,0,0.03));
  if(reg){const sl=cover?slim:0,bd=O.bottomDesign,dc=O.bottomDesignColor,w2=lw+sl+0.004,d2=0.19+sl+0.004;
   if(bd==='stripe')leg.add(part(0.034,reg,d2-0.004,dc,s*(w2/2+0.002),-reg/2,0,0.01));
   if(bd==='cuff')leg.add(part(w2+0.016,0.055,d2+0.016,dc,0,-reg+0.03,0,0.02));
   if(bd==='pocket')leg.add(part(lw*0.6,0.08,0.02,dc,0,-0.08,d2/2+0.002,0.01));
   if(bd==='twotone')leg.add(part(w2+0.006,reg*0.5,d2+0.006,dc,0,-reg*0.75,0,0.03));
   if(bd==='knee')leg.add(part(w2+0.006,0.07,d2+0.006,dc,0,-Math.min(reg-0.04,0.16),0,0.02));}
  // shoes
  const sc=O.shoeColor, so=O.soleColor;
  switch(O.shoes){
   case 'barefoot':leg.add(part(lw+0.005,0.065,0.25,O.skin,0,-0.33,0.03,0.03));break;
   case 'sandals':leg.add(part(lw+0.005,0.065,0.25,O.skin,0,-0.33,0.03,0.03));leg.add(part(lw+0.02,0.028,0.27,sc,0,-0.362,0.03,0.01));leg.add(part(lw+0.014,0.025,0.09,sc,0,-0.322,0.06,0.01));leg.add(part(lw+0.014,0.025,0.05,sc,0,-0.322,-0.02,0.01));break;
   case 'slides':leg.add(part(lw+0.005,0.065,0.25,O.skin,0,-0.33,0.03,0.03));leg.add(part(lw+0.025,0.035,0.28,sc,0,-0.36,0.03,0.015));leg.add(part(lw+0.025,0.05,0.12,sc,0,-0.325,0.07,0.02));break;
   case 'boots':leg.add(part(lw+0.035,0.16,0.215,sc,0,-0.25,0,0.05));leg.add(part(lw+0.02,0.085,0.285,sc,0,-0.32,0.035,0.04));leg.add(part(lw+0.035,0.04,0.295,0x2a2a30,0,-0.352,0.035,0.015));leg.add(part(lw+0.037,0.03,0.22,darker(sc,0.6),0,-0.2,0,0.01));break;
   case 'hightop':leg.add(part(lw+0.025,0.11,0.21,sc,0,-0.265,0,0.04));leg.add(part(lw+0.012,0.075,0.265,sc,0,-0.315,0.03,0.04));leg.add(part(lw+0.022,0.032,0.275,so,0,-0.352,0.032,0.012));leg.add(part(lw+0.014,0.05,0.07,so,0,-0.31,0.14,0.02));leg.add(part(lw+0.028,0.03,0.215,so,0,-0.215,0,0.01));break;
   default:leg.add(part(lw+0.012,0.075,0.265,sc,0,-0.315,0.03,0.04));leg.add(part(lw+0.022,0.032,0.275,so,0,-0.352,0.032,0.012));leg.add(part(lw+0.014,0.05,0.07,so,0,-0.31,0.14,0.02));
  }
 }
 // ---------- torso ----------
 const torso=new THREE.Group();torso.position.y=0.0;hips.add(torso);J.torso=torso;
 const bare=topKind==='tank'||topKind==='crop';
 torso.add(part(tw,torsoH,td,bare?O.skin:topColor,0,torsoH/2+0.02,0,0.09));
 if(topKind==='tank')torso.add(part(tw+0.012,torsoH-0.04,td+0.012,topColor,0,torsoH/2,0,0.08));
 if(topKind==='crop')torso.add(part(tw+0.012,0.25,td+0.012,topColor,0,torsoH-0.105,0,0.08));
 if(topKind==='hoodie'){torso.add(part(tw*0.75,0.16,0.1,darker(topColor),0,torsoH-0.0,-td/2-0.005,0.05));torso.add(part(tw*0.6,0.1,0.02,darker(topColor,0.88),0,0.14,td/2+0.002,0.02));torso.add(part(0.02,0.1,0.02,0xffffff,-0.05,torsoH-0.06,td/2+0.003,0.005));torso.add(part(0.02,0.1,0.02,0xffffff,0.05,torsoH-0.06,td/2+0.003,0.005))}
 if(topKind==='zip'){torso.add(part(0.025,torsoH,td+0.012,0xd9dde3,0,torsoH/2+0.02,0,0.005));torso.add(part(tw*0.5,0.06,td+0.016,darker(topColor,0.85),0,torsoH-0.01,0,0.03))}
 if(topKind==='polo'){torso.add(part(tw*0.5,0.055,td+0.016,0xffffff,0,torsoH-0.01,0,0.025));torso.add(part(0.035,0.14,0.02,0xffffff,0,torsoH-0.08,td/2+0.002,0.008))}
 if(topKind==='jersey'){torso.add(part(tw+0.012,0.06,td+0.012,0xffffff,0,torsoH-0.02,0,0.03))}
 // dress parts
 if(O.dress==='aline'){torso.add(part(tw+0.08,0.13,td+0.08,skirtColor,0,0.0,0,0.07));torso.add(part(tw+0.22,0.15,td+0.22,skirtColor,0,-0.1,0,0.09));torso.add(part(tw+0.225,0.03,td+0.225,darker(skirtColor,0.8),0,-0.165,0,0.015))}
 if(O.dress==='sporty'){torso.add(part(tw+0.1,0.14,td+0.1,skirtColor,0,-0.04,0,0.07));torso.add(part(tw+0.104,0.03,td+0.104,0xffffff,0,-0.098,0,0.015));torso.add(part(tw+0.008,0.05,td+0.008,0xffffff,0,0.06,0,0.03))}
 if(O.dress==='overalls'){torso.add(part(tw*0.7,0.24,0.02,botColor,0,0.2,td/2+0.003,0.03));
   torso.add(part(0.05,0.2,0.02,botColor,-tw*0.28,torsoH-0.04,td/2+0.003,0.01));torso.add(part(0.05,0.2,0.02,botColor,tw*0.28,torsoH-0.04,td/2+0.003,0.01));
   torso.add(part(0.05,0.05,0.02,0xf5c542,-tw*0.28,0.25,td/2+0.012,0.005));torso.add(part(0.05,0.05,0.02,0xf5c542,tw*0.28,0.25,td/2+0.012,0.005));
   torso.add(part(tw+0.012,0.07,td+0.012,botColor,0,0.05,0,0.03))}
 if(botKind==='skirt'&&!O.dress!=='none'&&O.dress==='none'){torso.add(part(tw+0.1,0.14,td+0.1,botColor,0,-0.04,0,0.07));torso.add(part(tw+0.104,0.025,td+0.104,darker(botColor,0.8),0,-0.098,0,0.012))}
 // waistband for non-dress
 if(O.dress==='none'||O.dress==='overalls'||O.dress==='jumpsuit')torso.add(part(tw+0.012,0.07,td+0.012,botColor,0,0.03,0,0.025));
 // top designs
 const ds=O.designColor,zf=td/2+0.004,cy=torsoH*0.64+0.02;
 switch(topKind==='hoodie'||topKind==='zip'||O.dress!=='none'&&O.dress!=='aline'&&O.dress!=='sporty'?'none':O.topDesign){
  case 'stripes':for(const y of [0.14,0.235,0.33])torso.add(part(tw+0.012,0.045,td+0.012,ds,0,y,0,0.02));break;
  case 'block':torso.add(part(tw+0.012,0.19,td+0.012,ds,0,0.12,0,0.05));break;
  case 'racing':torso.add(part(0.07,torsoH-0.04,td+0.012,ds,0,torsoH/2+0.02,0,0.02));break;
  case 'logo':torso.add(part(0.13,0.03,0.02,ds,0,cy,zf,0.005));torso.add(part(0.03,0.1,0.02,ds,-0.065,cy,zf,0.008));torso.add(part(0.03,0.1,0.02,ds,0.065,cy,zf,0.008));torso.add(part(0.026,0.065,0.02,ds,-0.094,cy,zf,0.006));torso.add(part(0.026,0.065,0.02,ds,0.094,cy,zf,0.006));break;
  case 'star':torso.add(part(0.034,0.11,0.02,ds,0,cy,zf,0.006));torso.add(part(0.11,0.034,0.02,ds,0,cy,zf,0.006));torso.add(part(0.04,0.04,0.02,ds,-0.035,cy+0.035,zf,0.006));torso.add(part(0.04,0.04,0.02,ds,0.035,cy+0.035,zf,0.006));torso.add(part(0.04,0.04,0.02,ds,-0.035,cy-0.035,zf,0.006));torso.add(part(0.04,0.04,0.02,ds,0.035,cy-0.035,zf,0.006));break;
  case 'heart':torso.add(part(0.04,0.036,0.02,ds,-0.032,cy+0.045,zf,0.008));torso.add(part(0.04,0.036,0.02,ds,0.032,cy+0.045,zf,0.008));torso.add(part(0.11,0.036,0.02,ds,0,cy+0.012,zf,0.008));torso.add(part(0.075,0.034,0.02,ds,0,cy-0.02,zf,0.008));torso.add(part(0.04,0.034,0.02,ds,0,cy-0.052,zf,0.008));break;
  case 'pocket':torso.add(part(0.1,0.1,0.02,ds,0.09*B.w,cy,zf,0.01));torso.add(part(0.1,0.025,0.022,darker(ds,0.8),0.09*B.w,cy+0.045,zf+0.001,0.005));break;
 }
 // ---------- arms ----------
 const sleeve=SLEEVE[topKind]??0.16;
 for(const s of [-1,1]){
  const arm=new THREE.Group();arm.position.set(s*(tw/2+0.07*B.a),torsoH,0);torso.add(arm);J[s<0?'armL':'armR']=arm;
  const aw=0.13*B.a;
  arm.add(part(aw,0.34,0.15*B.a,O.skin,0,-0.17,0,0.065));
  if(sleeve){const sc2=(O.dress==='jumpsuit')?topColor:topColor;arm.add(part(aw+0.02,sleeve,0.17*B.a,sc2,0,-sleeve/2,0,0.065));
   if(O.topDesign==='sleeves')arm.add(part(aw+0.03,0.04,0.18*B.a,ds,0,-sleeve+0.025,0,0.02));
   if(topKind==='jersey')arm.add(part(aw+0.025,0.03,0.175*B.a,0xffffff,0,-sleeve+0.02,0,0.015));
   if(sleeve>0.3)arm.add(part(aw+0.026,0.05,0.176*B.a,darker(topColor,0.8),0,-sleeve+0.03,0,0.02));}
  arm.add(part(aw+0.012,0.1,0.15*B.a+0.012,AC.has('gloves')?O.accColor:O.skin,0,-0.33,0,0.05)); // hand
 }
 // ---------- head ----------
 const head=new THREE.Group();head.position.y=torsoH-0.05;torso.add(head);J.head=head;
 head.add(part(headS,headS*0.92,headS*0.9,O.skin,0,headS*0.46+0.02,0,0.21));
 const fz=headS*0.45+0.005, fy=headS*0.46;
 const dark=0x1a1a22, hlt=0xffffff, E=0.105;
 const F=1.18; // face features are scaled up a bit so they read at small size
 const P=(w,h,x,y,c,dz=0)=>head.add(part(w*F,h*F,0.02,c,x*F,fy+(y-fy)*F,fz+dz,0.004));
 const PB=(w,h,x,y,c)=>head.add(part(w*F,h*F,0.07,c,x*F,fy+(y-fy)*F,fz-0.005,0.006)); // brows poke through the fringe
 const ey=fy+0.02;
 const eye=(x,w,h,y=0)=>{P(w,h,x,ey+y,hlt);P(w*0.62,h*0.78,x,ey+y-h*0.04,dark,0.004);P(w*0.2,w*0.2,x+w*0.12,ey+y+h*0.16,hlt,0.008)};
 const dot=(x,w,h,y=0)=>{P(w,h,x,ey+y,dark);P(w*0.3,w*0.3,x+w*0.15,ey+y+h*0.2,hlt,0.004)};
 const arch=(x)=>{P(0.04,0.03,x-0.035,ey-0.005,dark);P(0.04,0.03,x+0.035,ey-0.005,dark);P(0.045,0.03,x,ey+0.02,dark)};
 const calm=(x)=>{P(0.04,0.026,x-0.035,ey+0.012,dark);P(0.04,0.026,x+0.035,ey+0.012,dark);P(0.05,0.026,x,ey-0.01,dark)};
 const heartE=(x)=>{const c=0xff4d6d;P(0.03,0.03,x-0.024,ey+0.03,c);P(0.03,0.03,x+0.024,ey+0.03,c);P(0.08,0.032,x,ey+0.005,c);P(0.045,0.03,x,ey-0.025,c);P(0.02,0.02,x,ey-0.048,c)};
 switch(O.face){
  case 'dots':dot(-E,0.075,0.09);dot(E,0.075,0.09);break;
  case 'tall':dot(-E,0.065,0.15);dot(E,0.065,0.15);break;
  case 'happy':arch(-E);arch(E);break;
  case 'wink':dot(-E,0.075,0.09);P(0.08,0.026,E,ey,dark);break;
  case 'wide':eye(-E,0.1,0.12);eye(E,0.1,0.12);break;
  case 'sleepy':eye(-E,0.1,0.12);eye(E,0.1,0.12);P(0.11,0.055,-E,ey+0.04,O.skin,0.006);P(0.11,0.055,E,ey+0.04,O.skin,0.006);P(0.1,0.02,-E,ey+0.012,dark,0.01);P(0.1,0.02,E,ey+0.012,dark,0.01);break;
  case 'cool':dot(-E,0.09,0.06);dot(E,0.09,0.06);PB(0.09,0.024,-E,ey+0.06,O.hairColor);PB(0.09,0.024,E,ey+0.06,O.hairColor);break;
  case 'lashes':eye(-E,0.1,0.12);eye(E,0.1,0.12);P(0.026,0.02,-E-0.055,ey+0.07,dark,0.006);P(0.026,0.02,E+0.055,ey+0.07,dark,0.006);P(0.026,0.02,-E-0.062,ey+0.045,dark,0.006);P(0.026,0.02,E+0.062,ey+0.045,dark,0.006);P(0.1,0.02,-E,ey+0.066,dark,0.006);P(0.1,0.02,E,ey+0.066,dark,0.006);break;
  case 'sparkle':dot(-E,0.11,0.14);dot(E,0.11,0.14);P(0.032,0.032,-E-0.02,ey+0.03,hlt,0.01);P(0.032,0.032,E-0.02,ey+0.03,hlt,0.01);P(0.02,0.02,-E+0.025,ey-0.03,hlt,0.01);P(0.02,0.02,E+0.025,ey-0.03,hlt,0.01);break;
  case 'angry':dot(-E,0.075,0.08,-0.01);dot(E,0.075,0.08,-0.01);PB(0.05,0.026,-E-0.03,ey+0.075,O.hairColor);PB(0.05,0.026,-E+0.025,ey+0.055,O.hairColor);PB(0.05,0.026,E+0.03,ey+0.075,O.hairColor);PB(0.05,0.026,E-0.025,ey+0.055,O.hairColor);break;
  case 'heart':heartE(-E);heartE(E);break;
  case 'calm':calm(-E);calm(E);break;
 }
 // mouth
 const my=fy-0.14, mc=0x8a3a3f;
 const smile=(w=0.1,c=mc)=>{P(w,0.022,0,my,c);P(0.026,0.022,-w/2-0.005,my+0.02,c);P(0.026,0.022,w/2+0.005,my+0.02,c)};
 switch(O.face){
  case 'tall':case 'wide':case 'sparkle':P(0.075,0.07,0,my,0x5a2328);P(0.045,0.025,0,my-0.02,0xe8707a,0.004);break;
  case 'happy':case 'heart':P(0.13,0.06,0,my+0.01,0x5a2328);P(0.13,0.026,0,my+0.03,0xffffff,0.004);break;
  case 'sleepy':P(0.07,0.02,0,my,mc);break;
  case 'cool':P(0.09,0.022,-0.005,my,mc);P(0.026,0.022,0.055,my+0.02,mc);break;
  case 'angry':P(0.09,0.022,0,my,mc);P(0.026,0.022,-0.056,my-0.02,mc);P(0.026,0.022,0.056,my-0.02,mc);break;
  case 'lashes':smile(0.09,0xd6405a);break;
  case 'calm':smile(0.07);break;
  default:smile();
 }
 for(const s of [-1,1])head.add(part(0.05,0.12,0.1,O.skin,s*(headS/2+0.01),fy-0.02,0,0.02));
 // ---------- hair (shell wraps whole head) ----------
 const hc=O.hairColor, hh=headS*0.92, top=hh+0.02, W=headS+0.06, D=headS*0.9+0.06;
 const H=(w,h,d,x,y,z,r=0.1)=>head.add(part(w,h,d,hc,x,y,z,r));
 const shell=(sideDrop,backDrop,fringe)=>{
   H(W,0.3,D,0,top-0.13,0,0.15);
   H(W,backDrop,0.12,0,top-backDrop/2-0.02,-D/2+0.04,0.07);
   H(0.1,sideDrop,D-0.1,-W/2+0.03,top-sideDrop/2-0.06,-0.03,0.05);
   H(0.1,sideDrop,D-0.1,W/2-0.03,top-sideDrop/2-0.06,-0.03,0.05);
   if(fringe)H(W-0.04,fringe,0.1,0,top-fringe/2-0.1,D/2-0.03,0.05);};
 switch(O.hair){
  case 'short':shell(0.3,0.5,0.1);break;
  case 'spiky':shell(0.3,0.5,0.12);for(const [x,z] of [[-0.2,0.1],[0,0.16],[0.2,0.1],[-0.12,-0.12],[0.12,-0.12],[0,0]])head.add(part(0.14,0.2,0.14,hc,x,top+0.08,z,0.02));break;
  case 'long':shell(0.5,0.8,0.1);H(0.12,0.62,D-0.1,-W/2+0.03,top-0.4,-0.03,0.05);H(0.12,0.62,D-0.1,W/2-0.03,top-0.4,-0.03,0.05);break;
  case 'buns':shell(0.3,0.5,0.1);head.add(part(0.22,0.22,0.22,hc,-0.22,top+0.08,0,0.1));head.add(part(0.22,0.22,0.22,hc,0.22,top+0.08,0,0.1));break;
  case 'mohawk':shell(0.12,0.3,0);head.add(part(0.12,0.22,D,hc,0,top+0.07,0,0.05));break;
  case 'afro':head.add(part(headS+0.22,0.5,D+0.18,hc,0,top+0.0,-0.04,0.2));break;
  case 'ponytail':shell(0.3,0.5,0.1);head.add(part(0.14,0.44,0.14,hc,0,top-0.28,-D/2-0.08,0.06));break;
 }
 // ---------- accessories (stackable add-ons) ----------
 const gold=0xf5c542, ac=O.accColor;
 if(AC.has('headband'))head.add(part(W+0.02,0.08,D+0.02,ac,0,top-0.2,0,0.02));
 if(AC.has('bandana')){head.add(part(W+0.03,0.1,D+0.03,ac,0,top-0.17,0,0.03));head.add(part(0.12,0.12,0.06,ac,0,top-0.22,-D/2-0.04,0.02));head.add(part(0.06,0.2,0.04,ac,-0.04,top-0.34,-D/2-0.05,0.01));head.add(part(0.06,0.2,0.04,ac,0.05,top-0.32,-D/2-0.05,0.01))}
 if(AC.has('cap')){head.add(part(W+0.04,0.2,D+0.04,ac,0,top-0.06,0,0.1));head.add(part(headS*0.8,0.04,0.3,ac,0,top-0.14,D/2+0.1,0.015));head.add(part(0.06,0.06,0.04,darker(ac,0.7),0,top+0.05,0,0.02))}
 if(AC.has('beanie')){head.add(part(W+0.06,0.3,D+0.06,ac,0,top-0.1,0,0.13));head.add(part(W+0.08,0.09,D+0.08,darker(ac,0.75),0,top-0.2,0,0.04));head.add(part(0.14,0.14,0.14,0xffffff,0,top+0.09,0,0.06))}
 if(AC.has('headphones')){const hp=0x2b2f3a;for(const s of [-1,1]){head.add(part(0.1,0.26,0.24,hp,s*(headS/2+0.06),fy,0,0.05));head.add(part(0.07,0.17,0.17,ac,s*(headS/2+0.115),fy,0,0.04));head.add(part(0.05,top-fy+0.02,0.05,hp,s*(headS/2+0.07),(top+fy)/2+0.01,0,0.015))}
   head.add(part(headS+0.2,0.06,0.07,hp,0,top+0.0,0,0.02))}
 if(AC.has('glasses')){const g=0x222222;P(0.15,0.12,-E,ey,g,0.012);P(0.15,0.12,E,ey,g,0.012);P(0.09,0.09,-E,ey,0xdff3ff,0.02);P(0.09,0.09,E,ey,0xdff3ff,0.02);P(0.06,0.025,0,ey+0.025,g,0.012)}
 if(AC.has('sunglasses')){const g=0x15151c;P(0.16,0.11,-E,ey,g,0.014);P(0.16,0.11,E,ey,g,0.014);P(0.06,0.03,0,ey+0.025,g,0.014);P(0.04,0.02,-E-0.03,ey+0.035,0x5b6b86,0.026);P(0.04,0.02,E-0.03,ey+0.035,0x5b6b86,0.026)}
 if(AC.has('earrings'))for(const s of [-1,1]){head.add(part(0.04,0.04,0.04,gold,s*(headS/2+0.025),fy-0.09,0,0.01));head.add(part(0.03,0.05,0.03,gold,s*(headS/2+0.025),fy-0.13,0,0.008))}
 if(AC.has('chain')){const zc=td/2+0.004,t0=torsoH-0.03;
   for(let i=0;i<5;i++){const x=0.1-i*0.024,y=t0-i*0.03;torso.add(part(0.034,0.034,0.02,gold,-x,y,zc,0.004));torso.add(part(0.034,0.034,0.02,gold,x,y,zc,0.004))}
   torso.add(part(0.05,0.034,0.02,gold,0,t0-0.15,zc,0.004));torso.add(part(0.075,0.075,0.026,gold,0,t0-0.2,zc+0.002,0.012));torso.add(part(0.03,0.03,0.03,0xfff1b0,0,t0-0.2,zc+0.004,0.004))}
 if(AC.has('towel')){torso.add(part(tw+0.05,0.09,td+0.07,0xffffff,0,torsoH-0.02,0,0.04));torso.add(part(0.1,0.3,0.03,0xffffff,-0.07,torsoH-0.16,td/2+0.04,0.015));torso.add(part(0.1,0.26,0.03,0xe9eef5,0.07,torsoH-0.14,td/2+0.04,0.015));torso.add(part(0.1,0.03,0.032,ac,-0.07,torsoH-0.27,td/2+0.04,0.01))}
 if(AC.has('belt')){torso.add(part(tw+0.02,0.07,td+0.02,0x2b2b2b,0,0.075,0,0.025));torso.add(part(0.09,0.075,0.03,gold,0,0.075,td/2+0.012,0.01))}
 if(AC.has('watch')){const a=J.armL;a.add(part(0.13*B.a+0.035,0.055,0.17*B.a,0x222222,0,-0.26,0,0.02));a.add(part(0.06,0.045,0.19*B.a,0x6ee7ff,0,-0.26,0,0.01))}
 if(AC.has('sweatband'))for(const k of ['armL','armR'])J[k].add(part(0.13*B.a+0.035,0.05,0.18*B.a,ac,0,-0.27,0,0.02));
 if(AC.has('backpack')){torso.add(part(0.3*B.w,0.3,0.14,ac,0,torsoH*0.55,-td/2-0.06,0.05));torso.add(part(0.04,0.3,0.03,darker(ac,0.7),-0.11,torsoH*0.6,td/2+0.004,0.01));torso.add(part(0.04,0.3,0.03,darker(ac,0.7),0.11,torsoH*0.6,td/2+0.004,0.01))}
 // staff: chest badge (the display can add a name/role label as UI)
 if(O.staff){torso.add(part(0.12,0.075,0.02,0xffffff,0.1*B.w,torsoH*0.72,td/2+0.012,0.01));torso.add(part(0.12,0.025,0.022,0xffd23f,0.1*B.w,torsoH*0.72+0.025,td/2+0.013,0.004))}
 if(merge)mergeJoints(root,outline);
 root.scale.set(O.width,O.height,O.width);
 root.userData.J=J;root.userData.baseY=hips.position.y;
 return root;
}

export * from './anims.js';

export function randomOptions(rnd=Math.random,{premium=false}={}){
 const pick=a=>a[Math.floor(rnd()*a.length)];
 const pal=premium?[0x1b1c1f,0x2f3237,0xe9dfcb,0x6b7a5a,0x23324a,0x7a2e35,0xd2bf9c,0x4d5b66,0xc9a24b,0xb8694a]:[0x3f8cff,0xff5a5f,0x2ecc71,0xf5b700,0xab47bc,0x26c6da,0xff7043,0x8d6e63,0x111827,0xffffff,0xf472b6];
 const dress=rnd()<0.2?pick(DRESSES.slice(1)):'none';
 return {skin:pick(SKINS),build:pick(['slim','regular','broad']),hair:pick(HAIR_STYLES),hairColor:pick([0x1b1b1b,0x3b2a20,0x7a4a21,0xd9a441,0xe74c3c,0x8e44ad,0x2980b9,0xdddddd]),face:pick(FACES),
  top:pick(TOPS),topColor:pick(pal),topDesign:rnd()<0.5?pick(TOP_DESIGNS):'none',designColor:pick(pal),
  bottom:pick(BOTTOMS),bottomColor:pick([0x2b2f3a,0x1f3a5f,0x7f1d1d,0x374151,0x0f766e]),bottomDesign:rnd()<0.4?pick(BOTTOM_DESIGNS):'none',bottomDesignColor:pick(pal),dress,
  shoes:pick(SHOES),shoeColor:pick([0xf5f5f5,0xff5a5f,0x1f2937,0x3f8cff,0x8d6e63]),
  accessories:ACCESSORIES.filter(()=>rnd()<0.14),accColor:pick(pal),height:0.85+rnd()*0.4,width:0.85+rnd()*0.4};
}
