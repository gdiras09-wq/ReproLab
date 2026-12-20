import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from '../studio/project.mjs';
import {localPage,isSearchFixture} from '../src/page-check.mjs';

const file=(path,text=()=>{throw Error('Unexpected read')})=>({webkitRelativePath:'Thesis/'+path,text,size:123});
test('summarizes project metadata without reading source, secrets or dependency trees',async()=>{
  let reads=0;
  const avoid=()=>{reads++;return '{}';};
  const data=await inspect([
    file('.env',avoid),file('src/App.tsx',avoid),file('node_modules/pkg/package.json',avoid),
    file('tests/home.spec.ts',avoid),file('playwright.config.ts',avoid),file('test-results/home/trace.zip',avoid),
    file('web/package.json',()=>JSON.stringify({dependencies:{react:'19'},scripts:{dev:'vite'}})),
    file('composer.json',()=>'{"require":{"laravel/framework":"*"}}')
  ]);
  assert.equal(reads,0);
  assert.deepEqual(data.stack,['React','Laravel']);
  assert.equal(data.tests,1);
  assert.equal(data.playwright,true);
  assert.equal(data.traces.length,1);
  assert.deepEqual(data.starts,['web  ·  npm run dev']);
});
test('handles malformed manifests and lists supported Python tools',async()=>{
  const data=await inspect([file('package.json',()=>'{'),file('requirements.txt',()=>'django==5.1')]);
  assert.equal(data.warnings.length,1);
  assert.deepEqual(data.stack,['Django']);
});
test('page check only accepts local HTTP apps outside the dashboard',()=>{
  const origin='http://127.0.0.1:5000';
  for(const target of ['https://example.com','file:///app','http://localhost:5000','http://user@localhost:3000'])
    assert.throws(()=>localPage(target,origin));
  assert.equal(localPage('http://localhost:3000/students',origin).pathname,'/students');
});
test('arbitrary projects do not inherit demo mode',()=>{
  assert.equal(isSearchFixture({path:'/',selector:'#result',expected:'cats',steps:[]}),false);
});
