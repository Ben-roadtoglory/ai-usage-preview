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
function setupCalculator() {
  const el = id => document.getElementById(id);
  const percent = el('used'), slider = el('slider'), reset = el('reset');
  function update() {
    const d = new Date(reset.value);
    let error = '';
    if (!percent.validity.valid || !Number.isFinite(percent.valueAsNumber)) error = 'Enter a percentage from 0 to 100, with up to one decimal place.';
    else if (!reset.validity.valid || !Number.isFinite(d.getTime()) || localMinute(d) !== reset.value) error = 'Enter a valid local date and time.';
    const remaining = d.getTime() - Date.now();
    const r = error ? null : reading(percent.valueAsNumber,remaining);
    el('bad').textContent = error;
    el('result').hidden = !r;
    if (!r) return;
    el('left').textContent = remaining > 0 ? r.left + '% left' : 'Check again';
    el('fill').style.width = r.left + '%';
    el('fill').parentNode.hidden = remaining <= 0;
    el('remaining').textContent = r.detail;
  }
  function changed(e) {
    if (e.target === slider) percent.value = slider.value;
    if (e.target === percent && percent.validity.valid) slider.value = percent.value;
    el('mode').textContent = 'Your values';
    update();
  }
  function example() {
    el('mode').textContent = 'Sample values';
    percent.value = slider.value = '26';
    reset.value = localMinute(new Date(Date.now() + 40 * 3600 * 1000));
    update();
  }
  [percent, slider, reset].forEach(control => control.addEventListener('input', changed));
  el('example').addEventListener('click', example);
  example();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  setInterval(() => { if (!document.hidden) update(); }, 10000);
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
