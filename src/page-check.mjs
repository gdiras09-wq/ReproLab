import {isDeepStrictEqual} from 'node:util';
import {diagnostics} from './diagnostics.mjs';
import {realtime} from './realtime.mjs';
import {summarize} from '../studio/summary.mjs';
import {inspectViewports,performanceSnapshot} from './layout.mjs';

export function isSearchFixture(s) {
  const terms=['ca','cat','cats'];
  return s.path==='/' && s.selector==='#result' && s.expected==='cats' &&
    isDeepStrictEqual(s.steps,[{emitClick:'#theme'},...terms.flatMap(value=>[{fill:'#query',value},{emitClick:'#search'}])]) &&
    isDeepStrictEqual(s.responses,terms.map(result=>({path:'/search?q='+result,json:{result},processed:'#done-'+result})));
}

export function localPage(value, origin) {
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol) || !['localhost','127.0.0.1','[::1]'].includes(url.hostname) ||
    url.username || url.password || url.port===new URL(origin).port)
    throw new Error('Enter your running local app URL, for example http://localhost:3000/');
  return url;
}

export function watchWorkerBlocks(page,onBlock){
  page.on('console',msg=>{
    if(msg.text()==='Service Worker registration blocked by Playwright') onBlock();
  });
}

export async function checkPage(browser,url,recordPath,allowSocket=false,layout=false) {
  const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
  try {
    const page=await context.newPage();
    const tracker=diagnostics(page);
    let workerBlocked=false;
    watchWorkerBlocks(page,()=>{workerBlocked=true;});
    const live=realtime(url,allowSocket);
    page.on('response',live.response);
    await context.route('**/*',route=>{
      const request=route.request();
      if(live.allow(request))
        return route.continue();
      tracker.block(request,new URL(request.url()).origin!==url.origin?'Different origin':'Method disabled during page check');
      return route.abort();
    });
    await context.routeWebSocket('**/*',socket=>{
      if(!live.socket(socket)){tracker.socket(socket.url());socket.close();}
    });
    if(recordPath) await context.tracing.start({snapshots:true,screenshots:true});
    const response=await page.goto(url.href,{timeout:20000,waitUntil:'load'});
    await page.waitForTimeout(1000);
    const loadMs=await page.evaluate(()=>Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd || 0));
    const timing=await page.evaluate(performanceSnapshot);
    const screens=layout?await inspectViewports(page):undefined;
    if(recordPath) await context.tracing.stop({path:recordPath});
    const report={...tracker.finish(),workerBlocked,status:response?.status(),loadMs,timing,screens,realtime:{...live.stats},checkedAt:new Date().toISOString()};
    const {groups,...summary}=summarize(report);
    return {...report,summary:{...summary,uniqueGroups:groups.length}};
  } finally { await context.close(); }
}
