import { existsSync } from 'node:fs';
import { MIN_PASSCODE } from './api.ts';
import { makeSite, siteAddress } from './site.ts';

/** Runs the built app, for hosts like Render. Use `npm run build` first. */
if (!existsSync('dist/index.html')) throw new Error('There’s no built app to serve. Run `npm run build` first.');
const { MOONKEEPER_PASSCODE: group, MOONKEEPER_NARRATOR_PASSCODE: narrator, MOONKEEPER_HISTORY, RENDER_EXTERNAL_HOSTNAME, HOST = '0.0.0.0', PORT = '10000' } = process.env;
if (!narrator || narrator.length < MIN_PASSCODE || narrator === group) console.warn(`Phones are off: set MOONKEEPER_NARRATOR_PASSCODE to at least ${MIN_PASSCODE} characters, different from MOONKEEPER_PASSCODE.`);
const history = siteAddress(MOONKEEPER_HISTORY);
if (!history) console.warn('Shared history is off: set MOONKEEPER_HISTORY to the main site’s address to use its history.');

const site = makeSite({ dir: 'dist', codes: { group, narrator }, history, hosts: RENDER_EXTERNAL_HOSTNAME ? [RENDER_EXTERNAL_HOSTNAME] : [] });
site.http.listen(+PORT, HOST, () => console.log(`Moonkeeper is running on port ${PORT}.`));
// Phones and the narrator reconnect by themselves, to the new version if this is an update.
process.once('SIGTERM', () => { site.stop(); setTimeout(() => process.exit(0), 3000).unref(); });
