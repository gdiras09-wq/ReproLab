import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join, basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {discover,hint} from './scan.mjs';
import {investigate} from './investigate.mjs';
import {demoServer} from '../examples/app.mjs';
import {localPage,checkPage} from './page-check.mjs';
import {launchBrowser} from './browser.mjs';
import {workflow,validatePlan} from './workflow.mjs';
import {planCommand} from './plans.mjs';
import {discoverPage,runTests,selectTests,selectedPages} from './discovery.mjs';
import {fileURLToPath} from 'node:url';

const limit=32*1024*1024;
const assets=new Map([['/','index.html'],['/app.js','app.js'],['/style.css','style.css']]);
const mime={html:'text/html',js:'text/javascript',css:'text/css'};
assets.set('/project.mjs','project.mjs');
assets.set('/summary.mjs','summary.mjs');
assets.set('/project-ui.js','project-ui.js');
assets.set('/workflow.js','workflow.js');
mime.mjs=mime.js;
async function listen(server) {
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return 'http://127.0.0.1:'+server.address().port;
}
export async function studio({planDir=join('artifacts','plans')}={}) {
  await mkdir('artifacts',{recursive:true});
  const folder=await mkdtemp(join('artifacts','scan-studio-'));
  const library=new Map();
  const jobs=new Map();
  const baselines=new Map();
  const snapshots=new Map();
  let active, browser, origin;
  const add=(file,name,demo=false)=>{
    const id=randomUUID();
    library.set(id,{id,file,name,demo});
    return id;
  };
  add(fileURLToPath(new URL('../examples/search.json',import.meta.url)),'Search race demo',true);
  for(const file of (await discover()).reverse()) add(file,basename(file));

  async function getBrowser(){
    browser=await launchBrowser();
    return browser;
  }
  async function run(item,job,url) {
    let demo;
    try {
      if((item.demo || item.sample) && url==='demo') {
        demo=demoServer(false);
        url=await listen(demo);
      }
      job.status=await investigate(item.file,url,join(folder,job.id),getBrowser,()=>{},job);
      item.sample=job.sample;
    } catch(error) {
      job.status='Error';
      job.note=hint(error);
    } finally {
      await browser?.close().catch(()=>{});
      browser=undefined;
      demo?.close();
      delete job.phase;
      active=undefined;
      console.log(item.name,job.status);
    }
  }

  const server=createServer(async(req,res)=>{
    const send=(code,value,type='application/json')=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"});
      res.end(type==='application/json'?JSON.stringify(value):value);
    };
    try {
      if(req.headers.host!==new URL(origin).host || (req.headers.origin && req.headers.origin!==origin))
        return send(403,{error:'Local dashboard only.'});
      const {pathname,searchParams}=new URL(req.url,origin);
      if(req.method==='GET' && assets.has(pathname)) {
        const asset=assets.get(pathname);
        return send(200,await readFile(new URL('../studio/'+asset,import.meta.url)),mime[asset.split('.').pop()]);
      }
      if(req.headers['x-reprolab']!=='studio') return send(403,{error:'Open the local dashboard.'});
      if(req.method==='GET' && pathname==='/state')
        return send(200,{items:[...library.values()].map(({id,name,demo,job})=>({id,name,demo,job})),active});
      if(req.method==='GET' && pathname==='/export') {
        const job=jobs.get(searchParams.get('id'));
        const ext=searchParams.get('type');
        if(!job || !(ext==='pdf' && job.pdf || ext==='png' && job.png || ext==='zip' && job.recorded || ext==='html' && job.hasReport || job.status==='Reproduced' && ['spec.mjs','issue.md'].includes(ext)))
          return send(404,{error:'No export available.'});
        return send(200,await readFile(join(folder,job.id+'.'+ext)),'application/octet-stream');
      }
      if(req.method!=='POST' || req.headers.origin!==origin) return send(403,{error:'Use the dashboard.'});
      if(['/workflow','/discover','/discover-pages','/run-tests','/plans'].includes(pathname)){
        let size=0;
        const parts=[];
        for await(const chunk of req){
          size+=chunk.length;
          if(size>65536) return send(413,{error:'Workflow exceeds 64 KiB.'});
          parts.push(chunk);
        }
        const body=JSON.parse(Buffer.concat(parts).toString());
        if(pathname==='/plans') return send(200,await planCommand(planDir,origin,body));
        if(active) return send(409,{error:'Wait for the current investigation to finish.'});
        const id=randomUUID();
        active=id;
        let result;
        try{
          if(pathname==='/discover-pages'){
            const source=snapshots.get(body.id);
            const urls=selectedPages(source,body.ids);
            const tests=source.tests.filter(t=>!t.pagePath);
            const pages=[];
            const engine=await getBrowser();
            for(const url of urls){
              try{
                const data=await discoverPage(engine,url);
                const items=data.tests.map(t=>({...t,id:tests.length+t.id,pagePath:url.pathname}));
                tests.push(...items);
                pages.push({...data,path:url.pathname,tests:items});
              }catch(error){
                pages.push({path:url.pathname,error:/^HTTP \d{3}$/.test(error.message)?error.message:'Could not load page.'});
              }
            }
            if(snapshots.size>=10) snapshots.delete(snapshots.keys().next().value);
            snapshots.set(id,{start:source.start,tests});
            result={id,pages};
          }else if(pathname==='/discover'){
            const start=localPage(body.url,origin);
            const snapshot=await discoverPage(await getBrowser(),start);
            if(snapshots.size>=10) snapshots.delete(snapshots.keys().next().value);
            snapshots.set(id,{start,tests:snapshot.tests});
            result={id,...snapshot};
          } else {
            if(pathname==='/run-tests'){
              const snapshot=snapshots.get(body.id);
              const tests=selectTests(snapshot,body.ids);
              if(body.reviewed!==true) throw Error('Review the selected tests first.');
              result=await runTests(await getBrowser(),snapshot.start,tests,folder,id);
            } else {
              const plan=validatePlan(body,origin);
              result=await workflow(await getBrowser(),plan,folder,id,baselines);
            }
            jobs.set(id,{id,pdf:true,png:!!result.visual && !result.visual.skipped});
          }
        }finally{
          await browser?.close().catch(()=>{});
          browser=undefined;
          active=undefined;
        }
        return send(200,result);
      }
      if(pathname==='/check'){
        if(active) return send(409,{error:'Wait for the current investigation to finish.'});
        const url=localPage(searchParams.get('url'),origin);
        const id=randomUUID();
        const recorded=searchParams.get('record')==='yes';
        active=id;
        let result;
        try {
          result=await checkPage(await getBrowser(),url,recorded?join(folder,id+'.zip'):undefined,
            searchParams.get('socket')==='yes',searchParams.get('layout')==='yes');
          if(recorded) jobs.set(id,{id,recorded});
        } finally {
          await browser?.close().catch(()=>{});
          browser=undefined;
          active=undefined;
        }
        return send(200,{id,recorded,...result});
      }
      if(pathname==='/upload') {
        const name=searchParams.get('name')||'';
        if(!/\.zip$/i.test(name)) return send(400,{error:'Choose a Playwright ZIP.'});
        const chunks=[];
        let bytes=0;
        for await(const chunk of req) {
          bytes+=chunk.length;
          if(bytes>limit) return send(413,{error:'Choose a ZIP under 32 MiB.'});
          chunks.push(chunk);
        }
        const file=join(folder,randomUUID()+'.zip');
        await writeFile(file,Buffer.concat(chunks),{flag:'wx'});
        return send(201,{id:add(file,basename(name).slice(0,180))});
      }
      if(pathname==='/run') {
        if(active) return send(409,{error:'Wait for the current investigation to finish.'});
        const item=library.get(searchParams.get('id'));
        if(!item) return send(404,{error:'Refresh the trace list.'});
        const url=searchParams.get('url');
        if(url && !(url==='demo' && (item.demo || item.sample)) && (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(url) ||
            new URL(url).port===new URL(origin).port))
          return send(400,{error:'Enter your local app origin, e.g. http://localhost:3000'});
        const job={id:randomUUID(),status:'Running',phase:'Reading trace'};
        item.job=job;
        jobs.set(job.id,job);
        active=item.id;
        void run(item,job,url);
        return send(202,{id:job.id});
      }
      return send(404,{error:'Unknown command.'});
    } catch(error) {send(400,{error:hint(error)});}
  });
  origin=await listen(server);
  return {origin,folder,close:async()=>{
    server.close();
    server.closeAllConnections();
    await browser?.close();
  }};
}
