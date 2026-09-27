# Pronto Code proposal workflow

## Owner workspace

Open `https://prontocode.net/proposals.html` and enter the `PROPOSALS_ADMIN_TOKEN` configured in Netlify. Fathom sends call transcripts to the webhook automatically; AI creates drafts without a manual upload step. The owner checks names, scope, pricing, dates, and terms before publishing a client link. Published proposals can be unpublished and edited until signed. Signed proposals are locked.

The standard packages and deliverables are stored in the production Functions environment variable `PROPOSALS_DEFAULTS_JSON`; they are not committed to the public repository. The admin token is stored in `PROPOSALS_ADMIN_TOKEN`. Both are configured for the Netlify production Functions scope.

## Fathom

1. In Fathom, create a webhook for new meeting content with **transcript included** and destination `https://prontocode.net/api/fathom-webhook`.
2. Put the webhook's `whsec_...` signing secret in the Netlify production Functions environment variable `FATHOM_WEBHOOK_SECRET`. Do not put it in the repository or the URL.
3. Trigger a test external meeting with a transcript. The webhook accepts external meetings and queues an unshared draft. Repeated deliveries with the same webhook ID map to the same proposal. Internal meetings and events without a transcript are ignored.

The existing Fathom connector available to Codex can read meetings but cannot create a webhook. The Fathom webhook must be created in Fathom's account settings or API.

## Billing

The proposal records the client's package selection and signature. The $300 per candidate package is billed every two weeks based on candidates delivered. The $2,000 retainer and $500 software fee are billed monthly. Pronto Code follows up with billing details after acceptance.

## Runtime

The site uses Netlify Functions, Netlify Blobs for proposal state, and Netlify AI Gateway for transcript extraction. If AI Gateway is unavailable, the intake still saves an editable draft with standard packages and a review notice. Keep the workspace token private. Each published proposal has its own generated client access token; the client needs both the link and token to view it. Unpublish a link before signing if it must no longer be accessible.
