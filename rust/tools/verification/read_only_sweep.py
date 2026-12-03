"""Read-only UI sweep for Granthika.

Prerequisites:
  1. Launch the app with WebView2 remote debugging:
       $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9222"
  2. Sign in (or set GRANTHIKA_DEV_TOKEN before launch).
  3. pip install websockets

The script clicks every sidebar module, every MUI tab in each module, and every
Administration section/sub-tab. It records all network requests and fails if any
method other than GET or OPTIONS is observed.
"""
import asyncio
import json
from collections import Counter, defaultdict
from urllib.request import urlopen

import websockets

SWEEP_JS = r"""
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const clickTabs = async (clicked) => {
    for (let round = 0; round < 40; round += 1) {
      const tab = Array.from(document.querySelectorAll('.MuiTab-root'))
        .filter(visible)
        .find((el) => {
          const label = (el.textContent || '').trim();
          return label && !clicked.has(label);
        });
      if (!tab) break;
      const label = (tab.textContent || '').trim();
      clicked.add(label);
      tab.click();
      await sleep(600);
    }
    return Array.from(clicked);
  };

  const log = [];
  for (const nav of Array.from(document.querySelectorAll('.nav-item'))) {
    nav.click();
    await sleep(900);
    log.push({ nav: (nav.getAttribute('aria-label') || nav.textContent || '').trim() });
  }

  for (const main of Array.from(document.querySelectorAll('.app-tab-main'))) {
    main.click();
    await sleep(900);
    const tabs = await clickTabs(new Set());
    log.push({ module: (main.textContent || '').trim(), tabs });
  }

  for (const section of Array.from(document.querySelectorAll('.soul-nav-section'))) {
    section.click();
    await sleep(800);
    const tabs = await clickTabs(new Set());
    log.push({ section: (section.textContent || '').trim(), tabs });
  }
  return JSON.stringify({ log });
})()
"""


async def main() -> None:
    targets = json.loads(urlopen("http://127.0.0.1:9222/json", timeout=5).read())
    page = next(t for t in targets if t.get("type") == "page")
    requests = []
    async with websockets.connect(page["webSocketDebuggerUrl"], max_size=32 * 1024 * 1024) as ws:
        await ws.send(json.dumps({"id": 1, "method": "Network.enable", "params": {}}))
        await ws.send(json.dumps({"id": 2, "method": "Runtime.enable", "params": {}}))
        await ws.send(json.dumps({
            "id": 3,
            "method": "Runtime.evaluate",
            "params": {
                "expression": SWEEP_JS,
                "returnByValue": True,
                "awaitPromise": True,
                "userGesture": True,
            },
        }))
        done = None
        while done is None:
            message = json.loads(await ws.recv())
            if message.get("method") == "Network.requestWillBeSent":
                request = message["params"]["request"]
                requests.append((request.get("method"), request.get("url")))
            elif message.get("id") == 3:
                done = message

    print("UI:", json.dumps(json.loads(done["result"]["result"]["value"]), indent=2))
    counts = Counter(method for method, _ in requests)
    print("methods:", dict(counts))
    bad = [item for item in requests if item[0] not in ("GET", "OPTIONS")]
    if bad:
        print("NON-READ REQUESTS:")
        for method, url in bad:
            print(" ", method, url)
        raise SystemExit(1)

    endpoints = defaultdict(set)
    for method, url in requests:
        endpoints[method].add(url.split("?")[0])
    print(f"GET endpoints: {len(endpoints.get('GET', ()))}")
    for url in sorted(endpoints.get("GET", ())):
        print("  ", url)
    print("read-only sweep passed")


if __name__ == "__main__":
    asyncio.run(main())
