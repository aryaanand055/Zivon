// Entrance screen: shows the people who are inside right now, driven by real scans.
// Data comes from /api/display/<token>/snapshot (full picture) and /stream (live check-ins and check-outs).
import {createStage} from './stage.js';
import {randomOptions} from './gym/blocky.js';

const q=new URLSearchParams(location.search);
const parts=location.pathname.split('/').filter(Boolean);
const token=q.get('token')||(parts[0]==='display'?parts[1]:'');
const base=`/api/display/${encodeURIComponent(token)}`;
const POLL_MS=20000;

const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hud=document.getElementById('hud'),note=document.getElementById('note'),banner=document.getElementById('welcome');
const stage=createStage({outline:q.get('outline')!=='0',dpr:+q.get('dpr')||1});
const {gym}=stage;

let studio='Zivon',welcome=null,online=false,invalid=false;
const known=new Map(); // session id -> person view from the server
let hasDesk=false;

function look(v){return v.look||randomOptions(mulberry(v.seed),{premium:true})} // the member's own look, or one picked from their seed
function dress(p,v){ // staff tag and desk role
 if(v.role!=='staff'||!p)return p;
 p.tag=v.tag||'STAFF';
 if(v.tag==='STAFF'&&!hasDesk){hasDesk=true;p.deskStaff=true;p.tag='FRONT DESK'}
 return p}
function arrive(v,{quiet}){
 if(known.has(v.id)||gym.people.has(v.id))return;
 const spec={id:v.id,role:v.role==='staff'?'staff':'member',options:look(v)};
 let p;
 if(quiet){p=gym.addInside({...spec,floor:0});if(!p)return;known.set(v.id,v);dress(p,v);if(v.role==='staff')gym.think(p);return}
 p=gym.checkIn({...spec,entrance:v.entrance||'walk',notice:v.notice==='front_desk'?'Please see the front desk':null});known.set(v.id,v);dress(p,v);
 if(v.effect){const d=gym.world.door.in;gym.events.push({t:gym.t+1.1,done:false,fn:g=>g.fxAt(d.x,d.z,v.effect)})}}
function leave(id,exit){
 const v=known.get(id);if(!v)return;known.delete(id);
 const p=gym.people.get(id);if(p&&p.deskStaff)hasDesk=false;
 gym.checkOut(id,{exit:exit||v.exit||'walk'})}
if(q.get('test')==='1'&&token)import('./testpanel.js').then(m=>m.mountTestPanel({arrive:(v,o)=>arrive(v,o),leave:(id,x)=>leave(id,x),milestone:id=>milestone(id),randomOptions}));
function milestone(id){const p=gym.people.get(id);if(p)gym.fxAt(p.pos.x,p.pos.z,'confetti')}

// Rebuild from the server's list: no replays, anyone missing leaves, anyone new just appears.
function applySnapshot(s){
 studio=s.studioName;welcome=s.welcome;
 const now=new Set(s.people.map(p=>p.id));
 for(const id of [...known.keys()])if(!now.has(id)&&!id.startsWith('test-'))leave(id);
 for(const v of s.people)arrive(v,{quiet:true});
 // Characters that never found a spot are not tracked; those that left the data are gone already.
}

async function pull(){
 const r=await fetch(`${base}/snapshot`,{cache:'no-store'});
 if(r.status===404){invalid=true;throw new Error('invalid')}
 if(!r.ok)throw new Error('snapshot '+r.status);
 invalid=false;applySnapshot(await r.json())}

let es=null;
function connect(){
 if(es)es.close();
 es=new EventSource(`${base}/stream`);
 es.onopen=()=>{online=true;pull().catch(()=>{})}; // anything that happened while away is rebuilt quietly
 es.onerror=()=>{online=false};
 es.onmessage=m=>{
  online=true;let e;try{e=JSON.parse(m.data)}catch{return}
  if(e.type==='check_in')arrive(e.person,{quiet:false});
  else if(e.type==='check_out')leave(e.id,e.exit);
  else if(e.type==='milestone')milestone(e.id)}}

if(!token){invalid=true}else{pull().catch(()=>{});connect();setInterval(()=>pull().catch(()=>{}),POLL_MS)}
// A dead stream that the browser gives up on is reopened.
setInterval(()=>{if(token&&es&&es.readyState===2)connect()},5000);

function ui(){
 const c=gym.counts();
 hud.innerHTML=`<div class=z>${esc(studio.toUpperCase())}</div><b>${c.members} inside now</b>`+(welcome?`<br><span class=w>${esc(welcome)}</span>`:'');
 note.textContent=invalid?'This screen link is not valid. Ask an admin for the current link in Settings.':(online?'':'Reconnecting…');
 note.className=invalid?'bad':(online?'':'quiet')}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

setInterval(ui,500);ui();
let last=performance.now();
(function loop(now){
 gym.update(Math.min(0.05,(now-last)/1000));last=now;
 const hid=gym.hl&&gym.hl.w>0.15?gym.hl.id:null;
 const names=[];for(const [id,v] of known){const text=[v.name,v.label].filter(Boolean).join(' · ');if(text)names.push({id,text,cls:id===hid?'name hero':'name'})}
 // Big welcome banner while the camera is on the newcomer
 const hv=hid?known.get(hid):null;
 if(hv){const who=hv.name||(hv.role==='staff'?(hv.label||'Team'):'Welcome');const line=hv.name?'Welcome in':(hv.role==='staff'?'On the floor':'Welcome');
  if(banner.dataset.id!==hid){banner.dataset.id=hid;banner.innerHTML='<span>'+esc(line)+'</span><b>'+esc(who)+'</b>'+(hv.notice==='front_desk'?'<em>Please see the front desk</em>':'');banner.classList.remove('on');void banner.offsetWidth}
  banner.classList.add('on')}else{banner.classList.remove('on');delete banner.dataset.id}
 stage.render(names);
 requestAnimationFrame(loop)})(last);
