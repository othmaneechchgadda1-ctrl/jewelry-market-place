# Dahab — Moroccan jewelry marketplace

A multi-boutique jewelry marketplace for Morocco. Verified boutiques sell 18K gold, silver and other jewelry; buyers order from several boutiques in one checkout and pay cash on delivery. French, English and Arabic (right-to-left) are supported throughout.

> **Development data.** The seed creates fictional boutiques, products, orders and reviews. They are labelled as fictional in the UI (footer notice, "(avis fictif)" on reviews, invoice numbers `F-DEMO-…`). Remove them before launch and set `SHOW_FICTIONAL_NOTICE="false"`.

## Stack

| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router, server actions, `src/proxy.ts` for locale routing), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Data | PostgreSQL 16, Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`, `prisma.config.ts`) |
| Validation and money | zod 4, decimal.js (no floating-point arithmetic on prices) |
| Images | sharp (re-encoded to WebP, metadata stripped) |
| Tests | vitest (unit and integration) |

## Quick start (local)

```bash
cp .env.example .env            # then fill SESSION_SECRET (openssl rand -hex 32) and DATABASE_URL
npm install
npx prisma migrate deploy       # apply migrations
npx prisma generate
npm run db:seed                 # fictional demo data
npm run dev                     # http://localhost:3000 → redirects to /fr
```

Demo accounts (fictional, seed only, password `DemoPass2026`): `admin@dahab.test`, `seller1@dahab.test` … `seller5@dahab.test`, `buyer1@dahab.test` … `buyer3@dahab.test`.

## Roles and where they work

| Role | Area | Main capabilities |
|---|---|---|
| Guest | storefront | browse, search, filter, cart (cookie), boutique pages |
| Buyer | `/account` | checkout (COD), orders, cancellation and return requests, disputes, reviews, messages, favorites, follows, addresses, data export or deletion request |
| Seller | `/sell`, `/seller` | onboarding with documents, gold and metal prices, pricing rules, products, inventory, orders, messages, reviews, statistics, settings |
| Admin | `/admin` | seller verification, boutiques, product moderation, reports, users, orders, disputes, reviews, categories, metals and stones, commissions, featured content, banners, platform settings, audit log, data requests, email log |

Permissions are enforced in the services (`src/server/services/*`), never only in the UI. Every service takes an `Actor` and checks role, account status and ownership. The boutique is always resolved from the signed-in owner, never from client input.

## Core business rules

- **Mandatory licence verification.** A boutique submits a store licence and an identity document. It cannot publish or receive orders until an admin accepts a licence document and approves the boutique. Approval without an accepted licence is refused (`licence_not_accepted`). Every decision is recorded with admin, date, reason and history.
- **Private documents.** Verification documents are stored in private storage and served only through `/api/documents/[id]` to the owner or an admin. Responses are `no-store`, `nosniff`, sandboxed by CSP, and every access (or denied attempt) is audited.
- **18K gold only.** The only solid-gold metal is `GOLD_18K`. Creating or re-enabling another gold purity is refused. Plated metals are allowed.
- **No men's category.** Category names matching men's terms (FR/EN/AR) are refused.
- **Per-boutique gold price.** Each boutique sets its own price per gram for each metal. The one-click update (`/seller/gold-price`) previews every affected product first, then in one transaction locks the boutique, saves the price, reprices every non-overridden product of that boutique, and writes price history and audit. Other boutiques and existing orders are untouched (order items store a price snapshot).
- **Pricing formula** (`src/server/pricing`):
  `final = pricingWeight × (metal price per gram + middleman surcharge per gram) + stones + other charges + margin`, then the boutique's rounding.
  The margin is either a boutique rule or custom per product: fixed per gram, fixed per product, weight tranches (no gaps or overlaps; the matching tranche applies to the whole weight), a percentage on an explicit base, or advanced rules built from conditions in a safe builder (no code is ever evaluated). A manual price override is possible and shown with a warning.
- **Private pricing never reaches buyers.** Public queries select only buyer-safe fields. Buyers and guests also receive a trimmed dictionary without seller pricing labels. An integration test checks the public product payload.
- **Checkout** (`placeOrder`) runs in one transaction: lock products, revalidate availability and current prices, refuse with `price_changed` if anything differs from what the buyer confirmed, create one fulfilment, one COD payment and one commission rate per boutique, snapshot prices, reserve stock, clear the cart.
- **Inventory reservation.** Stock is reserved at checkout, consumed when the boutique accepts, and released on rejection, cancellation or expiry. Orders not accepted within the configured delay (default 72 h) are cancelled automatically by the `expire-orders` job.
- **Ratings.** Combined rating = marketplace average × weight + Google rating × weight (default 70/30, admin-configurable, must sum to 100). If one source is missing, the other is used alone. Sources are always shown separately and nothing is invented. Only buyers with a delivered order can review, once per item.
- **Money** uses `decimal.js` and `Decimal(12,2)` columns everywhere. French and Arabic amounts use a space as thousands separator ("5 056 MAD"), never a dot.

## Project layout

```
prisma/                 schema.prisma, hand-written SQL migrations, seed.ts (fictional data)
src/proxy.ts            locale detection and localized URL segments (/fr/produits ↔ /en/products)
src/app/[locale]/       pages: storefront, account, sell, seller, admin, pages/[slug] (legal & info)
src/app/actions/        server actions (thin: auth → service → ActionResult)
src/app/api/            documents, account export, cron, search suggestions, events, locale switch
src/app/sitemap.ts      sitemap with hreflang alternates; robots.ts
src/server/services/    business logic (auth, boutiques, products, pricing, cart, orders, reviews, admin, account)
src/server/pricing/     pricing engine and margin schemas (pure, unit-tested)
src/server/queries/     read models (public catalog, statistics)
src/server/jobs/        background jobs (expire-orders, sync-google-ratings, cleanup)
src/server/storage/     local or S3-compatible storage (public and private buckets)
src/server/email/       email provider (log in dev, Resend in production)
src/server/integrations Google Places ratings, DeepL translation
src/content/pages.ts    legal and info page texts (FR/EN/AR) — templates, need legal review
src/i18n/               dictionaries (fr, en, ar), formatting, localized routing
tests/unit/             pricing, ratings, i18n formatting
tests/integration/      security and order-lifecycle tests against a test database
```

## Tests

```bash
npm run typecheck
npm run test:unit
```

Integration tests need a **separate** database whose name contains `test` (each suite truncates every table):

```bash
createdb jewelry_test
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/jewelry_test" npx prisma migrate deploy
# add TEST_DATABASE_URL to .env, then:
npm run test:integration
```

They cover: admin-only operations, suspended accounts, a seller acting on another boutique (products, prices, orders), unverified sellers publishing, approval without an accepted licence, private document access and audit, public payload free of private pricing, 18K-only and no-men's-category policies, the pricing formula, gold price isolation between boutiques and for past orders, price change before checkout, stock reservation, multi-boutique orders, the fulfilment state machine, cancellations, order expiry and duplicate reviews. Without `TEST_DATABASE_URL` they are skipped.

## Background jobs

| Job | What it does | Suggested schedule |
|---|---|---|
| `expire-orders` | Cancels boutique orders not accepted in time and releases stock | every 15 minutes |
| `sync-google-ratings` | Refreshes Google ratings for boutiques with a Place ID, then recomputes combined ratings | daily |
| `cleanup` | Removes expired sessions, tokens and rate-limit buckets | daily |

Run them from a scheduler in either way:

```bash
npm run jobs                       # all jobs
npm run jobs -- expire-orders      # one job
curl -X POST -H "Authorization: Bearer $CRON_SECRET" "https://your-domain/api/cron?job=expire-orders"
```

`/api/cron` returns 404 when `CRON_SECRET` is not set. Every run is recorded in the `JobRun` table.

## Deployment

1. **Database:** managed PostgreSQL 16 with the `pg_trgm` extension (used for search). Run `npx prisma migrate deploy` on each release. Do not use `prisma migrate diff` output as-is: the trigram indexes are added by hand in the migrations.
2. **Environment:** copy `.env.example` and set at least `DATABASE_URL`, `APP_URL` (public https URL, used in emails, canonical URLs and the sitemap), `SESSION_SECRET` (the app refuses to start in production with the development secret), storage and email settings, and `CRON_SECRET`.
3. **Storage:** set `STORAGE_DRIVER="s3"` with a public bucket for images and a separate **private** bucket for verification documents. The local driver is for development only.
4. **Build and run:** `npm ci && npx prisma generate && npm run build && npm start` (Node 20.9 or later; the project is developed on Node 22). Put the app behind HTTPS; session cookies are `Secure` in production.
5. **Scheduler:** call the jobs as above (platform cron, GitHub Actions, or a systemd timer).
6. **Seed:** do not run the fictional seed in production. Create the first admin by registering normally and promoting the account in the database (`UPDATE "User" SET role='ADMIN' WHERE email=…`); later admins can be granted from `/admin/users`.

## What still needs credentials or decisions before launch

| Item | Status without it | What to provide |
|---|---|---|
| Email delivery | Emails are written to the email log (`/admin/emails`) and not sent | `EMAIL_PROVIDER="resend"`, `RESEND_API_KEY`, a verified sender domain in `EMAIL_FROM` |
| Google ratings | Ratings use marketplace reviews only; the sync job skips boutiques | `GOOGLE_PLACES_API_KEY` (Places API New) and each boutique's Place ID |
| Machine translation | Sellers write each language themselves; missing translations fall back to the source language | `TRANSLATION_PROVIDER="deepl"`, `DEEPL_API_KEY` |
| Production storage | Local disk | S3-compatible buckets and keys |
| Online payment | Not offered; cash on delivery only. No fake payment processor exists in the code | A Moroccan payment provider (e.g. CMI) and its integration |
| Delivery carriers | Sellers enter carrier and tracking number by hand | Carrier API agreements if automatic tracking is wanted |
| Paid featured placements | Disabled; only editorial picks | Billing implementation |
| Support contact | Contact page says it is not configured | `SUPPORT_EMAIL`, `SUPPORT_PHONE` |
| **Legal texts** | Template texts, each legal page shows a review notice | Review by a qualified Moroccan lawyer: terms (law 31-08), privacy and CNDP declaration (law 09-08), withdrawal period and exceptions for custom pieces, seller agreement, commission invoicing, operator identity (RC, ICE, address) |
| VAT and invoicing | Invoices use the configured VAT rate | Confirmation from an accountant of invoice format and who issues invoices (boutique or platform) |

## Security notes

- Passwords hashed with scrypt; sessions are random tokens stored as SHA-256 hashes; password change signs out other sessions; suspending a user deletes their sessions.
- Rate limiting (stored in PostgreSQL) on sign-in, registration, password reset, data export and search.
- All mutations go through server actions with zod validation; uploads are type- and size-checked and images are re-encoded.
- Admin views of orders, documents and sensitive changes are written to the audit log (`/admin/audit`).
- Security headers are set in `next.config.ts`; private areas are excluded in `robots.txt` and marked `noindex`.
