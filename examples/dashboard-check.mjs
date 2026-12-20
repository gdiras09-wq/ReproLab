import {chromium,expect} from '@playwright/test';
import {existsSync} from 'node:fs';
import {dashboard} from '../src/dashboard.mjs';

const channel=process.env.REPRO_CHANNEL || (existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')?'msedge':undefined);
const browser=await chromium.launch({channel});
try {
  const page=await browser.newPage();
  await page.setContent(dashboard([
    {file:'search.zip',status:'Preview',report:'001.html'},
    {file:'slow.zip',status:'Skipped',report:'002.html'},
    {file:'invalid.zip',status:'Error'}
  ],false));
  const visible=page.locator('article:visible');
  await expect(visible).toHaveCount(3);
  await page.getByRole('button',{name:/Skipped/}).dispatchEvent('click');
  await expect(visible).toHaveCount(1);
  await expect(visible).toContainText('slow.zip');
  await page.getByRole('searchbox').fill('SEARCH');
  await expect(visible).toHaveCount(0);
  await page.getByRole('button',{name:/All/}).dispatchEvent('click');
  await expect(visible.locator('a')).toHaveAttribute('href','001.html');
  console.log('Dashboard status filters, search and report links passed.');
} finally {await browser.close();}
