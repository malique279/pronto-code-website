# Pronto Code proposal workflow

## Owner workspace

Open `https://prontocode.net/proposals.html` and enter the `PROPOSALS_ADMIN_TOKEN` configured in Netlify. Fathom sends call transcripts to the webhook automatically; AI creates drafts without a manual upload step. The owner checks names, scope, pricing, dates, and terms before publishing a client link. Published proposals can be unpublished and edited until signed. Signed proposals are locked.

The standard packages and deliverables are stored in the production environment variable `PROPOSALS_DEFAULTS_B64`; they are not committed to the public repository. Owner access uses the production secret variable `PROPOSALS_ADMIN_TOKEN`. The owner should save the token in a password manager; the workspace retains it only for the current browser session.

## Fathom

The **Pronto Code Proposal Webhook** API connection is registered in Fathom for `my_recordings` with transcript included. Its destination is `https://prontocode.net/api/fathom-webhook`. Intake uses the production secret variable `FATHOM_WEBHOOK_SECRET`. Both production secrets are marked secret in Netlify. On this site's plan, Netlify offers all scopes for these variables; the owner approved this setting. Neither credential belongs in the repository or URL.

The production endpoint accepted a signed synthetic payload, generated an AI-filled draft with the standard packages, and enforced the separate client token before the test proposal was returned to draft status. Fathom's test button reported that no recent meeting matched this webhook yet. Record a brief external meeting with a transcript to verify Fathom's actual delivery. The webhook accepts external meetings and queues an unshared draft. Repeated deliveries with the same webhook ID map to the same proposal. Internal meetings and events without a transcript are ignored.

## Billing

The proposal records the client's package selection and signature. The $300 per candidate package is billed every two weeks based on candidates delivered. The $2,000 retainer and $500 software fee are billed monthly. Pronto Code follows up with billing details after acceptance.

## Runtime

The site uses Netlify Functions, Netlify Blobs for proposal state, and Netlify AI Gateway for transcript extraction. If AI Gateway is unavailable, the intake still saves an editable draft with standard packages and a review notice. Keep the workspace token private. Each published proposal has its own generated client access token; the client needs both the link and token to view it. Unpublish a link before signing if it must no longer be accessible.
