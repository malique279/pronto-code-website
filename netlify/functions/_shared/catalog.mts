import { randomBytes } from 'node:crypto';
import { normalizeDraft, proposalsStore, text } from './proposal.mts';
import type { Package } from './proposal.mts';
import type { Context } from '@netlify/functions';
import { standardPackages } from './standard.mts';
import { investmentTerms } from './investment.mts';

export type CatalogPackage = Package & { terms: string };

export async function pricingCatalog(context: Context): Promise<CatalogPackage[]> {
  const store = proposalsStore(context);
  const { blobs } = await store.list({ prefix: 'package/' });
  const custom = await Promise.all(blobs.map(({ key }) => store.get(key, { type: 'json' }) as Promise<CatalogPackage | null>));
  return [...standardPackages().map(pkg => ({ ...pkg, terms: investmentTerms(pkg) })),
    ...custom.filter((pkg): pkg is CatalogPackage => !!pkg).sort((a, b) => a.name.localeCompare(b.name))];
}

export async function createCatalogPackage(context: Context, value: unknown, terms: unknown): Promise<CatalogPackage> {
  const pkg = normalizeDraft({ packages: [value] }).packages[0];
  if (!pkg?.name || !pkg.amount || pkg.billing === 'review') throw new Error('Enter a package name, positive price, and billing type.');
  try { new Intl.NumberFormat('en-US', { style: 'currency', currency: pkg.currency }); }
  catch { throw new Error('Enter a valid three-letter currency code.'); }
  if ((await pricingCatalog(context)).some(item => item.name.toLowerCase() === pkg.name.toLowerCase())) {
    throw new Error('A package with this name already exists. Use a different name for the new package.');
  }
  const record = { ...pkg, id: `pkg_${randomBytes(16).toString('base64url')}`, terms: text(terms, 3000) || investmentTerms(pkg) };
  await proposalsStore(context).setJSON(`package/${record.id}`, record);
  return record;
}
