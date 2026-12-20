import { readFile, writeFile } from 'node:fs/promises';
import { replay } from './replay.mjs';
import { minimize } from './minimize.mjs';
import { importTrace, orders } from './trace.mjs';
import { report } from './report.mjs';
import { explain, overlap, issue } from './analysis.mjs';
import {isSearchFixture} from './page-check.mjs';

export async function investigate(file, baseURL, prefix, getBrowser, log = console.log, details = {}) {
  const trace = /\.zip$/i.test(file);
  const scenario = trace ? importTrace(await readFile(file)) : JSON.parse(await readFile(file, 'utf8'));
  const count = scenario.responses.length;
  details.sample=trace && isSearchFixture(scenario);
  if (count < 2 || count > 4 || new Set(scenario.responses.map(r => r.path)).size !== count)
    throw new Error('Provide 2–4 distinct response paths');
  const permutations = orders(scenario.responses.map((_,i) => i));
  const trials = [];
  details.requests = scenario.responses.map((r,i)=>({path:r.path.split('?')[0],...scenario.timing?.[i]}));
  details.orders = permutations.length;
  details.actions = scenario.steps.length;
  details.results = [];
  const saveReport = async summary => {
    await writeFile(prefix + '.html', report(scenario, trials, summary), {flag:'wx'});
    details.hasReport = true;
    details.note = explain(scenario, trials);
    log('Report', prefix + '.html');
    log(details.note);
  };
  details.stats = [scenario.steps.length, 'actions,', count, 'responses,', permutations.length, 'orders'].join(' ');
  log(details.stats);
  if (overlap(scenario.timing) <= 0) {
    await saveReport('Skipped replay · Requests did not all overlap');
    return "Skipped";
  }
  if (!baseURL) {
    await saveReport('Preview only. Provide a running local app URL to run experiments.');
    return "Preview";
  }
  if (trace && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(baseURL))
    throw new Error('Trace replay requires an explicit localhost origin');
  details.phase = 'Launching browser';
  const browser = await getBrowser();
  async function run(steps, order, requestWaitMs) {
    const page = await browser.newPage({serviceWorkers:'block'});
    try {
      return await replay(page, baseURL, {...scenario, steps}, order, requestWaitMs);
    } finally {
      await page.close();
    }
  }
  try {
    const control = steps => run(steps, permutations[0]);
    const expected = scenario.expected;
    for (const order of permutations) {
      details.phase = 'Testing order ' + (trials.length+1) + ' of ' + permutations.length;
      try {
        const actual = await run(scenario.steps, order);
        trials.push({order, actual, status:actual === expected ? 'Pass' : 'Mismatch'});
      } catch (err) {
        if (err.name !== 'TimeoutError' && err.message !== 'Missing concurrent requests') throw err;
        const reason=err.detail || 'A browser action or page readiness check timed out.';
        trials.push({order, status:'Inconclusive',reason});
      }
      log(order.join(' → '), trials.at(-1).status);
      const {status,reason}=trials.at(-1);
      if(reason) log(reason);
      details.results.push({order,status,reason});
    }
    const candidate = trials.find(t => t.status === 'Mismatch');
    if (trials[0].status !== 'Pass' || !candidate) {
      await saveReport(trials[0].status !== 'Pass' ? 'Control did not pass. Check mocks and readiness markers.' : 'No mismatch reproduced in completed trials.');
      return trials.some(t=>t.status !== "Pass") ? "Inconclusive" : "Passed";
    }
    const {order, actual:failure} = candidate;
    const reversed = steps => run(steps, order);
    let inconclusive = 0;
    const steps = await minimize(scenario.steps, async candidate => {
      details.phase = 'Trying a shorter sequence · ' + candidate.length + ' actions';
      try {
        // Short probes can retain an extra step. Full verification uses the normal budget.
        return await run(candidate,order,600) === failure && await run(candidate,permutations[0],600) === expected;
      } catch (error) {
        if (error.name !== 'TimeoutError' && error.message !== 'Missing concurrent requests') throw error;
        inconclusive++;
        return false;
      }
    });
    for (let i = 0; i < 3; i++) {
      details.phase = 'Verifying reproduction · ' + (i+1) + ' of 3';
      if (await control(steps) !== expected || await reversed(steps) !== failure)
        throw new Error('Inconsistent replay. No test generated.');
    }
    const source = `import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block', channel: process.env.REPRO_CHANNEL || undefined });
const scenario = ${JSON.stringify({...scenario, steps}, null, 2)};

${replay.toString()}

test('result stays correct with reordered responses', async ({ page }) => {
  const actual = await replay(page, process.env.BASE_URL || ${JSON.stringify(baseURL)}, scenario, ${JSON.stringify(order)});
  expect(actual, 'Reversed response result').toBe(scenario.expected);
});
`;
    const output = prefix + '.spec.mjs';
    await writeFile(output, source, {flag:'wx'});
    log('Steps:', scenario.steps.length, '->', steps.length, '| Inconclusive deletions:', inconclusive);
    log('Matched 3/3 control and reordered pairs');
    const summary = 'Order ' + order.join(' → ') + ' reproduced the mismatch in 3/3 verification runs. Retained ' + steps.length + ' actions.';
    await saveReport(summary);
    await writeFile(prefix + '.issue.md', issue(scenario,trials,summary), {flag:'wx'});
    log('Issue draft', prefix + '.issue.md');
    log('Generated', output);
    return 'Reproduced';
  } catch (error) {
    await saveReport('Investigation stopped. See terminal for the error.');
    throw error;
  }
}
