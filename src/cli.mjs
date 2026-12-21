#!/usr/bin/env node
import {mkdir} from 'node:fs/promises';
import {investigate} from './investigate.mjs';
import {scan, hint} from './scan.mjs';
import {launchBrowser} from './browser.mjs';

const usage = [
  'ReproLab 1.0 RC3  •  Playwright response-order investigation',
  '  npx reprolab               Open the local dashboard (add --no-open to skip the browser)',
  '  npx reprolab scan [folder or trace.zip] [--base-url http://localhost:3000]',
  '  npx reprolab investigate scenario.json [http://localhost:3000]',
  'Without a URL the scan writes local previews only.'
].join('\n');
let browser;
async function getBrowser() {
  if (!browser) {
    browser = await launchBrowser();
  }
  return browser;
}
const args = process.argv.slice(2);
try {
  if (args.includes('--help') || args.includes('-h')) console.log(usage);
  else if (!args.length || ['start','dashboard','--no-open'].includes(args[0])) {
    if(args.slice(1).some(arg=>arg!=='--no-open')) throw new Error(usage);
    await import('./start.mjs');
  }
  else if (args[0] === 'scan') {
    const options = args.slice(1);
    const index = options.indexOf('--base-url');
    let url;
    if (index !== -1) {
      url = options.splice(index,2)[1];
      if (!url || !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(url))
        throw new Error('Use --base-url with an explicit loopback origin such as http://localhost:3000');
      new URL(url);
    }
    if (options.length > 1 || options[0]?.startsWith('-')) throw new Error(usage);
    const results = await scan(options[0],url,getBrowser);
    if (results.some(row=>['Error','Inconclusive'].includes(row.status))) process.exitCode=1;
  } else {
    if (args[0] === 'investigate') args.shift();
    if (!args.length || args.length>2) throw new Error(usage);
    await mkdir('artifacts',{recursive:true});
    const status = await investigate(args[0],args[1],'artifacts/repro-'+Date.now(),getBrowser);
    if (status === 'Inconclusive') process.exitCode=1;
  }
} catch (error) {
  console.error('ReproLab • '+hint(error));
  process.exitCode=1;
} finally {
  await browser?.close();
}
