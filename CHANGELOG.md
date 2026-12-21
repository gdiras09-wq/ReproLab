# Release notes

## 1.0.0-rc.3

Updated npm keywords, description and homepage. The README now links to the demo video and a guide to reproducing stale search results. Replay behavior is unchanged.

## 1.0.0-rc.2

Automatic test discovery for local apps. Review generated selectors, select independent checks for controls and links, and export numbered results as a PDF. Manual workflows remain available.

- Discover linked pages, generate link and form workflows, and save reviewed plans locally.
- Report blocked request counts consistently and show path mismatches in the dashboard.
- Fail path checks when the matching page returns HTTP 4xx or 5xx.
- Use matching network timing sources for request overlap checks.
- Show CLI help without launching the dashboard. Check the installed package and saved-plan replay in CI.
- Warn about blocked service workers and skip hash-query routes in section checks.
- Preserve readiness markers during request sorting and report missing requests separately from browser timeouts.

## 1.0.0-rc.1

- Define local workflows with navigation, clicks, field input and explicit path or text checks.
- See failed and skipped steps, a score for planned expectations, and a PDF summary.
- Compare the final viewport with the first successful run of the same workflow during one server session.
- Retain the trace explorer, project checks, page diagnostics and guided Socket.IO checks.

### Known limitations

Use disposable local applications. A fresh browser has no saved sign-in. Restricted networking may prevent parts of an app from working. The visual comparison covers one viewport and does not infer whether a change is a defect. No release has been published from this checkout.
