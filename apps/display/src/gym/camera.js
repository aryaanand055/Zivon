import * as THREE from 'three';
import {DIMS} from './scene.js';
// Perspective camera for the virtual gym. It looks at the active floor from the south-east and above,
// pulled back far enough that the whole floor stays in frame. gym.camX and gym.camZoom (both eased by
// Gym.camera) drive the floor-switch pan and the per-floor framing. On top of that the camera drifts slowly
// (a gentle sway around the room, a slow dolly, a sweep along the floor and a slow zoom in and out) so the screen is never static.
// When someone arrives, gym.hl (weight 0..1, position) pulls the camera in close on them, then eases back out.
export const GYM_FOV=38;
const DIR=new THREE.Vector3(0.5,0.6,0.62).normalize();
const FIT=1.17;           // >1 pulls back further, <1 moves closer
const REF_ASPECT=16/9;
const TX=1.5,TZ=1.8;      // aim a little toward the near corner so the front edge stays in frame
let DRIFT=1;                   // 0 = static camera (screenshots, tests), 1 = full gentle drift
export function setCameraDrift(v){DRIFT=Math.max(0,Math.min(1.5,+v))}
const TAU=Math.PI*2;
const Y=new THREE.Vector3(0,1,0);
export function createGymCamera(){return new THREE.PerspectiveCamera(GYM_FOV,16/9,1,400)}
export function updateGymCamera(cam,gym,aspect){
 const t=gym.t||0,d=DRIFT,fl=gym.camFloor||0,hx=DIMS[fl]?.hx??16;
 // the sine periods are unrelated so the path does not visibly repeat; amplitudes are kept inside the framing margin
 const sway=d*(0.26*Math.sin(t*TAU/118)+0.07*Math.sin(t*TAU/43+1.3));          // radians around the room
 const lift=1+d*0.07*Math.sin(t*TAU/150+0.7);                                 // slight rise and fall
 const push=1+d*0.045*Math.sin(t*TAU/96+2.1);                                // slow dolly in and out
 const dir=DIR.clone().applyAxisAngle(Y,sway);dir.y*=lift;dir.normalize();
 const tx=TX+d*0.17*hx*Math.sin(t*TAU/130),tz=TZ+d*1.0*Math.sin(t*TAU/84+0.4);   // sweep the aim along the floor
 // slow breathing zoom: closes in up to ~22% and eases back out over about 80 seconds
 const zin=1-d*0.22*(0.5-0.5*Math.cos(t*TAU/80));
 const zoom=(gym.camZoom??27)*Math.max(1,REF_ASPECT/aspect);   // keep the floor's width in frame on narrower screens
 const hl=gym.hl,w=hl?hl.w*hl.w*(3-2*hl.w):0;   // smoothstep of the arrival weight
 const dist=FIT*push*zin*(1-0.66*w)*zoom/(2*Math.tan(THREE.MathUtils.degToRad(GYM_FOV/2)));
 const ax=gym.camX+tx+(hl?(hl.x-(gym.camX+tx))*w:0),az=tz+(hl?(hl.z-tz)*w:0),ay=0.6+0.55*w;
 cam.aspect=aspect;cam.fov=GYM_FOV;cam.updateProjectionMatrix();
 cam.position.set(ax+dir.x*dist,dir.y*dist*(1-0.25*w)+ay,az+dir.z*dist);
 cam.lookAt(ax,ay,az);
}
