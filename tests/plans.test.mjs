import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPlan,planCommand} from '../src/plans.mjs';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const origin='http://127.0.0.1:8081';
const plan={version:1,name:'Example',url:'http://localhost:3000/',visual:false,
  steps:[{action:'fill',target:'#input',value:'private'},{action:'text',target:'p',value:'Ready'}]};
test('rejects invalid imports and strips fill values and extra fields',()=>{
  const clean=cleanPlan({...plan,reviewed:true},origin);
  assert.equal(clean.steps[0].value,'');
  assert.equal(clean.steps[1].value,'Ready');
  assert.equal(clean.reviewed,undefined);
  for(const change of [{version:2},{url:origin},{url:'https://example.org/'},{url:plan.url+'?key=abc'},
    {name:' '},{steps:[{action:'path',target:'/x#secret'}]},{steps:[]}]){
    assert.throws(()=>cleanPlan({...plan,...change},origin));
  }
});
test('saved plans survive another read without overwriting existing names',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'reprolab-plans-'));
  const call=body=>planCommand(dir,origin,body);
  const {id}=await call({op:'save',plan});
  assert.doesNotMatch(await readFile(join(dir,id+'.json'),'utf8'),/private/);
  await assert.rejects(call({op:'save',plan}),/already used/);
  await assert.rejects(call({op:'delete',id:'../other'}));
  assert.deepEqual(await call({op:'load',id}),cleanPlan(plan,origin));
  await call({op:'delete',id});
  assert.deepEqual(await call({op:'list'}),[]);
});
