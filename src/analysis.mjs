export function overlap(timing) {
  if (!timing?.length) return undefined;
  const latestStart = Math.max(...timing.map(t => t.start));
  const firstEnd = Math.min(...timing.map(t => t.start + t.duration));
  return firstEnd - latestStart;
}

export function explain(scenario, trials) {
  const n = scenario.responses.length;
  if (!trials.length) {
    if (overlap(scenario.timing) <= 0)
      return 'No common request window in this recording. Holding every response could block a later action. Capture overlapping requests or narrow the scenario.';
    return 'Preview only. No experiments ran.';
  }
  if (trials[0].status !== 'Pass') return 'The baseline did not pass. No response-order conclusion is reliable.';
  if (trials.some(t=>t.status === 'Inconclusive'))
    return 'At least one trial could not finish. Check the readiness markers and request timing before drawing conclusions.';
  if (trials.every(t=>t.status === 'Pass')) return 'All tested orders passed the selected text check. Other behavior was not tested.';
  const latest = n-1;
  const complete = trials.length === [1,1,2,6,24][n];
  if (complete && trials.every(t => (t.order.at(-1) === latest) === (t.status === 'Pass'))) {
    return 'The text matched only when response '+latest+' arrived last. An earlier request may overwrite newer UI state. Check for stale updates before rendering.';
  }
  return 'The selected text varied across delivery orders. Compare the passing and mismatching sequences before attributing a cause.';
}

export function issue(scenario, trials, summary) {
  const rows = trials.map(t=>'| '+t.order.join(' → ')+' | '+t.status+' |');
  return [
    '# Text changes when API responses arrive out of order',
    '', '## Reproduction', '',
    '1. Start the test application with disposable data.',
    '2. Run the generated Playwright test with BASE_URL pointing to the app.',
    '3. Compare the same text assertion under the baseline and reordered deliveries.',
    '', '**Expected** — The assertion passes in both orders.',
    '', '**Observed** — '+summary,
    '', '## Working hypothesis', '', explain(scenario,trials),
    '', '## Initial trials', '', 'IDs follow request start order, starting at zero.',
    '', '| Response order | Result |','| --- | --- |',...rows,
    '', 'Review the generated test for sensitive data before sharing. This draft intentionally omits URLs, inputs and payloads.', ''
  ].join('\n');
}
