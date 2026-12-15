'use strict';

// The calculator never submits, stores or puts entered values in a URL.
function describeReset(milliseconds) {
  if (milliseconds <= 0) return 'Reset time passed. Check your provider for a new reading.';
  const minutes = Math.ceil(milliseconds / 60000);
  const part = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes / 60) % 24, rest = minutes % 60;
  const parts = [days && part(days, 'day'), hours && part(hours, 'hour'), rest && part(rest, 'minute')];
  return 'Resets in ' + parts.filter(Boolean).join(' ');
}
function reading(used, milliseconds) {
  if (!Number.isFinite(used) || used < 0 || used > 100 || !Number.isFinite(milliseconds)) return null;
  return {left: Math.round((100 - used) * 10) / 10, detail: describeReset(milliseconds)};
}
function localMinute(d) {
  const pad = n => String(n).padStart(2, '0');
  return [String(d.getFullYear()).padStart(4,'0'),pad(d.getMonth()+1),pad(d.getDate())].join('-') + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function insightFor(a,b){
  if (!a || !b) return '';
  if (a.ms<=0 && b.ms<=0) return 'Both reset times passed. Check both readings again.';
  if (a.ms<=0 || b.ms<=0) return 'The '+(a.ms<=0?'weekly':'session')+' reading expired. Check the new value with your provider.';
  if (a.left===0 && b.left===0) return 'Both limits show zero. Each has its own reset time.';
  if (a.left===0 || b.left===0){
    const empty=a.left===0?'weekly':'session';
    const other=a.left===0?'session':'weekly';
    return 'Your '+empty+' limit shows zero. The '+other+' balance applies to a different window. Check again after the '+empty+' reset.';
  }
  if (a.ms===b.ms) return 'These limits reset together. Each percentage belongs to its own window.';
  return 'The '+(a.ms<b.ms?'weekly':'session')+' limit resets first. Both windows have room, but the percentages don’t tell you how many requests will fit.';
}
// Only these public examples can be linked. Each pair is percent used and minutes to reset.
const LIMIT_EXAMPLES = Object.freeze({
  "intro": [
    26,
    2400
  ],
  "both": [
    26,
    2400,
    100,
    28
  ],
  "weeks": [
    100,
    2400,
    16,
    28
  ],
  "split": [
    64,
    90,
    88,
    25
  ],
  "tie": [
    33,
    45,
    88,
    45
  ],
  "zeros": [
    100,
    365,
    100,
    14
  ],
  "partial": [
    42,
    120,
    77,
    -1
  ],
  "round": [
    99.6,
    16
  ],
  "source": [
    81,
    3060
  ],
  "expired": [
    26,
    -1
  ],
  "near": [
    0.4,
    180
  ],
  "sprint": [86,25,65,40],
  "review": [100,42,100,12],
  "past": [42,-8,29,-3]
});

// Work in whole displayed minutes. Never predict a future balance or a request count.
function blockPlan(weekly,session,compare,span) {
  if (![25,60,120,240].includes(span)) return null;
  const values=compare?[weekly,session]:[weekly];
  const rows=values.map((r,i)=>{
    const label=compare?(i?'Session':'Weekly'):'Limit';
    if(!r || !Number.isFinite(r.ms))return {label,phase:'missing'};
    if(r.ms<=0)return {label,phase:'past'};
    const minute=Math.ceil(r.ms/60000);
    const phase=minute>span?'later':minute===span?'end':'inside';
    return {label,minute,phase};
  });
  const resets=rows.filter(r=>r.phase==='inside'||r.phase==='end').sort((a,b)=>a.minute-b.minute);
  const stale=rows.filter(r=>r.phase==='past');
  let note;
  if(rows.some(r=>r.phase==='missing')) note='Complete the highlighted fields to compare reset times.';
  else if(stale.length) {
    const which=stale.length===2?'both readings':compare?'the '+stale[0].label.toLowerCase()+' reading':'your reading';
    note='Check '+which+' again. A past reset time leaves the current balance unknown.';
  } else if(!resets.length) note='No reset in this block. Your balance can still change as you work.';
  else if(resets.length===2) {
    const [first,last]=resets;
    note=first.minute===last.minute
      ? 'Both limits reset together. Check both balances when the time comes.'
      : 'Check the '+first.label.toLowerCase()+' balance first, then the '+last.label.toLowerCase()+' balance after its own reset.';
  } else if(!compare) note='Check your new balance at the reset. This view only compares times.';
  else {
    const next=resets[0].label.toLowerCase();
    const other=next==='weekly'?'session':'weekly';
    note='Recheck the '+next+' balance at its reset. The '+other+' window continues.';
  }
  return {rows,note};
}

function drawBlock(weekly,session,compare,span,now) {
  const plan=blockPlan(weekly,session,compare,span);
  const el=id=>document.getElementById(id);
  const start=new Date(now);
  const timeLabel=(stamp)=>{
    const d=new Date(stamp);
    const rollover=d.toDateString()===start.toDateString()?'':' tomorrow';
    const zone=d.getTimezoneOffset()===start.getTimezoneOffset()?{}:{timeZoneName:'short'};
    return d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',...zone})+rollover;
  };
  el('from-time').textContent='Now · '+timeLabel(now);
  el('to-time').textContent=timeLabel(now+span*60000);
  el('block-second').hidden=!compare;
  plan.rows.forEach(({label,minute,phase},i)=>{
    const lane=el(i?'block-second':'block-first');
    lane.dataset.phase=phase;
    lane.querySelector('b').textContent=label;
    const marker=lane.querySelector('i');
    marker.style.setProperty('--place',(minute?Math.min(100,100*minute/span):0)+'%');
    lane.querySelector('span').textContent=phase==='missing'?'Check entries':phase==='past'?'Time passed':
      phase==='later'?'After this block':phase==='end'?'Resets at the end':'Resets at '+timeLabel(now+minute*60000);
  });
  if(el('block-advice').textContent!==plan.note)el('block-advice').textContent=plan.note;
  el('block').hidden=false;
}

function setupCalculator() {
  const el=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const requested=params.get('example');
  const chosen=Object.hasOwn(LIMIT_EXAMPLES,requested)?requested:(params.get('windows')==='both'?'both':'intro');
  const picker=el('situation');
  picker.value=chosen;
  let compare=LIMIT_EXAMPLES[chosen].length===4;
  const suffixes=['','2'];
  // A displayed local minute can occur twice on a fall-back night. For a sample
  // keep its actual instant. An ambiguous manual entry needs a fresh check.
  const exampleTimes=new Map();
  function fillClock(s,stamp){
    const clock=new Date(stamp-Math.floor(stamp%60000));
    el('reset'+s).value=localMinute(clock);
    exampleTimes.set(s,clock);
  }
  function showReading(s,now){
    const percent=el('used'+s), reset=el('reset'+s);
    const saved=exampleTimes.get(s);
    const d=saved && localMinute(saved)===reset.value?saved:new Date(reset.value);
    let error='';
    if (!percent.validity.valid || !Number.isFinite(percent.valueAsNumber)) error='Enter a percentage from 0 to 100, with up to one decimal place.';
    else if (!reset.validity.valid || !Number.isFinite(d.getTime()) || localMinute(d)!==reset.value) error='Enter a valid local date and time.';
    if (!error && d!==saved) {
      const later=new Date(d.getTime()+4*3600000);
      const shift=later.getTimezoneOffset()-d.getTimezoneOffset();
      if (shift>0 && localMinute(new Date(d.getTime()+shift*60000))===reset.value)
        error='This local time occurs twice when the clocks change. Check your provider after the time change.';
    }
    const ms=d.getTime()-now;
    const r=error?null:reading(percent.valueAsNumber,ms);
    el('bad'+s).textContent=error;
    el('result'+s).hidden=!r;
    if (!r) return null;
    el('left'+s).textContent=ms>0?r.left+'% left':'Check again';
    const bar=el('fill'+s);
    bar.style.width=r.left+'%';bar.parentNode.hidden=ms<=0;
    el('remaining'+s).textContent=r.detail;
    const hint=el('widget-hint'+s);
    const tiny=r.left>0 && r.left<1, high=r.left>99 && r.left<100;
    hint.hidden=ms<=0 || (!tiny && !high);
    hint.textContent=hint.hidden?'':'The widget shows '+(tiny?'<1%':'>99%')+'.';
    return {...r,ms};
  }
  let span=60;
  const spanButtons=Array.from(el('block').querySelectorAll('[data-span]'));
  function setSpan(value) {
    span=value;
    for(const button of spanButtons) button.setAttribute('aria-pressed',String(+button.dataset.span===span));
  }
  for(const button of spanButtons)button.addEventListener('click',()=>{
    setSpan(+button.dataset.span);
    update();
  });
  function update(){
    const now=Date.now();
    const weekly=showReading('',now);
    const session=compare?showReading('2',now):null;
    if (!compare) el('result2').hidden=true;
    drawBlock(weekly,session,compare,span,now);
    const msg=insightFor(weekly,session);
    el('insight').textContent=msg;el('insight').hidden=!msg;
  }
  function mode(both){
    compare=both;
    el('two').setAttribute('aria-pressed',String(compare));
    el('one').setAttribute('aria-pressed',String(!compare));
    for (const id of ['first-period','weekly-label','second-window']) el(id).hidden=!compare;
    el('comparison').classList.toggle('duo',compare);
    document.querySelector('label[for=used]').textContent=compare?'Weekly used':'Percentage used';
    document.querySelector('label[for=reset]').textContent=compare?'Weekly reset':'Local reset time';
    el('slider').setAttribute('aria-label',compare?'Adjust weekly percentage used':'Adjust percentage used');
    update();
  }
  const originalHelp=el('sample-info').textContent;
  let copyTimer=0;
  function example(){
    const values=LIMIT_EXAMPLES[picker.value];
    const [used,minutes,other=100,delay=28]=values;
    const now=Date.now();
    el('mode').textContent='Sample values';
    el('used').value=el('slider').value=String(used);
    fillClock('',now+minutes*60000);
    el('used2').value=el('slider2').value=String(other);
    fillClock('2',now+delay*60000);
    el('sample-info').textContent=originalHelp;
    setSpan(picker.value==='sprint'?25:60);
    mode(values.length===4);
  }
  picker.addEventListener('change',()=>{
    example();
    if (window.matchMedia('(max-width:790px)').matches){
      el('window-tool').scrollIntoView({block:'start',behavior:'instant'});
    }
  });
  el('copy-case').addEventListener('click',async()=>{
    const key=picker.value;
    if (!Object.hasOwn(LIMIT_EXAMPLES,key)) return;
    const link=new URL('./',location.href);
    link.searchParams.set('example',key);
    link.hash='calculator';
    clearTimeout(copyTimer);
    try{
      await navigator.clipboard.writeText(link.href);
      if(picker.value!==key)return;
      el('sample-info').textContent='Sample link copied. Your entries stay private.';
      copyTimer=setTimeout(()=>{el('sample-info').textContent=originalHelp},4200);
    }catch{
      if(picker.value===key)el('sample-info').textContent=link.href;
    }
  });
  for(const s of suffixes) {
    const percent=el('used'+s),slider=el('slider'+s),reset=el('reset'+s);
    for (const field of [percent,slider,reset]) field.addEventListener('input',()=>{
      if (field===reset)exampleTimes.delete(s);
      if (field===slider) percent.value=slider.value;
      if (field===percent && percent.validity.valid) slider.value=percent.value;
      el('mode').textContent='Your values';update();
    });
  }
  el('example').addEventListener('click',example);
  el('one').addEventListener('click',()=>mode(false));
  el('two').addEventListener('click',()=>mode(true));
  example();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) update()});
  setInterval(()=>{if(!document.hidden) update()},10000);
}
function setupGallery() {
  const el = id => document.getElementById(id);
  const list = [
    ['Small',230,'Six providers with their remaining percentages'],
    ['Medium',470,'ChatGPT and Claude usage statistics compared side by side'],
    ['Large',330,'Six detailed allowance cards'],
    ['Inline',285,'A short inline allowance for the date row'],
    ['Circular',114,'A circular gauge showing remaining usage'],
    ['Rectangular',268,'A reset countdown, peak day and streak']
  ];
  let index = 1, timer;
  const screenBtns=[el('home'),el('lock')];
  const sizes=Array.from(document.querySelectorAll('.sizes button'));
  const selected=[1,5];
  function present(i,record) {
    index = i;
    const group = i < 3 ? 0 : 1;
    selected[group]=i;
    const [name,width,alt]=list[i];
    const file=name.toLowerCase();
    const preview=el('preview');
    preview.src=file+'.png';
    preview.width=width;
    preview.alt=alt+' with sample data';
    screenBtns.forEach((button,n) => button.setAttribute('aria-pressed',String(n===group)));
    sizes.forEach((button,n)=>{
      button.textContent=list[n+group*3][0];
      button.setAttribute('aria-pressed',String(i===n+group*3));
    });
    el('caption').textContent = screenBtns[group].textContent + ' · ' + name + ' · Sample readings';
    el('shared').textContent = '';
    if (record) {
      const url=new URL(location.href);
      url.searchParams.set('layout', file);
      if (url.hash !== '#widgets') url.hash='';
      history.replaceState(null, '', url);
    }
  }
  screenBtns.forEach((b,n)=>b.addEventListener('click',()=>present(selected[n],true)));
  sizes.forEach((b,n)=>b.addEventListener('click',()=>present(n+(index<3?0:3),true)));
  const requested=new URLSearchParams(location.search).get('layout');
  const first=list.findIndex(item=>item[0].toLowerCase()===requested);
  present(first < 0 ? 1 : first,false);
  el('share').addEventListener('click',async()=>{
    const url=new URL('./',location.href);
    url.searchParams.set('layout',list[index][0].toLowerCase());
    url.hash='widgets';
    clearTimeout(timer);
    let message;
    try {
      if (navigator.share) {
        await navigator.share({title:'AI Usage for iPhone',text:'Try the '+list[index][0].toLowerCase()+' widget layout.',url:url.href});
        return;
      }
      await navigator.clipboard.writeText(url.href);
      message = 'Layout link copied';
    } catch(e) {
      if (e.name==='AbortError') return;
      message = url.href;
    }
    el('shared').textContent = message;
    timer=setTimeout(()=>{ el('shared').textContent=''; },message===url.href?20000:2600);
  });
}
if (typeof document !== 'undefined') {
  setupGallery();
  setupCalculator();
  const dialog = document.getElementById('cinema');
  const movie = dialog.querySelector('video');
  document.getElementById('tour').addEventListener('click', () => {
    dialog.showModal();
    movie.currentTime = 0;
    movie.play().catch(() => { /* Native controls remain available. */ });
  });
  dialog.addEventListener('close', () => movie.pause());
}
