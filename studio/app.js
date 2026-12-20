const $=id=>document.getElementById(id);
const glyphs={
  trace:'M2 12h5l3-8 4 16 3-8h5',
  folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  flow:'M3 3h6v6H3zM15 15h6v6h-6zM9 6h6a3 3 0 1 1 0 6H9a3 3 0 1 0 0 6h6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  browser:'M3 4h18v16H3zM3 9h18M6 6.5h.1M9 6.5h.1',
  save:'M5 3h14v18l-7-5-7 5z',
  stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  chart:'M4 20h16M6 15v-5M12 15V4M18 15V8',
  sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon:'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10z',
  cursor:'M4 4l6 16 3-7 7-3zM13 13l7 7',
  file:'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h4'
};
function icon(key){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('class','icon');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',glyphs[key]);
  svg.append(path);
  return svg;
}
for(const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));
function openWorkspace(key){
  const tabs={traces:['traceTab',document.querySelector('main')],project:['projectTab',$('project')],workflows:['flowTab',$('flows')]};
  if(!Object.hasOwn(tabs,key)) key='traces';
  for(const [name,[id,panel]] of Object.entries(tabs)){
    panel.hidden=name!==key;
    $(id).setAttribute('aria-pressed',String(name===key));
    $(id).onclick=()=>{location.hash=name;};
  }
  document.title='ReproLab · '+$(tabs[key][0]).textContent;
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',()=>openWorkspace(location.hash.slice(1)));
openWorkspace(location.hash.slice(1));
for(const button of document.querySelectorAll('[data-jump]')) button.onclick=()=>{
  const target=$(button.dataset.jump);
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
};
let selected,items=[],active,timer;
const targets=new Map();
const node=(tag,text,cls)=>{
  const el=document.createElement(tag);
  if(text!=null) el.textContent=text;
  if(cls) el.className=cls;
  return el;
};
function error(e){
  $('message').hidden=!e;
  $('message').textContent=e?.message || '';
}
async function api(path,body){
  const res=await fetch(path,{headers:{'X-ReproLab':'studio'},method:body===undefined?'GET':'POST',body});
  if(!res.ok) throw new Error((await res.json()).error);
  return res;
}
function library(){
  const root=$('library');
  root.replaceChildren();
  $('count').textContent=items.length;
  for(const item of items.filter(i=>i.name.toLowerCase().includes($('search').value.toLowerCase()))){
    const b=node('button');
    b.append(icon(item.demo?'trace':'file'),node('span',item.name));
    b.title=item.name;
    b.setAttribute('aria-pressed',item.id===selected);
    b.append(node('small',item.job?.status || (item.demo?'Built-in example':'Open preview')));
    b.onclick=()=>choose(item.id).catch(error);
    root.append(b);
  }
  if(!root.children.length) root.append(node('p','No matching traces.'));
}
async function download(job,type){
  const res=await api('/export?id='+job.id+'&type='+type);
  const a=node('a');
  a.href=URL.createObjectURL(await res.blob());
  a.download='repro-'+job.id.slice(0,8)+'.'+type;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function render(){
  const item=items.find(i=>i.id===selected);
  if(!item) return;
  const job=item.job || {};
  $('kind').textContent=item.demo?'BUILT-IN EXAMPLE':'PLAYWRIGHT TRACE';
  $('name').textContent=item.name;
  $('status').textContent=job.status || 'Ready';
  $('status').className=job.status || '';
  $('description').textContent=job.status==='Preview' ?
    (item.demo || job.sample?'Simulate an older search result arriving after the newest one. ReproLab starts and stops the sample app for you.':'Enter the local origin of the app that produced this recording to try alternate response orders.') :
    job.note || 'Preparing the investigation…';
  const needsURL=!item.demo && !job.sample && !!item.job;
  $('url').hidden=!needsURL;
  $('url').required=needsURL;
  $('url').disabled=!needsURL;
  $('actions').hidden=job.status==='Skipped';
  $('actions').style.display=job.status==='Skipped'?'none':'flex';
  $('run').textContent=item.demo?'▶  Run demo':job.sample?'▶  Reproduce sample':!item.job?'Preview trace':'▶  Reproduce';
  $('run').disabled=!!active;
  $('phase').textContent=job.phase || (active?'Another trace is running.':'');
  $('stats').replaceChildren();
  for(const [label,value,key] of [['Actions',job.actions,'cursor'],['Requests',job.requests?.length,'trace'],['Orders',job.orders,'flow']]){
    const card=node('div');
    card.append(icon(key),node('strong',value??'—'),node('small',label));
    $('stats').append(card);
  }
  const requests=job.requests || [];
  const end=Math.max(0,...requests.map(r=>r.start+r.duration));
  $('requestTitle').lastChild.textContent=end?'Request timeline':'Requests';
  $('timing').textContent=end?'Recorded · '+Math.round(end)+' ms':'Delivery controlled by replay';
  $('requests').replaceChildren();
  requests.forEach((r,i)=>{
    const row=node('div',null,'row');
    row.append(node('small',i,'requestId'),node('b','GET','method'),node('span',r.path));
    if(item.demo) row.append(node('small',i?'Newer search':'Earlier search'));
    if(end){
      const track=node('i'),bar=node('em');
      bar.style.left=r.start/end*100+'%';
      bar.style.width=r.duration/end*100+'%';
      track.append(bar);
      row.append(track,node('small',Math.round(r.duration)+' ms'));
    }
    $('requests').append(row);
  });
  const results=job.results || [];
  $('done').textContent=results.length+' / '+(job.orders??'—')+' tested';
  $('trials').replaceChildren();
  const orders=results.length?results:job.orders===2&&job.status==='Preview'?
    [{order:[0,1],status:'Pending'},{order:[1,0],status:'Pending'}]:[];
  for(const trial of orders){
    const row=node('div',null,'row');
    const sequence=node('span',null,'sequence');
    for(const [i,n] of trial.order.entries()){
      if(i) sequence.append('→');
      sequence.append(node('small',n,'requestId'));
    }
    row.append(sequence,node('b',trial.status,trial.status));
    if(trial.reason){
      row.style.flexWrap='wrap';
      const reason=node('small',trial.reason);
      reason.style.width='100%';
      row.append(reason);
    }
    $('trials').append(row);
  }
  if(!orders.length) $('trials').append(node('p',job.status==='Skipped'?'No shared request window.':'No completed experiments yet.'));
  $('exports').replaceChildren();
  for(const [type,label] of [['html','↓ HTML report'],['spec.mjs','↓ Playwright test'],['issue.md','↓ Issue draft']]){
    if(type==='html'?!job.hasReport:job.status!=='Reproduced') continue;
    const button=node('button',label);
    button.onclick=()=>download(job,type).catch(error);
    $('exports').append(button);
  }
}
async function refresh(){
  clearTimeout(timer);
  const state=await (await api('/state')).json();
  items=state.items;
  active=state.active;
  selected??=items[0].id;
  library();
  render();
  if(active) timer=setTimeout(()=>refresh().catch(error),450);
}
async function start(url){
  error();
  $('run').disabled=true;
  try{
    await api('/run?'+new URLSearchParams({id:selected,url}),'');
  } finally { await refresh(); }
}
async function choose(id){
  selected=id;
  error();
  $('url').value=targets.get(id)||'';
  library();
  render();
  if(!active && !items.find(i=>i.id===id).job) await start('');
}
$('actions').onsubmit=e=>{
  e.preventDefault();
  const item=items.find(i=>i.id===selected);
  const value=$('url').value.trim();
  const demo=item.demo || item.job?.sample;
  if(!demo && !value && item.job) return error(new Error('Enter the running app URL.'));
  targets.set(selected,value);
  start(demo?'demo':value).catch(error);
};
$('search').oninput=library;
async function upload(file){
  if(!file) return;
  if(file.size>32*1024*1024 || !/\.zip$/i.test(file.name)) throw new Error('Choose a Playwright ZIP up to 32 MiB.');
  const {id}=await (await api('/upload?name='+encodeURIComponent(file.name),file)).json();
  $('search').value='';
  await refresh();
  await choose(id);
}
$('drop').onclick=()=>$('file').click();
$('file').onchange=()=>{upload($('file').files[0]).catch(error);$('file').value='';};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over');};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');upload(e.dataTransfer.files[0]).catch(error);};
function theme(light){
  document.documentElement.classList.toggle('light',light);
  $('theme').title=light?'Dark mode':'Light mode';
  $('theme').setAttribute('aria-label',$('theme').title);
  $('theme').replaceChildren(icon(light?'moon':'sun'));
  localStorage.setItem('light',String(light));
}
$('theme').onclick=()=>theme(!document.documentElement.classList.contains('light'));
theme(localStorage.getItem('light')==='true');
refresh().then(()=>choose(selected)).catch(error);
