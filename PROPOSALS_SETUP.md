# Pronto Code proposal workflow

## Proposal inbox

Open `https://prontocode.net/proposals.html` and enter the dashboard token (`PROPOSALS_ADMIN_TOKEN` in Netlify). Fathom sends call transcripts to the webhook automatically; AI creates drafts without a manual upload step. The owner checks names, scope, pricing, dates, and terms before publishing a client link. Published proposals can be unpublished and edited until signed. Signed proposals are locked.

Each inbox card has **Open proposal** for the branded client page and **Review & edit** for the owner form. Opening a proposal from the authenticated inbox uses its individual token automatically for that browser session. The owner can return with **Back to inbox**. Clients still need the separate proposal token.

The standard packages and deliverables are stored in the production environment variable `PROPOSALS_DEFAULTS_B64`; they are not committed to the public repository. Owner access uses the production secret variable `PROPOSALS_ADMIN_TOKEN`. The owner should save the dashboard token in a password manager; the inbox retains it only for the current browser session.

Transcript analysis identifies the single agreed investment using the standard pricing catalog and saves the supporting transcript excerpt for the owner. Clients see only that investment, with no package selector. If the decision is unclear, the draft leaves its investment unconfirmed and adds a review question; the owner can confirm the model in **Review & edit**. Publishing requires exactly one priced investment. Client signatures always accept that investment.

The owner editor keeps the package dropdown. Use **Create package** to enter a new package's name, price, currency, billing type, description, and terms. **Save new package to dropdown** stores it in the private catalog for reuse; save the proposal's changes to apply it to that proposal. Future transcript analysis includes these saved packages alongside the standard ones. Catalog creation requires the dashboard token.

## Fathom

The **Pronto Code Proposal Webhook** API connection is registered in Fathom for `my_recordings` with transcript included. Its destination is `https://prontocode.net/api/fathom-webhook`. Intake uses the production secret variable `FATHOM_WEBHOOK_SECRET`. Both production secrets are marked secret in Netlify. On this site's plan, Netlify offers all scopes for these variables; the owner approved this setting. Neither credential belongs in the repository or URL.

On September 28, 2026, a real Fathom Google Meet recording reached the production webhook and generated the Starlink Recruitment draft. Its Slack notification, unique page, and individual token were verified. The webhook accepts external meetings and queues a draft. Repeated deliveries with the same webhook ID map to the same proposal. Internal meetings and events without a transcript are ignored.

## Individual proposal pages and Slack

Each new transcript creates its own random proposal token and private page at `/p/<proposal-id>.html`. The client can also enter that token at `/proposal.html` to reach the matching page. The page does not return proposal details without the token. Drafts are marked for review and cannot be signed; publishing keeps the same token so a link sent from Slack continues to work. The owner inbox shows each page link and token.

Set the production secret `SLACK_PROPOSALS_WEBHOOK_URL` to an incoming webhook for the private `#prontocodesales` channel. After AI generation, the function posts the proposal name, its unique page link, and its unique token there. It never posts the dashboard token. A missing or failing Slack webhook does not prevent the draft from being saved; check function logs if a notification is missing.

## Billing

The proposal records the client's package selection, drawn signature, typed name, work email, and agreement. The $300 per candidate package is billed every two weeks based on candidates delivered. The $2,000 retainer and $500 software fee are billed monthly. Pronto Code follows up with billing details after acceptance.

Every unsigned proposal displays a signature pad at the bottom, supporting a mouse, trackpad, pen, or touchscreen. Drafts allow a drawing preview, with saving disabled until published. On a published proposal, the client draws a signature, enters their name and email, and confirms the agreement before **Save signature** becomes available. The saved image, agreed investment, and acceptance time remain on the signed proposal, which is then locked.

## Runtime

The site uses Netlify Functions, Netlify Blobs for proposal state, and Netlify AI Gateway for transcript extraction. If AI Gateway is unavailable, the intake still saves an editable draft with standard packages and a review notice. Keep the dashboard token private. Each proposal has its own generated access token; the client needs both the link and token to view it. Unpublishing a proposal removes signing but retains private draft preview access.
