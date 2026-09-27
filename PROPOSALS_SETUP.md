# Pronto Code proposal workflow

## Owner workspace

Open `https://prontocode.net/proposals.html` and enter the `PROPOSALS_ADMIN_TOKEN` configured in Netlify. The workspace accepts pasted or uploaded `.txt` sales call transcripts. AI creates a draft, and the owner checks names, scope, pricing, dates, and terms before publishing a client link. Published proposals can be unpublished and edited until signed. Signed proposals are locked.

The standard packages and deliverables are stored in the production Functions environment variable `PROPOSALS_DEFAULTS_JSON`; they are not committed to the public repository. The admin token is stored in `PROPOSALS_ADMIN_TOKEN`. Both are configured for the Netlify production Functions scope.

## Fathom

1. In Fathom, create a webhook for new meeting content with **transcript included** and destination `https://prontocode.net/api/fathom-webhook`.
2. Put the webhook's `whsec_...` signing secret in the Netlify production Functions environment variable `FATHOM_WEBHOOK_SECRET`. Do not put it in the repository or the URL.
3. Trigger a test external meeting with a transcript. The webhook accepts external meetings and queues an unshared draft. Repeated deliveries with the same webhook ID map to the same proposal. Internal meetings and events without a transcript are ignored.

The existing Fathom connector available to Codex can read meetings but cannot create a webhook. The Fathom webhook must be created in Fathom's account settings or API.

## Stripe

1. Set `STRIPE_SECRET_KEY` to your Stripe secret key in Netlify's production Functions environment variables.
2. In Stripe, create a webhook to `https://prontocode.net/api/stripe-webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
3. Set `STRIPE_WEBHOOK_SECRET` to that webhook's `whsec_...` secret in Netlify's production Functions environment variables.
4. Redeploy after changing environment variables.

The $2,000 monthly retainer and $500 monthly software fee appear as separate recurring line items in Stripe Checkout. The $300 per candidate option is accepted by e-signature, then invoiced every two weeks according to the number of candidates delivered. This site does not count delivered candidates or issue those variable invoices.

## Runtime

The site uses Netlify Functions, Netlify Blobs for proposal state, and Netlify AI Gateway for transcript extraction. If AI Gateway is unavailable, the intake still saves an editable draft with standard packages and a review notice. Keep the workspace token private; anyone with a published client URL can view that proposal. Unpublish a link before signing if it must no longer be accessible.
