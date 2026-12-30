import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

// Render runs these files with plain Node, not a bundler. That needs full file names in imports and no TypeScript-only features.
it.each(['server/room.ts', 'server/api.ts', 'server/site.ts'])('%s runs in plain Node', file => {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', `process.stdout.write(String(Object.keys(await import(${JSON.stringify(`file://${process.cwd()}/${file}`)})).length > 0))`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  expect(out.trim()).toBe('true');
});
