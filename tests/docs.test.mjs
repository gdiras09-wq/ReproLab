import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('documentation links, screenshots and npm scripts resolve',async()=>{
  const root=new URL('../',import.meta.url);
  const pkg=JSON.parse(await readFile(new URL('package.json',root),'utf8'));
  const queue=new Set(['README.md','CONTRIBUTING.md','CHANGELOG.md'].map(path=>new URL(path,root).href));
  for(const href of queue){
    const doc=await readFile(new URL(href),'utf8');
    for(const [,script] of doc.matchAll(/\bnpm(?:\.cmd)? run ([\w:-]+)/g))
      assert.ok(Object.hasOwn(pkg.scripts,script),'Missing script '+script);
    for(const [,path] of doc.matchAll(/\]\(([^)]+)\)/g)){
      if(/^https?:/.test(path)) continue;
      const target=new URL(path,href);
      const hash=target.hash.slice(1);
      target.hash='';
      assert.ok(target.href.startsWith(root.href),path);
      const content=await readFile(target);
      if(target.pathname.endsWith('.png')) assert.equal(content.subarray(1,4).toString(),'PNG',path);
      if(target.pathname.endsWith('.md')) queue.add(target.href);
      if(hash){
        const headings=[...content.toString().matchAll(/^#+ (.+)$/gm)].map(m=>m[1].trim().toLowerCase().replaceAll(' ','-'));
        assert.ok(headings.includes(hash),path);
      }
    }
  }
});
