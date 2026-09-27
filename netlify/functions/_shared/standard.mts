import { env, normalizeDraft } from './proposal.mts';
import type { Package } from './proposal.mts';

function defaults() {
  try {
    const encoded = env('PROPOSALS_DEFAULTS_B64');
    return normalizeDraft(JSON.parse(encoded ? Buffer.from(encoded, 'base64').toString('utf8') : '{}'));
  }
  catch { return normalizeDraft({}); }
}

export function standardPackages(): Package[] {
  return defaults().packages;
}

export function standardDeliverables(): { name: string; description: string }[] {
  return defaults().deliverables;
}

export function standardTerms(): string {
  return defaults().terms;
}
