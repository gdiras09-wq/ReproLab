import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localPage} from './page-check.mjs';

const outcomes=['text','path','visible','required'];
export async function checkRequired(element){
  const rejects=await element.evaluate(e=>{
    if(!e.matches('input,select,textarea') || e.matches('[type=password],[type=file]') ||
       !e.required || !e.willValidate || e.form?.noValidate) return false;
    const copy=e.cloneNode(true);
    copy.removeAttribute('form');
    if(copy.matches('[type=checkbox],[type=radio]')) copy.checked=false;
    else copy.value='';
    return copy.validity.valueMissing;
  });
  if(!rejects) throw Error('Missing constraint');
}

export function validatePlan(plan,origin){
  const start=localPage(plan.url,origin);
  if(!Array.isArray(plan.steps)||!plan.steps.length||plan.steps.length>20)
    throw new Error('Choose 1 to 20 workflow steps.');
  const steps=plan.steps.map(({action,target,value=''})=>{
    if(!['visit','click','fill',...outcomes].includes(action) ||
        typeof target!=='string'||!target.trim()||target.length>400||
        typeof value!=='string'||value.length>500) throw new Error('Check the action, target and value for each step.');
    if(action==='visit'||action==='path'){
      if(!target.startsWith('/')||new URL(target,start).origin!==start.origin)
        throw new Error('Use a path on this app, such as /students.');
    }
    if(action==='text'&&!value.trim()) throw new Error('Enter the text you expect to see.');
    return {action,target,value};
  });
  if(!steps.some(s=>outcomes.includes(s.action))) throw new Error('Add an expected text, path, visibility or required field check.');
  return {start,steps,visual:plan.visual===true};
}

export function score(rows){
  const checks=rows.filter(r=>outcomes.includes(r.action));
  const passed=checks.filter(r=>r.status==='Passed').length;
  return {passed,planned:checks.length,percent:Math.round(100*passed/checks.length)};
}

async function diff(sheet,base,current){
  return sheet.evaluate(async images=>{
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const buffers=[];
    for(const src of images){
      const img=new Image();
      img.src='data:image/png;base64,'+src;
      await img.decode();
      ctx.drawImage(img,0,0);
      buffers.push(ctx.getImageData(0,0,1280,720).data);
    }
    const [a,b]=buffers;
    let changed=0;
    for(let i=0;i<a.length;i+=4){
      if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>16) changed++;
    }
    return changed;
  },[base,current].map(b=>b.toString('base64')));
}

export async function restrictRequests(context,start,stats){
  stats.blockReasons={};
  function block(reason){
    stats.blocked++;
    stats.blockReasons[reason]=(stats.blockReasons[reason]||0)+1;
  }
  await context.route('**/*',route=>{
    const req=route.request();
    if(new URL(req.url()).origin!==start.origin) block('Different origin. Only the starting app is allowed.');
    else if(!['GET','HEAD'].includes(req.method())){
      const method=['POST','PUT','DELETE','PATCH','OPTIONS'].includes(req.method())?req.method():'Other method';
      block(method+' blocked. Only GET and HEAD are allowed.');
    }else return route.continue();
    return route.abort();
  });
  await context.routeWebSocket('**/*',socket=>{
    block('WebSocket disabled. Live updates may be unavailable.');
    socket.close();
  });
}

export function pathFailure(start,target,href){
  const actual=new URL(href);
  const expected=new URL(target,start);
  const current=actual.origin===start.origin?actual.pathname:'Outside the starting app';
  const hidden=expected.search||expected.hash||actual.search||actual.hash;
  return 'The destination did not match. Expected '+expected.pathname+' · Actual '+current+
    (hidden?' · Query and fragment hidden. Both count toward the match.':'');
}

export async function pdf(sheet,file,report){
  await sheet.setContent('<style>body{font:15px Arial;color:#17262c}h1{font-size:30px}h2{color:#246046}p{padding:10px;border-bottom:1px solid #ccd7dd;break-inside:avoid}</style><b>REPROLAB / WORKFLOW</b>');
  await sheet.evaluate(r=>{
    const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;document.body.append(el);};
    add('h1','Workflow report');
    add('small',r.time);
    add('h2',r.passed+' of '+r.planned+' expected outcomes passed ('+r.percent+'%)');
    add('div','Skipped checks count as unverified. Actions are excluded from the score.');
    for(const [i,s] of r.rows.entries()) add('p',(s.index===undefined?i+1:s.index+1)+'. '+s.action+'  /  '+s.status+'   '+s.note);
    add('div','Blocked requests: '+r.blocked+'   |   Page exceptions: '+r.exceptions);
    for(const [reason,count] of Object.entries(r.blockReasons||{})) add('div',count+' × '+reason);
    add('h2','Visual comparison');
    add('div',r.visual?.message||'Not requested');
    add('small','Only the configured workflow was tested. Inputs, URLs and screenshots are omitted.');
  },report);
  await sheet.pdf({path:file,format:'A4',margin:{top:'18mm',bottom:'18mm',left:'17mm',right:'17mm'}});
}

export async function workflow(browser,plan,folder,id,baselines){
  const {start,steps,visual}=plan;
  const key=createHash('sha256').update(JSON.stringify([start.href,steps])).digest('hex');
  const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',acceptDownloads:false});
  const rows=steps.map(s=>({action:s.action,status:'Skipped',note:''}));
  const stats={blocked:0,exceptions:0};
  try{
    await restrictRequests(context,start,stats);
    const page=await context.newPage();
    let documentStatus;
    page.on('response',response=>{
      const request=response.request();
      if(request.isNavigationRequest() && request.frame()===page.mainFrame() && response.status()>=200)
        documentStatus=response.status();
    });
    page.setDefaultTimeout(5000);
    page.on('pageerror',()=>stats.exceptions++);
    const visit=async href=>{
      const res=await page.goto(href,{timeout:15000});
      if(!res?.ok()) throw Error('Navigation failed');
    };
    await visit(start.href);
    for(const [i,step] of steps.entries()){
      const {action,target,value}=step;
      try{
        if(action==='visit') await visit(new URL(target,start).href);
        else if(action==='path'){
          await page.waitForURL(u=>u.origin===start.origin && u.pathname+u.search+u.hash===target);
          if(documentStatus>=400){
            rows[i].status='Failed';
            rows[i].note='The path matched but the page returned HTTP '+documentStatus+'.';
            break;
          }
        } else {
          const element=page.locator('css='+target);
          if(action==='visible'||action==='required') await element.waitFor({state:'visible'});
          if(action==='required') await checkRequired(element);
          if(action==='click') await element.click();
          if(action==='fill'){
            if(!await element.evaluate(e=>e.tagName==='TEXTAREA'||(e.tagName==='INPUT'&&['text','search','email','number','tel','url'].includes(e.type))))
              throw Error('Unsupported field');
            await element.fill(value);
          }
          if(action==='text'){
            const {expect}=await import('@playwright/test');
            await expect(element).toBeVisible({timeout:5000});
            await expect(element).toHaveText(value,{timeout:5000});
          }
        }
        rows[i].status='Passed';
      }catch{
        rows[i].status='Failed';
        if(action==='path') rows[i].diagnostic=pathFailure(start,target,page.url());
        rows[i].note=({visible:'Check that one matching element is visible.',required:'Check visibility, required and native form validation.',path:'The destination did not match.',text:'Check the selector and expected visible text.',fill:'Choose one editable text field.',visit:'Check this local path.',click:'Check the selector, visibility and enabled state.'})[action];
        break;
      }
    }
    // Background retries can continue during screenshots and PDF rendering.
    const report={id,time:new Date().toISOString(),rows,...score(rows),...structuredClone(stats)};
    const sheet=await browser.newPage();
    try{
      if(visual && rows.every(r=>r.status==='Passed')){
        const current=await page.screenshot({animations:'disabled',caret:'hide'});
        await writeFile(join(folder,id+'.png'),current);
        const baseId=baselines.get(key);
        if(baseId){
          const base=await readFile(join(folder,baseId+'.png'));
          const changed=await diff(sheet,base,current);
          report.visual={baseId,changed,message:changed+' of 921600 pixels changed ('+(changed/9216).toFixed(2)+'%).'};
        }else{
          baselines.set(key,id);
          report.visual={message:'Baseline saved. Repeat the same workflow to compare.'};
        }
      }else if(visual) report.visual={skipped:true,message:'Skipped because a workflow step failed.'};
      await pdf(sheet,join(folder,id+'.pdf'),report);
    }finally{await sheet.close();}
    return report;
  }finally{await context.close();}
}
