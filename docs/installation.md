# Install and run ReproLab

[Overview](../README.md) · [First demo](walkthrough.md) · [Reference](reference.md)

## From a source checkout

Use Node.js 24 and npm. The package declares Node.js 22 or newer. Local release testing used Node.js 24 on Windows.

Clone the repository or download the source archive from [GitHub](https://github.com/gdiras09-wq/ReproLab).

```sh
git clone https://github.com/gdiras09-wq/ReproLab.git
cd ReproLab
```

Open a terminal in the repository, alongside `package.json` and `package-lock.json`. Run these commands once for a fresh checkout.

```sh
node --version
npm --version
npm ci
npx playwright install chromium
```

On Windows with Edge installed, you can skip the Chromium download. To select Edge explicitly, use `$env:REPRO_CHANNEL = 'msedge'` in PowerShell or `set REPRO_CHANNEL=msedge` in Command Prompt.

Start the dashboard from that same folder.

```sh
npm start
```

Keep the terminal open. ReproLab listens on a free loopback port and opens your browser. Use the printed address if the browser does not open. The port can change after a restart. Press **Ctrl+C** to stop.

To skip automatic browser opening, run `npm start -- --no-open`. This still starts the dashboard. To check your setup without starting a server, run `npm test`.

### Windows Command Prompt

Replace the example directory with your checkout. Quotation marks handle spaces and `/d` switches drives.

```bat
cd /d "C:\Projects\ReproLab"
npm.cmd ci
npm.cmd start
```

These commands assume Edge is installed. If needed, run `npx.cmd playwright install chromium` after installing dependencies. In PowerShell, use `Set-Location "C:\Projects\ReproLab"` instead of `cd /d`.

## Try the local package

The release candidate is private. Use the archive you build locally. A bare registry command may resolve to another package.

```sh
npm pack --ignore-scripts
npx --package=./reprolab-1.0.0-rc.2.tgz reprolab --no-open
```

Use the filename printed by `npm pack` if it differs. The archive contains the CLI, dashboard and built-in example. Development scripts such as `npm run demo:trace` need the checkout. npm may fetch dependencies if they are absent from its cache.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `ENOENT` mentions `package.json` | Run `dir` on Windows or `ls` on macOS/Linux. Switch to the folder containing both package files. |
| Browser unavailable | Install Chromium with the command above or select installed Edge. Clear an incorrect `REPRO_CHANNEL` override. |
| Dashboard link stopped working | Restart ReproLab and open the newly printed address. |
| Connection refused for your app | Start the app separately. Open its URL directly first. Selecting its folder only inspects metadata. |
| No ZIP files found | Run the [recorded demo](walkthrough.md) from the checkout or pass an existing Playwright ZIP. |
| HTTP 200 with a blank page | Compare with a normal browser. Check service worker, WebSocket and request restrictions before treating the result as a pass. |

Files are written under `artifacts/` in the directory where you launch ReproLab. Keep that directory private. Review recordings, screenshots, saved plans and reports before sharing.
