const ignore=/^(node_modules|vendor|dist|build|coverage|\.git|\.venv|venv|\.next|target|__pycache__|playwright-report)$/i;
const languages={ts:'TypeScript',tsx:'TypeScript',js:'JavaScript',jsx:'JavaScript',mjs:'JavaScript',php:'PHP',py:'Python',java:'Java',cs:'C#',go:'Go',html:'HTML',css:'CSS',vue:'Vue',rb:'Ruby',rs:'Rust'};
const frameworks={next:'Next.js',react:'React',vue:'Vue',nuxt:'Nuxt',express:'Express',vite:'Vite','@angular/core':'Angular','@nestjs/core':'NestJS','laravel/framework':'Laravel','symfony/framework-bundle':'Symfony',svelte:'Svelte',django:'Django',fastapi:'FastAPI',flask:'Flask'};
export async function inspect(files) {
  const counts=new Map(),stack=new Set(),starts=new Set(),traces=[],warnings=[];
  let name,tests=0,configs=0,total=0,dependencies=0,playwright=false,bytes=0;
  for(const file of files) {
    const [root,...parts]=file.webkitRelativePath.split('/');
    if(!parts.length || parts.some(part=>ignore.test(part))) continue;
    name??=root;
    const base=parts.pop();
    const ext=base.split('.').pop().toLowerCase();
    const lang=languages[ext];
    if(typeof lang==='string') counts.set(lang,(counts.get(lang)||0)+1);
    total++;
    if(/^playwright\.config\.[mc]?[jt]s$/i.test(base)) configs++;
    if(/\.(test|spec)\.[mc]?[jt]sx?$|^test_.*\.py$|Test\.(java|php|cs)$/.test(base)) tests++;
    if(/^trace\.zip$/i.test(base) || (ext==='zip' && parts.includes('test-results'))) traces.push(file);
    if(base==='manage.py') stack.add('Django');
    if(!['package.json','composer.json','requirements.txt','pyproject.toml'].includes(base)) continue;
    if(file.size>524288 || bytes+file.size>4194304) {warnings.push('Skipped large manifests.');continue;}
    bytes+=file.size;
    try {
      const text=await file.text();
      if(base.endsWith('.json')){
        const data=JSON.parse(text);
        const deps=Object.keys(base==='package.json'?{...data.dependencies,...data.devDependencies}:{...data.require,...data['require-dev']});
        dependencies+=deps.length;
        for(const dep of deps) if(Object.hasOwn(frameworks,dep)) stack.add(frameworks[dep]);
        if(deps.includes('@playwright/test') || deps.includes('playwright')) playwright=true;
        if(base==='package.json') for(const key of ['dev','start','serve']){
          if(typeof data.scripts?.[key]==='string') starts.add((parts.join('/')||'.')+'  ·  npm run '+key);
        }
      } else {
        for(const dep of ['django','fastapi','flask']) if(new RegExp('\\b'+dep+'\\b','i').test(text)) stack.add(frameworks[dep]);
      }
    } catch {warnings.push('Could not read '+base+'.');}
  }
  if(!name) throw new Error('Choose a project folder that contains source files.');
  return {name,total,tests,configs,playwright:playwright||configs>0,dependencies,traces,
    languages:[...counts].sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' ('+v+')'),
    stack:[...stack],starts:[...starts],warnings:[...new Set(warnings)]};
}
