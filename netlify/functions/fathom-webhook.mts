import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Config, Context } from '@netlify/functions';
import { dispatchGeneration, env, newProposal, readProposal, response, stableWebhookId, text, writeProposal } from './_shared/proposal.mts';

function validSignature(raw: string, id: string, timestamp: string, signature: string, secret: string): boolean {
  const time = Number(timestamp);
  if (!id || !Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  if (!key.length) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${raw}`).digest();
  return signature.split(' ').some(part => {
    if (!part.startsWith('v1,')) return false;
    const actual = Buffer.from(part.slice(3), 'base64');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}

export default async (request: Request, context: Context) => {
  if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405);
  const secret = env('FATHOM_WEBHOOK_SECRET');
  if (!secret) return response({ error: 'Fathom integration is not configured' }, 503);
  const raw = await request.text();
  const webhookId = request.headers.get('webhook-id') || '';
  if (!validSignature(raw, webhookId, request.headers.get('webhook-timestamp') || '', request.headers.get('webhook-signature') || '', secret)) {
    return response({ error: 'Invalid webhook signature' }, 401);
  }
  const payload = JSON.parse(raw) as {
    calendar_invitees_domains_type?: string; meeting_title?: string; title?: string; transcript?: { speaker?: { display_name?: string }; text?: string; timestamp?: string }[];
    calendar_invitees?: { name?: string; email?: string; is_external?: boolean }[];
    recorded_by?: { name?: string };
  };
  if (payload.calendar_invitees_domains_type === 'only_internal') return response({ ignored: 'internal meeting' });
  if (!Array.isArray(payload.transcript) || !payload.transcript.length) return response({ ignored: 'no transcript' });
  const externalAttendees = (payload.calendar_invitees || []).filter(person => person.is_external)
    .map(person => `${text(person.name, 120)} <${text(person.email, 200)}>`).join(', ');
  const transcript = [
    `Meeting: ${text(payload.meeting_title || payload.title, 300)}`,
    `Recorded by: ${text(payload.recorded_by?.name, 150)}`,
    `External attendees: ${externalAttendees}`,
    ...payload.transcript.map(part => `${text(part.timestamp, 30)} ${text(part.speaker?.display_name, 120)}: ${text(part.text, 10000)}`)
  ].join('\n').slice(0, 200000);
  if (transcript.length < 80) return response({ ignored: 'transcript too short' });
  const id = stableWebhookId(webhookId);
  const existing = await readProposal(context, id);
  if (existing) {
    if (existing.status === 'queued' && !await dispatchGeneration(request, id)) return response({ error: 'Generation could not be queued' }, 503);
    return response({ id, duplicate: true });
  }
  const proposal = newProposal(transcript, webhookId, id);
  await writeProposal(context, proposal);
  if (!await dispatchGeneration(request, id)) return response({ error: 'Generation could not be queued' }, 503);
  return response({ id, queued: true });
};

export const config: Config = { path: '/api/fathom-webhook' };
