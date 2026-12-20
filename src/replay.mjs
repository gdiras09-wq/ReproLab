// Kept self-contained so the generated test only needs Playwright.
export async function replay(page, baseURL, scenario, order, requestWaitMs=3000) {
  page.setDefaultTimeout(10000);
  const pending = new Map();
  let ready;
  const requestsReady=new Promise(resolve=>{ready=resolve;});
  if (scenario.fromTrace) {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === new URL(baseURL).origin && route.request().method() === 'GET'
        ? route.continue() : route.abort();
    });
  }
  for (const item of scenario.responses) {
    await page.route(url => url.href === new URL(item.path, baseURL).href, route => {
      if (route.request().method() !== 'GET' || pending.has(item.path)) return route.abort();
      pending.set(item.path, route);
      if(pending.size===order.length) ready();
    });
  }
  await page.goto(new URL(scenario.path, baseURL).href);
  for (const step of scenario.steps) {
    if (step.emitClick) await page.locator(step.emitClick).dispatchEvent('click');
    else if (step.click) await page.locator(step.click).click();
    else if (step.selectOption) await page.locator(step.selectOption).selectOption(step.options);
    else if (step.press) await page.locator(step.press).press(step.key);
    else if (step.check) await page.locator(step.check).check();
    else if (step.uncheck) await page.locator(step.uncheck).uncheck();
    else await page.locator(step.fill).fill(step.value);
  }
  // Hold all requests until the candidate sequence is ready.
  let timer;
  try {
    await Promise.race([requestsReady,new Promise(resolve=>{timer=setTimeout(resolve,requestWaitMs);})]);
  } finally { clearTimeout(timer); }
  if (pending.size !== order.length) {
    const error=new Error('Missing concurrent requests');
    error.detail='Received '+pending.size+' of '+order.length+' expected requests within '+requestWaitMs+' ms after the last action.';
    throw error;
  }
  for (const index of order) {
    const item = scenario.responses[index];
    await pending.get(item.path).fulfill({ json: item.json });
    if (item.processed) await page.locator(item.processed).waitFor({state:'attached'});
    else await page.waitForTimeout(150);
  }
  const result = page.locator(scenario.selector);
  if (scenario.fromTrace) return (await result.textContent()).replace(/\s+/g, ' ').trim();
  return result.innerText();
}
