import { randomBytes } from 'node:crypto';
import type { Config, Context } from '@netlify/functions';
import { authorized, dispatchGeneration, listProposals, normalizeDraft, readProposal, response, writeProposal } from './_shared/proposal.mts';

export default async (request: Request, context: Context) => {
  if (!authorized(request)) return response({ error: 'Invalid access token' }, 401);
  const id = context.params.id;
  if (request.method === 'GET' && !id) {
    const proposals = await listProposals(context);
    return response(proposals.map(({ transcript, ...item }) => ({ ...item, transcriptLength: transcript.length })));
  }
  if (request.method === 'GET' && id) {
    const item = await readProposal(context, id);
    return item ? response(item) : response({ error: 'Proposal not found' }, 404);
  }
  if (request.method === 'PATCH' && id) {
    const item = await readProposal(context, id);
    if (!item) return response({ error: 'Proposal not found' }, 404);
    const body = await request.json().catch(() => ({})) as { action?: string; version?: number; proposal?: unknown };
    if (body.version !== item.version) return response({ error: 'This proposal has changed. Reload before saving.' }, 409);
    if (body.action === 'retry') {
      if (item.status !== 'error') return response({ error: 'Only failed drafts can be retried.' }, 400);
      const updated = { ...item, status: 'queued' as const, generationError: undefined, version: item.version + 1, updatedAt: new Date().toISOString() };
      await writeProposal(context, updated);
      if (!await dispatchGeneration(request, id)) return response({ error: 'Could not start generation.' }, 503);
      return response({ status: 'queued', version: updated.version });
    }
    if (item.status === 'signed') return response({ error: 'Signed proposals are locked.' }, 409);
    if (body.action === 'save') {
      if (item.status !== 'draft') return response({ error: 'Unpublish before editing.' }, 409);
      const fields = normalizeDraft(body.proposal);
      const updated = { ...item, ...fields, updatedAt: new Date().toISOString(), version: item.version + 1 };
      await writeProposal(context, updated);
      return response(updated);
    }
    if (body.action === 'publish') {
      if (item.status !== 'draft') return response({ error: 'Only drafts can be published.' }, 409);
      if (!item.clientName || !item.title || !item.summary || !item.deliverables.length || !item.packages.some(p => p.name && p.amount && p.billing !== 'review')) {
        return response({ error: 'Add client, title, summary, deliverables, and at least one priced package with a billing type.' }, 400);
      }
      const updated = { ...item, status: 'published' as const, accessToken: item.accessToken || randomBytes(24).toString('base64url'), publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: item.version + 1 };
      await writeProposal(context, updated);
      return response(updated);
    }
    if (body.action === 'unpublish') {
      if (item.status !== 'published') return response({ error: 'Only unsigned published proposals can be unpublished.' }, 409);
      const updated = { ...item, status: 'draft' as const, updatedAt: new Date().toISOString(), version: item.version + 1 };
      await writeProposal(context, updated);
      return response(updated);
    }
    return response({ error: 'Unknown action' }, 400);
  }
  return response({ error: 'Method not allowed' }, 405);
};

export const config: Config = { path: ['/api/proposals', '/api/proposals/:id'] };
