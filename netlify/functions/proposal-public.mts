import type { Config, Context } from '@netlify/functions';
import { clientAuthorized, publicProposal, readProposal, response, text, writeProposal } from './_shared/proposal.mts';

export default async (request: Request, context: Context) => {
  const id = context.params.id;
  if (!id) return response({ error: 'Proposal not found' }, 404);
  const item = await readProposal(context, id);
  if (!item || !['draft', 'published', 'signed'].includes(item.status)) return response({ error: 'Proposal not found' }, 404);
  if (!clientAuthorized(request, item)) return response({ error: 'Invalid proposal token' }, 401);
  const path = new URL(request.url).pathname;
  if (request.method === 'GET' && path === `/api/proposal/${id}`) return response(publicProposal(item));
  if (request.method === 'POST' && path.endsWith('/sign')) {
    if (item.status !== 'published') return response({ error: item.status === 'signed' ? 'This proposal has already been signed.' : 'This draft must be published before a signature can be saved.' }, 409);
    if (item.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(item.validUntil) && Date.now() > Date.parse(`${item.validUntil}T23:59:59Z`)) {
      return response({ error: 'This proposal has expired. Contact Pronto Code for an update.' }, 409);
    }
    const body = await request.json().catch(() => ({})) as { name?: unknown; email?: unknown; packageId?: unknown; consent?: unknown; signatureData?: unknown };
    const name = text(body.name, 120);
    const email = text(body.email, 200);
    const packageId = text(body.packageId, 80);
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || body.consent !== true) {
      return response({ error: 'Enter your full name and email, then confirm your agreement.' }, 400);
    }
    const chosen = item.packages.length === 1 ? item.packages[0] : undefined;
    if (!chosen?.amount || chosen.billing === 'review' || chosen.id !== packageId) return response({ error: 'This proposal needs one confirmed investment before it can be accepted.' }, 400);
    const signatureData = text(body.signatureData, 300000);
    const encoded = signatureData.match(/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
    const imageBytes = encoded ? Buffer.from(encoded, 'base64') : null;
    if (!imageBytes || imageBytes.length < 100 || imageBytes.length > 200000 ||
        !imageBytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
        imageBytes.readUInt32BE(16) !== 900 || imageBytes.readUInt32BE(20) !== 220) {
      return response({ error: 'Draw a valid signature before accepting.' }, 400);
    }
    const signedAt = new Date().toISOString();
    const updated = { ...item, status: 'signed' as const, signature: {
      name, email, packageId, signedAt,
      consent: 'I am authorized to accept this proposal and agree to the scope, price, billing frequency, and terms shown.',
      image: signatureData
    }, updatedAt: signedAt, version: item.version + 1 };
    await writeProposal(context, updated);
    return response(publicProposal(updated));
  }
  return response({ error: 'Method not allowed' }, 405);
};

export const config: Config = { path: ['/api/proposal/:id', '/api/proposal/:id/sign'] };
