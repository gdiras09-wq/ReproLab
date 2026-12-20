# ReproLab reference

Use the [installation guide](installation.md) first. Commands assume the repository root. For a guided example, follow the [demo walkthrough](walkthrough.md).

## Workflows

### Save and replay

In **Workflows**, build a plan, enter a unique name and choose **Save current plan**. Plans persist under `artifacts/plans` across dashboard restarts in the same working directory. **Load** restores the selected steps for review. Re-enter sample fill values, review the starting URL and screenshot setting, then confirm and choose **Run workflow**. Each replay needs confirmation.

**Duplicate**, **Delete** and **Export JSON** act on the selected saved copy. **Import JSON** opens a draft for review. Save it under an unused name to keep it. Only import trusted files. Plans store selectors, local URLs, paths and expected text in plain text. Fill values are omitted. Starting URLs and navigation paths containing queries or fragments cannot be saved.

### Discover tests

After **Discover Tests**, choose up to five distinct links under **Discover linked pages** and click **Scan selected pages**. Only eligible same-origin links on the starting page appear. Each page loads directly in a fresh session. Scans do not follow further links or inherit sign-in state. Use test data because even GET requests can change app state.

Review the groups below the scan. A failed page load appears separately and does not stop the other pages. Select up to 12 checks across groups and run them together for one PDF. The score covers only selected checks. Use **Use in Test Plan** to build a workflow for a single page. Rescanning resets check selections.

For a form, choose **Form checks** in **Test Plan** and select **Generate workflow**. The draft checks visibility of the form and up to 19 discovered fields belonging to it. Required fields take priority. **Expect required field** checks native empty-field validation on a detached copy. **Expect visible** checks the other fields. Password and file inputs are excluded. These steps never submit the form or verify authentication.

Select a discovered link in **Test Plan** and choose **Generate workflow** to draft a click and an expected path. Review both steps before running. The generator asks before replacing populated steps. Choosing a link in a click step also fills a following blank or automatically paired **Expect path**. A manual override stays intact. Buttons have no inferred destination. **Expect path** fails on HTTP 4xx or 5xx for the main document. It does not check API responses or verify sign-in.

When a path check fails, the local dashboard displays the expected and actual paths. Query strings and fragments are checked but hidden. Paths can still contain private data. The PDF omits destinations. Expand **Why requests were blocked** to see counts by restriction. A blocked request alone does not prove why a check failed.

Discovery also fills an empty **Starting URL** in **Test Plan**. When the URLs match, each supported step offers a dropdown for controls or paths found on the starting page. Choose a target to copy its selector or path, then review it. Enter test values and expected text yourself. Custom click steps activate controls and can change data. Existing steps keep their targets when you change URLs.

In **Workflows**, enter the local page URL and select **Discover Tests**. Discovery loads the page without clicking controls. Review the suggestions and CSS selectors, select up to 12, confirm your selection and choose **Run Tests**. Each selected test starts in a fresh browser context. Use the numbered results and **Download test PDF** to track failures.

| Suggestion | What it verifies |
| --- | --- |
| Click link | Follows a reviewed same-origin link and checks its destination and navigation response |
| Button readiness | Checks Playwright actionability without activating the button |
| Required field | Checks the native missing-value constraint on an empty, detached copy |
| Visibility | Checks that a visible form or field can still be located |

Use disposable local data. Links can change state. ReproLab skips common destructive link names, links with queries or fragments, external links and credentials fields. It inspects the main document after a short wait and offers up to 80 tests. Dynamic, authenticated or embedded controls may require a custom plan. Readiness does not verify a button's business logic. No test is automatically selected. Rediscover after changing the URL or restarting the dashboard.

### Guided workflows

Open **Workflows** and choose a trusted, disposable local app. Use a separate test database and synthetic inputs. The browser starts with a fresh context. It restricts requests to local same-origin GET and HEAD requests and blocks WebSockets. This is not a sandbox. Clicks and requests may still change application state. Never enter real credentials.

Start at a page with a link to a list. Adapt the selectors to the page. A sample plan might look like this.

| Step | Target | Value |
| --- | --- | --- |
| Click button or link | `a.students` | |
| Expect path | `/students` | |
| Fill field | `#search` | Luna |
| Click button or link | `#find` | |
| Expect text | `#result` | Luna |

Use **Open path** for direct navigation. **Expect path** includes the query and fragment. **Expect text** checks the entire visible element with whitespace normalization. Each plan accepts up to 20 steps and requires at least one expected result. Review each action, confirm the checkbox and run. The first failed step stops execution. The score is passed expectations divided by planned expectations. Skipped expectations remain unverified. It is not an overall project quality score.

Enable screenshots to compare the final 1280 × 720 viewport against the first passing run of the same plan in this server session. Re-run after changing the app. The comparison counts pixels where any RGB channel differs by more than 16. Dynamic data, font changes and animation can affect results. Review the images manually. The **Download PDF** button exports the outcome summary without test inputs or images. Screenshots remain on disk in the session's artifacts folder.

## Project check

Open **Project check → Select project folder**. The browser inspects filenames and small package.json, composer.json, requirements.txt and pyproject.toml manifests. It estimates languages, common frameworks, dependency declarations, test files and available npm scripts. It does not execute scripts, edit your project or send the folder to the server. Selecting a recording explicitly sends just that ZIP to the local dashboard.

To check a running page, start your own app and enter a local URL such as `http://localhost:3000/students`. You can skip folder selection. **Check page** opens that URL in a fresh browser context and monitors load plus one second. The JSON report includes the load event time, console and JavaScript error counts, failed requests and HTTP error statuses. External resources, WebSockets and non-GET/HEAD requests can be blocked, so confirm findings in a normal browser. Use trusted, disposable local apps only. This is a single-page smoke check, not a login, navigation or complete functional test.

Optional recordings include screenshots and network data. Keep them private. Open downloaded recordings with `npx playwright show-trace path/to/recording.zip`. A page-load recording has no text assertion and cannot directly drive response-order replay.

### Responsive and control checks

**Check desktop, tablet and mobile layouts** is selected by default in Project check. ReproLab resizes the same loaded page to 1280 × 720, 768 × 1024 and 390 × 844. These are browser viewports, not physical devices or separate page loads. Resize handlers may trigger requests. The original viewport is restored after inspection.

Expand each screen in the results to see structural selectors and suggested checks. Flags cover horizontal overflow, missing same-page fragment targets, broken image loads, missing labels or image alternatives, and enabled buttons whose centers are covered or cannot receive pointer input. Only centers inside the viewport are tested. Required-field checks use detached copies and native browser constraints. The checker does not click controls, follow links, submit forms or verify business rules. This is a preliminary accessibility and layout review, not a complete accessibility audit.

The desktop performance panel includes response start, first contentful paint when available, DOM readiness, resource count and longest observed resource duration. Timing is captured before resizing. JSON reports contain `timing` and, when enabled, `screens` with up to 60 finding details per viewport. These findings omit field values and page text. Other report sections and recordings may still contain private data.

### Comparing real-time behavior

Run **Project check** twice on the same local URL. Start with the default restricted check. For a trusted, disposable app, select **Allow local Socket.IO for this check** before the second run. This permits same-origin polling POSTs on the standard `/socket.io/` path and WebSocket messages on the corresponding host, port and scheme. The app can send messages and change server state. The checkbox resets after one submission.

The dashboard compares consecutive checks of the same URL in memory. To compare two exported v0.7 or later reports, use **Compare saved reports** and choose the earlier and later JSON files. Choose matching pages yourself. The comparison runs in the browser.

Endpoint detection is based on the standard path. Custom paths and separate real-time servers are unsupported. A successful polling response or incoming WebSocket message shows transport activity during the short observation window. It does not establish correct application behavior. Repeated diagnostics are grouped by displayed source, message, location, request type and method. Query values are omitted, so distinct requests can share a group. The JSON file retains individual diagnostic entries.

### Reading page diagnostics

Expand a severity group for the message, available source location, possible explanation and a suggested check. Locations are one-based browser coordinates and may point to bundled JavaScript. Suggestions follow rules and do not confirm a root cause.

**Failed requests** excludes requests explicitly blocked by ReproLab. **Blocked by ReproLab** lists the method, resource type and reason for each blocked operation. HTTP error responses are counted separately. Console totals include related browser messages grouped under a single matching request URL. A matching URL suggests a link, not definite causation. Ambiguous messages stay separate.

The JSON report includes these details in `diagnostics`. ReproLab strips URL queries and masks some common sensitive fields in messages. Custom console output, paths and recordings may still contain private information. Review them before sharing.

## Trace explorer

The bundled three-query search trace is recognized by its actions, mocks and assertion. Select **Reproduce sample** to start its temporary app automatically. Other recordings still need the corresponding local app.

1. Choose **Run demo** to start a temporary search app and reproduce a stale result. No additional server is needed for the demo.
2. For your own tests, select a trace from the library or drop a trusted Playwright ZIP up to 32 MiB. Importing only previews the recording.
3. Start your disposable test app, enter its local origin such as `http://localhost:3000`, and choose **Reproduce**. Follow the orders and verification progress. Only one investigation runs at a time.
4. Download the HTML report. Reproduced failures also offer a Playwright test and a Markdown issue draft. To reuse a test later, set BASE_URL to the running app. The demo's temporary port closes after each run.

The dashboard binds to 127.0.0.1. Local imports and generated files stay under `artifacts/scan-studio-*/`. The in-memory library resets when you restart the server. Re-import an uploaded ZIP if needed. Older static scan reports remain standalone previews. Use `npm run test:studio` for the browser smoke test.

## Batch investigations

ReproLab runs locally. It compares the text shown after different network response orders, trims unnecessary actions, and generates a Playwright spec when a mismatch repeats. It never posts to GitHub.

### Quick start

Run from the repository root with Node.js 22 or 24. Install dependencies once with `npm ci`. If you already have traces, run the scan directly. For a fresh checkout, run the local demo below first to create a trace.

```sh
npm run scan
```

This detects a Playwright config by filename in the current directory without running project code. It previews a root `trace.zip` and ZIPs under `test-results/` and `artifacts/`. It skips symlinks, dependencies and generated scan folders. Supply an explicit path for custom output locations. The CLI is local to this checkout.

```sh
npm run scan -- ./test-results
npm run scan -- ./test-results/search/trace.zip --base-url http://localhost:3000
```

Open the printed `artifacts/scan-*/index.html` path. Filter by status or type a filename. Keep the directory together so each report link works. The same directory includes `results.json`. Preview does not launch a browser. Replay targets a running loopback app that you control. Point it only at traces for that app. A batch reuses one browser and creates a fresh context for every trial. Server state persists.

| Status | Meaning |
| --- | --- |
| Preview | Imported without replay |
| Skipped | The recorded requests had no shared time window |
| Passed | All orders matched the text assertion |
| Reproduced | One failing order was verified three times |
| Inconclusive | The baseline or an experiment could not establish a result |
| Error | Inspect the archive, supported actions or local app setup |

The batch continues after a bad archive. Errors and inconclusive entries make the command exit nonzero. Reproducing a bug is a successful investigation. Check `results.json` if you want your own CI to fail on reproduced bugs.

### Continuous integration

The GitHub Actions workflow in `.github/workflows/reprolab.yml` runs the test suite, dashboard smoke check, Swagger UI scenarios and demo. It uploads HTML and JSON reports from the synthetic checks for seven days. The workflow excludes trace ZIPs and generated specs. Review report contents before adapting this to private applications.

| Command | What it checks |
| --- | --- |
| `npm test` | Trace parsing, minimization, order analysis and reporting |
| `npm run demo:trace` | A stale search result, followed by verification on a corrected build |
| `npm run test:swagger` | Swagger UI 5.36.0 with two synthetic OpenAPI documents served on loopback |

The Swagger UI integration runs two controls. In a single viewer the document selector stays disabled while loading, so ReproLab skips reordering the sequential requests. With two independent viewers the documents load concurrently. Both orders should preserve the second viewer's description. These checks exercise an external UI package in a controlled harness. They do not establish a defect in Swagger UI.

### Reading the results

Open the printed HTML report locally. Expand a timing bar to see when each request started and finished in the recording. The mismatch filter applies to the experiments table. When every permutation passes exactly when the latest request finishes last, the report suggests checking for stale UI updates. This is a hypothesis about the selected text.

Verified failures also produce a standalone `.spec.mjs` and a local `.issue.md` draft. Review generated files before sharing. The draft contains order IDs and outcomes, while the spec contains mock data.

### Run a trace

Run `npm run demo:trace` after [setup](installation.md). This captures a real Playwright archive against a local demo app, tries all six orders for three search responses, and tests the generated spec on the buggy and corrected builds. Look for the HTML report and spec paths in the terminal. The two-request JSON demo is still available.

Preview a trusted local archive without launching a browser or replay against a disposable app you control.

```sh
npm run investigate -- trace.zip
npm run investigate -- trace.zip http://localhost:3000
```

For Edge in Windows Command Prompt, first run `set REPRO_CHANNEL=msedge`. Use `$env:REPRO_CHANNEL='msedge'` in PowerShell.

Record with snapshots enabled. Use one context, one page.goto, 2–4 distinct overlapping same-origin JSON GETs returning HTTP 200, and a positive locator.toHaveText assertion with a single string. Supported actions include fill, click, synthetic click, selectOption, press, check and uncheck. The importer reads Playwright's internal trace format. Multi-page workflows, logins, and arbitrary JavaScript actions are unsupported. Check the generated spec for missing actions.

The importer assumes request start order is the passing baseline. If recorded timings show no shared window, replay is skipped. Missing timing information still permits replay. When there is one attached-selector wait per response, the importer pairs those waits with network entries in archive order. This is a heuristic. Otherwise replay waits 150 ms per response. Inspect readiness markers if results look inconsistent. Only the first mismatching order is minimized and verified.

Exit code 0 covers successful investigation, all-pass, preview and skipped replay. Inspect the report to tell them apart. An unsuccessful baseline, an inconclusive run with no verified mismatch, or an execution error returns a nonzero status.

Use only trusted synthetic data. ZIPs and generated tests may contain typed values, API payloads and query strings. Keep them private. Replay requires an explicit loopback target and does not restore session cookies. A local browser run is not a security sandbox.

## Investigate your own test app

Start a disposable local build with safe test data. Copy [examples/search.json](../examples/search.json) and adjust the following fields.

- `path` opens the page relative to your base URL.
- `steps` accepts `{"fill":"#query","value":"cat"}`, `{"click":"#search"}`, or `{"emitClick":"#search"}`. The last option dispatches a synthetic DOM click without checking visibility or simulating pointer input.
- `responses` lists two to four distinct request paths in normal delivery order. Supply mock JSON and a unique CSS selector that appears **after** the app processes each response, even if it ignores stale data. Each request must occur once. Full trials wait up to 3 seconds for all requests after the last action. Short probes during minimization wait 600 ms, so a delayed request can leave an extra action in the generated test.
- `selector` identifies the element whose inner text must equal `expected`.

```sh
npm run investigate -- my-scenario.json http://localhost:3000
```

Each trial starts with a fresh browser context. Only configured requests are mocked. Other requests can reach real services, and server state persists across runs. Use a test environment and keep credentials out of scenarios and generated files.

ReproLab checks every order. It tries removing one action at a time, keeping a deletion only when the control still passes and the selected failing order produces the same wrong text. Missing requests and timeouts count as inconclusive. After three matching pairs it writes a new file in `artifacts/`.

Copy the generated spec into a Playwright project's test directory. It needs @playwright/test and a running app. Set BASE_URL to target a different build, especially after the demo's temporary server stops.

```powershell
$env:BASE_URL = 'http://localhost:3000'
$env:REPRO_CHANNEL = 'msedge'
npx playwright test path/to/generated.spec.mjs
```

## Scope

This release candidate checks up to 24 orders and one text assertion. Greedy deletion can miss smaller combinations. Matching text shows a reproducible symptom and does not prove a unique root cause.
