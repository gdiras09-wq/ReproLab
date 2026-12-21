const el=id=>document.getElementById(id);
let copyTimer;
const originalHint=el('copied').textContent;
el('install').onclick=async()=>{
  clearTimeout(copyTimer);
  try{
    await navigator.clipboard.writeText(el('install').querySelector('code').textContent);
    el('install').querySelector('use').setAttribute('href','#check');
    el('copied').textContent='Copied. Paste into your terminal to start ReproLab.';
  }catch{
    const range=document.createRange();
    range.selectNodeContents(el('install').querySelector('code'));
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    el('copied').textContent='Copy the selected command with Ctrl+C or ⌘C.';
  }
  copyTimer=setTimeout(()=>{
    el('copied').textContent=originalHint;
    el('install').querySelector('use').setAttribute('href','#copy');
  },3500);
};

const replies=[{text:'cat',style:'older'},{text:'cats',style:'newer'}];
let reversed=true;
let frame;
function render(index,complete){
  const reply=replies[index];
  el('actual').className=reply?.style||'';
  el('actual').querySelector('span').textContent=reply?.text||'…';
  el('verdict').className=!complete?'pending':index===1?'pass':'';
  el('verdict').textContent=!complete?'Running':index===1?'Pass':'Mismatch';
  el('reason').textContent=!complete?'Each response replaces the current search result.':
    index===1?'The latest search arrived last. The result stayed “cats”.':
      'The older response arrived last and overwrote “cats”.';
}
function position(index,fraction){
  const path=el(index?'second':'first');
  const point=path.getPointAtLength(path.getTotalLength()*fraction);
  const dot=el(index?'dot2':'dot1');
  dot.setAttribute('cx',point.x);
  dot.setAttribute('cy',point.y);
}
function play(reverse){
  cancelAnimationFrame(frame);
  reversed=reverse;
  el('normal').setAttribute('aria-pressed',String(!reverse));
  el('reversed').setAttribute('aria-pressed',String(reverse));
  const order=reverse?[1,0]:[0,1];
  order.forEach((index,slot)=>{
    const label=el('arrivals').children[slot];
    label.className=replies[index].style;
    label.textContent=replies[index].text;
    const start=index?84:16,end=slot?84:16;
    const path='M0 '+start+' H62 C155 '+start+' 145 '+end+' 238 '+end+' H300';
    el(index?'second':'first').setAttribute('d',path);
    if(index) el('gap').setAttribute('d',path);
  });
  const finish=()=>{
    position(0,.25);
    position(1,.75);
    render(order[1],true);
  };
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  const start=performance.now();
  let firstArrived=false;
  render(null,false);
  function tick(now){
    const elapsed=now-start;
    for(const [slot,index] of order.entries()){
      const delay=index*220;
      position(index,Math.max(0,Math.min(1,(elapsed-delay)/((slot?1850:1050)-delay))));
    }
    if(elapsed>=1850) return finish();
    if(elapsed>=1050&&!firstArrived){
      firstArrived=true;
      render(order[0],false);
    }
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
position(0,.25);
position(1,.75);
el('normal').onclick=()=>play(false);
el('reversed').onclick=()=>play(true);
el('play').onclick=()=>play(reversed);

const views={
  trace:['search-result','Compare delivery orders and export a failing Playwright test with a Markdown issue draft.','Search demo showing one pass and one mismatch.'],
  project:['project-check','Inspect a local page at three screen sizes and compare saved reports.','Local page checks and report comparison.'],
  workflow:['workflow','Build a test plan from detected controls, replay it and compare screenshots.','A five-step workflow with two passing outcomes.']
};
for(const button of document.querySelectorAll('[data-view]')){
  button.onclick=()=>{
    for(const item of document.querySelectorAll('[data-view]')) item.setAttribute('aria-pressed',String(item===button));
    const [file,description,alt]=views[button.dataset.view];
    const link=el('screen'),image=link.querySelector('img');
    link.href=image.src='./'+file+'.png';
    image.alt=alt+' Open full screenshot.';
    link.scrollTop=0;
    el('caption').textContent=description;
  };
}
