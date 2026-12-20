import {join} from 'node:path';
import {pdf,restrictRequests,checkRequired} from './workflow.mjs';
import {watchWorkerBlocks} from './page-check.mjs';

// Runs in the document. Do not read form values, credentials or document HTML.
export function discoverControls(){
  const tests=[];
  const counts={buttons:0,links:0,forms:0,fields:0};
  function selector(el){
    const candidates=[];
    if(el.id) candidates.push('#'+CSS.escape(el.id));
    for(const key of ['data-testid','data-test','name']){
      const value=el.getAttribute(key);
      if(value) candidates.push(el.localName+'['+key+'="'+CSS.escape(value)+'"]');
    }
    for(const css of candidates){
      if(css.length<240 && !css.includes('>>') && document.querySelectorAll(css).length===1) return css;
    }
    const path=[];
    for(let current=el;current!==document.body;current=current.parentElement){
      if(!current?.parentElement) return null;
      const index=Array.prototype.indexOf.call(current.parentElement.children,current)+1;
      path.unshift(':nth-child('+index+')');
    }
    const css='body > '+path.join(' > ');
    return css.length<=400?css:null;
  }
  for(const el of document.querySelectorAll('button,[role="button"],a[href],form,input,select,textarea')){
    if(!el.getClientRects().length || getComputedStyle(el).visibility!=='visible' || el.closest('[inert],[hidden]')) continue;
    const kind=el.matches('a[href]')?'links':el.matches('form')?'forms':
      el.matches('button,[role=button],input[type=button],input[type=submit],input[type=reset],input[type=image]')?'buttons':'fields';
    counts[kind]++;
    if(tests.length>=80 || el.matches(':disabled,[aria-disabled=true],input[type=password],input[type=file]')) continue;
    const css=selector(el);
    if(!css) continue;
    const text=el.getAttribute('aria-label') || el.labels?.[0]?.innerText ||
      (['links','buttons'].includes(kind)?el.innerText:'') || el.getAttribute('placeholder') || el.localName+' '+counts[kind];
    const label=text.replace(/\s+/g,' ').trim().slice(0,75);
    let action='visible',path='';
    if(kind==='links'){
      let link;
      try{link=new URL(el.href);}catch{continue;}
      if(link.origin!==location.origin || link.pathname.startsWith('//') || link.search || link.username || link.password || el.hasAttribute('download') ||
         (el.target && el.target!=='_self') || link.href===location.href || link.hash ||
         /(?:logout|log.out|sign.out|delete|remove|destroy|reset|confirm|unsubscribe|token|revoke)/i.test(link.pathname+' '+label)) continue;
      action='navigate';
      path=link.pathname;
    } else if(kind==='buttons') action='ready';
    else if(kind==='fields' && el.required && el.willValidate && !el.form?.noValidate) action='required';
    const fillable=kind==='fields' && !el.readOnly &&
      ['text','search','email','tel','url','number','textarea'].includes(el.type);
    const formIndex=Array.prototype.indexOf.call(document.forms,kind==='forms'?el:el.form);
    tests.push({id:tests.length,kind,action,label,css,path,tag:el.localName,fillable,formIndex});
  }
  return {counts,tests};
}

export function selectTests(snapshot,ids){
  if(!snapshot || !Array.isArray(ids) || !ids.length || ids.length>12 || new Set(ids).size!==ids.length ||
     !ids.every(i=>Number.isInteger(i) && i>=0 && i<snapshot.tests.length))
    throw Error('Discover again and select 1–12 different tests.');
  return ids.map(i=>snapshot.tests[i]);
}

export function selectedPages(snapshot,ids){
  const links=selectTests(snapshot,ids);
  if(links.length>5 || new Set(links.map(t=>t.path)).size!==links.length)
    throw Error('Select up to five different pages.');
  return links.map(test=>{
    const url=new URL(test.path,snapshot.start);
    if(test.action!=='navigate'||url.origin!==snapshot.start.origin||test.path!==url.pathname||
      url.href===snapshot.start.href||test.pagePath) throw Error('Choose links from the starting page.');
    return url;
  });
}

async function session(browser,start){
  const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
  const stats={blocked:0,exceptions:0};
  try{
    await restrictRequests(context,start,stats);
    const page=await context.newPage();
    watchWorkerBlocks(page,()=>{stats.workerBlocked=true;});
    page.setDefaultTimeout(4000);
    page.on('pageerror',()=>stats.exceptions++);
    const response=await page.goto(start.href,{timeout:15000});
    if(response && !response.ok()) throw Error('HTTP '+response.status());
    if(!response || new URL(page.url()).origin!==start.origin) throw Error('Could not load the starting page. Check the URL and app server.');
    await page.waitForTimeout(500);
    return {context,page,stats};
  }catch(error){await context.close();throw error;}
}

export async function discoverPage(browser,start){
  const {context,page,stats}=await session(browser,start);
  try{return {...await page.evaluate(discoverControls),...structuredClone(stats)};}
  finally{await context.close();}
}

const tips={
  ready:'Check whether this button is visible, enabled and unobstructed.',
  visible:'Verify that this element is still visible.',
  required:'Check whether the empty field triggers native required validation.',
  navigate:'Check the destination, HTTP status and any sign-in redirect.'
};
async function check(page,test,start){
  const el=page.locator('css='+test.css);
  await el.waitFor({state:'visible'});
  if(!await el.evaluate((e,tag)=>e.localName===tag,test.tag)) throw Error('Element changed');
  if(test.action==='ready') await el.click({trial:true});
  if(test.action==='required') await checkRequired(el);
  if(test.action==='navigate'){
    const expected=start.origin+test.path;
    if(!await el.evaluate((e,href)=>e.href===href && !e.hasAttribute('download') && (!e.target || e.target==='_self'),expected))
      throw Error('Destination changed');
    let failed=false;
    page.on('response',r=>{if(r.request().isNavigationRequest() && r.status()>=400) failed=true;});
    await el.click();
    await page.waitForURL(u=>u.href===expected);
    if(failed) throw Error('Navigation error');
  }
}

export async function runTests(browser,start,tests,folder,id){
  const report={id,time:new Date().toISOString(),rows:[],blocked:0,exceptions:0,planned:tests.length,passed:0};
  report.blockReasons={};
  for(const test of tests){
    const row={action:test.action,index:test.id,status:'Failed',note:tips[test.action]};
    let sessionData;
    try{
      const source=test.pagePath?new URL(test.pagePath,start):start;
      sessionData=await session(browser,source);
      await check(sessionData.page,test,source);
      row.status='Passed';
      row.note='';
      report.passed++;
    }catch{
      if(!sessionData) row.note='Starting page unavailable. Check the local app.';
    }finally{
      if(sessionData){
        report.blocked+=sessionData.stats.blocked;
        for(const [reason,n] of Object.entries(sessionData.stats.blockReasons))
          report.blockReasons[reason]=(report.blockReasons[reason]||0)+n;
        report.exceptions+=sessionData.stats.exceptions;
        await sessionData.context.close();
      }
    }
    report.rows.push(row);
  }
  report.percent=Math.round(100*report.passed/report.planned);
  const sheet=await browser.newPage();
  try{await pdf(sheet,join(folder,id+'.pdf'),report);}
  finally{await sheet.close();}
  return report;
}
