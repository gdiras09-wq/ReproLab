import {createHash} from 'node:crypto';
import {mkdir,readFile,readdir,writeFile,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {validatePlan} from './workflow.mjs';

export function cleanPlan(input,origin){
  if(input?.version!==1 || typeof input.name!=='string' || !input.name.trim() ||
     input.name.length>80 || typeof input.url!=='string' || input.url.length>2000 ||
     typeof input.visual!=='boolean') throw Error('Choose a named ReproLab v1 plan with a local URL.');
  const {start,steps,visual}=validatePlan(input,origin);
  if(start.search||start.hash) throw Error('Remove the query and fragment from the starting URL before saving.');
  return {version:1,name:input.name.trim(),url:start.href,visual,steps:steps.map(({action,target,value})=>{
    if(['path','visit'].includes(action)&&/[?#]/.test(target)) throw Error('Remove queries and fragments from saved paths.');
    return {action,target,value:action==='text'?value:''};
  })};
}

export async function planCommand(dir,origin,{op,plan,id}){
  if(op==='preview') return cleanPlan(plan,origin);
  await mkdir(dir,{recursive:true});
  const valid=/^[a-f0-9]{64}$/;
  const file=key=>join(dir,key+'.json');
  const read=async key=>cleanPlan(JSON.parse(await readFile(file(key),'utf8')),origin);
  if(op==='list'){
    const plans=[];
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const key=entry.name.slice(0,-5);
      if(!entry.isFile()||!entry.name.endsWith('.json')||!valid.test(key)) continue;
      try{plans.push({id:key,name:(await read(key)).name});}catch{continue;}
    }
    return plans.sort((a,b)=>a.name.localeCompare(b.name));
  }
  if(op==='save'){
    const data=cleanPlan(plan,origin);
    const key=createHash('sha256').update(data.name.toLowerCase()).digest('hex');
    try{await writeFile(file(key),JSON.stringify(data),{flag:'wx',mode:0o600});}
    catch(err){
      if(err.code==='EEXIST') throw Error('Name already used. Choose another name.');
      throw err;
    }
    return {id:key};
  }
  if(typeof id!=='string'||!valid.test(id)) throw Error('Choose a saved plan.');
  if(op==='load') return read(id);
  if(op==='delete'){await unlink(file(id));return {deleted:true};}
  throw Error('Unknown plan command.');
}
