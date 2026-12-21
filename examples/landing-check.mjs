import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile,mkdir,mkdtemp} from 'node:fs/promises';
import {extname} from 'node:path';
import {expect} from '@playwright/test';
import {launchBrowser} from '../src/browser.mjs';

await mkdir('artifacts',{recursive:true});
const folder=await mkdtemp('artifacts/landing-');
const types={'.html':'text/html','.svg':'image/svg+xml','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4'};
const server=createServer(async(req,res)=>{
  const file=req.url==='/ReproLab/'?'index.html':req.url.match(/^\/ReproLab\/([\w.-]+)$/)?.[1];
  if(!file||!types[extname(file)]) return res.writeHead(404).end();
  try{
    const data=await readFile(new URL('../docs/'+file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[extname(file)]}).end(data);
  }catch{res.writeHead(404).end();}
}).listen(0,'127.0.0.1');
await once(server,'listening');
const browser=await launchBrowser();
try{
  const page=await browser.newPage({deviceScaleFactor:0.75});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('response',res=>{if(!res.ok())errors.push(res.url());});
  // Avoid modifying the host clipboard during tests.
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copiedText=value}}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/ReproLab/');
  const canonical='https://gdiras09-wq.github.io/ReproLab/';
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',canonical);
  const app=JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(app.url).toBe(canonical);
  const guide=await page.locator('a[href$="playwright-race-condition.html"]').evaluate(link=>link.href);
  const sitemap=await readFile(new URL('../docs/sitemap.xml',import.meta.url),'utf8');
  const guideCanonical=new URL(new URL(guide).pathname,canonical).href;
  for(const url of [canonical,guideCanonical]){
    expect(sitemap).toContain('<loc>'+url+'</loc>');
  }
  const article=await browser.newPage();
  await article.setViewportSize({width:320,height:800});
  await article.goto(guide);
  await expect(article.locator('link[rel=canonical]')).toHaveAttribute('href',guideCanonical);
  await expect(article.locator('h1')).toContainText('search race condition');
  expect(await article.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await article.close();
  const video=page.locator('#video video');
  await expect(video).toHaveAttribute('controls','');
  const movie=await page.request.get(await video.locator('source').evaluate(node=>node.src));
  expect(movie.ok()).toBe(true);
  expect((await movie.body()).toString('ascii',4,8)).toBe('ftyp');
  console.log(folder);
  for(const width of [1440,1024,900,768,390,320]){
    await page.setViewportSize({width,height:920});
    if(width===1440||width===390) await page.screenshot({path:folder+'/'+width+'.png'});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.locator('#demo').evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
  }
  await page.click('#install');
  expect(await page.evaluate(()=>window.copiedText)).toBe('npx reprolab');
  await page.focus('#normal');
  await page.keyboard.press('Enter');
  await expect(page.locator('#verdict')).toHaveText('Pass',{timeout:12000});
  await expect(page.locator('#actual')).toHaveText('cats');
  await page.click('#reversed');
  await page.click('#play');
  await expect(page.locator('#verdict')).toHaveText('Mismatch',{timeout:12000});
  await expect(page.locator('#actual')).toHaveText('cat');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.click('#normal');
  await expect(page.locator('#verdict')).toHaveText('Pass');
  for(const tab of ['project','workflow','trace']){
    await page.click('[data-view='+tab+']');
    await page.locator('#screen img').evaluate(img=>img.decode());
    expect(await page.locator('#screen').evaluate(link=>link.href===link.firstElementChild.src)).toBe(true);
  }
  expect(errors).toEqual([]);
  console.log('Landing page layouts, copy, keyboard, replay, reduced motion and screenshots passed.');
}finally{await browser.close();server.close();server.closeAllConnections();}
