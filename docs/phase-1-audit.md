# ReproLab 1.0 RC2 release audit

Local development can continue. Hold public release pending repository setup, distribution decisions and a hosted CI run.

## Corrections

| Finding | Change | Evidence |
| --- | --- | --- |
| A workflow could pass on a matching URL served as HTTP 404. | Fail path assertions on main-document 4xx and 5xx responses. | Browser test checks both a wrong path and a matching path with HTTP 404. |
| Swagger's sequential requests appeared concurrent under load. | Pair HAR durations with HAR start times. Use trace times for the entire group when one HAR timestamp is missing. | The original recording now skips replay. Fresh sequential and parallel fixtures behaved as expected. |
| Start help could open a dashboard. | Handle help before dispatching start commands. | CLI regression test and installed package smoke test. |
| The saved-plan test depended on an existing artifacts directory and was absent from CI. | Create the directory on demand and include the test in Actions. | Local saved-plan round trip passed. |
| Checkout tests could miss a packaging omission. | Add an installed CLI check in CI and ignore local tarballs in Git. | Local installation outside the checkout passed help, example investigation and dashboard asset requests. |

## Validation scope

Windows, Node.js 24.24.0, local browser fixtures. All 38 unit and CLI tests passed. Dashboard, Studio, Project Check, workflow, saved-plan, multi-page discovery, Swagger and search demo checks passed. The search demo produced the expected failing regression on the buggy build and passed on the fixed build.

No user application, live account or production database was used. Hosted Linux CI and Node.js 22 remain unverified. This audit covers release behavior and packaging. It does not establish that all browser workflows or third-party projects work.

## Before public release

1. Review the initial Git file list and documentation screenshots. At audit time the repository had no tracked files and no remote. Keep generated archives, recordings, reports and saved plans private.
2. Confirm distribution rights and choose a license. No top-level license was present. Keep the package private until the owner authorizes publication.
3. Verify the npm name and publisher account at release time. A public registry lookup returned HTTP 404 for `reprolab`. That does not reserve the name or confirm publishing permission.
4. Run the hosted workflow on a clean checkout. Check Node.js 22 support or narrow the documented support range. Test on independent projects before labeling the release stable.
5. Align the package version, lockfile, CLI banners, changelog and README before publishing. The local build still identifies itself as RC2.

## Maintenance follow-up

The workflow UI handles discovery, plan editing, storage and results in one module. Separate these responsibilities during UI refinement. Keep the browser checks as regression coverage. Review the existing limit of 12 selected tests and 20 workflow steps with real project users before changing defaults.
