import {spawn} from 'node:child_process';
import {studio} from './studio.mjs';

const app=await studio();
console.log('ReproLab 1.0 RC2   '+app.origin+'\nLocal files   '+app.folder+'\nPress Ctrl+C to stop.');
if(!process.argv.includes('--no-open')) {
  const [cmd,...args]=process.platform==='win32' ? ['rundll32.exe','url.dll,FileProtocolHandler'] :
    [process.platform==='darwin'?'open':'xdg-open'];
  const child=spawn(cmd,[...args,app.origin],{stdio:'ignore',windowsHide:true});
  child.on('error',()=>console.log('Open the address above in your browser.'));
  child.unref();
}
process.once('SIGINT',async()=>{await app.close();process.exit(0);});
