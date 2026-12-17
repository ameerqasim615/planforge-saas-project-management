// Screenshot evidence via Puppeteer from ~/workspace/phase1-web-foundations/tools
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/phase1-web-foundations/tools/package.json');
const puppeteer = require('puppeteer');

const BASE = process.env.WEB_URL || 'http://127.0.0.1:4195';
const OUT = new URL('../evidence/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function shot(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`${name}.png horizontalOverflow=${overflow} url=${page.url()}`);
}

async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.type('#email', email);
  await page.type('#password', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {}),
    page.click('button[type="submit"]'),
  ]);
  await sleep(1800);
}

// Desktop
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 950 });
await page.goto(`${BASE}/`, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(1200);
await shot(page, 'landing-desktop');

await login(page, 'demo@planforge.demo', 'Demo@123');
await shot(page, 'dashboard-desktop');
await page.goto(`${BASE}/projects/1`, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(1500);
await shot(page, 'board-desktop');
await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(1200);
await shot(page, 'projects-desktop');

// Admin (fresh context)
const adminCtx = await browser.createBrowserContext();
const adminPage = await adminCtx.newPage();
await adminPage.setViewport({ width: 1440, height: 950 });
await login(adminPage, 'admin@planforge.demo', 'Admin@123');
await adminPage.goto(`${BASE}/admin`, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(1500);
await shot(adminPage, 'admin-desktop');

// Mobile
const mobile = await browser.newPage();
await mobile.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await mobile.goto(`${BASE}/`, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(1200);
await shot(mobile, 'landing-mobile');
await login(mobile, 'demo@planforge.demo', 'Demo@123');
await shot(mobile, 'dashboard-mobile');
await mobile.goto(`${BASE}/projects/1`, { waitUntil: 'networkidle2', timeout: 60000 });
await sleep(1500);
await shot(mobile, 'board-mobile');

await browser.close();
console.log('done');
