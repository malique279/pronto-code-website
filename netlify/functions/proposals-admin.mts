import type { Config, Context } from '@netlify/functions';
import { authorized, dispatchGeneration, listProposals, newProposal, normalizeDraft, readProposal, response, text, writeProposal } from './_shared/proposal.mts';
import { standardDeliverables, standardPackages, standardTerms } from './_shared/standard.mts';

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
  if (request.method === 'POST' && !id) {
    const body = await request.json().catch(() => ({})) as { transcript?: unknown };
    const transcript = text(body.transcript, 200000);
    if (transcript.length < 80) return response({ error: 'Paste at least 80 characters of a sales call transcript.' }, 400);
    const item = newProposal(transcript, 'manual', null);
    await writeProposal(context, item);
    try {
      if (!await dispatchGeneration(request, item.id)) throw new Error('The background worker was not accepted');
    } catch {
      await writeProposal(context, {
        ...item, status: 'draft', generationError: 'Could not start automatic extraction.',
        packages: standardPackages(), deliverables: standardDeliverables(), terms: standardTerms(),
        reviewQuestions: ['Automatic extraction did not start. Read the source transcript and fill in client details, scope, and any custom terms before publishing.']
      });
      return response({ id: item.id, status: 'draft' }, 201);
    }
    return response({ id: item.id, status: 'queued' }, 202);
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
    if (item.status === 'signed' || item.status === 'paid') return response({ error: 'Signed proposals are locked.' }, 409);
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
      const updated = { ...item, status: 'published' as const, publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: item.version + 1 };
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
