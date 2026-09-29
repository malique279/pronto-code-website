import { randomBytes } from 'node:crypto';
import type { Config, Context } from '@netlify/functions';
import { authorized, dispatchGeneration, listProposals, normalizeDraft, readProposal, response, writeProposal } from './_shared/proposal.mts';
import { createCatalogPackage, pricingCatalog } from './_shared/catalog.mts';
import { analyzeInvestment, investmentReviewQuestion, investmentTerms } from './_shared/investment.mts';
import { analyzeNarrative, narrativeReviewQuestion } from './_shared/narrative.mts';

export default async (request: Request, context: Context) => {
  if (!authorized(request)) return response({ error: 'Invalid access token' }, 401);
  if (request.method === 'GET' && new URL(request.url).pathname === '/api/proposal-packages') {
    return response(await pricingCatalog(context));
  }
  if (request.method === 'POST' && new URL(request.url).pathname === '/api/proposal-packages') {
    const body = await request.json().catch(() => ({})) as { package?: unknown; terms?: unknown };
    try { return response(await createCatalogPackage(context, body.package, body.terms), 201); }
    catch (error) { return response({ error: error instanceof Error ? error.message : 'Could not save the package.' }, 400); }
  }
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
    if (body.action === 'refresh-narrative') {
      if (item.status !== 'draft') return response({ error: 'Unpublish before updating the proposal copy.' }, 409);
      try {
        const narrative = await analyzeNarrative(item);
        const latest = await readProposal(context, id);
        if (!latest || latest.version !== item.version || latest.status !== 'draft') return response({ error: 'This proposal changed while its copy was being analyzed. Reload before trying again.' }, 409);
        const reviewQuestions = item.reviewQuestions.filter(question => question !== narrativeReviewQuestion);
        if (!narrative.problem || !narrative.solution) reviewQuestions.push(narrativeReviewQuestion);
        const updated = { ...item, ...narrative, reviewQuestions, updatedAt: new Date().toISOString(), version: item.version + 1 };
        await writeProposal(context, updated);
        return response(updated);
      } catch { return response({ error: 'The problem and solution could not be analyzed. Review the source call and fill them in using the editor.' }, 503); }
    }
    if (body.action === 'resolve-investment') {
      if (item.status !== 'draft') return response({ error: 'Unpublish before reviewing the investment.' }, 409);
      try {
        const decision = await analyzeInvestment(item.transcript, await pricingCatalog(context));
        const latest = await readProposal(context, id);
        if (!latest || latest.version !== item.version || latest.status !== 'draft') return response({ error: 'This proposal changed while its investment was being analyzed. Reload before trying again.' }, 409);
        const reviewQuestions = item.reviewQuestions.filter(question => question !== investmentReviewQuestion);
        if (decision.reviewQuestion) reviewQuestions.push(decision.reviewQuestion);
        const updated = { ...item, packages: decision.packages, investmentEvidence: decision.evidence,
          terms: investmentTerms(decision.packages[0]), reviewQuestions, updatedAt: new Date().toISOString(), version: item.version + 1 };
        await writeProposal(context, updated);
        return response(updated);
      } catch { return response({ error: 'The call pricing could not be analyzed. Choose the agreed model in the editor.' }, 503); }
    }
    if (body.action === 'save') {
      if (item.status !== 'draft') return response({ error: 'Unpublish before editing.' }, 409);
      const fields = normalizeDraft(body.proposal);
      if (fields.packages.length > 1) return response({ error: 'Keep only the one agreed investment for this proposal.' }, 400);
      if (fields.packages.length === 1) fields.reviewQuestions = fields.reviewQuestions.filter(question => question !== investmentReviewQuestion);
      if (fields.problem && fields.solution) fields.reviewQuestions = fields.reviewQuestions.filter(question => question !== narrativeReviewQuestion);
      const updated = { ...item, ...fields, investmentEvidence: fields.packages[0]?.id === item.packages[0]?.id ? item.investmentEvidence : '', updatedAt: new Date().toISOString(), version: item.version + 1 };
      await writeProposal(context, updated);
      return response(updated);
    }
    if (body.action === 'publish') {
      if (item.status !== 'draft') return response({ error: 'Only drafts can be published.' }, 409);
      if (!item.problem || !item.solution) return response({ error: 'Add the prospect’s problem, its time or revenue impact, and the intended solution outcome before publishing.' }, 400);
      if (!item.clientName || !item.title || !item.summary || !item.deliverables.length || item.packages.length !== 1 || !item.packages[0]?.name || !item.packages[0]?.amount || item.packages[0]?.billing === 'review') {
        return response({ error: 'Add client, title, summary, deliverables, and one confirmed investment with its price and billing type.' }, 400);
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

export const config: Config = { path: ['/api/proposals', '/api/proposals/:id', '/api/proposal-packages'] };
