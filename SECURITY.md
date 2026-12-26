# Security Policy

This policy applies to the Universal Music Store monorepo and its deployed
storefront, admin/CMS UI, Cloudflare Workers, Supabase projects, Pancake POS
integration, and HitPay integration. The mandatory repository rules in
[AGENTS.md](AGENTS.md) are part of this policy.

## Supported Versions

We release patches for security vulnerabilities for the current major version. Check the repository for the latest supported version.

## Reporting a Vulnerability

If you discover a security vulnerability in the Universal Music Store Platform, please report it responsibly.

### How to Report

1. **Do not** open a public GitHub issue for security vulnerabilities.
2. Submit a private vulnerability report through the repository's
   [GitHub Security Advisory form](https://github.com/JustineDevs/UMS/security/advisories/new).
3. Include a clear description of the vulnerability, steps to reproduce, and potential impact.
4. Allow a reasonable time for a fix before any public disclosure.

### What to Expect

- **Acknowledgment**: We will acknowledge receipt of your report within 48 hours.
- **Assessment**: We will assess the vulnerability and determine severity and impact.
- **Fix**: We will work on a fix and keep you informed of progress.
- **Disclosure**: We will coordinate with you on disclosure timing after a fix is available.

### Scope

In-scope for security reporting:

- Authentication and authorization bypass or privilege escalation
- Payment flow vulnerabilities (e.g., webhook forgery, order state manipulation)
- Data exposure (customer data, order data, API keys, secrets)
- Injection (SQL, XSS, command injection)
- Insecure configuration or misconfiguration

Out-of-scope:

- Issues in third-party services (payment processors, shipping providers, or Supabase) – report to those providers
- Social engineering or physical access
- Denial of service that requires significant resources

## Security Practices

The Universal Music Store Platform follows these security practices:

### Payment and webhooks

- HitPay requests and webhook handling run server-to-server through the
  Cloudflare Worker.
- Webhook signatures are verified before any payment or order state change.
- Amount, currency, order reference, replay, and idempotency checks are
  required. A browser return or redirect is not payment confirmation.
- Orders are marked paid only from a verified webhook or an authoritative,
  matching reconciliation result.
- Webhook events and reconciliation outcomes are recorded for auditability,
  retry safety, and monotonic state transitions.

### Authentication and Authorization

- Supabase Auth SSR with Google OAuth for staff and customers.
- Role-based access control (admin, staff, customer) enforced on admin and POS routes.
- Sensitive credentials are stored as server-side deployment secrets, never in
  client bundles, Markdown, committed Bruno environments, logs, screenshots,
  or chat.

### Data and Compliance

- GDPR and Philippines Data Privacy Act (PDPA) considerations are documented in
  [docs/privacy-terms.md](docs/privacy-terms.md).
- Inventory movements are immutable and attributable for audit trails.
- Database access uses Supabase with Row Level Security (RLS) where applicable.

### Infrastructure

- HTTPS everywhere.
- Secrets and API keys in environment-specific secret stores.
- Local/Preview use the dedicated non-production Pancake shop and HitPay
  Sandbox; Production uses separate credentials and real business data.
- All external input is validated at the Worker boundary and provider payloads
  are normalized before reaching application code.
- OWASP Top 10 awareness in development and hardening.

## Release and incident rules

- Changes follow `feature/fix branch → dev pull request → main pull request`.
- Do not test against Production when a Preview/Sandbox workflow can provide
  equivalent evidence.
- If a secret may have been exposed, revoke and replace it before continuing;
  removing the value from a file does not invalidate the old credential.
- Security fixes and dependency findings are resolved on `dev`, verified, and
  promoted only through the protected `dev` to `main` path.

## Acknowledgments

We thank security researchers who responsibly disclose vulnerabilities. Contributors will be acknowledged (with permission) in release notes or a dedicated acknowledgments section.
