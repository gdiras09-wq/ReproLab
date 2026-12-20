import {readdir, mkdir, lstat, writeFile, mkdtemp} from 'node:fs/promises';
import {join, relative} from 'node:path';
import {investigate} from './investigate.mjs';
import {dashboard} from './dashboard.mjs';

const excluded = new Set(['.git','node_modules','playwright-report','dist','build','.next']);
export async function discover(input) {
  const files = [];
  async function walk(path, optional=false) {
    const info = await lstat(path).catch(error=>{
      if (optional && error.code==='ENOENT') return null;
      throw error;
    });
    if (!info || info.isSymbolicLink()) return;
    if (info.isFile()) {
      if (/\.zip$/i.test(path)) files.push(path);
      return;
    }
    if (!info.isDirectory()) return;
    for (const item of await readdir(path,{withFileTypes:true})) {
      if (item.isDirectory() && !excluded.has(item.name) && !item.name.startsWith('scan-'))
        await walk(join(path,item.name));
      if (item.isFile() && /\.zip$/i.test(item.name)) files.push(join(path,item.name));
    }
  }
  if (input) await walk(input);
  else {
    await walk('test-results',true);
    await walk('artifacts',true);
    if ((await readdir('.')).includes('trace.zip')) await walk('trace.zip');
  }
  return files.sort();
}

export function hint(error) {
  if (error.code==='ENOENT') return 'Path not found. Check the trace or folder path.';
  if (/invalid zip|invalid distance|end of file|unexpected token/i.test(error.message))
    return 'Cannot parse archive. Record a new Playwright trace with snapshots enabled.';
  if (/Executable doesn't exist|browserType.launch/.test(error.message))
    return 'Browser unavailable. Run npx playwright install chromium or set REPRO_CHANNEL=msedge.';
  if (/ERR_CONNECTION_REFUSED/.test(error.message)) return 'Start the app and check the local port.';
  return error.message.split('\n')[0];
}

export async function scan(input,url,getBrowser) {
  const project = (await readdir('.')).find(f=>/^playwright\.config\.[cm]?[jt]s$/.test(f));
  const files = await discover(input);
  const color = (n,s)=>process.stdout.isTTY && process.env.NO_COLOR===undefined ? '\x1b['+n+'m'+s+'\x1b[0m' : s;
  console.log(color(36,'ReproLab 1.0 RC2')+'  /  '+(project || 'Standalone traces')+'  /  '+(url?'Replay':'Preview'));
  if (!files.length) throw new Error('No ZIP files found. Run npm run demo:trace or pass a Playwright trace folder.');
  await mkdir('artifacts',{recursive:true});
  const folder = await mkdtemp(join('artifacts','scan-'));
  const rows = [];
  for (const [index,file] of files.entries()) {
    const id=String(index+1).padStart(3,'0');
    const row={file:relative('.',file),id};
    const log=(...args)=>{ if (url) console.log('  ',...args); };
    console.log('['+(index+1)+'/'+files.length+'] '+row.file);
    try {
      row.status=await investigate(file,url,join(folder,id),getBrowser,log,row);
    } catch (error) {
      row.status='Error';
      row.note=hint(error);
    }
    if (row.hasReport) row.report=id+'.html';
    const detail = row.status==='Error' ? row.note : row.stats;
    console.log(color(({Error:31,Passed:32,Reproduced:33,Inconclusive:33})[row.status]||36,row.status),detail);
    rows.push(row);
  }
  const output = join(folder,'index.html');
  await writeFile(output,dashboard(rows,!!url));
  await writeFile(join(folder,'results.json'),JSON.stringify(rows,null,2));
  console.log(Object.entries(Object.groupBy(rows,r=>r.status)).map(([key,list])=>key+' '+list.length).join('  ·  '));
  console.log('Dashboard',output);
  return rows;
}
