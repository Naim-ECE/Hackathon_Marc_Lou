# Launch checklist (Ship or Die $150K Hackathon, ends Dec 16, 2026 at 13:00 UTC)

Rules below were checked against the official Ship or Die pages and press coverage on Dec 6, 2026. Rules can change: re-read https://www.ship-or-die.com/100k-hackathon/rules yourself.

## 0. Originality: confirm these honestly BEFORE you go further
The rules say the business must start from zero **after** the launch (Nov 16, 13:00 UTC) **and after you accepted the rules**: no earlier code, prototypes, designs, landing pages or other work. Organizers review GitHub history, traffic sources and the domain's Wayback Machine history, and have already disqualified top entries over earlier code.
- [ ] I accepted the contest rules on the Ship or Die dashboard **before** I wrote any code for this business.
- [ ] Nothing for this business existed before that: no code, mockups, landing page, domain content or customers.
- [ ] I use a **new GitHub repo**, a **new domain** (or an unused one with no history) and a **new Lemon Squeezy store/product**. I do not reuse the earlier "Krishi Connect" repo, domain or Vercel project.
- [ ] My commits are real and chronological (never backdate or squash everything into one dump). Suggested order: 1 project scaffold and config, 2 database schema, 3 core libraries, 4 e-mail login, 5 diagnosis endpoint, 6 checkout + webhook, 7 UI, 8 legal pages and docs, 9 tests.
- If any answer is "not sure", ask the organizers in the hackathon Discord before launching. Do not guess.

## 1. What counts (from the official rules)
- Software, web apps, mobile apps, launch directories and marketplaces qualify. Courses, info products, agencies, consulting and **physical goods do not**.
- Solo only, one entry. Ranking is by **verified profit** = revenue minus refunds, chargebacks, payment fees and paid marketing.
- Revenue must be verified through **TrustMRR**. Supported providers listed in the rules: Stripe, Lemon Squeezy, Polar, Paddle Billing, Dodo Payments, RevenueCat, Superwall, App Store, Creem, Whop, Shopify, Razorpay.
- The **traffic tracker must be installed before any visitor or payment** and stay active.
- No self-purchases and no test transactions in live mode (use Lemon Squeezy **test mode** for testing, then switch).

## 2. Payments (Bangladesh founder)
Lemon Squeezy's supported-countries page lists Bangladesh for bank payouts and 200+ countries for PayPal payouts. Dodo Payments lists Bangladesh only as a grandfathered country, and Polar pays out through Stripe Connect Express: check both for your own case before relying on them. Store approval can take days, so **start today**.
1. Create a Lemon Squeezy store and finish verification.
2. Create one product "CropDoctor credits" with two **one-time** variants: Starter (US$19) and Pro (US$49). Copy both **variant ids** and the **store id**.
3. Settings > API: create an API key.
4. Settings > Webhooks: URL `https://YOUR-DOMAIN/api/webhooks/payment`, events **order_created** and **order_refunded**, choose a signing secret.
5. Put the five values in the environment (see `.env.example`). Keep `LEMONSQUEEZY_TEST_MODE=true` and `ACCEPT_TEST_ORDERS=true` while testing.
6. In TrustMRR, connect the Lemon Squeezy account (follow TrustMRR's instructions) from day one.

## 3. Ship or Die tracker
1. Dashboard > My Startup > traffic tracker: copy the **exact** snippet.
2. Put its script URL in `NEXT_PUBLIC_SHIPORDIE_TRACKER_SRC` and any `data-*` attributes in `NEXT_PUBLIC_SHIPORDIE_TRACKER_ATTRS` as JSON. It is rendered in `src/app/layout.tsx` (root layout) so it loads on every page. These are baked in at build time: redeploy after changing them.
3. Confirm in the page source that the script tag is present **before** you share the link anywhere.

## 4. Test in TEST mode first (no real money)
- [ ] Sign in with an e-mail code.
- [ ] Upload a plant photo, see the locked preview.
- [ ] Buy a pack with Lemon Squeezy's test card, return to /success, see credits arrive, unlock the report.
- [ ] In Lemon Squeezy, "resend webhook": credits must NOT double. Refund the test order: credits must drop.
- [ ] A forged request to `/api/webhooks/payment` with a wrong signature returns 401.

## 5. Go live
1. Switch Lemon Squeezy to live, set `LEMONSQUEEZY_TEST_MODE=false` and **`ACCEPT_TEST_ORDERS=false`**, redeploy.
2. `npm run check:launch -- --live` must pass.
3. Do **not** buy anything yourself in live mode.
4. Share the link only now.

## 6. Cost safety
Per-credit price ($0.95 / $0.49) is far above the capped per-call AI cost (output capped at 2,048 tokens, thinking budget 0, identical photos cached for 30 days, a global `DAILY_DIAGNOSIS_CAP`). Re-check Google's current pricing for your `GEMINI_MODEL`, and confirm the model id in Google AI Studio.

## 7. Distribution (this decides the result)
Post a short demo video on X every day with #shipordie, show real before/after diagnoses, and post in gardening, hydroponics, houseplant and small-farm communities. Organic traffic is free, so every sale is profit.
