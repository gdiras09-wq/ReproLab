import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {dirname,extname,join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {launchBrowser} from '../src/browser.mjs';
import {checkPage} from '../src/page-check.mjs';
import {discoverPage,runTests} from '../src/discovery.mjs';

const require=createRequire(import.meta.url);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.png':'image/png','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const spec={openapi:'3.0.3',info:{title:'Course catalog',version:'1.0'},paths:{
  '/courses':{get:{summary:'List courses',responses:{200:{description:'Course list'}}}}
}};
async function serve(root){
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const file=path==='/'?'index.html':path.slice(1);
    if(path==='/courses.json') return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(spec));
    const type=types[extname(file)];
    if(!type||!/^([\w.-]+\/)*[\w.-]+$/.test(file)||file.includes('..')) return res.writeHead(404).end();
    try{
      let data=await readFile(join(root,file));
      if(file==='swagger-initializer.js') data=data.toString().replace(
        'url: "https://petstore.swagger.io/v2/swagger.json"', 'url: "/courses.json", validatorUrl: null');
      res.writeHead(200,{'Content-Type':type}).end(data);
    }catch{res.writeHead(404).end();}
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  return server;
}

await mkdir('artifacts',{recursive:true});
const folder=await mkdtemp('artifacts/compatibility-');
// Build the actual Playwright HTML reporter UI with a disposable passing test.
await writeFile(join(folder,'playwright.config.cjs'),"module.exports={testMatch:'sample.cjs'};");
await writeFile(join(folder,'sample.cjs'),"const {test,expect}=require('@playwright/test');test('Sample',()=>expect(1).toBe(1));");
await promisify(execFile)(process.execPath,[require.resolve('@playwright/test/cli'),'test','--reporter=html','--workers=1'],{
  cwd:resolve(folder),env:{...process.env,PLAYWRIGHT_HTML_OPEN:'never',PLAYWRIGHT_HTML_OUTPUT_DIR:resolve(folder,'report')}
});
const browser=await launchBrowser();
const results=[];
console.log(folder);
try{
  for(const [name,pkg,subdir] of [['Swagger UI','swagger-ui-dist',''],['HTML Report','@playwright/test',null],['Trace Viewer','playwright-core','lib/vite/traceViewer']]){
    const manifest=require.resolve(pkg+'/package.json');
    const server=await serve(subdir===null?join(folder,'report'):join(dirname(manifest),subdir));
    try{
      const url=new URL('http://127.0.0.1:'+server.address().port);
      const report=await checkPage(browser,url,undefined,false,true);
      const discovery=await discoverPage(browser,url);
      const checks=discovery.tests.filter(t=>['ready','visible'].includes(t.action)).slice(0,3);
      const run=checks.length?await runTests(browser,url,checks,folder,name.replaceAll(' ','-')):null;
      const row={name,version:require(manifest).version,status:report.status,loadMs:report.loadMs,
        exceptions:report.exceptions,consoleErrors:report.consoleErrors,httpErrors:report.httpErrors.length,
        failed:report.failed,blocked:report.blocked,flags:report.screens.map(s=>s.total),
        findings:[...new Set(report.screens.flatMap(s=>s.findings.map(f=>f.message)))],
        workerBlocked:report.workerBlocked,review:report.summary.review,discoveryRestricted:!!discovery.workerBlocked,
        discovered:discovery.tests.length,passed:run?.passed??0,planned:checks.length};
      if(name==='Trace Viewer'){
        // Only this bundled app gets a separate reference session, never the user's app.
        const page=await browser.newPage({serviceWorkers:'allow'});
        try{
          await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
          await page.goto(url.href);
          await page.locator('button:visible').first().waitFor({timeout:15000});
          row.referenceButtons=await page.locator('button:visible').count();
        }finally{await page.close();}
      }
      results.push(row);
      console.log(JSON.stringify(row));
    }finally{server.close();server.closeAllConnections();}
  }
}finally{
  await browser.close();
  await writeFile(join(folder,'summary.json'),JSON.stringify(results,null,2));
}
for(const row of results){
  assert.equal(row.status,200,row.name);
  assert.equal(row.flags.length,3);
  if(row.name==='HTML Report') assert.ok(!row.findings.includes('No matching section for this fragment.'));
  if(row.name==='Trace Viewer'){
    assert.ok(row.referenceButtons>0 && row.workerBlocked && row.discoveryRestricted && row.review);
    console.log('Trace Viewer needs service workers. Verified warning only. App checks remain incomplete.');
    continue;
  }
  assert.ok(row.planned>0,row.name+' yielded no supported checks');
  assert.equal(row.passed,row.planned,row.name);
}
