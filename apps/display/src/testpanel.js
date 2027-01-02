// Test panel for the entrance screen (open the screen link with ?test=1).
// It feeds FAKE people through the same code the live scan and milestone events use.
// Nothing is sent to the server and no member data is read or changed.
import {ENTRANCES,EXITS} from './gym/anims.js';

const EFFECTS=[['','None'],['sparkle','Sparkle'],['confetti','Confetti'],['poof','Poof']];
export function mountTestPanel({arrive,leave,milestone,randomOptions}){
 const css=document.createElement('style');
 css.textContent=`#tp{position:fixed;right:14px;top:14px;width:250px;background:#0f1012ee;border:1px solid #c9a24b88;border-radius:8px;padding:12px 14px;z-index:20;color:#f3ead7;font:500 12px 'Segoe UI',system-ui,sans-serif}
#tp h3{margin:0 0 2px;font-size:11px;letter-spacing:.25em;color:#c9a24b;font-weight:600}#tp p{margin:0 0 8px;color:#a89d84;font-size:11px;line-height:1.4}
#tp label{display:block;margin:6px 0 2px;color:#cbbf9f}#tp select,#tp button{width:100%;box-sizing:border-box;font:inherit;padding:6px 8px;border-radius:5px;border:1px solid #c9a24b55;background:#1b1d21;color:#f3ead7}
#tp button{cursor:pointer;margin-top:6px;background:#c9a24b;color:#16171a;font-weight:700;border-color:#c9a24b}#tp button.g{background:#1b1d21;color:#f3ead7;border-color:#c9a24b55;font-weight:500}
#tp .row{display:flex;gap:6px}#tp #tpn{margin-top:8px;color:#e2bf6a}`;
 document.head.appendChild(css);
 const opt=(o,sel)=>Object.entries(o).map(([k,v])=>`<option value="${k}"${k===sel?' selected':''}>${v.label}</option>`).join('');
 const el=document.createElement('div');el.id='tp';
 el.innerHTML=`<h3>TEST PANEL</h3><p>Fake people only. Nothing is saved and no real member is touched.</p>
<label>Arrival</label><select id="tpe"><option value="">Random</option>${opt(ENTRANCES)}</select>
<label>Arrival effect</label><select id="tpf">${EFFECTS.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select>
<button id="tpa">Someone arrives</button>
<button id="tpm">Milestone celebration (confetti)</button>
<label>Departure</label><select id="tpx"><option value="">Random</option>${opt(EXITS)}</select>
<button id="tpl" class="g">Selected person leaves</button>
<button id="tpc" class="g">Clear test people</button><div id="tpn"></div>`;
 document.body.appendChild(el);
 const $=id=>el.querySelector('#'+id),note=$('tpn');
 const people=[];let n=0;
 const last=()=>people[people.length-1];
 const say=t=>{note.textContent=t};
 $('tpa').onclick=()=>{
  const id='test-'+(++n);
  const seed=Math.floor(Math.random()*4294967295);
  let a=seed;const rnd=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  arrive({id,role:'member',seed,look:randomOptions(rnd,{premium:true}),entrance:$('tpe').value||null,exit:null,effect:$('tpf').value||null,label:null,name:'Test '+n,notice:null},{quiet:false});
  people.push(id);say('Test '+n+' arrived')};
 $('tpm').onclick=()=>{const id=last();if(!id)return say('Let someone arrive first');milestone(id);say('Milestone celebration for Test '+people.length)};
 $('tpl').onclick=()=>{const id=people.pop();if(!id)return say('Nobody to leave');leave(id,$('tpx').value||null);say('Test person leaving')};
 $('tpc').onclick=()=>{while(people.length)leave(people.pop(),'pop');say('Cleared')};
}
