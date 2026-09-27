import type { Config, Context } from '@netlify/functions';
import { findProposalByToken, response } from './_shared/proposal.mts';

export default async (request: Request, context: Context) => {
  if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405);
  const body = await request.json().catch(() => ({})) as { token?: unknown };
  const proposal = await findProposalByToken(context, body.token);
  if (!proposal || !['draft', 'published', 'signed'].includes(proposal.status)) {
    return response({ error: 'No proposal matches that token.' }, 401);
  }
  return response({ id: proposal.id, url: `/p/${proposal.id}.html` });
};

export const config: Config = { path: '/api/open-proposal' };
