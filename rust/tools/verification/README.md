# Runtime verification tools

`read_only_sweep.py` drives the running Granthika UI and records every network
request. It clicks all sidebar modules, every module sub-tab, and every
Administration section/sub-tab, then fails if it sees anything other than `GET`
or CORS `OPTIONS`.

## Run

```powershell
pip install websockets

$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9222"
# Optional test hook: sign in automatically with a valid token.
$env:GRANTHIKA_DEV_TOKEN = "<token>"
.\rust\target\debug\granthika-app.exe
```

In another terminal:

```powershell
python rust\tools\verification\read_only_sweep.py
```

The sweep is read-only by construction: it only clicks navigation, module tabs, and
Administration sections. Do not click action buttons or submit forms while the
recorder is running if you want the zero-write assertion to remain meaningful.
