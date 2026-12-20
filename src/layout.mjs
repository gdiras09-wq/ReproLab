// Runs inside the page. Only return measurements, structural locators and fixed messages.
export function inspectLayout(){
  const width=document.documentElement.clientWidth;
  const height=innerHeight;
  const findings=[];
  let total=0;
  const select=selector=>Array.from(document.querySelectorAll(selector));
  function locator(el){
    const parts=[];
    while(el && el!==document.body && el!==document.documentElement){
      const siblings=Array.from(el.parentElement?.children||[]).filter(x=>x.localName===el.localName);
      parts.unshift(el.localName+(siblings.length>1?':nth-of-type('+(siblings.indexOf(el)+1)+')':''));
      el=el.parentElement;
    }
    return parts.length?'body > '+parts.join(' > '):'html';
  }
  function flag(area,el,message,fix){
    total++;
    if(findings.length<60) findings.push({area,selector:locator(el),message,fix});
  }
  function visible(el){
    const box=el.getBoundingClientRect();
    return box.width>0 && box.height>0 && getComputedStyle(el).visibility==='visible';
  }
  function named(el){
    if(el.getAttribute('aria-label')?.trim() || el.title?.trim()) return true;
    if(el.getAttribute('aria-labelledby')?.split(/\s+/).some(id=>document.getElementById(id)?.textContent.trim())) return true;
    if(Array.from(el.labels||[]).some(label=>label.textContent.trim())) return true;
    if(el.matches('input[type=submit],input[type=reset]')) return true;
    if(el.matches('input[type=button]')) return !!el.value.trim();
    if(el.matches('input[type=image]')) return !!el.alt.trim();
    if(el.matches('select,textarea,input')) return false;
    return !!(el.innerText?.trim() || el.querySelector('img[alt]:not([alt=""]),svg title'));
  }
  const overflow=Math.max(0,document.documentElement.scrollWidth-width);
  if(overflow>1) flag('Layout',document.documentElement,'Page overflows horizontally by '+overflow+' px.',
    'Inspect fixed widths, minimum widths and long unbroken content at this viewport.');
  const buttons=select('button,[role="button"],input[type=button],input[type=submit],input[type=reset],input[type=image]').filter(visible);
  let tested=0;
  for(const button of buttons){
    if(!named(button)) flag('Accessibility',button,'No obvious button name.','Provide visible text or an accessible name.');
    if(button.matches(':disabled,[aria-disabled=true]')) continue;
    const box=button.getBoundingClientRect();
    const x=box.left+box.width/2,y=box.top+box.height/2;
    if(x<0 || x>=width || y<0 || y>=height) continue;
    tested++;
    const hit=document.elementFromPoint(x,y);
    if(!hit || !button.contains(hit))
      flag('Button',button,'The center of this button cannot receive a pointer click.','Check overlays and pointer-events. Confirm manually whether the button is meant to be active.');
  }
  const links=select('a[href]').filter(visible);
  for(const link of links){
    let target;
    try {target=new URL(link.href,location.href);} catch {continue;}
    if(target.origin!==location.origin || target.pathname!==location.pathname || target.search!==location.search) continue;
    // Hash routers also use query-only routes, e.g. #?q=failed.
    if(!target.hash || /^#(\/|\?|!|:~:|top$)/i.test(target.hash)) continue;
    let id;
    try {id=decodeURIComponent(target.hash.slice(1));} catch {continue;}
    if(!document.getElementById(id) && !Array.from(document.getElementsByName(id)).some(x=>x.localName==='a'))
      flag('Navigation',link,'No matching section for this fragment.','Check the target ID or confirm that a client-side router handles this link.');
  }
  const fields=select('input:not([type=hidden]),select,textarea').filter(el=>visible(el)&&!buttons.includes(el));
  let required=0,invalidRejected=0;
  for(const field of fields){
    if(!named(field)) flag('Accessibility',field,'No obvious label for this field.','Associate a label using for and id, or provide an accessible name.');
    if(!field.required || field.disabled || field.readOnly || field.matches(':disabled')) continue;
    required++;
    if(field.form?.noValidate || !field.willValidate){
      flag('Form',field,'Native validation is bypassed for a required field.','Confirm that custom validation handles empty values and displays a useful message.');
      continue;
    }
    // Exercise the browser constraint on a detached copy. No changes to the live form.
    const copy=field.cloneNode(true);
    copy.removeAttribute('form');
    if(copy.matches('input[type=checkbox],input[type=radio]')) copy.checked=false;
    else copy.value='';
    if(copy.validity.valueMissing) invalidRejected++;
    else flag('Form',field,'An empty copy did not trigger the missing-value constraint.','Verify whether this input type supports required and check custom validation.');
  }
  const images=select('img').filter(img=>img.getClientRects().length && getComputedStyle(img).visibility==='visible');
  for(const image of images){
    if(!image.hasAttribute('alt') && !image.matches('[aria-hidden=true],[role=presentation],[role=none]') && !named(image))
      flag('Accessibility',image,'Image has no alt attribute.','Provide an alternative description or use empty alt text for decorative images.');
    if(image.complete && image.currentSrc && !image.naturalWidth)
      flag('Image',image,'Image did not render.','Check the image path and blocked requests before changing the page.');
  }
  return {width,height,overflow,buttons:buttons.length,tested,links:links.length,fields:fields.length,
    required,invalidRejected,images:images.length,total,findings};
}

export async function inspectViewports(page){
  const screens=[];
  const original=page.viewportSize();
  try {
    for(const [name,width,height] of [['Desktop',1280,720],['Tablet',768,1024],['Mobile',390,844]]){
      if(page.viewportSize()?.width!==width || page.viewportSize()?.height!==height){
        await page.setViewportSize({width,height});
        await page.waitForTimeout(350);
      }
      screens.push({name,...await page.evaluate(inspectLayout)});
    }
  } finally {
    if(original) await page.setViewportSize(original);
  }
  return screens;
}

export function performanceSnapshot(){
  const nav=performance.getEntriesByType('navigation')[0];
  const paint=performance.getEntriesByName('first-contentful-paint')[0];
  const resources=performance.getEntriesByType('resource');
  return {responseStartMs:nav?Math.round(nav.responseStart):null,
    domReadyMs:nav?Math.round(nav.domContentLoadedEventEnd):null,
    firstPaintMs:paint?Math.round(paint.startTime):null,
    resources:resources.length,longestResourceMs:Math.round(resources.reduce((max,r)=>Math.max(max,r.duration),0))};
}
