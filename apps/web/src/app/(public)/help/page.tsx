import type { Metadata } from "next";
import Link from "next/link";
import {
  Accessibility,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  Headphones,
  LockKeyhole,
  Package,
  PhoneCall,
  RefreshCw,
  Settings,
  Truck,
} from "lucide-react";
import {
  loadCmsPagePublic,
  storefrontSocialLinks,
} from "@universal-music-store/platform-data";
import { CmsBlocksRenderer } from "@/components/CmsBlocksRenderer";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";
import {
  StorefrontCard,
  StorefrontPageFrame,
} from "@/components/storefront/StorefrontPagePrimitives";
import {
  facebookHref,
  getCachedPublicSiteMetadata,
  supportPhoneHref,
} from "@/lib/public-site-metadata";
import {
  buildJsonLdFaq,
  buildPageMetadata,
  serializeJsonLd,
  SEO_KEYWORDS,
} from "@/lib/seo";

export const revalidate = 120;

export const metadata: Metadata = buildPageMetadata({
  title: "Help center",
  description:
    "Find clear answers about orders, delivery, returns, account help, and contacting Universal Music Store.",
  path: "/help",
  keywords: [
    ...SEO_KEYWORDS.help,
    ...SEO_KEYWORDS.faq,
    ...SEO_KEYWORDS.contact,
  ],
});

const topics = [
  {
    title: "Orders & delivery",
    description:
      "Review orders, delivery updates, and confirmations from your account.",
    href: "/account/orders",
    icon: Truck,
  },
  {
    title: "Shipping & delivery",
    description: "See delivery areas, timeframes, and what to expect.",
    href: "/shipping",
    icon: Package,
  },
  {
    title: "Returns & exchanges",
    description: "Learn about eligibility and how to request help.",
    href: "/returns",
    icon: RefreshCw,
  },
  {
    title: "Privacy & cookies",
    description: "Understand how we handle information and preferences.",
    href: "/privacy",
    icon: LockKeyhole,
  },
  {
    title: "Accessibility",
    description: "Find inclusive browsing guidance and support options.",
    href: "/accessibility",
    icon: Accessibility,
  },
  {
    title: "Local preferences",
    description: "Adjust language, layout, measurement, and motion settings.",
    href: "/preferences",
    icon: Settings,
  },
] as const;

const staticFaqs = [
  {
    question: "Can I exchange an instrument or variant?",
    answer:
      "Eligible unused items may qualify for an exchange within 7 days. Please review the returns policy and contact us with your order number before sending anything back.",
  },
  {
    question: "What should I do if my item is wrong or defective?",
    answer:
      "Contact us as soon as possible with your order number, a short description, and clear photos. We will review the issue and explain the next available option.",
  },
  {
    question: "How can I track my order?",
    answer:
      "Open Track order and enter the order reference from your confirmation message. If you need help, use the contact form on this page.",
  },
  {
    question: "Where do you deliver?",
    answer:
      "We deliver across the Philippines. Delivery timing depends on the address and item, so see Shipping & delivery for the latest guidance.",
  },
  {
    question: "How can I contact the store?",
    answer:
      "Use the contact form above, email the store, or call the listed support number during business hours. Include your order number when your question is order-specific.",
  },
  {
    question: "Can I ask about a product before ordering?",
    answer:
      "Yes. Send the product name and your question through the contact form. Our team can help clarify available details before you buy.",
  },
] as const;

export default async function HelpPage() {
  const [meta, cmsPage] = await Promise.all([
    getCachedPublicSiteMetadata(),
    loadCmsPagePublic("faq", "en").catch(() => null),
  ]);
  const supportPhone = meta.supportPhone?.trim() || undefined;
  const supportPhoneLink = supportPhoneHref(supportPhone) ?? "tel:09063897581";
  const socialLinks = storefrontSocialLinks(meta);
  const configuredFacebook = socialLinks
    .map((link) => ({ ...link, href: facebookHref(link.href) }))
    .find((link) => link.href !== null);
  const facebookLink = {
    href: configuredFacebook?.href ?? "https://www.facebook.com/MusicandSportsInterprise",
    label: configuredFacebook?.label ?? "Universal Music Store",
  };
  const cmsBlocks = cmsPage?.blocks ?? [];
  const faqJsonLd =
    cmsBlocks.length === 0
      ? buildJsonLdFaq(
          staticFaqs.map(({ question, answer }) => ({ question, answer })),
        )
      : null;

  return (
    <CmsEditableStorefrontPage slug="help">
      <StorefrontPageFrame width="wide">
      {faqJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
        />
      ) : null}

      <section className="overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-lowest shadow-sm">
        <div className="grid gap-8 px-6 py-8 sm:px-10 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.5fr)] lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              Universal Music Store support
            </p>
            <h1 className="mt-3 text-balance font-headline text-4xl font-bold tracking-tight text-primary sm:text-5xl">
              Need help?
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-on-surface-variant">
              Find an answer, check an order, or send us a question. Everything
              you need is in one place.
            </p>
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-primary via-primary to-slate-950 p-5 text-on-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] before:absolute before:-right-12 before:-top-12 before:size-40 before:rounded-full before:bg-white/10 before:blur-2xl sm:p-6">
            <div className="relative flex items-start gap-4">
              <Headphones
                className="mt-0.5 size-8 shrink-0"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-headline text-xl font-bold">
                  We’re here to help
                </h2>
                <p className="mt-2 text-sm leading-6 text-on-primary/75">
                  For order questions, include the number from your confirmation
                  so we can get you to the right answer faster.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-12 grid items-start gap-4 lg:grid-cols-12">
        <section id="contact" className="scroll-mt-24 lg:col-span-4">
          <StorefrontCard className="bg-gradient-to-br from-surface-container-lowest via-surface-container-lowest to-primary/5 p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Contact us
            </p>
            <h2 className="mt-2 font-headline text-2xl font-bold text-primary">
              Talk to the store
            </h2>
            <p className="mt-3 text-sm leading-6 text-on-surface-variant">
              Reach us directly for product questions, order updates, and
              after-sales support.
            </p>
            <div className="mt-8 divide-y divide-outline-variant/20 border-y border-outline-variant/20">
              <a
                href={supportPhoneLink}
                className="group flex min-h-16 items-center gap-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <PhoneCall className="size-5 shrink-0" aria-hidden="true" />
                <span>{supportPhone || "090-638-975-81"}</span>
                <ExternalLink
                  className="ml-auto size-4 opacity-50 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
              <a
                href={facebookLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex min-h-16 items-center gap-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <span
                  className="flex size-5 items-center justify-center rounded-full bg-[#0866ff] text-xs font-bold text-white"
                  aria-hidden="true"
                >
                  f
                </span>
                <span>{facebookLink.label}</span>
                <ExternalLink
                  className="ml-auto size-4 opacity-50 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            </div>
          </StorefrontCard>
        </section>

        <section id="faq" className="scroll-mt-24 lg:col-span-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Quick answers
              </p>
              <h2 className="mt-2 text-balance font-headline text-3xl font-bold text-primary">
                Frequently asked questions
              </h2>
            </div>
            <CircleHelp
              className="size-7 text-primary"
              aria-label="Frequently asked questions"
            />
          </div>
          {cmsBlocks.length > 0 ? (
            <StorefrontCard className="p-5 sm:p-8">
              {await CmsBlocksRenderer({ blocks: cmsBlocks })}
            </StorefrontCard>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {staticFaqs.map((faq) => (
                <details
                  key={faq.question}
                  className="group rounded-2xl border border-outline-variant/20 bg-surface-container-lowest px-5 transition-[background-color,border-color] duration-200 open:border-primary/40 open:bg-surface-container-low"
                >
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-primary marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden">
                    <span>{faq.question}</span>
                    <ChevronDown
                      className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="max-w-prose pb-5 pr-8 text-sm leading-6 text-on-surface-variant">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-12">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
              Browse support
            </p>
            <h2 className="mt-2 font-headline text-2xl font-bold text-primary">
              More ways to find an answer
            </h2>
          </div>
          <ul className="grid list-none grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {topics.map((topic) => (
              <li key={topic.href}>
                <Link href={topic.href} className="group block h-full">
                  <StorefrontCard className="flex h-full flex-col bg-gradient-to-br from-surface-container-lowest to-surface-container-low/70 p-5 transition-[background-color,border-color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:from-surface-container-low group-hover:to-primary/5 sm:p-6">
                    <div className="flex items-center gap-3">
                      <topic.icon
                        className="size-6 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <h3 className="font-headline text-lg font-bold text-primary">
                        {topic.title}
                      </h3>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                      {topic.description}
                    </p>
                    <span className="mt-auto inline-flex pt-5 text-sm font-semibold text-primary">
                      Explore
                      <span
                        aria-hidden="true"
                        className="ml-1 transition-transform duration-200 group-hover:translate-x-1"
                      >
                        ↗
                      </span>
                    </span>
                  </StorefrontCard>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
