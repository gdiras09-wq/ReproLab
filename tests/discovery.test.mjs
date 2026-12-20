import test from 'node:test';
import assert from 'node:assert/strict';
import {selectTests,selectedPages} from '../src/discovery.mjs';

test('page scans accept up to five distinct starting-page links only',()=>{
  const start=new URL('http://localhost:3000/admin/');
  const tests=['/a','/b','/c','/d','/e','/f','/a','//example.org','/admin/','/x?q=1'].map(path=>({action:'navigate',path}));
  tests.push({action:'ready',path:'/btn'},{action:'navigate',path:'/nested',pagePath:'/a'});
  const source={start,tests};
  assert.deepEqual(selectedPages(source,[0,1,2,3,4]).map(u=>u.pathname),['/a','/b','/c','/d','/e']);
  for(const ids of [[0,1,2,3,4,5],[0,6],[7],[8],[9],[10],[11],[]]) assert.throws(()=>selectedPages(source,ids));
});

const snapshot={tests:Array.from({length:13},(_,id)=>({id,action:'visible'}))};
test('only server-discovered tests can run, in the user-selected order',()=>{
  assert.deepEqual(selectTests(snapshot,[2,0]),[snapshot.tests[2],snapshot.tests[0]]);
  for(const ids of [[],[1,1],[13],[-1],['0'],[{}],[1.5],snapshot.tests.map(t=>t.id)]){
    assert.throws(()=>selectTests(snapshot,ids),/Discover again/);
  }
  assert.throws(()=>selectTests(undefined,[0]),/Discover again/);
});
