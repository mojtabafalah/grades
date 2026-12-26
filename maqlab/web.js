// Web twin of Engine.java: same codes, same messages, same relay.
(()=>{
const BASE=window.RELAY||'https://ntfy.sh',ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789',RING=45000,REVEAL=9000;
const newCode=()=>[...crypto.getRandomValues(new Uint32Array(8))].map(n=>ABC[n%ABC.length]).join('');
const clean=s=>{const c=[...String(s).toUpperCase()].filter(x=>ABC.includes(x)).join('');return c.length==8?c:null};
const nameOf=s=>String(s).replace(/[\u0000-\u001f\u007f-\u009f|]/g,' ').trim().slice(0,20);
const enc=s=>btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const dec=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)));
const Q=new URLSearchParams(location.search),KEY='maqlab'+(Q.get('p')||'');
const digits=s=>{const n=[...String(s)].map(c=>{const a='٠١٢٣٤٥٦٧٨٩'.indexOf(c);return a>=0?a:c}).join('').replace(/\D/g,'');return n.length==4?n:null};
let d={};try{d=JSON.parse(localStorage[KEY]||'{}')}catch(e){}
d.num=d.num||String(1000+crypto.getRandomValues(new Uint32Array(1))[0]%9000);
d.code=d.code||newCode();d.name=d.name||'';d.lastId=d.lastId||'';d.contacts=d.contacts||[];d.off=!!d.off;
const save=()=>{try{localStorage[KEY]=JSON.stringify(d)}catch(e){}};save();
const s={st:'idle',phase:'',reason:'',caller:false,live:0,peer:'',id:'',online:false,want:'',wantErr:''};
let timer,es,server=0,lastKey='',wake;const seen=new Set(),find=c=>d.contacts.find(k=>k.code==c);
// sound
const snd=n=>{const a=new Audio(n);a.preload='auto';return a},A={siren:snd('siren.mp3'),radio:snd('radio.mp3'),tada:snd('tada.mp3'),ringback:snd('ringback.mp3')};
A.siren.loop=A.radio.loop=A.ringback.loop=true;
const quiet=()=>{for(const k in A){A[k].pause();A[k].currentTime=0}navigator.vibrate&&navigator.vibrate(0)},play=k=>A[k].play().catch(()=>{});
let buzz;
function changed(){
  const k=s.st+s.phase+s.id;
  if(k!=lastKey){lastKey=k;quiet();clearInterval(buzz);
    if(s.st=='in'){play('siren');const v=()=>navigator.vibrate&&navigator.vibrate([700,350,700]);v();buzz=setInterval(v,2650)}
    if(s.st=='out'&&s.phase=='ringing')play('ringback');
    if(s.st=='live')play('radio');
    if(s.st=='end'&&!s.caller&&s.reason=='prank')play('tada');
    if(s.st=='end'&&s.reason=='missed'){s.st='idle';lastKey=''}
    if(s.st!='idle'&&!wake&&navigator.wakeLock)navigator.wakeLock.request('screen').then(w=>{wake=w;w.onrelease=()=>wake=null}).catch(()=>{});
    if(s.st=='idle'&&wake)wake.release();
  }
  window.render&&render();
}
const set=v=>{s.st=v;changed()},end=r=>{clearTimeout(timer);s.reason=r;set('end')};
const after=(ms,f)=>{clearTimeout(timer);const i=s.id,st=s.st;timer=setTimeout(()=>{if(s.id==i&&s.st==st)f()},ms)};
let q=Promise.resolve();
function send(to,type,id,critical){
  const body=enc([type,d.code,id,d.name].join('|')),fail=r=>{if(critical&&s.id==id&&s.st=='out')end(r)};
  q=q.then(async()=>{for(let i=0;i<3;i++){
    try{const r=await fetch(BASE+'/mqlb-'+to,{method:'POST',body,signal:AbortSignal.timeout&&AbortSignal.timeout(10000)});if(r.ok)return;if(r.status==429)return fail('limit')}catch(e){}
    await new Promise(r=>setTimeout(r,800*(i+1)))}
    fail('net')});
}
function onMsg(t,from,id,nm,age){
  let k=find(from);nm=nameOf(nm);
  if(t=='pair'||t=='paired'){if(t=='paired'){if(!k&&!(s.want&&id==s.want))return;if(id==s.want)s.want=s.wantErr=''}else if(age>600)return;if(!k){d.contacts.push(k={code:from})}k.name=nm;k.linked=true;if(t=='pair')send(from,'paired',id);save();return changed()}
  if(!k)return;
  if(nm&&nm!=k.name){k.name=nm;k.linked=true;save();changed()}
  if(t=='ring'){
    if(age>40||id==s.id)return;if(s.st!='idle'&&s.st!='end')return send(from,'busy',id);
    Object.assign(s,{peer:from,caller:false,id,reason:'',phase:''});set('in');send(from,'ringing',id);after(RING+5000,()=>end('missed'));return}
  if(id!=s.id||from!=s.peer)return;
  if(s.caller){
    if(s.st=='out'){if(t=='ringing'){s.phase=t;changed()}else if(t=='answer'){s.live=Date.now();set('live');after(REVEAL+15000,()=>end('done'))}else if(t=='decline'||t=='busy')end(t)}
    else if(s.st=='live'&&t=='done')end('done');
  }else if(s.st=='in'&&t=='cancel')end('missed');else if(s.st=='live'&&t=='done')end('prank');
}
let beat=0,retry;
function listen(){
  clearTimeout(retry);if(es)es.close();es=null;if(d.off){s.online=false;return changed()}
  es=new EventSource(BASE+'/mqlb-'+d.code+',mqlb-n'+d.num+'/sse?since='+(d.lastId||'12h'));beat=Date.now();
  const tick=e=>{beat=Date.now();try{server=Math.max(server,JSON.parse(e.data).time||0)}catch(x){}if(!s.online){s.online=true;changed()}};
  es.addEventListener('open',tick);es.addEventListener('keepalive',tick);
  es.onmessage=e=>{tick(e);try{const m=JSON.parse(e.data);if(m.event!='message'||seen.has(m.id))return;seen.add(m.id);d.lastId=m.id;save();
    const p=dec(m.message).split('|');if(p.length>=4&&p[1]==clean(p[1])&&p[1]!=d.code)onMsg(p[0],p[1],p[2],p.slice(3).join(' '),server-m.time)}catch(x){}};
  es.onerror=()=>{if(s.online){s.online=false;changed()}if(es)es.close();es=null;clearTimeout(retry);retry=setTimeout(listen,3000)};
}
setInterval(()=>{if(es&&Date.now()-beat>75000)listen()},15000);
addEventListener('online',listen);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!es||Date.now()-beat>50000))listen()});
// iPhone and Chrome only allow sound after a touch: unlock every clip on the first one
addEventListener('pointerup',function u(){removeEventListener('pointerup',u,true);for(const k in A)if(A[k].paused){A[k].muted=true;A[k].play().then(()=>{if(A[k].muted){A[k].pause();A[k].currentTime=0;A[k].muted=false}}).catch(()=>{A[k].muted=false})}},true);
window.B={
  state:()=>{const k=find(s.peer);return JSON.stringify({...s,on:!d.off,notif:true,overlay:true,battery:true,name:d.name,num:d.num,contacts:d.contacts,who:k&&k.name||'صديقك'})},
  name:n=>{d.name=nameOf(n);save();d.contacts.forEach(k=>k.linked&&send(k.code,'name','-'));changed()},
  add:r=>{const n=digits(r);if(!n)return 'الرقم لازم يكون 4 أرقام.';if(n==d.num)return 'هذا رقم تلفونك إنت. اكتب رقم التلفون الثاني.';
    s.want=n;s.wantErr='';send('n'+n,'pair',n);changed();setTimeout(()=>{if(s.want==n){s.want='';s.wantErr=n;changed()}},15000);return ''},
  remove:c=>{d.contacts=d.contacts.filter(k=>k.code!=c);save();changed()},
  call:c=>{if(!find(c)||(s.st!='idle'&&s.st!='end'))return;Object.assign(s,{peer:c,caller:true,id:newCode(),reason:'',phase:'sending'});set('out');send(c,'ring',s.id,true);after(RING,()=>{send(s.peer,'cancel',s.id);end(s.phase=='ringing'?'noanswer':'offline')})},
  answer:()=>{if(s.st!='in')return;send(s.peer,'answer',s.id);s.live=Date.now();set('live');after(REVEAL,()=>{send(s.peer,'done',s.id);end('prank')})},
  hang:()=>{if(s.st=='in'){send(s.peer,'decline',s.id);end('prank')}else if(s.st=='out'){send(s.peer,'cancel',s.id);B.done()}else if(s.st=='live'){send(s.peer,'done',s.id);end(s.caller?'done':'prank')}},
  done:()=>{clearTimeout(timer);set('idle')},
  power:on=>{d.off=!on;save();listen();changed()},
  share:()=>{const t='رقمي بمقلب الشرطة: '+d.num+'\n'+location.origin+location.pathname+'?n='+d.num;if(navigator.share)navigator.share({text:t}).catch(()=>{});else navigator.clipboard&&navigator.clipboard.writeText(t)},
  perm(){}
};
listen();
if(digits(Q.get('n')||'')){const n=digits(Q.get('n'));history.replaceState(null,'',location.pathname);if(n!=d.num)addEventListener('load',()=>B.add(n))}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
