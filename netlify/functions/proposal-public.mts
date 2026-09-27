import type { Config, Context } from '@netlify/functions';
import { env, publicProposal, readProposal, response, text, writeProposal } from './_shared/proposal.mts';

export default async (request: Request, context: Context) => {
  const id = context.params.id;
  if (!id) return response({ error: 'Proposal not found' }, 404);
  const item = await readProposal(context, id);
  if (!item || !['published', 'signed', 'paid'].includes(item.status)) return response({ error: 'Proposal not found' }, 404);
  const path = new URL(request.url).pathname;
  if (request.method === 'GET' && path === `/api/proposal/${id}`) return response(publicProposal(item));
  if (request.method === 'POST' && path.endsWith('/sign')) {
    if (item.status !== 'published') return response({ error: 'This proposal has already been signed.' }, 409);
    if (item.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(item.validUntil) && Date.now() > Date.parse(`${item.validUntil}T23:59:59Z`)) {
      return response({ error: 'This proposal has expired. Contact Pronto Code for an update.' }, 409);
    }
    const body = await request.json().catch(() => ({})) as { name?: unknown; email?: unknown; packageId?: unknown; consent?: unknown };
    const name = text(body.name, 120);
    const email = text(body.email, 200);
    const packageId = text(body.packageId, 80);
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || body.consent !== true) {
      return response({ error: 'Enter your full name and email, then confirm your agreement.' }, 400);
    }
    const chosen = item.packages.find(p => p.id === packageId && p.amount && p.billing !== 'review');
    if (!chosen) return response({ error: 'Select a valid package.' }, 400);
    const signedAt = new Date().toISOString();
    const updated = { ...item, status: 'signed' as const, signature: {
      name, email, packageId, signedAt,
      consent: 'I am authorized to accept this proposal and agree to the scope, price, billing frequency, and terms shown.'
    }, updatedAt: signedAt, version: item.version + 1 };
    await writeProposal(context, updated);
    return response(publicProposal(updated));
  }
  if (request.method === 'POST' && path.endsWith('/checkout')) {
    if (item.status !== 'signed' || !item.signature) return response({ error: 'Sign the proposal before payment.' }, 409);
    const stripeKey = env('STRIPE_SECRET_KEY');
    if (!stripeKey || !env('STRIPE_WEBHOOK_SECRET')) return response({ error: 'Online payment is not configured yet. Contact Pronto Code.' }, 503);
    const chosen = item.packages.find(p => p.id === item.signature?.packageId);
    if (!chosen?.amount || chosen.billing === 'review') return response({ error: 'Package pricing is incomplete.' }, 409);
    if (chosen.billing === 'per_candidate') return response({ error: 'This package is invoiced every two weeks based on candidates delivered.' }, 409);
    const cents = Math.round(chosen.amount * 100);
    if (!Number.isSafeInteger(cents) || cents < 50) return response({ error: 'Package price is invalid.' }, 409);
    const origin = 'https://prontocode.net';
    const params = new URLSearchParams({
      mode: chosen.billing === 'monthly' ? 'subscription' : 'payment',
      client_reference_id: item.id,
      customer_email: item.signature.email,
      success_url: `${origin}/proposal.html?id=${encodeURIComponent(item.id)}&checkout=success`,
      cancel_url: `${origin}/proposal.html?id=${encodeURIComponent(item.id)}&checkout=cancel`,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': chosen.currency,
      'line_items[0][price_data][unit_amount]': String(cents),
      'line_items[0][price_data][product_data][name]': `${item.clientName} — ${chosen.name}`.slice(0, 200),
      'metadata[proposal_id]': item.id,
      'metadata[package_id]': chosen.id
    });
    if (chosen.id === 'retainer-software' && chosen.amount === 2500 && chosen.currency === 'usd' && chosen.billing === 'monthly') {
      params.set('line_items[0][price_data][unit_amount]', '200000');
      params.set('line_items[0][price_data][product_data][name]', `${item.clientName} — monthly retainer`.slice(0, 200));
      params.set('line_items[1][quantity]', '1');
      params.set('line_items[1][price_data][currency]', 'usd');
      params.set('line_items[1][price_data][unit_amount]', '50000');
      params.set('line_items[1][price_data][product_data][name]', `${item.clientName} — monthly software fee`.slice(0, 200));
      params.set('line_items[1][price_data][recurring][interval]', 'month');
    }
    if (chosen.billing === 'monthly') params.set('line_items[0][price_data][recurring][interval]', 'month');
    if (chosen.billing === 'monthly') {
      params.set('subscription_data[metadata][proposal_id]', item.id);
      params.set('subscription_data[metadata][package_id]', chosen.id);
    } else {
      params.set('payment_intent_data[metadata][proposal_id]', item.id);
      params.set('payment_intent_data[metadata][package_id]', chosen.id);
    }
    const stripe = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST', headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: params
    });
    const result = await stripe.json() as { id?: string; url?: string; error?: { message?: string } };
    if (!stripe.ok || !result.url || !result.id) {
      console.error('Stripe Checkout failed', stripe.status, result.error?.message);
      return response({ error: 'Could not open checkout. Please contact Pronto Code.' }, 502);
    }
    await writeProposal(context, { ...item, stripeSessionId: result.id, updatedAt: new Date().toISOString() });
    return response({ url: result.url });
  }
  return response({ error: 'Method not allowed' }, 405);
};

export const config: Config = { path: ['/api/proposal/:id', '/api/proposal/:id/sign', '/api/proposal/:id/checkout'] };
