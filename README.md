# ReproLab

[![ReproLab checks](https://github.com/gdiras09-wq/ReproLab/actions/workflows/reprolab.yml/badge.svg?branch=main)](https://github.com/gdiras09-wq/ReproLab/actions/workflows/reprolab.yml)

**Reproduce UI race conditions and turn them into Playwright regression tests.**

A search for `cats` finishes first. An older response for `cat` arrives later and overwrites the result. ReproLab replays the same actions with different response orders, checks the visible text and trims the steps needed to reproduce the mismatch.

[Interactive demo](https://gdiras09-wq.github.io/ReproLab/#demo) · [Watch the 30-second demo](https://gdiras09-wq.github.io/ReproLab/#video) · [Debug a search race](https://gdiras09-wq.github.io/ReproLab/playwright-race-condition.html)

[Install](docs/installation.md) · [Walkthrough](docs/walkthrough.md) · [Reference](docs/reference.md) · [Compatibility](docs/phase-3-compatibility.md)

![ReproLab showing the search demo with two requests and two possible delivery orders](docs/trace-explorer.png)

## Quick start

Use Node.js 24 and npm. The prerelease channel is `next`. For the registry build, run this from a folder where you want to keep local reports.

```sh
npx reprolab@next
```

Browser checks need installed Edge on Windows or a Playwright Chromium installation. To run **1.0.0-rc.2** from a source checkout, use the commands below in the folder containing `package.json`. On Windows with Edge installed, skip the Chromium download.

```sh
npm ci
npx playwright install chromium
npm start
```

Open **Trace explorer**, choose **Search race demo**, then select **Run demo**. ReproLab starts its own temporary app. When the status reads **Reproduced**, download the HTML report, Playwright test or Markdown issue draft.

The [installation guide](docs/installation.md) covers Windows, local package installation and common startup errors.

## Choose a starting point

| What you have | Where to start | What you get |
| --- | --- | --- |
| A Playwright trace from a flaky test | [Trace explorer](docs/reference.md#trace-explorer) | A preview of overlapping requests, replay results and a regression test for verified mismatches |
| A project folder or running local page | [Project check](docs/reference.md#project-check) | Project metadata, browser diagnostics, layout checks and comparable JSON reports |
| A user journey to repeat after a change | [Workflows](docs/reference.md#workflows) | Suggested checks, editable plans, screenshot comparisons and PDF reports |
| A directory of recordings | [Batch investigations](docs/reference.md#batch-investigations) | A searchable local HTML dashboard and machine-readable results |

## Verify the fix

```sh
npm run demo:trace
```

This records three searches, tests six response orders and runs a generated regression test against two builds. Look for both lines.

```text
Buggy build: FAIL as expected
Fixed build: PASS
```

The failing result on the first build confirms that the test catches the known bug. Follow the [illustrated walkthrough](docs/walkthrough.md) to interpret the evidence and try your own app.

## Help test RC2

After the search demo, can you tell which response left the wrong text on screen? If you stopped earlier, tell us which step got in the way.

[Share first-run feedback](https://github.com/gdiras09-wq/ReproLab/issues/new?template=feedback.yml) · [Report a bug](https://github.com/gdiras09-wq/ReproLab/issues/new?template=bug.yml) · [Browse issues](https://github.com/gdiras09-wq/ReproLab/issues)

Issues are public. Describe the steps with sample data and leave out private URLs, credentials, trace ZIPs and reports.

## Scope and privacy

- Trace replay supports one browser context, one page navigation, two to four distinct overlapping same-origin JSON GET responses and one positive text assertion. See the [recording requirements](docs/reference.md#run-a-trace).
- A mismatch shows that response order affects the selected text. A passing workflow covers only the expected outcomes you configured.
- Use trusted recordings, a disposable app and sample data. Replaying actions can change server state. Service worker and network restrictions can also affect what renders.
- Keep `artifacts/` private. Recordings, generated tests and reports can contain application data. Saved plans omit fill values but retain URLs, selectors and expected text.

[Contributing](CONTRIBUTING.md) · [Release notes](CHANGELOG.md)

## License

[MIT](LICENSE) © 2026 gdiras09-wq.
