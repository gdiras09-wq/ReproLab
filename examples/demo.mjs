import { demoServer } from './app.mjs';
import { once } from 'node:events';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { capture } from './capture.mjs';

const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
if (!process.env.REPRO_CHANNEL && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'))
  process.env.REPRO_CHANNEL = 'msedge';
const run = (...args) => promisify(execFile)(process.execPath, args, {timeout:120000});
let spec = process.argv[2];
let input = 'examples/search.json';
if (spec === '--trace') {
  input = await capture();
  console.log('Captured', input);
  spec = undefined;
}
for (const fixed of [false, true]) {
  const server = demoServer(fixed).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    process.env.BASE_URL = 'http://127.0.0.1:' + server.address().port;
    if (!fixed && !spec) {
      const {stdout} = await run('src/cli.mjs', input, process.env.BASE_URL);
      console.log(stdout);
      spec = stdout.match(/Generated (.+)/)[1].trim();
    }
    try {
      await run(cli, 'test', spec.split('/').pop(), '--reporter=list', '--workers=1');
      if (!fixed) throw new Error('Buggy build unexpectedly passed');
      console.log('Fixed build: PASS');
    } catch (error) {
      if (fixed || !error.stdout?.includes('Reversed response result') ||
          !error.stdout.includes('Received:') || !error.stdout.includes('1 failed')) throw error;
      console.log('Buggy build: FAIL as expected');
    }
  } finally {
    server.close();
  }
}
