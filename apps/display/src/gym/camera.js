import * as THREE from 'three';
// Perspective camera for the virtual gym. It looks at the active floor from the south-east and above,
// pulled back far enough that the whole floor stays in frame. gym.camX and gym.camZoom (both eased by
// Gym.camera) drive the floor-switch pan and the per-floor framing.
export const GYM_FOV=38;
const DIR=new THREE.Vector3(0.5,0.6,0.62).normalize();
const FIT=1.17;           // >1 pulls back further, <1 moves closer
const REF_ASPECT=16/9;
const TX=1.5,TZ=1.8;      // aim a little toward the near corner so the front edge stays in frame
export function createGymCamera(){return new THREE.PerspectiveCamera(GYM_FOV,16/9,1,400)}
export function updateGymCamera(cam,gym,aspect){
 const zoom=(gym.camZoom??27)*Math.max(1,REF_ASPECT/aspect);   // keep the floor's width in frame on narrower screens
 const dist=FIT*zoom/(2*Math.tan(THREE.MathUtils.degToRad(GYM_FOV/2)));
 cam.aspect=aspect;cam.fov=GYM_FOV;cam.updateProjectionMatrix();
 cam.position.set(gym.camX+TX+DIR.x*dist,DIR.y*dist+0.6,TZ+DIR.z*dist);
 cam.lookAt(gym.camX+TX,0.6,TZ);
}
