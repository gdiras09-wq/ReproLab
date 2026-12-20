import {chromium,expect} from '@playwright/test';
import {existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {studio} from '../src/studio.mjs';
import {inspectViewports} from '../src/layout.mjs';
import {createHash} from 'node:crypto';

const app=await studio();
let posts=0;
const server=createServer((req,res)=>{
  if(req.url.startsWith('/socket.io/')){
    if(req.method==='POST') posts++;
    return res.end('ok');
  }
  if(req.url==='/students') return res.writeHead(200,{'Content-Type':'text/html'}).end(
    `<title>Sample class</title><script>
    for(let i=0;i<4;i++)fetch('/socket.io/?transport=polling&t='+i,{method:'POST'}).catch(()=>{});
    for(let i=0;i<2;i++)new WebSocket('ws://'+location.host+'/socket.io/?transport=websocket');
    fetch("/api/students?token=PRIVATE_493");fetch("/save",{method:"POST"}).catch(()=>{}); console.error("Missing student list"); throw Error("example")</script>`);
  res.writeHead(503).end();
}).listen(0,'127.0.0.1');
// A minimal local WebSocket fixture sends one text frame. No user data is involved.
server.on('upgrade',(req,socket)=>{
  const accept=createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.on('error',()=>socket.destroy());
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
  socket.end(Buffer.from([129,2,111,107,136,0]));
});
await once(server,'listening');
let browser;
try {
  const channel=process.env.REPRO_CHANNEL || (existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')?'msedge':undefined);
  browser=await chromium.launch({channel});
  const page=await browser.newPage();
  const sample=await browser.newPage();
  await sample.setContent(`<style>
    @media(max-width:500px){main{width:650px}}
    button{pointer-events:none}
  </style><main>
    <button onclick="document.body.remove()">Save</button>
    <a href="#absent">Jump</a><a href="#present">Details</a>
    <a href="#?q=failed">Filter</a>
    <form><input required value="PRIVATE_VALUE"><label>Email<input type=email required></label></form>
    <form novalidate><input aria-label="Name" required></form>
    <img src="data:image/png;base64,broken" width="20" height="20">
    <section id="present"></section>
  </main>`);
  const screens=await inspectViewports(sample);
  expect(screens.map(s=>s.overflow>0)).toEqual([false,false,true]);
  for(const screen of screens){
    expect(screen.invalidRejected).toBe(2);
    expect(screen.findings.filter(f=>f.area==='Navigation')).toHaveLength(1);
    for(const area of ['Button','Form','Accessibility','Image']) expect(screen.findings.some(f=>f.area===area)).toBeTruthy();
  }
  expect(JSON.stringify(screens)).not.toContain('PRIVATE_VALUE');
  expect(await sample.locator('input').first().inputValue()).toBe('PRIVATE_VALUE');
  expect(sample.viewportSize().width).toBe(1280);
  await sample.close();
  console.log('Responsive checks and unchanged form passed.');
  page.on('pageerror',e=>console.error(e));
  page.on('response',r=>{if(r.status()>=400) console.log(r.status(),r.url());});
  await page.goto(app.origin);
  await page.locator('#projectTab').dispatchEvent('click');
  await page.locator('#folder').setInputFiles(resolve('studio'));
  await expect(page.locator('#overview')).toContainText('JavaScript');
  await page.locator('#record').check();
  await expect(page.locator('#checkStatus')).toContainText('Recording enabled');
  await page.locator('#checkButton').click();
  await expect(page.locator('#checkStatus')).toContainText('Enter your project URL first');
  await page.locator('#pageURL').fill('127.0.0.1:'+server.address().port+'/students');
  await page.locator('#checkButton').dispatchEvent('click');
  await expect(page.locator('#checkStatus')).toContainText('Checking and recording');
  await expect(page.locator('#findings')).toContainText('HTTP 503',{timeout:90000});
  await expect(page.locator('#findings')).toContainText('Mobile · 390 × 844');
  await expect(page.locator('#findings')).toContainText('First contentful paint');
  await expect(page.locator('#findings')).toContainText(/JS exceptions\s*1/);
  await expect(page.locator('#findings')).toContainText(/Failed requests\s*0/);
  await expect(page.locator('#findings')).toContainText('Missing student list');
  await expect(page.locator('#findings')).toContainText('Error: example');
  await expect(page.locator('#findings')).toContainText('Blocked by ReproLab');
  await expect(page.locator('#findings')).not.toContainText('PRIVATE_493');
  await expect(page.locator('.signal.Error small').filter({hasText:/students:\d+:/})).toHaveCount(1);
  await expect(page.locator('#findings')).toContainText('6 blocked operations');
  await expect(page.locator('#findings')).toContainText('× 4');
  expect(posts).toBe(0);
  await page.screenshot({path:app.folder+'/project.png',fullPage:true});
  console.log('Project screenshot',app.folder);
  for(const name of ['JSON report','Recording ZIP']){
    console.log('Downloading',name);
    const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name}).click()]);
    expect(await file.failure()).toBeNull();
  }
  console.log('Folder inspection, local load, JS and HTTP error reporting, JSON and trace download passed.');
  await page.locator('#record').uncheck();
  await page.locator('#socket').check();
  await page.locator('#checkButton').click();
  await expect(page.locator('#findings')).toContainText('Before → After',{timeout:90000});
  await expect(page.locator('#findings')).toContainText('Received a WebSocket message');
  await expect(page.locator('#findings')).toContainText('4 successful polling responses');
  await expect(page.locator('#socket')).not.toBeChecked();
  expect(posts).toBe(4);
  console.log('Transport checks and comparison passed.');
  if(process.argv[2]){
    await page.locator('#traceTab').click();
    await page.locator('#file').setInputFiles(resolve(process.argv[2]));
    await expect(page.locator('#name')).toContainText('search-');
    await expect(page.locator('#run')).toContainText('Reproduce sample',{timeout:15000});
    await page.getByRole('button',{name:'Reproduce sample'}).click();
    await expect(page.locator('#status')).toHaveText('Reproduced',{timeout:240000});
    console.log('Recorded search sample reproduced without entering a URL.');
  }
} finally {
  await browser?.close();
  server.close();
  await app.close();
}
