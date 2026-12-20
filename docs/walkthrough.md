# Reproduce a stale search result

[Overview](../README.md) · [Installation](installation.md) · [Reference](reference.md)

A user types `cat`, then `cats`. Both searches are in flight. If the older response arrives last, can it replace the newer result? The bundled app has this bug. You can reproduce it without a separate server or a trace file.

## 1. Run the built-in example

Start ReproLab with `npm start`. In **Trace explorer**, choose **Search race demo** and select **Run demo**. ReproLab starts a temporary app on your computer.

The preview lists seven actions and two requests. Request IDs follow the order in which requests started. The two rows below show the possible delivery orders.

| Delivery order | Last response | Expected UI | Buggy UI |
| --- | --- | --- | --- |
| 0 then 1 | `cats` | `cats` | `cats` |
| 1 then 0 | `cat` | `cats` | `cat` |

## 2. Read the evidence

Wait for **Reproduced**. ReproLab tries deleting actions, then repeats the passing and failing orders three times each. The highlighted mismatch shows which delivery order changed the result. It does not identify the exact source line.

![Search demo with one passing order and one mismatch](search-result.png)

- **HTML report** shows the orders and outcomes.
- **Playwright test** replays the failing order and checks the expected text.
- **Issue draft** summarizes the evidence for a bug report. Review it before sharing.

If the result is **Inconclusive**, read the reason beside the order. Missing requests mean the expected set did not arrive in time. A browser timeout can indicate a missing selector or readiness marker. Neither result proves a fix.

## 3. Verify the fix from the terminal

Run this command from the repository root.

```sh
npm run demo:trace
```

This second example records three queries, `ca`, `cat` and `cats`. It checks six delivery orders and runs the generated test against both versions of the sample app. A successful run ends with both lines below.

```text
Buggy build: FAIL as expected
Fixed build: PASS
```

The first line confirms the test caught the known defect. The second confirms the corrected build passed the same check. The command prints the recording, report, issue draft and test paths under `artifacts/`.

## 4. Check your own local app

Start a disposable test build with synthetic data. Open **Project check**, paste the full local page URL and select **Check page**. Folder selection is optional. Review console errors, blocked requests and the desktop, tablet and mobile results.

![Project check with folder inspection, report comparison and local page options](project-check.png)

For a repeatable navigation test, open **Workflows** and enter that same URL.

1. Select **Discover Tests**. Review the eligible links.
2. Under **Test plan**, choose a link and select **Generate workflow**.
3. Check the click target and expected path. A redirect can require a different expected path.
4. Review the actions, confirm the checkbox and choose **Run workflow**.
5. Under **Save & replay**, enter a unique name and select **Save current plan**. To repeat, choose it under **Saved plans**, select **Load**, restore any fill values and review again.

The score counts expected outcomes. A passing path check alone cannot verify authentication or every feature on a page.

![Example workflow with step results and a screenshot comparison](workflow.png)

For a recording from your own Playwright suite, check the [trace requirements](reference.md#run-a-trace) before importing it.
