import { env, normalizeDraft } from './proposal.mts';
import type { Package } from './proposal.mts';

function defaults() {
  try { return normalizeDraft(JSON.parse(env('PROPOSALS_DEFAULTS_JSON') || '{}')); }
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
