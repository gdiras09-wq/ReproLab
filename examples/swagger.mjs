import {createServer} from 'node:http';
import {readFileSync, existsSync, mkdirSync} from 'node:fs';
import {once} from 'node:events';
import {chromium, expect} from '@playwright/test';
import {spawn} from 'node:child_process';

if (!process.env.REPRO_CHANNEL && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'))
  process.env.REPRO_CHANNEL = 'msedge';

const assets = new Map(['swagger-ui-bundle.js','swagger-ui-standalone-preset.js','swagger-ui.css']
  .map(name => ['/'+name, readFileSync(new URL('../node_modules/swagger-ui-dist/'+name,import.meta.url))]));
const parallel = process.argv.includes('--parallel');
const config = {urls:[{url:'/first.json',name:'First'},{url:'/second.json',name:'Second'}]};
const html = `<!doctype html><meta charset="utf-8"><title>API catalog</title><link rel="stylesheet" href="/swagger-ui.css">
<div id="swagger-ui"></div><div id="other"></div><script src="/swagger-ui-bundle.js"></script>
<script src="/swagger-ui-standalone-preset.js"></script>
<script>SwaggerUIBundle({
  dom_id:'#swagger-ui', validatorUrl:null,
  ...${JSON.stringify(parallel ? {url:'/first.json'} : config)},
  presets:[SwaggerUIBundle.presets.apis,SwaggerUIStandalonePreset],layout:'StandaloneLayout'
});
if (${parallel}) SwaggerUIBundle({dom_id:'#other',url:'/second.json',validatorUrl:null});
</script>`;
let release;
const waiting = [];
const server = createServer((req,res) => {
  if (req.url === '/') return res.writeHead(200,{'Content-Type':'text/html'}).end(html);
  if (assets.has(req.url)) return res.writeHead(200,{'Content-Type':req.url.endsWith('css')?'text/css':'text/javascript'}).end(assets.get(req.url));
  if (!['/first.json','/second.json'].includes(req.url)) return res.writeHead(404).end();
  const name = req.url === '/first.json' ? 'First' : 'Second';
  const send = () => res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({
    openapi:'3.0.3',info:{title:name,version:'1.0',description:name},paths:{}
  }));
  if (parallel) {
    waiting.push(send);
    if (waiting.length === 2) setTimeout(()=>waiting.forEach(done=>done()),100);
  } else if (name === 'First') release = send;
  else send();
}).listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;

async function capture() {
  const browser = await chromium.launch({channel:process.env.REPRO_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    page.on('pageerror',e=>console.error(e.message));
    page.setDefaultTimeout(12000);
    await page.context().tracing.start({snapshots:true});
    await page.goto(origin);
    if (parallel) {
      await expect.poll(()=>waiting.length,{timeout:12000}).toBe(2);
      await expect(page.locator('#swagger-ui .info .description p').first()).toHaveText('First');
      await expect(page.locator('#other .info .description p').first()).toHaveText('Second');
    } else {
    await expect.poll(()=>typeof release).toBe('function');
    const select = page.locator('.topbar select');
    await expect(select).toBeDisabled();
    console.log('First document pending. Selection disabled.');
    release();
    await select.selectOption({label:'Second'});
    const description = page.locator('.info .description p').first();
    await expect(description).toHaveText('Second',{timeout:10000});
    console.log('Loaded both documents sequentially.');
    }
    mkdirSync('artifacts',{recursive:true});
    const file = 'artifacts/swagger-'+Date.now()+'.zip';
    await page.context().tracing.stop({path:file});
    console.log('Captured',file);
    return file;
  } finally { await browser.close(); }
}
try {
  const file = process.argv.slice(2).find(a=>a.endsWith('.zip')) || await capture();
  const child = spawn(process.execPath,['src/cli.mjs','scan',file,'--base-url',origin],{stdio:['ignore','pipe','inherit']});
  let log = '';
  child.stdout.on('data',data=>{log+=data;process.stdout.write(data);});
  const [code] = await once(child,'exit');
  if (code !== 0 || !log.includes(parallel ? 'All tested orders passed' : 'No common request window'))
    throw new Error('Swagger UI investigation did not match the expected result');
} finally { server.close(); }
