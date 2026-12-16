// Faces for the 3D characters: each expression is painted once as a smooth, anti-aliased 320x240 texture
// (eyes, brows, mouth) and shown on one plane in front of the head, so nothing on the face is made of sub-pixel
// geometry that could shimmer. Textures are cached per (face, brow colour, blink, gaze) and shared by everyone.
import * as THREE from 'three';
let BLINK=false,LOOK=0;
const D='#1b1a22',W='#ffffff',MD='#5a2328',TG='#e8707a',LP='#7a3038';
const EX=66,EY=83,MX=160,MY=168;   // eye offset, eye y, mouth centre
function ell(c,x,y,rx,ry,fill,rot=0){c.beginPath();c.ellipse(x,y,rx,ry,rot,0,Math.PI*2);c.fillStyle=fill;c.fill()}
function stroke(c,pts,w,col,cap='round'){c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++){const p=pts[i];if(p.length===4)c.quadraticCurveTo(p[0],p[1],p[2],p[3]);else c.lineTo(p[0],p[1])}c.lineWidth=w;c.strokeStyle=col;c.lineCap=cap;c.lineJoin='round';c.stroke()}
// eye styles
function shut(c,x,y,r){stroke(c,[[x-r*1.0,y-r*0.1],[x,y+r*0.55,x+r*1.0,y-r*0.1]],Math.max(6,r*0.34),D)}   // closed eye used while blinking
function bead(c,x,y,r=22,hl=1,look=[0,0]){if(BLINK){shut(c,x,y,r);return}look=[look[0]+LOOK*7,look[1]];ell(c,x+look[0],y+look[1],r*0.92,r*1.12,D);ell(c,x+look[0]+r*0.3,y+look[1]-r*0.38,r*0.3,r*0.3,W);if(hl>1)ell(c,x+look[0]-r*0.3,y+look[1]+r*0.38,r*0.16,r*0.16,W)}
function open(c,x,y,r=26,iris='#5b3a29',look=[0,0],lid=0){if(BLINK){shut(c,x,y,r*0.95);return}look=[look[0]+LOOK*7,look[1]];ell(c,x,y,r*1.02,r*1.12,W);c.save();c.beginPath();c.ellipse(x,y,r*1.02,r*1.12,0,0,Math.PI*2);c.clip();ell(c,x+look[0],y+look[1],r*0.7,r*0.78,iris);ell(c,x+look[0],y+look[1],r*0.42,r*0.48,D);ell(c,x+look[0]+r*0.22,y+look[1]-r*0.25,r*0.2,r*0.2,W);if(lid>0){c.fillStyle='rgba(0,0,0,0)';}c.restore();stroke(c,[[x-r*1.05,y-r*0.2],[x,y-r*1.55,x+r*1.05,y-r*0.2]],5,D);}
function arcUp(c,x,y,w=24,t=9){stroke(c,[[x-w,y+8],[x,y-18,x+w,y+8]],t,D)}      // ^ happy closed eye
function arcDown(c,x,y,w=24,t=9){stroke(c,[[x-w,y-4],[x,y+18,x+w,y-4]],t,D)}     // u relaxed closed eye
function heart(c,x,y,s=22){c.save();c.translate(x,y);c.beginPath();c.moveTo(0,s*0.9);c.bezierCurveTo(-s*1.6,-s*0.3,-s*0.7,-s*1.3,0,-s*0.45);c.bezierCurveTo(s*0.7,-s*1.3,s*1.6,-s*0.3,0,s*0.9);c.fillStyle='#ff4d6d';c.fill();ell(c,-s*0.45,-s*0.35,s*0.2,s*0.14,'rgba(255,255,255,.85)',-0.5);c.restore()}
function brow(c,x,y,w,ang,col,t=9){const dx=Math.cos(ang)*w,dy=Math.sin(ang)*w;stroke(c,[[x-dx,y-dy],[x+dx,y+dy]],t,col)}
// mouth styles
function smile(c,w=34,d=16,t=8,col=LP){stroke(c,[[MX-w,MY-6],[MX,MY+d*2-6,MX+w,MY-6]],t,col)}
function grin(c,w=44,h=34){c.beginPath();c.moveTo(MX-w,MY-8);c.quadraticCurveTo(MX,MY+h*1.7,MX+w,MY-8);c.closePath();c.fillStyle=MD;c.fill();c.save();c.clip();c.fillStyle=W;c.fillRect(MX-w,MY-10,w*2,13);ell(c,MX,MY+h*0.85,w*0.55,h*0.38,TG);c.restore();stroke(c,[[MX-w,MY-8],[MX,MY+h*1.7,MX+w,MY-8]],4,LP)}
function ohMouth(c,rx=14,ry=18){ell(c,MX,MY+4,rx,ry,MD);ell(c,MX,MY+ry*0.55+4,rx*0.6,ry*0.4,TG)}
function flat(c,w=20,t=7){stroke(c,[[MX-w,MY],[MX+w,MY]],t,LP)}
function smirk(c){stroke(c,[[MX-26,MY+2],[MX+4,MY+8,MX+32,MY-8]],8,LP);stroke(c,[[MX+32,MY-8],[MX+38,MY-14]],7,LP)}
function tongue(c){stroke(c,[[MX-30,MY-6],[MX,MY+24,MX+30,MY-6]],8,LP);c.beginPath();c.moveTo(MX-6,MY+10);c.lineTo(MX-6,MY+34);c.quadraticCurveTo(MX+4,MY+48,MX+14,MY+34);c.lineTo(MX+14,MY+14);c.closePath();c.fillStyle=TG;c.fill();stroke(c,[[MX+4,MY+16],[MX+4,MY+30]],3,'#c25563')}
function gritted(c,w=38,h=22){const x=MX-w,y=MY-h/2;c.beginPath();c.roundRect(x,y,w*2,h,8);c.fillStyle=W;c.fill();c.lineWidth=5;c.strokeStyle=LP;c.stroke();c.lineWidth=3;c.strokeStyle='#c9bfc0';for(let i=1;i<5;i++){c.beginPath();c.moveTo(x+w*2*i/5,y+2);c.lineTo(x+w*2*i/5,y+h-2);c.stroke()}c.beginPath();c.moveTo(x+4,y+h/2);c.lineTo(x+w*2-4,y+h/2);c.stroke()}
function pant(c){c.beginPath();c.roundRect(MX-24,MY-4,48,28,12);c.fillStyle=MD;c.fill();ell(c,MX,MY+18,14,8,TG)}
function catMouth(c){stroke(c,[[MX-26,MY-2],[MX-13,MY+14,MX,MY-2]],7,LP);stroke(c,[[MX,MY-2],[MX+13,MY+14,MX+26,MY-2]],7,LP)}
function sweat(c){c.save();c.translate(262,52);c.beginPath();c.moveTo(0,-20);c.quadraticCurveTo(16,6,0,16);c.quadraticCurveTo(-16,6,0,-20);c.fillStyle='#8fd3ff';c.fill();ell(c,-4,4,3,5,'rgba(255,255,255,.8)');c.restore()}

function lashes(c,x,y,r=21){bead(c,x,y,r,2);const sg=x<160?-1:1;stroke(c,[[x+sg*r*0.7,y-r*0.7],[x+sg*r*1.35,y-r*1.1]],6,D);stroke(c,[[x+sg*r*0.95,y-r*0.2],[x+sg*r*1.6,y-r*0.45]],6,D);stroke(c,[[x-r*0.95,y-r*1.15],[x,y-r*1.45,x+r*0.95,y-r*1.15]],6,D)}
function halfLid(c,x,y,r=20,look=[0,0]){if(BLINK){stroke(c,[[x-r*1.05,y+2],[x+r*1.05,y+2]],9,D);return}look=[look[0]+LOOK*6,look[1]];c.save();c.beginPath();c.rect(x-r*2,y-r*0.1,r*4,r*3);c.clip();bead(c,x,y+2,r,1,look);c.restore();stroke(c,[[x-r*1.05,y-r*0.1],[x+r*1.05,y-r*0.1]],9,D)}
function star(c,x,y,R=26){if(BLINK){shut(c,x,y,R*0.8);return}c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rad=i%2?R*0.45:R;c.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad)}c.closePath();c.fillStyle='#ffcf3a';c.fill();c.lineWidth=4;c.strokeStyle=D;c.lineJoin='round';c.stroke();ell(c,x-R*0.18,y-R*0.2,R*0.16,R*0.16,'rgba(255,255,255,.9)')}
function spiral(c,x,y,R=24){c.beginPath();for(let a=0;a<Math.PI*5;a+=0.2){const rad=R*a/(Math.PI*5);c.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad)}c.lineWidth=6;c.strokeStyle=D;c.lineCap='round';c.stroke()}
function tear(c,x,y,s=1){c.save();c.translate(x,y);c.beginPath();c.moveTo(0,-14*s);c.quadraticCurveTo(13*s,8*s,0,18*s);c.quadraticCurveTo(-13*s,8*s,0,-14*s);c.fillStyle='#8fd3ff';c.fill();c.lineWidth=2.5;c.strokeStyle='#4aa3dc';c.stroke();ell(c,-3*s,5*s,2.5*s,4.5*s,'rgba(255,255,255,.85)');c.restore()}
function frown(c,w=30,d=12,t=8){stroke(c,[[MX-w,MY+10],[MX,MY+10-d*2,MX+w,MY+10]],t,LP)}
function wobble(c){stroke(c,[[MX-34,MY+2],[MX-17,MY-12,MX,MY+2],[MX+17,MY+16,MX+34,MY+2]],7,LP)}
function pucker(c){ell(c,MX,MY+4,10,12,'#c2495c');ell(c,MX,MY+4,4,5,MD)}
function wGrin(c){stroke(c,[[MX-36,MY-4],[MX-18,MY+14,MX,MY-2],[MX+18,MY+14,MX+36,MY-4]],8,LP)}
function tallOpen(c){c.beginPath();c.roundRect(MX-24,MY-10,48,52,22);c.fillStyle=MD;c.fill();ell(c,MX,MY+34,15,9,TG)}
function pout(c){ell(c,MX+4,MY+6,11,8,'#b24a58');stroke(c,[[MX-10,MY+6],[MX+18,MY+6]],3,LP)}
function zzz(c){c.fillStyle='#bfd0ff';c.font='bold 30px system-ui';c.fillText('z',252,60);c.font='bold 22px system-ui';c.fillText('z',282,36)}
function questions(c){c.fillStyle='#ffd23f';c.font='bold 40px system-ui';c.fillText('?',258,56)}
function sparkles(c){for(const [x,y,s] of [[40,40,9],[286,60,7],[270,18,5]]){c.fillStyle='#ffe27a';c.beginPath();c.moveTo(x,y-s*1.6);c.lineTo(x+s*0.5,y-s*0.5);c.lineTo(x+s*1.6,y);c.lineTo(x+s*0.5,y+s*0.5);c.lineTo(x,y+s*1.6);c.lineTo(x-s*0.5,y+s*0.5);c.lineTo(x-s*1.6,y);c.lineTo(x-s*0.5,y-s*0.5);c.closePath();c.fill()}}
export const FACE_LIST=[
 ['joy','Joy','big open smile, bright bead eyes',(c,s)=>{bead(c,94,EY,22,2);bead(c,226,EY,22,2);brow(c,94,EY-40,18,-0.15,s.brow,8);brow(c,226,EY-40,18,0.15,s.brow,8);grin(c)}],
 ['laugh','Laughing','eyes squeezed shut, mouth wide open',(c,s)=>{arcUp(c,94,EY);arcUp(c,226,EY);grin(c,50,44)}],
 ['content','Content','soft smile, relaxed closed eyes',(c,s)=>{arcDown(c,94,EY+2,22,8);arcDown(c,226,EY+2,22,8);smile(c,30,12)}],
 ['excited','Excited','wide eyes with sparkles, open mouth',(c,s)=>{open(c,94,EY,28,'#3f7fbf');open(c,226,EY,28,'#3f7fbf');brow(c,94,EY-46,20,-0.2,s.brow);brow(c,226,EY-46,20,0.2,s.brow);ohMouth(c,22,24)}],
 ['wink','Wink','one eye closed, cheeky smile',(c,s)=>{bead(c,94,EY,22,2);arcUp(c,226,EY+2,22,9);brow(c,226,EY-40,18,0.2,s.brow,8);smile(c,34,15)}],
 ['smirk','Smirk','half-lidded eyes, one-sided grin',(c,s)=>{bead(c,94,EY+6,20,1);bead(c,226,EY+6,20,1);stroke(c,[[64,EY-8],[124,EY-14]],9,s.brow);stroke(c,[[196,EY-14],[256,EY-8]],9,s.brow);brow(c,94,EY-46,20,-0.25,s.brow,8);smirk(c)}],
 ['determined','Determined','brows pulled down, teeth gritted (heavy lifts)',(c,s)=>{bead(c,94,EY+4,20,1);bead(c,226,EY+4,20,1);brow(c,98,EY-30,24,0.42,s.brow,10);brow(c,222,EY-30,24,-0.42,s.brow,10);gritted(c)}],
 ['focused','Focused','steady eyes, level brows, calm mouth',(c,s)=>{bead(c,94,EY,20,1,[0,2]);bead(c,226,EY,20,1,[0,2]);brow(c,94,EY-40,22,0.05,s.brow,9);brow(c,226,EY-40,22,-0.05,s.brow,9);flat(c,18)}],
 ['tired','Tired','heavy lids, small mouth (end of a hard set)',(c,s)=>{bead(c,94,EY+8,19,1,[0,3]);bead(c,226,EY+8,19,1,[0,3]);c.fillStyle='rgba(0,0,0,0)';stroke(c,[[66,EY-3],[122,EY-3]],10,D);stroke(c,[[198,EY-3],[254,EY-3]],10,D);brow(c,94,EY-34,18,-0.18,s.brow,8);brow(c,226,EY-34,18,0.18,s.brow,8);pant(c);sweat(c)}],
 ['surprised','Surprised','round eyes, raised brows, small O',(c,s)=>{open(c,94,EY+2,26,'#5b3a29');open(c,226,EY+2,26,'#5b3a29');brow(c,94,EY-52,20,-0.1,s.brow);brow(c,226,EY-52,20,0.1,s.brow);ohMouth(c,13,17)}],
 ['cheeky','Cheeky','one eye shut, tongue out',(c,s)=>{bead(c,94,EY,22,2);arcUp(c,226,EY+2,22,9);tongue(c)}],
 ['proud','Proud','closed happy eyes, wide smile, chin up',(c,s)=>{arcUp(c,94,EY-2,24,9);arcUp(c,226,EY-2,24,9);brow(c,94,EY-44,20,-0.18,s.brow,8);brow(c,226,EY-44,20,0.18,s.brow,8);grin(c,40,26)}],
 ['love','In love','heart eyes, soft smile',(c,s)=>{heart(c,94,EY,24);heart(c,226,EY,24);smile(c,30,14)}],
 ['shy','Shy','eyes glancing away, small smile',(c,s)=>{bead(c,94,EY+2,20,1,[-8,4]);bead(c,226,EY+2,20,1,[-8,4]);brow(c,94,EY-38,16,-0.3,s.brow,7);brow(c,226,EY-38,16,0.3,s.brow,7);smile(c,18,8,7)}],
 ['playful','Playful','one brow raised, cat smile',(c,s)=>{bead(c,94,EY,21,2);bead(c,226,EY,21,2);brow(c,94,EY-44,20,-0.38,s.brow,9);brow(c,226,EY-38,18,0.0,s.brow,9);catMouth(c)}],
 ['fierce','Fierce','competitive glare, tight grin',(c,s)=>{bead(c,94,EY+4,19,1);bead(c,226,EY+4,19,1);brow(c,100,EY-30,26,0.5,s.brow,11);brow(c,220,EY-30,26,-0.5,s.brow,11);smile(c,32,6,8)}],

 ['grin','Grin','toothy smile, bright eyes',(c,s)=>{bead(c,94,EY,22,2);bead(c,226,EY,22,2);gritted(c,40,26)}],
 ['beaming','Beaming','arched eyes, raised brows, wide smile',(c,s)=>{arcUp(c,94,EY+2);arcUp(c,226,EY+2);brow(c,94,EY-44,20,-0.2,s.brow,8);brow(c,226,EY-44,20,0.2,s.brow,8);grin(c,46,30)}],
 ['giggle','Giggle','squeezed eyes, small open smile',(c,s)=>{arcUp(c,94,EY,22,9);arcUp(c,226,EY,22,9);c.beginPath();c.moveTo(MX-24,MY-4);c.quadraticCurveTo(MX,MY+34,MX+24,MY-4);c.closePath();c.fillStyle=MD;c.fill();stroke(c,[[MX-24,MY-4],[MX,MY+34,MX+24,MY-4]],4,LP)}],
 ['smug','Smug','half lids, one brow up, small smirk',(c,s)=>{halfLid(c,94,EY+4,20);halfLid(c,226,EY+4,20);brow(c,94,EY-40,20,0.0,s.brow,8);brow(c,226,EY-48,20,-0.35,s.brow,9);smirk(c)}],
 ['sassy','Sassy','side-eye and a tight pout',(c,s)=>{halfLid(c,94,EY+4,20,[8,0]);halfLid(c,226,EY+4,20,[8,0]);brow(c,94,EY-44,20,-0.2,s.brow,8);brow(c,226,EY-40,20,0.1,s.brow,8);pout(c)}],
 ['sneaky','Sneaky','narrow eyes looking aside, sly grin',(c,s)=>{halfLid(c,94,EY+2,18,[9,0]);halfLid(c,226,EY+2,18,[9,0]);brow(c,100,EY-30,22,0.28,s.brow,9);brow(c,220,EY-30,22,-0.28,s.brow,9);stroke(c,[[MX-34,MY-2],[MX,MY+16,MX+34,MY-6]],8,LP);stroke(c,[[MX+34,MY-6],[MX+40,MY-12]],7,LP)}],
 ['confident','Confident','level raised brows, steady smile',(c,s)=>{bead(c,94,EY,22,2);bead(c,226,EY,22,2);brow(c,94,EY-44,22,-0.08,s.brow,9);brow(c,226,EY-44,22,0.08,s.brow,9);smile(c,36,12)}],
 ['worried','Worried','brows up and in, small wobbly mouth',(c,s)=>{bead(c,94,EY+2,21,2);bead(c,226,EY+2,21,2);brow(c,94,EY-42,20,0.3,s.brow,8);brow(c,226,EY-42,20,-0.3,s.brow,8);wobble(c)}],
 ['nervous','Nervous','darting eyes, tight grimace, sweat',(c,s)=>{bead(c,94,EY,18,1,[-5,0]);bead(c,226,EY,18,1,[-5,0]);brow(c,94,EY-42,18,0.3,s.brow,8);brow(c,226,EY-42,18,-0.3,s.brow,8);gritted(c,30,18);sweat(c)}],
 ['sad','Sad','brows up and in, frown',(c,s)=>{bead(c,94,EY+3,21,2,[0,2]);bead(c,226,EY+3,21,2,[0,2]);brow(c,94,EY-40,22,0.4,s.brow,9);brow(c,226,EY-40,22,-0.4,s.brow,9);frown(c)}],
 ['teary','Teary','glossy eyes, trembling frown, one tear',(c,s)=>{bead(c,94,EY+3,24,2,[0,2]);bead(c,226,EY+3,24,2,[0,2]);brow(c,94,EY-42,20,0.38,s.brow,8);brow(c,226,EY-42,20,-0.38,s.brow,8);tear(c,70,EY+44);wobble(c)}],
 ['happytears','Happy tears','arched eyes, tears, big grin (relief)',(c,s)=>{arcUp(c,94,EY);arcUp(c,226,EY);tear(c,66,EY+38,0.9);tear(c,254,EY+38,0.9);grin(c,44,30)}],
 ['grumpy','Grumpy','brows low and angled, deep frown',(c,s)=>{halfLid(c,94,EY+2,19);halfLid(c,226,EY+2,19);brow(c,98,EY-28,26,0.32,s.brow,10);brow(c,222,EY-28,26,-0.32,s.brow,10);frown(c,28,16)}],
 ['annoyed','Annoyed','flat half lids, flat mouth',(c,s)=>{halfLid(c,94,EY+4,20);halfLid(c,226,EY+4,20);brow(c,94,EY-36,20,0.15,s.brow,8);brow(c,226,EY-36,20,-0.15,s.brow,8);flat(c,22,8)}],
 ['pouty','Pouty','eyes up, puffed pout',(c,s)=>{bead(c,94,EY,22,2,[3,-5]);bead(c,226,EY,22,2,[3,-5]);brow(c,94,EY-42,18,0.12,s.brow,8);brow(c,226,EY-42,18,-0.12,s.brow,8);pout(c)}],
 ['bored','Bored','half lids, eyes drifting up, flat mouth',(c,s)=>{halfLid(c,94,EY+4,19,[4,-4]);halfLid(c,226,EY+4,19,[4,-4]);flat(c,16,7)}],
 ['sleepy','Sleepy','closed eyes, tiny open mouth, Zz',(c,s)=>{arcDown(c,94,EY+2,22,8);arcDown(c,226,EY+2,22,8);ell(c,MX,MY+4,9,11,MD);zzz(c)}],
 ['dizzy','Dizzy','spiral eyes, wobbly mouth',(c,s)=>{spiral(c,94,EY);spiral(c,226,EY);wobble(c)}],
 ['thinking','Thinking','eyes up-right, one brow raised, side mouth',(c,s)=>{bead(c,94,EY,21,2,[8,-6]);bead(c,226,EY,21,2,[8,-6]);brow(c,94,EY-42,18,0.0,s.brow,8);brow(c,226,EY-50,20,-0.35,s.brow,9);stroke(c,[[MX+4,MY+2],[MX+30,MY-2]],7,LP)}],
 ['curious','Curious','wide eyes, tilted brows, small O',(c,s)=>{open(c,94,EY,25,'#5b3a29',[4,-2]);open(c,226,EY,25,'#5b3a29',[4,-2]);brow(c,94,EY-48,18,-0.25,s.brow,8);brow(c,226,EY-44,18,0.1,s.brow,8);ohMouth(c,10,12)}],
 ['confused','Confused','mismatched brows, wavy mouth, ?',(c,s)=>{bead(c,94,EY,21,2);bead(c,226,EY,21,2);brow(c,94,EY-46,19,-0.35,s.brow,9);brow(c,226,EY-38,19,0.25,s.brow,9);wobble(c);questions(c)}],
 ['starstruck','Starstruck','star eyes, open smile',(c,s)=>{star(c,94,EY,28);star(c,226,EY,28);grin(c,40,26)}],
 ['dreamy','Dreamy','soft eyes, floating sparkles, gentle smile',(c,s)=>{arcDown(c,94,EY,22,7);arcDown(c,226,EY,22,7);smile(c,24,10);sparkles(c)}],
 ['blissful','Blissful','closed eyes, wide soft smile',(c,s)=>{arcDown(c,94,EY,24,9);arcDown(c,226,EY,24,9);brow(c,94,EY-40,18,-0.15,s.brow,7);brow(c,226,EY-40,18,0.15,s.brow,7);smile(c,40,18,9)}],
 ['relieved','Relieved','soft closed eyes, open sigh, sweat drop',(c,s)=>{arcDown(c,94,EY+2,22,8);arcDown(c,226,EY+2,22,8);ohMouth(c,14,10);sweat(c)}],
 ['hyped','Hyped','huge bead eyes, high brows, giant grin',(c,s)=>{bead(c,94,EY,26,2);bead(c,226,EY,26,2);brow(c,94,EY-48,22,-0.25,s.brow,9);brow(c,226,EY-48,22,0.25,s.brow,9);grin(c,52,40)}],
 ['gasp','Gasp','huge eyes, big round mouth',(c,s)=>{open(c,94,EY,29,'#3f7fbf');open(c,226,EY,29,'#3f7fbf');brow(c,94,EY-54,20,-0.1,s.brow);brow(c,226,EY-54,20,0.1,s.brow);ohMouth(c,20,26)}],
 ['cheer','Cheering','arched eyes, mouth open tall (shouting)',(c,s)=>{arcUp(c,94,EY);arcUp(c,226,EY);brow(c,94,EY-42,20,-0.2,s.brow,8);brow(c,226,EY-42,20,0.2,s.brow,8);tallOpen(c)}],
 ['kiss','Kiss','content eyes, puckered lips, little heart',(c,s)=>{arcDown(c,94,EY,22,8);arcDown(c,226,EY,22,8);pucker(c);heart(c,262,60,14)}],
 ['mischief','Mischief','angled brows, wide devilish grin',(c,s)=>{bead(c,94,EY+2,20,2);bead(c,226,EY+2,20,2);brow(c,100,EY-34,24,0.38,s.brow,9);brow(c,220,EY-34,24,-0.38,s.brow,9);grin(c,48,22)}],
 ['deadpan','Deadpan','plain dot eyes, straight line',(c,s)=>{if(BLINK){shut(c,94,EY,12);shut(c,226,EY,12)}else{ell(c,94,EY,12,14,D);ell(c,226,EY,12,14,D)}flat(c,16,7)}],
 ['chuckle','Chuckle','arched eyes, wide closed cat grin',(c,s)=>{arcUp(c,94,EY+2);arcUp(c,226,EY+2);wGrin(c)}],
 ['sweet','Sweet','lashes, rosy bright eyes, gentle smile',(c,s)=>{lashes(c,94,EY,21);lashes(c,226,EY,21);smile(c,28,12)}],
 ['skeptical','Skeptical','one narrowed eye, one brow up, flat mouth',(c,s)=>{bead(c,94,EY,21,1);halfLid(c,226,EY+4,20);brow(c,94,EY-46,20,-0.3,s.brow,9);brow(c,226,EY-34,20,0.12,s.brow,8);stroke(c,[[MX-22,MY+4],[MX+22,MY-2]],7,LP)}],
];

export const FACE_IDS=FACE_LIST.map(f=>f[0]);
export const FACE_LABELS=Object.fromEntries(FACE_LIST.map(f=>[f[0],f[1]]));
// ids from the old box-built faces (saved looks) map onto the new set
export const LEGACY={dots:'joy',tall:'curious',happy:'beaming',wink:'wink',wide:'excited',cool:'smirk',sleepy:'tired',lashes:'sweet',sparkle:'starstruck',angry:'fierce',heart:'love',calm:'content'};
export const RESTING=['content','joy','confident','focused','sweet','grin','shy','playful','chuckle','smirk'];
export const resolveFace=id=>FACE_IDS.includes(id)?id:(LEGACY[id]||'content');
// faces whose eyes are already closed: a blink would look identical, so they skip it
const CLOSED=new Set(['laugh','content','proud','giggle','happytears','sleepy','dreamy','blissful','relieved','cheer','kiss','chuckle','beaming']);
// what people look like while doing things (the director picks one at random, so a room is never uniform)
export const EXPR={
 run:['focused','determined','fierce','hyped'],walk:['focused','content','confident'],cycle:['focused','determined','content'],
 squat:['determined','fierce','focused'],press:['determined','fierce','focused'],curl:['determined','focused','proud','smug'],
 punch:['fierce','determined','mischief','hyped'],stretch:['content','blissful','relieved','dreamy'],jumpingjack:['joy','grin','hyped','laugh'],
 sit:['content','chuckle','relieved','thinking','curious'],drink:['relieved','content','chuckle','blissful'],clap:['cheer','beaming','joy'],
 wave:['joy','beaming','grin'],flex:['proud','smug','confident','mischief'],dance:['laugh','grin','chuckle','joy'],idle:null,
 highfive:['cheer','beaming','joy','grin'],social:['cheer','beaming','joy','laugh','grin'],
 enter:{walk:['joy','content','confident'],run:['hyped','excited','grin'],jump:['cheer','hyped','laugh'],dance:['laugh','grin','chuckle'],slide:['excited','mischief','grin'],pop:['surprised','starstruck','excited']},
 exit:{walk:['joy','content','relieved'],run:['hyped','grin'],jump:['cheer','laugh'],dance:['smug','grin','chuckle'],moonwalk:['smug','confident','mischief'],pop:['kiss','joy','chuckle']},
 tired:['tired','relieved'],notice:['curious','worried'],staff:['sweet','joy','confident'],
};
const cache=new Map();
function texture(id,brow,blink,look){
 if(typeof document==='undefined')return null;   // headless (tests): no picture
 const key=id+'|'+brow+'|'+(blink?1:0)+'|'+look;let t=cache.get(key);if(t)return t;
 const cv=document.createElement('canvas');cv.width=320;cv.height=240;const c=cv.getContext('2d');
 BLINK=blink;LOOK=look;c.translate(160,120);c.scale(1.14,1.14);c.translate(-160,-120);
 FACE_LIST.find(f=>f[0]===id)[3](c,{brow});BLINK=false;LOOK=0;
 t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;cache.set(key,t);return t}
// Drives one character's face: shows the current expression, blinks every few seconds, glances sideways now and
// then, and changes expression through a blink. Only ever swaps between prepared pictures, so it cannot jitter.
export class FaceCtl{
 constructor(mesh,id,brow,seed=1){this.mesh=mesh;this.brow=brow;this.cur=this.want=resolveFace(id);this.rest=this.cur;this.look=0;this.t=0;this.tr=0;this.blinkT=0;this.pend=null;this.rs=(seed*2654435761)>>>0||1;
  this.nextBlink=this.r(1,5);this.nextGlance=this.r(4,9);this.apply(false)}
 r(a,b){this.rs=(Math.imul(this.rs,1664525)+1013904223)>>>0;return a+(b-a)*(this.rs/4294967296)}
 set(id,{instant=false}={}){id=resolveFace(id);if(id===this.want&&!this.tr)return;if(instant){this.cur=this.want=id;this.tr=0;this.apply(false);return}this.want=id;if(!this.tr)this.tr=0.17}
 apply(blink){const m=this.mesh.material;m.map=texture(this.cur,this.brow,blink,this.look);m.needsUpdate=false}
 update(dt){this.t+=dt;let blink=false;
  if(this.tr>0){this.tr-=dt;blink=true;if(this.tr<=0.08&&this.cur!==this.want)this.cur=this.want;if(this.tr<=0){this.tr=0;blink=false}}
  else{
   if(this.blinkT>0){this.blinkT-=dt;blink=!CLOSED.has(this.cur);if(this.pend!==null&&this.blinkT<=0.06){this.look=this.pend;this.pend=null}}
   else if(this.t>=this.nextBlink){this.blinkT=0.12;this.nextBlink=this.t+this.r(2.4,6)}
   else if(this.t>=this.nextGlance){this.nextGlance=this.t+this.r(4,9);this.pend=this.look?0:(this.r(0,1)<0.5?-1:1);this.blinkT=0.12}
  }
  this.apply(blink)}
}
