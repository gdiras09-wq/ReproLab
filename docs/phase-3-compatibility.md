# Phase 3 compatibility checks

Run `npm run test:compatibility` from the checkout after `npm ci` and browser setup. This uses the installed distributions, a synthetic OpenAPI document and a locally generated Playwright report. It serves files on loopback and writes a summary and available PDFs under `artifacts/compatibility-*/`.

## Windows results

| Local application | HTTP | Suggested checks | Independent checks | Layout flags at 1280, 768, 390 px |
| --- | --- | --- | --- | --- |
| Swagger UI 5.36.0 | 200 | 8 | 3 of 3 passed | 1, 1, 1 |
| Playwright HTML Report 1.66.1 | 200 | 4 | 3 of 3 passed | 0, 0, 0 |
| Playwright Trace Viewer 1.66.1 | 200 | 0 | Incomplete | 0, 0, 1 on the incomplete page |

The suite selects up to three visibility or click-readiness checks per application. It does not submit forms, exercise application logic or verify all suggested checks. The Swagger UI field-label warning needs manual review.

The report uses hash queries for navigation. Eight links per viewport were initially flagged as missing sections. The checker now skips query routes beginning with `#?`. Ordinary missing section IDs are still checked.

Trace Viewer requires a service worker to render. The restricted check saw a blank screen. A separate reference browser using only the bundled viewer with service workers enabled showed 24 visible buttons. The suite verifies the warning in Project Check and discovery. The viewer itself remains unverified. The normal checker still blocks service workers.

The thesis application on localhost port 3000 refused connections during this run. Neither sign-in page was evaluated. No production accounts or live third-party services were used.

## Replay reliability

The recorded three-search demo exposed an importer regression. Readiness markers now stay with their recorded responses before sorting by request start time. The previously failing archive matched the expected fixture after the correction. A fresh trace produced six completed orders and reproduced the mismatch in three verification pairs. The generated test failed on the buggy build and passed on the fixed build.

Full trials now wait up to 3 seconds for pending requests after the last action. Short minimization probes still wait 600 ms. An incomplete trial reports missing request counts or a browser timeout. The previous isolated inconclusive run had insufficient evidence to identify its cause. The delayed-request regression test covers one possible cause.
