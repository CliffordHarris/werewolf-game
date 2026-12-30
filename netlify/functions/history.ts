import type { Config, Context } from '@netlify/functions';
import { getDeployStore, getStore } from '@netlify/blobs';
import { handle } from '../../server/api.ts';

export default async (req: Request, context: Context) => {
  // Preview deploys get their own empty history, so testing never touches real games.
  const store = context.deploy?.context === 'production' ? getStore({ name: 'history', consistency: 'strong' }) : getDeployStore({ name: 'history', consistency: 'strong' });
  try { return await handle(req, store, { group: process.env.MOONKEEPER_PASSCODE, narrator: process.env.MOONKEEPER_NARRATOR_PASSCODE }); } catch (e) {
    console.error(e);
    return Response.json({ error: 'The history server had a problem. Try again in a moment.' }, { status: 500 });
  }
};

export const config: Config = {
  path: ['/api/games', '/api/games/*', '/api/shared/*'],
  // Slows down passcode guessing.
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
