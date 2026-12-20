import {mkdir,mkdtemp} from 'node:fs/promises';
import {resolve} from 'node:path';
import {expect} from '@playwright/test';
import {studio} from '../src/studio.mjs';
import {launchBrowser} from '../src/browser.mjs';

// Keep the trace library and saved plans empty for public screenshots.
const docs=resolve('docs');
await mkdir('artifacts',{recursive:true});
process.chdir(await mkdtemp('artifacts/docs-'));
const app=await studio();
const browser=await launchBrowser();
try{
  const page=await browser.newPage({viewport:{width:1320,height:920}});
  await page.goto(app.origin);
  await expect(page.locator('#status')).toHaveText('Preview',{timeout:30000});
  await expect(page.locator('#library button')).toHaveCount(1);
  async function capture(name){
    await page.mouse.move(0,0);
    await page.screenshot({path:resolve(docs,name+'.png'),fullPage:true});
  }
  await capture('trace-explorer');
  await page.click('#run');
  await expect(page.locator('#status')).toHaveText('Reproduced',{timeout:240000});
  await expect(page.locator('#trials .Mismatch')).toHaveCount(1);
  await expect(page.locator('#run')).toBeEnabled({timeout:30000});
  await capture('search-result');
  await page.click('#theme');
  await page.click('#projectTab');
  await expect(page.locator('#project')).toBeVisible();
  await capture('project-check');
  console.log('Captured preview, verified mismatch and project check.');
}finally{await browser.close();await app.close();}
