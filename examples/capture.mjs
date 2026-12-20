import { chromium, expect } from '@playwright/test';
import { once } from 'node:events';
import { demoServer } from './app.mjs';
import { mkdir } from 'node:fs/promises';

export async function capture() {
  const pending = new Map();
  const server = demoServer(false, (q, send) => pending.set(q, send)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.REPRO_CHANNEL || undefined});
    const page = await browser.newPage();
    const tracing = page.context().tracing;
    await tracing.start({snapshots:true});
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.locator('#theme').dispatchEvent('click');
    for (const q of ['ca','cat','cats']) {
      await page.fill('#query', q);
      await page.locator('#search').dispatchEvent('click');
    }
    await expect.poll(() => pending.size).toBe(3);
    for (const q of ['ca','cats','cat']) {
      pending.get(q)();
      await page.locator('#done-' + q).waitFor({state:'attached'});
    }
    try {
      await expect(page.locator('#result')).toHaveText('cats', {timeout:500});
      throw new Error('Expected stale search result');
    } catch (err) {
      if (!err.matcherResult || await page.innerText('#result') !== 'cat') throw err;
    }
    await mkdir('artifacts', {recursive:true});
    const path = 'artifacts/search-' + Date.now() + '.zip';
    await tracing.stop({path});
    return path;
  } finally {
    await browser?.close();
    server.close();
  }
}
