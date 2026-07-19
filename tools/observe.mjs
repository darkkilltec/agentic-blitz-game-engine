#!/usr/bin/env node
// Observer channel CLI (D-015): the agent-facing feedback loop.
//
//   node tools/observe.mjs                    # dump GET /api/state as JSON
//   node tools/observe.mjs --shot out.png     # screenshot of the running viewer
//   node tools/observe.mjs --state --shot out.png --url http://localhost:5173
//
// The screenshot opens a fresh headless browser instance against the dev
// server (spawn view) — it observes the world, not the user's own camera.
// Requires system Chrome; override the binary with CHROME_PATH.
const args = process.argv.slice(2);

function opt(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const url = opt("--url", "http://localhost:5173");
const shot = opt("--shot", null);
const wantState = args.includes("--state") || !shot;

if (wantState) {
  const res = await fetch(`${url}/api/state`);
  console.log(JSON.stringify(await res.json(), null, 2));
}

if (shot) {
  const puppeteer = (await import("puppeteer-core")).default;
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: "new",
    // SwiftShader flags give software WebGL on headless boxes; harmless with a GPU.
    args: [
      "--no-sandbox",
      "--window-size=1280,800",
      "--enable-unsafe-swiftshader",
      "--use-angle=swiftshader",
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(url, { waitUntil: "load" }); // not networkidle — the viewer polls
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: shot });
  await browser.close();
  console.log(`screenshot: ${shot}`);
}
