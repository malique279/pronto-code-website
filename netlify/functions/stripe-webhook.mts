import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Config, Context } from '@netlify/functions';
import { env, readProposal, response, writeProposal } from './_shared/proposal.mts';

function validStripeSignature(raw: string, header: string, secret: string): boolean {
  const fields = Object.fromEntries(header.split(',').map(part => part.split('=', 2)));
  const timestamp = Number(fields.t);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  const target = Buffer.from(expected, 'hex');
  return header.split(',').some(part => {
    if (!part.startsWith('v1=')) return false;
    const candidate = Buffer.from(part.slice(3), 'hex');
    return candidate.length === target.length && timingSafeEqual(candidate, target);
  });
}

export default async (request: Request, context: Context) => {
  if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405);
  const secret = env('STRIPE_WEBHOOK_SECRET');
  if (!secret) return response({ error: 'Webhook unavailable' }, 503);
  const raw = await request.text();
  if (!validStripeSignature(raw, request.headers.get('stripe-signature') || '', secret)) return response({ error: 'Invalid signature' }, 401);
  const event = JSON.parse(raw) as { type?: string; data?: { object?: { id?: string; client_reference_id?: string; payment_status?: string; metadata?: { proposal_id?: string; package_id?: string } } } };
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data?.object;
    const id = session?.metadata?.proposal_id;
    if (id && session?.payment_status === 'paid') {
      const proposal = await readProposal(context, id);
      if (proposal && proposal.status === 'signed' && proposal.signature?.packageId === session.metadata?.package_id && session.client_reference_id === id) {
        await writeProposal(context, { ...proposal, status: 'paid', paidAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: proposal.version + 1 });
      }
    }
  }
  return response({ received: true });
};

export const config: Config = { path: '/api/stripe-webhook' };
