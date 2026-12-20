import {studio} from '../src/studio.mjs';
import {launchBrowser} from '../src/browser.mjs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const app=await studio();
let changed=false;
const server=createServer((req,res)=>{
  if(req.url==='/missing') return res.writeHead(404,{'Content-Type':'text/html'}).end('Missing');
  res.writeHead(200,{'Content-Type':'text/html'});
  if(req.url==='/list') return res.end(`<body style="background:${changed?'lightblue':'white'}"><input id="q"><button id="find" onclick="document.querySelector('output').textContent=document.querySelector('input').value">Find</button><output></output>
    <script>setInterval(()=>fetch('/private',{method:'POST'}).catch(()=>{}),150)</script>`);
  res.end(`<script>fetch('/private',{method:'POST'}).catch(()=>{})</script><a href="/list">Browse</a><a id="broken" href="/missing">Missing</a>`);
}).listen(0,'127.0.0.1');
await once(server,'listening');
const browser=await launchBrowser();
try{
  const page=await browser.newPage({viewport:{width:1360,height:1100}});
  page.on('pageerror',err=>console.log(err.message));
  await page.goto(app.origin+'/#workflows');
  await page.fill('#flowUrl','http://127.0.0.1:'+server.address().port);
  const steps=[['click','a[href="/list"]'],['path','/list'],['fill','#q','Luna'],['click','#find'],['text','output','Luna']];
  for(const [i,[action,target,value]] of steps.entries()){
    if(i>=2) await page.click('#addStep');
    const row=page.locator('.step').nth(i);
    await row.locator('select').selectOption(action);
    await row.locator('input').first().fill(target);
    if(value) await row.locator('input').last().fill(value);
  }
  await page.check('#visual');
  const results=page.locator('#workflowResults');
  async function run(text){
    await page.check('#confirmPlan');
    await page.click('#runFlow');
    await expect(results).toContainText(text,{timeout:90000});
    await expect(page.locator('#runFlow')).toBeEnabled({timeout:30000});
    const summary=await results.textContent();
    const total=Number(summary.match(/(\d+) blocked requests/)[1]);
    const breakdown=await results.locator('details p').allTextContents();
    expect(total).toBeGreaterThan(0);
    expect(breakdown.reduce((sum,line)=>sum+parseInt(line,10),0)).toBe(total);
  }
  await run('Baseline saved');
  await expect(results).toContainText('2 / 2');
  changed=true;
  await run('pixels changed');
  await expect(results).toContainText(/[1-9]\d+ of 921600/);
  await expect(results.locator('img')).toHaveCount(2);
  await expect.poll(()=>results.locator('img').evaluateAll(images=>images.every(img=>img.naturalWidth>0))).toBeTruthy();
  await page.screenshot({path:app.folder+'/workflow.png',fullPage:true});
  console.log('Workflow screenshot',app.folder);
  const [pdf]=await Promise.all([page.waitForEvent('download'),page.getByText('Download PDF').click()]);
  const bytes=await readFile(await pdf.path());
  expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
  await page.locator('.step').nth(1).locator('input').first().fill('/missing');
  await run('The destination did not match');
  await expect(results).toContainText('Expected /missing · Actual /list');
  await results.locator('summary').click();
  await expect(results).toContainText('POST blocked');
  await expect(results).not.toContainText('/private');
  await expect(results).toContainText('Skipped');
  await page.locator('.step').first().locator('input').first().fill('#broken');
  await run('The path matched but the page returned HTTP 404');
  await expect(results).toContainText('0 / 2');
  console.log('Navigation, input, assertions, changed pixels, PDF and early stop passed.');
}finally{await browser.close();await app.close();server.close();}
