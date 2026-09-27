import { env, text } from './proposal.mts';
import type { Proposal } from './proposal.mts';

function safeSlackText(value: string): string {
  return text(value, 160).replace(/\s+/g, ' ').replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/@/g, '＠');
}

export async function notifySlackDraft(proposal: Proposal): Promise<void> {
  const webhook = env('SLACK_PROPOSALS_WEBHOOK_URL');
  if (!webhook) return;
  const url = new URL(webhook);
  if (url.protocol !== 'https:' || url.hostname !== 'hooks.slack.com' || !url.pathname.startsWith('/services/')) {
    throw new Error('Slack webhook URL is invalid');
  }
  if (!proposal.accessToken) throw new Error('Proposal token is unavailable');
  const name = safeSlackText(proposal.title || proposal.clientName || 'New proposal draft');
  const client = safeSlackText(proposal.clientName);
  const message = [
    `New Pronto Code proposal draft: ${name}`,
    client ? `Client: ${client}` : '',
    `Private proposal page: https://prontocode.net/p/${proposal.id}.html`,
    `Proposal token: ${proposal.accessToken}`,
    'This is a draft. Review it in the proposal inbox before sharing it with the client.'
  ].filter(Boolean).join('\n');
  const result = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!result.ok) throw new Error(`Slack returned ${result.status}`);
}
