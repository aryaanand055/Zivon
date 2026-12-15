// Demo viewer for the virtual gym (dev-only). Run: pnpm --filter @zivon/display dev, then open /gym.html?pre=40

import * as THREE from 'three';
import * as Z from './blocky.js';
import {Gym} from './gym.js';
const q=new URLSearchParams(location.search);
const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(innerWidth,innerHeight);r.setPixelRatio(+q.get('dpr')||1);document.body.appendChild(r.domElement);
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.05;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x15171a);
const pm=new THREE.PMREMGenerator(r);scene.environment=pm.fromScene(new RoomEnvironment(),0.04).texture;scene.environmentIntensity=0.32;
scene.add(new THREE.HemisphereLight(0xfff0dc,0x2a2118,0.55));
const dl=new THREE.DirectionalLight(0xffe4bd,2.6);dl.castShadow=true;dl.shadow.mapSize.set(3072,3072);const sc=dl.shadow.camera;sc.left=-34;sc.right=34;sc.top=28;sc.bottom=-28;sc.near=1;sc.far=90;dl.shadow.bias=-0.0004;dl.shadow.normalBias=0.03;scene.add(dl,dl.target);
for(const [fx,fz] of [[-9,-6],[9,-6],[-9,4],[9,4],[50,0],[78,0]]){const pl=new THREE.PointLight(0xffd9a0,48,26,1.5);pl.position.set(fx,3.2,fz);scene.add(pl)}
const asp=innerWidth/innerHeight,hh=+q.get('zoom')||17.6;
const cam=new THREE.OrthographicCamera(-hh*asp/2,hh*asp/2,hh/2,-hh/2,0.1,200);
const gym=new Gym(scene,{seed:+q.get('seed')||3,outline:q.get('outline')!=='0'});
if(q.get('focus'))gym.setFocus(q.get('focus')==='auto'?'auto':+q.get('focus')-1);
// ---- demo scenario ----
const names=['Ava','Ben','Cy','Dee','Eli','Fay','Gus','Hal','Ivy','Jo','Kai','Lu','Mo','Ned','Oz','Pia','Quin','Rae','Sol','Tia','Uma','Vic','Wes','Xia','Yan','Zed','Amy','Bo','Cal','Dan','Eve','Flo','Gil','Hue'];
const pre=+(q.get("pre")??20);
const staffTag=['FRONT DESK','TRAINER'];
const s1=gym.addInside({id:'staff1',role:'staff',floor:0});s1.deskStaff=true;s1.tag='FRONT DESK';gym.think(s1);
const s2=gym.addInside({id:'staff2',role:'staff',floor:0});if(s2){s2.tag='TRAINER';gym.think(s2)}
for(let i=0;i<pre;i++)gym.addInside({id:'m'+i,floor:0});
let k=0;const arrive=(t,kind,notice)=>gym.events.push({t,fn:g=>g.checkIn({id:'n'+(k++),entrance:kind,notice})});
['walk','run','jump','dance','slide','pop','walk','run','dance','jump','slide','walk'].forEach((kind,i)=>arrive(1+i*1.6,kind,i===3?'Please see the front desk':null));
['walk','run','jump','dance','moonwalk','pop'].forEach((kind,i)=>gym.events.push({t:6+i*3.3,fn:g=>{const ids=[...g.people.values()].filter(p=>p.role!=='staff'&&p.state==='do'&&p.floor===0).map(p=>p.id);if(ids.length)g.checkOut(ids[Math.floor(g.rnd()*ids.length)],{exit:kind})}}));
const hud=document.getElementById('hud');const labEls=[];
function frameUI(){const c=gym.counts();hud.innerHTML=`<div class=z>ZIVON FITNESS</div><b>${c.members} inside now</b> &nbsp;·&nbsp; ${c.staff} staff<br><span style="color:#a9a08f">Floor 1: ${c.floor1} &nbsp; Floor 2: ${c.floor2} &nbsp; · viewing floor ${gym.camFloor+1}</span>`;
 const L=gym.labels();while(labEls.length<L.length){const e=document.createElement('div');document.body.appendChild(e);labEls.push(e)}
 labEls.forEach((e,i)=>{if(i>=L.length){e.style.display='none';return}const l=L[i];const v=new THREE.Vector3(l.x,l.y,l.z).project(cam);e.className='l '+l.cls;e.textContent=l.text;e.style.display='block';e.style.left=((v.x+1)/2*innerWidth)+'px';e.style.top=((1-v.y)/2*innerHeight)+'px'})}
function render(){const hz=gym.camZoom??27;cam.left=-hz*asp/2;cam.right=hz*asp/2;cam.top=hz/2;cam.bottom=-hz/2;cam.updateProjectionMatrix();cam.position.set(gym.camX+13,12.5,13+0.5);cam.lookAt(gym.camX+0.0,0.6,0.0);dl.position.set(gym.camX+9,22,12);dl.target.position.set(gym.camX,0,0);dl.target.updateMatrixWorld();r.render(scene,cam);frameUI();window.__ready=true}
window.advance=(dt)=>{const n=Math.max(1,Math.round(dt*30));for(let i=0;i<n;i++)gym.update(dt/n);render()};
window.gym=gym;window.__r=r;
if(q.get('frozen')){for(let i=0;i<(+q.get('warm')||0)*30;i++)gym.update(1/30);render()}else{const clk=new THREE.Clock();(function loop(){gym.update(Math.min(0.05,clk.getDelta()));render();requestAnimationFrame(loop)})()}
