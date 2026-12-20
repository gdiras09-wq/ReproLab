const status=$('discoveryStatus'),results=$('discoveryResults'),list=$('suggestions');
const selectedTests=()=>Array.from(list.querySelectorAll('input:checked'),el=>Number(el.value));
let snapshot,startingPage,catalog;
function pageKey(url){
  try{return new URL(url).href;}catch{return '';}
}
function showBlocks(parent,report){
  if(report.workerBlocked) parent.append(node('p','Service worker registration was blocked. Discovery may miss controls on this page.','summary-note'));
  if(!report.blocked) return;
  const details=node('details');
  details.append(node('summary','Why requests were blocked'));
  for(const [reason,count] of Object.entries(report.blockReasons||{}))
    details.append(node('p',count+' × '+reason));
  details.append(node('small','Blocks can affect results. Counts alone do not explain a failure.'));
  parent.append(details);
}
function pairHint(step){
  step.querySelector('.pairHint')?.remove();
  if(!snapshot || snapshot.page!==pageKey($('flowUrl').value) || step.children[0].value!=='click') return;
  const test=snapshot.tests.find(t=>t.css===step.children[2].value);
  if(!test) return;
  const next=step.nextElementSibling;
  const path=next?.children[0].value==='path'?next.children[2]:null;
  let hint='Button destination unknown. Choose the expected text or path manually.';
  if(test.path){
    hint='Link destination '+test.path;
    if(path?.value && path.value!==test.path) hint+=' · Expected path differs. Check for a redirect.';
  }
  step.append(node('small',hint,'pairHint'));
}
function pairLink(step,test){
  const next=step.nextElementSibling;
  if(next?.children[0].value==='path'){
    const field=next.children[2];
    if(!field.value || field.dataset.paired==='yes'){
      field.value=test.path||'';
      field.dataset.paired='yes';
    }
  }
  pairHint(step);
}
function formChecks(form){
  return snapshot.tests.filter(t=>t.kind==='fields' && t.formIndex===form.formIndex)
    .sort((a,b)=>Number(b.action==='required')-Number(a.action==='required'));
}
function previewPlan(){
  const test=snapshot?.tests[$('linkPlan').value];
  if(!test) return;
  const fields=test.kind==='forms'?formChecks(test):[];
  $('planPreview').textContent=test.path?'Click the link and expect '+test.path:
    'Check form visibility and '+Math.min(fields.length,19)+' of '+fields.length+
    ' discovered fields. Required fields use an empty copy. Other fields get visibility checks. No submission or password checks.';
}
$('linkPlan').onchange=previewPlan;
function refreshTargets(){
  const matches=snapshot && snapshot.page===pageKey($('flowUrl').value);
  const links=matches?snapshot.tests.filter(t=>t.path && t.path.length<=400):[];
  const forms=matches?snapshot.tests.filter(t=>t.kind==='forms' && t.formIndex>=0):[];
  $('generator').hidden=!links.length&&!forms.length;
  $('linkPlan').replaceChildren(...links.map(t=>new Option(t.label+' · '+t.path,t.id)),
    ...forms.map(t=>new Option('Form checks · '+t.label+' · '+t.css,t.id)));
  previewPlan();
  $('targetHint').textContent=!snapshot?'Discover a page above to pick controls, or enter selectors manually.':
    matches?'Pick a starting-page control in each step. Review the selector before running. Click steps activate controls.':
    'Starting URL differs from discovery. Match the URLs to use discovered controls.';
  for(const step of $('steps').children){step.updateTargets();pairHint(step);}
}
$('generatePlan').onclick=()=>{
  const test=snapshot?.tests[$('linkPlan').value];
  if(!test || snapshot.page!==pageKey($('flowUrl').value)) return;
  if([...$('steps').querySelectorAll('input')].some(el=>el.value) &&
    !confirm('Replace current steps and their values with this workflow?')) return;
  $('steps').replaceChildren();
  if(test.kind==='forms'){
    for(const item of [test,...formChecks(test).slice(0,19)]){
      addStep(item.action==='required'?'required':'visible');
      $('steps').lastElementChild.children[2].value=item.css;
    }
    $('steps').firstElementChild.scrollIntoView({block:'center'});
    return;
  }
  addStep('click');
  addStep('path');
  const step=$('steps').firstElementChild;
  step.children[2].value=test.css;
  pairLink(step,test);
  step.scrollIntoView({block:'center'});
};
$('flowUrl').oninput=refreshTargets;
function selection(){
  const count=selectedTests().length;
  $('selection').textContent=count+' selected · 12 maximum';
  $('runTests').disabled=!count || count>12 || !$('reviewTests').checked;
}
function resetDiscovery(){
  snapshot=startingPage=catalog=null;
  $('pageScan').hidden=true;
  $('pageLinks').replaceChildren();
  $('scanStatus').textContent='';
  refreshTargets();
  $('discoveryBody').hidden=true;
  $('reviewTests').checked=false;
  status.textContent='';
  $('discoveryBlocks').replaceChildren();
  results.replaceChildren();
  list.replaceChildren();
}
$('discoveryUrl').oninput=resetDiscovery;
list.onchange=()=>{$('reviewTests').checked=false;selection();};
$('reviewTests').onchange=selection;
function busy(value){
  $('discoveryUrl').disabled=$('discoverBtn').disabled=$('reviewTests').disabled=value;
  for(const input of document.querySelectorAll('#suggestions input,#suggestions button,#pageLinks input')) input.disabled=value;
  $('scanPages').disabled=value || !pageIds().length || pageIds().length>5;
  if(value) $('runTests').disabled=true;
  else selection();
}
const descriptions={navigate:'Click link and verify destination',ready:'Check click readiness without clicking',visible:'Check visibility',required:'Test empty-field validation on a copy'};
const pageIds=()=>Array.from($('pageLinks').querySelectorAll('input:checked'),box=>Number(box.value));
$('pageLinks').onchange=()=>{
  const n=pageIds().length;
  $('scanPages').disabled=!n||n>5;
  $('scanStatus').textContent=n+' selected · 5 maximum';
};
function offerPages(tests){
  const paths=new Set();
  for(const t of tests){
    if(!t.path||paths.has(t.path)) continue;
    paths.add(t.path);
    const label=node('label'),box=node('input');
    box.type='checkbox';
    box.value=t.id;
    label.append(box,node('span',t.label+' · '+t.path));
    $('pageLinks').append(label);
  }
  $('pageScan').hidden=!paths.size;
}
function renderPage(data,grouped){
  if(grouped){
    const group=node('div',null,'pageGroup');
    group.append(node('strong',data.path||new URL(startingPage.page).pathname));
    list.append(group);
    if(data.error){
      group.append(node('p',data.error,'Mismatch'));
      return;
    }
    group.append(node('small',data.tests.length+' checks · '+data.blocked+' blocked requests'));
    if(data.path) showBlocks(group,data);
    const use=node('button','Use in Test Plan');
    use.type='button';
    use.onclick=()=>{
      const url=data.path?new URL(data.path,startingPage.page).href:startingPage.page;
      if(pageKey($('flowUrl').value)!==url){
        if([...$('steps').querySelectorAll('input')].some(el=>el.value) &&
          !confirm('Clear existing steps and values to switch the starting page?')) return;
        $('steps').replaceChildren();
        addStep('click');
        addStep('path');
      }
      snapshot={page:url,tests:data.tests.map((t,id)=>({...t,id}))};
      $('flowUrl').value=url;
      $('confirmPlan').checked=false;
      refreshTargets();
      $('flowUrl').focus();
    };
    group.append(use);
  }
  for(const test of data.tests){
    const label=node('label'),box=node('input'),body=node('span');
    box.type='checkbox';
    box.value=test.id;
    body.append(node('strong',(test.id+1)+'. '+test.label),node('small',descriptions[test.action]+(test.path?' → '+test.path:'')),node('code',test.css));
    label.append(box,body);
    list.append(label);
  }
}
$('scanPages').onclick=async()=>{
  const ids=pageIds();
  if(!ids.length||ids.length>5) return;
  busy(true);
  $('reviewTests').checked=false;
  $('scanStatus').textContent='Scanning '+ids.length+' linked pages…';
  try{
    const {id,pages}=await (await api('/discover-pages',JSON.stringify({id:catalog.id,ids}))).json();
    const loaded=pages.filter(p=>!p.error);
    catalog={id,tests:[...startingPage.tests,...loaded.flatMap(p=>p.tests)]};
    results.replaceChildren();
    list.replaceChildren();
    snapshot=startingPage;
    refreshTargets();
    renderPage(startingPage,true);
    for(const page of pages) renderPage(page,true);
    $('scanStatus').textContent=loaded.length+' / '+pages.length+' linked pages loaded · '+catalog.tests.length+' checks including starting page. Select checks below.';
  }catch(err){$('scanStatus').textContent=err.message;}
  finally{busy(false);}
};
$('discoverForm').onsubmit=async e=>{
  e.preventDefault();
  resetDiscovery();
  let url=$('discoveryUrl').value.trim();
  if(/^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(url)) url='http://'+url;
  busy(true);
  status.textContent='Looking for controls in a fresh browser…';
  try{
    snapshot=await (await api('/discover',JSON.stringify({url}))).json();
    snapshot.page=pageKey(url);
    if(!$('flowUrl').value){
      $('flowUrl').value=url;
      $('confirmPlan').checked=false;
    }
    refreshTargets();
    const {counts,tests,blocked}=snapshot;
    showBlocks($('discoveryBlocks'),snapshot);
    status.textContent=Object.entries(counts).map(([name,n])=>n+' '+name).join(' · ')+
      ' — '+tests.length+' suggested tests (up to 80) · '+blocked+' requests blocked';
    startingPage=catalog=snapshot;
    offerPages(tests);
    renderPage(snapshot,false);
    $('discoveryBody').hidden=!tests.length;
    if(!tests.length) results.textContent=snapshot.workerBlocked?'Discovery incomplete. Compare this page in a normal browser.':'No supported controls found. Try another page or build a custom plan below.';
  }catch(err){status.textContent=err.message;}
  finally{busy(false);}
};
$('runTests').onclick=async()=>{
  const ids=selectedTests();
  if(!snapshot || !$('reviewTests').checked || !ids.length || ids.length>12) return;
  busy(true);
  $('reviewTests').checked=false;
  results.textContent='Running '+ids.length+' independent checks…';
  try{
    const report=await (await api('/run-tests',JSON.stringify({id:catalog.id,ids,reviewed:true}))).json();
    results.replaceChildren(node('h2',report.passed+' / '+report.planned+' checks passed · '+report.percent+'%'));
    for(const r of report.rows){
      const row=node('div',null,'row');
      const test=catalog.tests[r.index];
      row.append(node('span',(r.index+1)+'. '+test.label+' · '+(test.pagePath||new URL(startingPage.page).pathname)),node('b',r.status,r.status==='Passed'?'Pass':'Mismatch'));
      if(r.note) row.append(node('small',r.note));
      results.append(row);
    }
    results.append(node('p',report.blocked+' blocked requests · '+report.exceptions+' page exceptions'));
    showBlocks(results,report);
    const button=node('button','Download test PDF');
    button.onclick=()=>download(report,'pdf').catch(err=>results.append(node('p',err.message)));
    results.append(button);
  }catch(err){results.textContent=err.message;}
  finally{busy(false);}
};

const types={visit:'Open path',click:'Click button or link',fill:'Fill field',text:'Expect text',path:'Expect path',visible:'Expect visible',required:'Expect required field'};
function addStep(action){
  const step=node('div',null,'step');
  const select=node('select');
  select.setAttribute('aria-label','Action');
  for(const [key,label] of Object.entries(types)) select.add(new Option(label,key));
  select.value=action;
  const remove=node('button','Remove');
  remove.type='button';
  remove.onclick=()=>{step.remove();$('addStep').disabled=false;$('confirmPlan').checked=false;refreshTargets();};
  const target=node('input'),value=node('input');
  target.required=true;
  target.maxLength=400;
  value.maxLength=500;
  target.autocomplete=value.autocomplete='off';
  target.oninput=()=>{
    delete target.dataset.paired;
    pairHint(step);
    if(step.previousElementSibling) pairHint(step.previousElementSibling);
  };
  step.updateTargets=()=>{
    step.querySelector('.picker')?.remove();
    if(!snapshot || snapshot.page!==pageKey($('flowUrl').value)) return;
    const path=['visit','path'].includes(select.value);
    const choices=snapshot.tests.filter(test=>{
      if(path) return test.path;
      if(select.value==='visible') return true;
      if(select.value==='required') return test.action==='required';
      if(select.value==='fill') return test.fillable;
      if(select.value==='click') return ['buttons','links'].includes(test.kind);
      return ['links','buttons','forms'].includes(test.kind);
    });
    if(!choices.length) return;
    const picker=node('select',null,'picker');
    picker.setAttribute('aria-label','Discovered target');
    picker.add(new Option(path?'Choose a discovered path':'Choose a discovered control',''));
    for(const test of choices) picker.add(new Option((test.id+1)+'. '+test.label+(test.path?' · '+test.path:''),path?test.path:test.css));
    picker.onchange=()=>{
      if(!picker.value) return;
      target.value=picker.value;
      delete target.dataset.paired;
      if(select.value==='click') pairLink(step,choices[picker.selectedIndex-1]);
      else if(step.previousElementSibling) pairHint(step.previousElementSibling);
      picker.selectedIndex=0;
      $('confirmPlan').checked=false;
    };
    step.append(picker);
  };
  select.onchange=()=>{
    if(step.querySelector('.pairHint')) pairLink(step,{});
    target.value=value.value='';
    delete target.dataset.paired;
    $('confirmPlan').checked=false;
    const path=['visit','path'].includes(select.value);
    target.placeholder=path?'/students':'CSS selector, e.g. #search';
    target.setAttribute('aria-label',path?'Page path':'CSS selector');
    value.hidden=!['fill','text'].includes(select.value);
    value.disabled=value.hidden;
    value.required=select.value==='text';
    value.placeholder=value.required?'Expected visible text':'Test value';
    value.setAttribute('aria-label',value.placeholder);
    step.updateTargets();
    pairHint(step);
    if(step.previousElementSibling) pairHint(step.previousElementSibling);
  };
  step.append(select,remove,target,value);
  select.onchange();
  $('steps').append(step);
  $('addStep').disabled=$('steps').children.length>=20;
  $('confirmPlan').checked=false;
}
$('addStep').onclick=()=>addStep('click');
addStep('click');
addStep('path');
$('plan').oninput=e=>{if(e.target!==$('confirmPlan')) $('confirmPlan').checked=false;};

const root=$('workflowResults');
const urls=[];
async function display(r){
  root.replaceChildren(node('h2',r.passed+' / '+r.planned+' outcomes passed · '+r.percent+'%'),
    node('p','Skipped outcomes count as unverified. Actions are excluded.'));
  for(const [i,step] of r.rows.entries()){
    const line=node('div',null,'row');
    line.append(node('span',(i+1)+'. '+types[step.action]),node('b',step.status,step.status==='Passed'?'Pass':step.status==='Failed'?'Mismatch':''));
    if(step.note) line.append(node('small',step.diagnostic||step.note));
    root.append(line);
  }
  root.append(node('p',r.blocked+' blocked requests · '+r.exceptions+' page exceptions'));
  showBlocks(root,r);
  const pdf=node('button','Download PDF');
  pdf.onclick=()=>download(r,'pdf').catch(e=>root.append(node('p',e.message)));
  root.append(pdf);
  if(!r.visual) return;
  root.append(node('h2','Visual comparison'),node('p',r.visual.message));
  if(r.visual.skipped) return;
  for(const [label,id] of [['Baseline',r.visual.baseId],['Current',r.id]]){
    if(!id) continue;
    const res=await api('/export?id='+id+'&type=png');
    const image=node('img');
    image.alt=label+' screenshot';
    image.src=URL.createObjectURL(new Blob([await res.arrayBuffer()],{type:'image/png'}));
    urls.push(image.src);
    root.append(node('p',label),image);
  }
}
function currentPlan(){
  const steps=Array.from($('steps').children,step=>{
    const [select,,target,value]=step.children;
    return {action:select.value,target:target.value.trim(),value:value.disabled?'':value.value};
  });
  return {url:$('flowUrl').value,steps,visual:$('visual').checked};
}
const saved=$('planList'),message=$('planMessage');
async function command(op,data={}){
  return (await api('/plans',JSON.stringify({op,...data}))).json();
}
function enableSaved(){
  for(const id of ['loadPlan','copyPlan','deletePlan','exportPlan']) $(id).disabled=!saved.value;
}
saved.onchange=enableSaved;
async function reloadPlans(id){
  const items=await command('list');
  saved.replaceChildren(new Option(items.length?'Choose a saved plan':'No saved plans',''),
    ...items.map(item=>new Option(item.name,item.id)));
  saved.value=id||'';
  enableSaved();
}
async function manage(task){
  $('savedPlans').disabled=true;
  $('runFlow').disabled=true;
  message.textContent='';
  try{await task();}
  catch(err){message.textContent=err.message;}
  finally{$('savedPlans').disabled=false;$('runFlow').disabled=false;}
}
function restore(plan){
  if(currentPlan().steps.some(s=>s.target||s.value) && !confirm('Replace the current steps and input values?')) return;
  $('flowUrl').value=plan.url;
  $('planName').value=plan.name;
  $('visual').checked=plan.visual;
  $('steps').replaceChildren();
  for(const item of plan.steps){
    addStep(item.action);
    const [,,target,value]=$('steps').lastElementChild.children;
    target.value=item.target;
    value.value=item.value;
    if(item.action==='fill'){
      value.required=true;
      value.placeholder='Re-enter sample value';
    }
  }
  refreshTargets();
  $('confirmPlan').checked=false;
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
  root.replaceChildren(node('h2','Ready for review'),node('p','Review the URL, steps and screenshot setting. Confirm below the steps to run.'));
  message.textContent='Loaded for review. Re-enter any fill values. No steps have run.';
}
$('savePlan').onclick=()=>manage(async()=>{
  const plan={version:1,name:$('planName').value,...currentPlan()};
  for(const step of plan.steps) if(step.action==='fill') step.value='';
  const {id}=await command('save',{plan});
  await reloadPlans(id);
  message.textContent='Saved locally. Fill values were omitted.';
});
const loadSelected=()=>command('load',{id:saved.value});
$('loadPlan').onclick=()=>manage(async()=>restore(await loadSelected()));
$('copyPlan').onclick=()=>manage(async()=>{
  const plan=await loadSelected();
  const name=prompt('Name the duplicate',plan.name.slice(0,73)+' (copy)');
  if(name===null) return;
  const {id}=await command('save',{plan:{...plan,name}});
  await reloadPlans(id);
  message.textContent='Duplicate saved. Load it to review.';
});
$('deletePlan').onclick=()=>manage(async()=>{
  if(!confirm('Delete saved plan “'+saved.selectedOptions[0].text+'”?')) return;
  await command('delete',{id:saved.value});
  await reloadPlans();
  message.textContent='Deleted the saved copy. Current steps are unchanged.';
});
$('exportPlan').onclick=()=>manage(async()=>{
  const plan=await loadSelected();
  const link=node('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(plan)],{type:'application/json'}));
  link.download='reprolab-plan.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
});
$('importPlan').onclick=()=>$('planFile').click();
$('planFile').onchange=()=>{
  const file=$('planFile').files[0];
  $('planFile').value='';
  if(!file) return;
  manage(async()=>{
    if(file.size>65536) throw Error('Choose a JSON plan up to 64 KiB.');
    const plan=JSON.parse(await file.text());
    restore(await command('preview',{plan}));
  });
};
manage(()=>reloadPlans());
$('plan').onsubmit=async e=>{
  e.preventDefault();
  const body=JSON.stringify(currentPlan());
  $('savedPlans').disabled=true;
  $('confirmPlan').checked=false;
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
  const controls=Array.from($('plan').elements).filter(el=>!el.disabled);
  controls.forEach(el=>el.disabled=true);
  root.textContent='Running your workflow in a fresh browser…';
  root.scrollIntoView({block:'nearest'});
  try{await display(await (await api('/workflow',body)).json());}
  catch(err){root.replaceChildren(node('p',err.message,'Mismatch'));}
  finally{controls.forEach(el=>el.disabled=false);$('savedPlans').disabled=false;}
};
