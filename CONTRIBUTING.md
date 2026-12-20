# Contributing to ReproLab

Use Node.js 22 or 24. Run `npm ci` and install Chromium with `npx playwright install chromium` or use installed Edge on Windows.

Run `npm test` for the unit and CLI checks. For browser coverage, run `node examples/dashboard-check.mjs`, `npm run test:studio`, `npm run test:project`, `npm run test:workflow`, `npm run test:plans` and `npm run test:discovery`. The Swagger UI and search checks use `npm run test:swagger` and `npm run demo:trace`.

Include a small synthetic reproduction, expected behavior and a regression test. Keep private recordings, customer data and generated reports out of commits. Review screenshots before adding them to documentation. Describe changes to browser actions, network permissions and exported data in the README.

## Documentation

Keep the [README](README.md) focused on the first run. Put setup issues in the [installation guide](docs/installation.md), examples in the [walkthrough](docs/walkthrough.md) and detailed behavior in the [reference](docs/reference.md).

Run `npm run docs:screenshots` to refresh the trace preview, reproduced result and project check screenshots. The script starts the dashboard in a new directory with an empty library and uses the bundled example. For the workflow screenshot, run `npm run test:workflow`, inspect the printed folder and review `workflow.png` before copying it into `docs/`. Run `npm test` after all images are in place.
