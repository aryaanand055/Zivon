// Renderer, lights, camera and on-screen labels for the entrance screen.
// The scene setup matches the dev viewer (gym.html); the viewer itself stays untouched.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {Gym} from './gym/gym.js';
import {createGymCamera,updateGymCamera} from './gym/camera.js';

export function createStage({outline=true,dpr=1,seed=3}={}){
 const r=new THREE.WebGLRenderer({antialias:true});r.setSize(innerWidth,innerHeight);r.setPixelRatio(dpr);document.body.appendChild(r.domElement);
 r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.05;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x15171a);
 const pm=new THREE.PMREMGenerator(r);scene.environment=pm.fromScene(new RoomEnvironment(),0.04).texture;scene.environmentIntensity=0.32;
 scene.add(new THREE.HemisphereLight(0xfff0dc,0x2a2118,0.55));
 const dl=new THREE.DirectionalLight(0xffe4bd,2.6);dl.castShadow=true;dl.shadow.mapSize.set(3072,3072);const sc=dl.shadow.camera;sc.left=-34;sc.right=34;sc.top=28;sc.bottom=-28;sc.near=1;sc.far=90;dl.shadow.bias=-0.0004;dl.shadow.normalBias=0.03;scene.add(dl,dl.target);
 for(const [fx,fz] of [[-9,-6],[9,-6],[-9,4],[9,4],[50,0],[78,0]]){const pl=new THREE.PointLight(0xffd9a0,48,26,1.5);pl.position.set(fx,3.2,fz);scene.add(pl)}
 // Arrival spotlight: a warm light and a gold ring that follow the person being welcomed.
 const hlLight=new THREE.SpotLight(0xffe2a8,0,30,0.5,0.55,1.2);hlLight.position.set(0,12,0);scene.add(hlLight,hlLight.target);
 const ring=new THREE.Mesh(new THREE.RingGeometry(0.75,0.95,64),new THREE.MeshBasicMaterial({color:0xe8cd83,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
 ring.rotation.x=-Math.PI/2;ring.position.y=0.04;scene.add(ring);
 const ring2=ring.clone();ring2.material=ring.material.clone();scene.add(ring2);
 const cam=createGymCamera();
 const gym=new Gym(scene,{seed,outline});
 let asp=innerWidth/innerHeight;
 addEventListener('resize',()=>{r.setSize(innerWidth,innerHeight);asp=innerWidth/innerHeight});

 const labEls=[];
 // extra: [{id,text,cls}] name labels for people the screen is allowed to name
 function labels(extra){
  const L=gym.labels();
  for(const e of extra){const p=gym.people.get(e.id);if(p&&p.c.visible&&p.state!=='exit')L.push({x:p.c.position.x,y:p.tagY,z:p.c.position.z,text:e.text,cls:e.cls||'name'})}
  while(labEls.length<L.length){const el=document.createElement('div');document.body.appendChild(el);labEls.push(el)}
  labEls.forEach((el,i)=>{if(i>=L.length){el.style.display='none';return}const l=L[i];const v=new THREE.Vector3(l.x,l.y,l.z).project(cam);
   el.className='l '+l.cls;el.textContent=l.text;el.style.display='block';el.style.left=((v.x+1)/2*innerWidth)+'px';el.style.top=((1-v.y)/2*innerHeight)+'px'})}
 function render(extra=[]){
  updateGymCamera(cam,gym,asp);
  const h=gym.hl,w=h?h.w:0;
  hlLight.intensity=w*420;hlLight.position.set(h?h.x+1:0,13,h?h.z+1.5:0);hlLight.target.position.set(h?h.x:0,0,h?h.z:0);hlLight.target.updateMatrixWorld();
  ring.visible=ring2.visible=w>0.01;
  if(h&&w>0.01){const tt=gym.t||0;for(const [m,off] of [[ring,0],[ring2,0.5]]){const ph=((tt*0.55)+off)%1;m.position.set(h.x,0.04,h.z);m.scale.setScalar(0.9+ph*1.6);m.material.opacity=w*0.7*(1-ph)}}
  dl.position.set(gym.camX+9,22,12);dl.target.position.set(gym.camX,0,0);dl.target.updateMatrixWorld();
  r.render(scene,cam);labels(extra)}
 return {gym,scene,render,THREE};
}
