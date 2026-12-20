import {studio} from '../src/studio.mjs';
import {launchBrowser} from '../src/browser.mjs';
import {expect} from '@playwright/test';

const app=await studio();
const browser=await launchBrowser();
try{
  const page=await browser.newPage({viewport:{width:1440,height:1024},deviceScaleFactor:0.75});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(app.origin);
  await expect(page.locator('#status')).toHaveText('Preview',{timeout:30000});
  console.log(app.folder);
  for(const width of [1440,375,768,900,320]){
    await page.setViewportSize({width,height:900});
    for(const id of ['traceTab','projectTab','flowTab']){
      await page.click('#'+id);
      await expect(page.locator('#'+id)).toHaveAttribute('aria-pressed','true');
      const size=await page.evaluate(()=>document.documentElement.scrollWidth);
      if(width===1440||width===375) await page.screenshot({path:app.folder+'/'+id+width+'.png',fullPage:true});
      if(size>width) errors.push(id+' overflow '+size+' at '+width);
    }
    await page.click('#theme');
  }
  await page.click('[data-jump="flowUrl"]');
  await expect(page.locator('#flowUrl')).toBeFocused();
  await page.reload();
  await expect(page.locator('#flows')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#project')).toBeVisible();
  expect(errors).toEqual([]);
  console.log('All tabs, layout widths, theme and history passed');
}finally{await browser.close();await app.close();}
