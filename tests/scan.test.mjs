import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {strToU8,zipSync} from 'fflate';
import {dashboard} from '../src/dashboard.mjs';

const cli=fileURLToPath(new URL('../src/cli.mjs',import.meta.url));
const run=(cwd,...args)=>promisify(execFile)(process.execPath,[cli,'scan',...args],{cwd});
test('start --help prints usage without launching a dashboard',async()=>{
  const {stdout}=await promisify(execFile)(process.execPath,[cli,'start','--no-open','--help'],{timeout:15000});
  assert.match(stdout,/npx reprolab scan/);
  assert.doesNotMatch(stdout,/Press Ctrl/);
});
async function workspace(t) {
  const cwd=await mkdtemp(join(tmpdir(),'reprolab-test-'));
  t.after(()=>rm(cwd,{recursive:true,force:true}));
  return cwd;
}
test('discovers nested traces, ignores dependencies and continues after bad archive',async t=>{
  const cwd=await workspace(t);
  const dir=join(cwd,'test-results','search');
  await mkdir(join(dir,'node_modules'),{recursive:true});
  await writeFile(join(cwd,'playwright.config.ts'),'throw Error("must not execute")');
  await writeFile(join(dir,'bad.zip'),'broken');
  await writeFile(join(dir,'node_modules','ignored.zip'),'broken');
  const lines=rows=>strToU8(rows.map(r=>JSON.stringify(r)).join('\n'));
  const zip=zipSync({
    'trace.trace':lines([
      {type:'before',method:'goto',params:{url:'http://localhost/'}},
      {type:'before',method:'expect',params:{selector:'#out',expression:'to.have.text',expectedText:[{string:'B'}]}}
    ]),
    'trace.network':lines([1,2].map(i=>({snapshot:{
      request:{method:'GET',url:'http://localhost/'+i},
      response:{status:200,content:{mimeType:'application/json',text:'{}'}}
    }})))
  });
  await writeFile(join(dir,'trace.zip'),zip);
  const result=await run(cwd).catch(err=>err);
  assert.equal(result.code,1);
  assert.match(result.stdout,/playwright.config.ts/);
  const index=result.stdout.match(/Dashboard (.+)/)[1].trim();
  const rows=JSON.parse(await readFile(join(cwd,index,'..','results.json')));
  assert.deepEqual(rows.map(r=>r.status),['Error','Preview']);
  assert.match(await readFile(join(cwd,index),'utf8'),/002\.html/);
  assert.match(await readFile(join(cwd,index,'..',rows[1].report),'utf8'),/Preview only/);
});
test('rejects nonlocal targets before replay',async t=>{
  const cwd=await workspace(t);
  await assert.rejects(run(cwd,'--base-url','https://example.com'),/loopback/);
});
test('gives next steps for empty projects',async t=>{
  const cwd=await workspace(t);
  await assert.rejects(run(cwd),/No ZIP files found/);
});
test('dashboard escapes untrusted filenames and errors',()=>{
  const html=dashboard([{file:'<svg onload=alert(1)>',status:'Error',note:'</script><script>alert(1)'}],false);
  assert.doesNotMatch(html,/<svg|<script>alert/);
});
