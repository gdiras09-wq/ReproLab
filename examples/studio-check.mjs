import {chromium,expect} from '@playwright/test';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {studio} from '../src/studio.mjs';
import {zipSync,strToU8} from 'fflate';

const app=await studio();
const channel=process.env.REPRO_CHANNEL || (existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')?'msedge':undefined);
let browser;
try {
  browser=await chromium.launch({channel});
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e));
  await page.goto(app.origin);
  const status=page.locator('#status');
  await expect(status).toHaveText('Preview',{timeout:15000});
  const click=id=>page.locator('#'+id).dispatchEvent('click');
  await click('theme');
  await expect(page.locator('html')).toHaveClass('light');
  await click('theme');
  await page.screenshot({path:app.folder+'/dashboard.png',fullPage:true});
  console.log('Screenshot',app.folder);
  const lines=rows=>strToU8(rows.map(r=>JSON.stringify(r)).join('\n'));
  const zip=zipSync({
    'trace.trace':lines([
      {type:'before',method:'goto',params:{url:'http://localhost/'}},
      {type:'before',method:'expect',params:{selector:'#out',expression:'to.have.text',expectedText:[{string:'good'}]}}
    ]),
    'trace.network':lines([1,2].map(i=>({snapshot:{_monotonicTime:i,time:5,
      request:{method:'GET',url:'http://localhost/'+i},
      response:{status:200,content:{mimeType:'application/json',text:'{}'}}
    }})))
  });
  await page.locator('#drop').evaluate((el,bytes)=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)],'example.zip'));
    el.dispatchEvent(new DragEvent('drop',{dataTransfer}));
  },Array.from(zip));
  await expect(page.locator('#name')).toHaveText('example.zip');
  await expect(status).toHaveText('Preview');
  await expect(page.locator('#requests .row')).toHaveCount(2);
  await page.locator('#url').fill('https://example.com');
  await click('run');
  await expect(page.locator('#message')).toContainText('local app');
  await page.locator('#library button').first().dispatchEvent('click');
  await click('run');
  await expect(status).toHaveText('Running',{timeout:15000});
  await expect(status).toHaveText('Reproduced',{timeout:240000});
  for (const label of ['HTML report','Playwright test','Issue draft']) {
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByText(label).dispatchEvent('click')]);
    expect((await readFile(await download.path())).length).toBeGreaterThan(100);
  }
  await page.setViewportSize({width:375,height:820});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  console.log('Studio passed preview, drop, local validation, demo, downloads and mobile width.');
} finally {await browser?.close();await app.close();}
