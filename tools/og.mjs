// writes og-image.jpg (1200 x 630, the link preview picture) from tools/og.html. Needs Microsoft Edge, or OG_CHROMIUM=<path to a Chromium>: node tools/og.mjs
import { chromium } from 'playwright-core';
const b = await chromium.launch(process.env.OG_CHROMIUM ? { executablePath: process.env.OG_CHROMIUM } : { channel: 'msedge' }), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.goto(new URL('og.html', import.meta.url).href); await p.waitForSelector('body[data-ready]'); await p.waitForTimeout(300);
await p.screenshot({ path: new URL('../og-image.jpg', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), type: 'jpeg', quality: 82 }); await b.close();
