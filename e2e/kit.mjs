import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Fay'];
export const CODE = 'practice wolf';
const freePort = () => new Promise(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

/** Runs the built app with practice passcodes and its own throwaway data. Stops only what it started. */
export async function serve() {
  const port = await freePort(), data = await mkdtemp(join(tmpdir(), 'mk-e2e-'));
  const app = spawn('node_modules/.bin/vite', ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { env: { ...process.env, MOONKEEPER_PASSCODE: 'practice moon', MOONKEEPER_NARRATOR_PASSCODE: CODE, MOONKEEPER_DATA: data }, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) { try { if ((await fetch(url)).ok) break; } catch { /* not up yet */ } if (i > 100) throw new Error('The app didn’t start'); await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ channel: 'chrome' });
  return { url, browser, stop: async () => { await browser.close(); app.kill(); await rm(data, { recursive: true, force: true }); } };
}

/** A page that remembers its errors and everything the room sent it. */
export async function open(browser, url, size, setup) {
  const ctx = await browser.newContext({ viewport: size, reducedMotion: 'reduce', serviceWorkers: 'block' }), page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [], heard = [], sockets = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_INTERNET|Failed to load/.test(m.text())) errors.push(m.text()); });
  page.on('websocket', w => { sockets.push(w.url()); w.on('framereceived', f => heard.push(String(f.payload))); });
  if (setup) await page.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }, setup);
  await page.goto(url);
  return Object.assign(page, { errors, heard, sockets, ctx });
}
