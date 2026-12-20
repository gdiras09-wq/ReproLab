import {existsSync} from 'node:fs';

const edge=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'];

// Picks REPRO_CHANNEL, then installed Edge on Windows, then Playwright's Chromium, then Chrome.
export async function launchBrowser() {
  const {chromium}=await import('@playwright/test');
  const wanted=process.env.REPRO_CHANNEL;
  const order=wanted ? [wanted] :
    [...(edge.some(existsSync)?['msedge']:[]),undefined,'chrome'];
  let last;
  for(const channel of [...new Set(order)]) {
    try { return await chromium.launch({channel}); } catch(error) { last=error; }
  }
  throw last;
}
