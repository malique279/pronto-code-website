import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getDeployStore, getStore } from '@netlify/blobs';
import type { Context } from '@netlify/functions';

declare const Netlify: { env: { get: (name: string) => string | undefined } };

export type Package = {
  id: string;
  name: string;
  description: string;
  amount: number | null;
  currency: string;
  billing: 'one_time' | 'monthly' | 'per_candidate' | 'review';
};

export type Proposal = {
  id: string;
  status: 'queued' | 'draft' | 'published' | 'signed' | 'error';
  source: 'fathom';
  sourceId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  transcript: string;
  title: string;
  clientName: string;
  contactName: string;
  contactEmail: string;
  preparedBy: string;
  validUntil: string;
  summary: string;
  problemHeadline?: string;
  problem?: string;
  solutionHeadline?: string;
  solution?: string;
  challenges: string[];
  outcomes: string[];
  deliverables: { name: string; description: string }[];
  timeline: string;
  packages: Package[];
  assumptions: string[];
  exclusions: string[];
  terms: string;
  reviewQuestions: string[];
  investmentEvidence?: string;
  generationError?: string;
  accessToken?: string;
  publishedAt?: string;
  signature?: { name: string; email: string; packageId: string; signedAt: string; consent: string; image?: string };
};

export function env(name: string): string {
  return Netlify.env.get(name) || '';
}

export function proposalsStore(context: Context) {
  const name = 'pronto-proposals';
  return context.deploy.context === 'production'
    ? getStore(name, { consistency: 'strong' })
    : getDeployStore(name);
}

export function proposalKey(id: string): string {
  if (!/^[a-zA-Z0-9_-]{20,80}$/.test(id)) throw new Error('Invalid proposal ID');
  return `proposal/${id}`;
}

export async function readProposal(context: Context, id: string): Promise<Proposal | null> {
  try {
    return (await proposalsStore(context).get(proposalKey(id), { type: 'json' })) as Proposal | null;
  } catch {
    return null;
  }
}

export async function writeProposal(context: Context, proposal: Proposal): Promise<void> {
  const store = proposalsStore(context);
  await store.setJSON(proposalKey(proposal.id), proposal);
  if (proposal.accessToken) {
    await store.set(`token/${createHash('sha256').update(proposal.accessToken).digest('hex')}`, proposal.id);
  }
}

export async function findProposalByToken(context: Context, value: unknown): Promise<Proposal | null> {
  const token = text(value, 100);
  if (!/^[a-zA-Z0-9_-]{20,80}$/.test(token)) return null;
  const id = await proposalsStore(context).get(`token/${createHash('sha256').update(token).digest('hex')}`, { type: 'text' });
  if (!id) return null;
  const proposal = await readProposal(context, id);
  if (!proposal?.accessToken) return null;
  const actual = Buffer.from(token);
  const expected = Buffer.from(proposal.accessToken);
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? proposal : null;
}

export async function listProposals(context: Context): Promise<Proposal[]> {
  const store = proposalsStore(context);
  const { blobs } = await store.list({ prefix: 'proposal/' });
  const items = await Promise.all(blobs.map(async ({ key }) => store.get(key, { type: 'json' }) as Promise<Proposal | null>));
  return items.filter((item): item is Proposal => !!item).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function newProposal(transcript: string, sourceId: string, id?: string): Proposal {
  const now = new Date().toISOString();
  return {
    id: id || randomBytes(24).toString('base64url'), status: 'queued', source: 'fathom', sourceId,
    createdAt: now, updatedAt: now, version: 1, transcript,
    title: text(transcript.match(/^Meeting:\s*(.*)$/m)?.[1], 120), clientName: '', contactName: '', contactEmail: '', preparedBy: 'Pronto Code', validUntil: '',
    summary: '', problemHeadline: '', problem: '', solutionHeadline: '', solution: '', challenges: [], outcomes: [], deliverables: [], timeline: '', packages: [],
    assumptions: [], exclusions: [], terms: '', reviewQuestions: [],
    accessToken: randomBytes(24).toString('base64url')
  };
}

export function stableWebhookId(webhookId: string): string {
  return createHmac('sha256', env('PROPOSALS_ADMIN_TOKEN')).update(webhookId).digest('base64url').slice(0, 32);
}

export function text(value: unknown, max = 4000): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '';
}

function lines(value: unknown, limit = 15): string[] {
  return Array.isArray(value) ? value.slice(0, limit).map(x => text(x, 700)).filter(Boolean) : [];
}

export function normalizeDraft(value: unknown): Pick<Proposal,
  'title' | 'clientName' | 'contactName' | 'contactEmail' | 'preparedBy' | 'validUntil' |
  'summary' | 'problemHeadline' | 'problem' | 'solutionHeadline' | 'solution' | 'challenges' | 'outcomes' | 'deliverables' | 'timeline' | 'packages' |
  'assumptions' | 'exclusions' | 'terms' | 'reviewQuestions'> {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const packages = Array.isArray(data.packages) ? data.packages : [];
  const deliverables = Array.isArray(data.deliverables) ? data.deliverables : [];
  return {
    title: text(data.title, 120), clientName: text(data.clientName, 120),
    contactName: text(data.contactName, 120), contactEmail: text(data.contactEmail, 200),
    preparedBy: text(data.preparedBy, 120) || 'Pronto Code', validUntil: text(data.validUntil, 40),
    summary: text(data.summary, 4000), challenges: lines(data.challenges), outcomes: lines(data.outcomes),
    problemHeadline: text(data.problemHeadline, 150), problem: text(data.problem, 2400),
    solutionHeadline: text(data.solutionHeadline, 150), solution: text(data.solution, 2400),
    deliverables: deliverables.slice(0, 25).map((item: unknown) => {
      const v = item && typeof item === 'object' ? item as Record<string, unknown> : {};
      return { name: text(v.name, 150), description: text(v.description, 1200) };
    }).filter((v: { name: string }) => v.name),
    timeline: text(data.timeline, 1500),
    packages: packages.slice(0, 10).map((item: unknown) => {
      const v = item && typeof item === 'object' ? item as Record<string, unknown> : {};
      const amount = typeof v.amount === 'number' && Number.isFinite(v.amount) && v.amount > 0 && v.amount < 10000000
        ? Math.round(v.amount * 100) / 100 : null;
      const billing = ['one_time', 'monthly', 'per_candidate'].includes(String(v.billing))
        ? v.billing as Package['billing'] : 'review';
      const currency = text(v.currency, 3).toLowerCase();
      return {
        id: text(v.id, 80) || randomBytes(9).toString('base64url'),
        name: text(v.name, 120), description: text(v.description, 1200), amount,
        currency: /^[a-z]{3}$/.test(currency) ? currency : 'usd', billing
      };
    }).filter((v: Package) => v.name),
    assumptions: lines(data.assumptions), exclusions: lines(data.exclusions),
    terms: text(data.terms, 3000), reviewQuestions: lines(data.reviewQuestions)
  };
}

export function response(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export function authorized(request: Request): boolean {
  const expected = env('PROPOSALS_ADMIN_TOKEN');
  const actual = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!expected || !actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function clientAuthorized(request: Request, proposal: Proposal): boolean {
  const actual = request.headers.get('x-proposal-token') || '';
  const expected = proposal.accessToken || '';
  if (!actual || !expected) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function noIndexHeaders(): Record<string, string> {
  return { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
}

export function publicProposal(proposal: Proposal) {
  const { transcript, sourceId, generationError, reviewQuestions, investmentEvidence, accessToken, signature, ...safe } = proposal;
  void transcript; void sourceId; void generationError; void reviewQuestions;
  void accessToken;
  void investmentEvidence;
  return {
    ...safe,
    packages: signature ? proposal.packages.filter(pkg => pkg.id === signature.packageId) : proposal.packages.length === 1 ? proposal.packages : [],
    terms: !signature && proposal.packages.length !== 1 ? '' : proposal.terms,
    signature: signature ? { name: signature.name, packageId: signature.packageId, signedAt: signature.signedAt, image: signature.image } : undefined
  };
}

export async function dispatchGeneration(request: Request, proposalId: string): Promise<boolean> {
  const url = new URL('/.netlify/functions/proposal-generate-background', request.url);
  const sent = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('PROPOSALS_ADMIN_TOKEN')}` },
    body: JSON.stringify({ id: proposalId })
  });
  return sent.status === 202;
}
