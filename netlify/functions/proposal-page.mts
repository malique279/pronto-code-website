import type { Config, Context } from '@netlify/functions';
import { readProposal } from './_shared/proposal.mts';

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>Private proposal | Pronto Code</title>
  <meta name="description" content="A private proposal from Pronto Code.">
  <link rel="icon" href="/favicon.ico">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/proposal.css?v=20260928-square-header-bottom">
  <script defer src="/proposal.js?v=20260928-package-catalog"></script>
</head>
<body class="proposal-page">
  <header class="topbar"><a class="brand" href="/" aria-label="Pronto Code home"><img src="/logo-badge.png" alt="Pronto Code"></a><span class="topbar-label">Private proposal</span></header>
  <main id="proposal-root" class="proposal-shell"><div class="loading-state">Loading proposal…</div></main>
  <footer class="proposal-footer"><span>Pronto Code</span><a href="mailto:malique@prontocode.net">Questions? malique@prontocode.net</a></footer>
</body>
</html>`;

export default async (request: Request, context: Context) => {
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 });
  const id = context.params.id;
  if (!id || !await readProposal(context, id)) return new Response('Proposal not found', { status: 404 });
  return new Response(html, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
  } });
};

export const config: Config = { path: '/p/:id.html' };
