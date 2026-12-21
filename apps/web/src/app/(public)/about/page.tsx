import type { Metadata } from "next";
import {
  BadgeCheck,
  Boxes,
  Check,
  CircleDot,
  ExternalLink,
  MapPin,
  PackageCheck,
  PhoneCall,
  Settings2,
  ShieldCheck,
  Volume2,
  Wrench,
} from "lucide-react";
import { storefrontSocialLinks } from "@universal-music-store/platform-data";
import {
  StorefrontCard,
  StorefrontPageFrame,
} from "@/components/storefront/StorefrontPagePrimitives";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";
import { AboutStoryCarousel } from "./about-story-carousel";
import { AboutVideoPreview } from "./about-video-preview";
import {
  facebookHref,
  getCachedPublicSiteMetadata,
  supportPhoneHref,
} from "@/lib/public-site-metadata";
import {
  buildJsonLdOrganization,
  buildPageMetadata,
  serializeJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "About us",
  description:
    "Learn how Universal Music Store selects, checks, and delivers approachable instruments for musicians in the Philippines.",
  path: "/about",
});

const proofPoints = [
  {
    icon: BadgeCheck,
    title: "Selected with purpose",
    description:
      "We look for instruments made with dependable materials, comfortable playability, and a sound that feels good from the first session.",
  },
  {
    icon: ShieldCheck,
    title: "Checked before dispatch",
    description:
      "Each guitar goes through a practical quality check before it leaves us, so the instrument you receive is ready for its next player.",
  },
  {
    icon: PackageCheck,
    title: "Packed for the journey",
    description:
      "We prepare instruments carefully for delivery across the Philippines, with support available before and after your order arrives.",
  },
] as const;

const productDetails = [
  ["Where we source", "Taiwan and Indonesia"],
  ["What we choose", "Beginner-friendly guitars and music essentials"],
  ["What we check", "Build quality, setup, finish, and presentation"],
  ["Who we serve", "Players starting out and musicians building their sound"],
] as const;

const storyMedia = {
  reference:
    "https://content.pancake.vn/1/fwebp80/f6/56/81/0d/bd421c7707fc43474b779c152ff4f273ea80463d2353fc850240c241-w:777-h:777-l:1268727-t:image/png.png",
  factory:
    "https://content.pancake.vn/web-media-263/fwebp80/33/bc/9c/41/2226e4bbd503dca2e2e4fd2c337a431cedd480b735ab0e608b5ab93f-w:1536-h:1024-l:2370745-t:image/png.png",
} as const;

const productFeatures = [
  {
    icon: CircleDot,
    title: "Strap Pin",
    description:
      "A stable attachment point for comfortable playing while standing.",
    image:
      "https://content.pancake.vn/1/s663x884/fwebp80/61/43/6b/cc/a51c059457bf84e53517f66f7e74dfc9030af95170605f4c25a74d60-w:3024-h:4032-l:1553665-t:image/jpeg.jpeg",
  },
  {
    icon: Settings2,
    title: "Metal Tuning Pegs",
    description: "Reliable machine heads that make everyday tuning easier.",
    image:
      "https://content.pancake.vn/1/s663x884/fwebp80/cd/7b/ad/9d/9c9ecf9b2eb8c2b5054d8716dfbd57fea7435083f12e31c3a52afdae-w:3024-h:4032-l:2200101-t:image/jpeg.jpeg",
  },
  {
    icon: Volume2,
    title: "Pick Up (Volume & Tone)",
    description:
      "Selected variants include controls for connecting to an amplifier.",
    image:
      "https://content.pancake.vn/web-media-263/s687x714/fwebp80/ad/2a/1e/52/21b44ee5a9bc121b62b2667ccae4d332d85bcdc7e97faea1a2df5b63-w:1448-h:1504-l:2455231-t:image/png.png",
  },
  {
    icon: Wrench,
    title: "Adjustable neck support",
    description:
      "A practical neck support helps keep the neck aligned over time.",
    image:
      "https://content.pancake.vn/1/s955x717/fwebp80/fa/38/c2/7b/6e3b78678d6a7b06faad9f093cc108a837483d1f583be6c69e1e29ff-w:4032-h:3024-l:1929545-t:image/jpeg.jpeg",
  },
] as const;

const storySlides = [
  {
    eyebrow: "Our product story",
    title: "Carefully chosen instruments from Taiwan and Indonesia.",
    description:
      "We do not just sell guitars. We help people begin their musical journey with instruments chosen for sound, durability, and an approachable playing experience.",
    note: "From careful selection to the first song, every detail is chosen with the everyday player in mind.",
    image: storyMedia.reference,
    imageAlt: "Universal Music Store guitars selected for the product story",
  },
  {
    eyebrow: "Behind the instrument",
    title: "Made to feel comfortable from the first session.",
    description:
      "We look for dependable construction, a comfortable feel, and a finish that is ready to enjoy, whether you are picking up a guitar for the first time or building your sound.",
    note: "The goal is simple: make it easier to choose an instrument you will want to keep playing.",
    image: storyMedia.factory,
    imageAlt:
      "Instrument-making and quality-check scenes from a guitar workshop",
  },
] as const;

const productVideos = [
  {
    title: "Hear the difference",
    description:
      "Listen to a close-up sound demo and get a feel for the instrument's character.",
    src: "/media/about/hear-the-difference.mp4",
    poster:
      "https://content.pancake.vn/1/fwebp80/8c/d6/74/52/3ec9347ba2e4c6308173f2d823f80daa1b61d6c23626414da4065f0a-w:1024-h:576-l:45146-t:image/jpeg.jpg",
  },
  {
    title: "See it in use",
    description:
      "A practical playing demo that shows the guitar from a player's perspective.",
    src: "/media/about/see-it-in-use.mp4",
    poster:
      "https://content.pancake.vn/web-media-263/fwebp80/15/5f/b3/a9/f11ac13e7fb862b227737840becbd63034bbfade3cb1bff712953a33-w:1024-h:576-l:49029-t:image/jpeg.jpg",
  },
] as const;

export default async function AboutPage() {
  const meta = await getCachedPublicSiteMetadata();
  const supportPhone = meta.supportPhone?.trim() || "090-638-975-81";
  const supportPhoneLink =
    supportPhoneHref(supportPhone) ?? "tel:09063897581";
  const configuredFacebook = storefrontSocialLinks(meta)
    .map((link) => ({ ...link, href: facebookHref(link.href) }))
    .find((link) => link.href !== null);
  const facebookLink = {
    href: configuredFacebook?.href ?? "https://www.facebook.com/MusicandSportsInterprise",
    label: configuredFacebook?.label ?? "Universal Music Store",
  };
  const organizationJsonLd = buildJsonLdOrganization();

  return (
    <CmsEditableStorefrontPage slug="about">
      <StorefrontPageFrame width="wide">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(organizationJsonLd),
        }}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(18rem,0.72fr)_minmax(0,1.55fr)] lg:items-start">
        <aside className="lg:sticky lg:top-24">
          <StorefrontCard className="p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              About us
            </p>
            <h1 className="mt-4 text-balance font-headline text-4xl font-bold leading-[1.05] tracking-tight text-primary sm:text-5xl">
              Music should feel within reach.
            </h1>
            <p className="mt-5 text-base leading-7 text-on-surface-variant">
              Universal Music Store helps people find dependable instruments and
              start their musical journey with confidence.
            </p>

            <div className="mt-8 border-t border-outline-variant/20 pt-6">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Contact information
              </p>
              <div className="mt-4 divide-y divide-outline-variant/20 border-y border-outline-variant/20">
                <a
                  href={supportPhoneLink}
                  className="group flex min-h-16 items-center gap-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <PhoneCall className="size-5 shrink-0" aria-hidden="true" />
                  <span>{supportPhone}</span>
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
            </div>
          </StorefrontCard>

          <StorefrontCard className="mt-5 grid gap-6 bg-primary p-6 text-on-primary sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start sm:p-8">
            <MapPin className="size-7" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-on-primary/70">
                Our promise
              </p>
              <p className="mt-3 max-w-2xl text-lg font-semibold leading-8">
                Clear product details, careful preparation, and helpful support
                from the first question to the next song.
              </p>
              <ul className="mt-5 grid gap-3 text-sm text-on-primary/80 sm:grid-cols-2">
                {[
                  "Honest product guidance",
                  "Support across the Philippines",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="size-4" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </StorefrontCard>
        </aside>

        <main className="min-w-0 space-y-5">
          <StorefrontCard className="overflow-hidden p-0">
            <AboutStoryCarousel slides={storySlides} />

            <dl className="grid border-y border-outline-variant/20 divide-y divide-outline-variant/20 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {productDetails.map(([label, value]) => (
                <div
                  key={label}
                  className="grid grid-cols-[minmax(7rem,0.7fr)_minmax(0,1fr)] gap-4 px-6 py-5 sm:px-8"
                >
                  <dt className="text-xs font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                    {label}
                  </dt>
                  <dd className="text-sm font-semibold leading-6 text-primary">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            <section
              className="border-t border-outline-variant/20 px-6 py-7 sm:px-8 sm:py-9"
              aria-labelledby="features-title"
            >
              <div className="flex items-end justify-between gap-4 px-1">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Made for the journey
                  </p>
                  <h2
                    id="features-title"
                    className="mt-2 font-headline text-2xl font-bold text-primary sm:text-3xl"
                  >
                    Details that support your playing
                  </h2>
                </div>
                <PackageCheck
                  className="size-7 text-primary"
                  aria-hidden="true"
                />
              </div>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {productFeatures.map(({ title, description, image }) => (
                  <article
                    key={title}
                    className="overflow-hidden rounded-xl border border-outline-variant/20 bg-surface-container-low"
                  >
                    <div
                      className="aspect-video bg-surface-container-high bg-cover bg-center"
                      role="img"
                      aria-label={`${title} detail on a guitar`}
                      style={{ backgroundImage: `url(${image})` }}
                    />
                    <div className="p-5">
                      <h3 className="font-headline text-lg font-bold text-primary">
                        {title}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                        {description}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </StorefrontCard>

          <section
            className="grid gap-5 md:grid-cols-3"
            aria-labelledby="proof-title"
          >
            <div className="md:col-span-3">
              <div className="flex items-end justify-between gap-4 px-1">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Proof in the process
                  </p>
                  <h2
                    id="proof-title"
                    className="mt-2 font-headline text-2xl font-bold text-primary sm:text-3xl"
                  >
                    What we stand behind
                  </h2>
                </div>
                <Boxes className="size-7 text-primary" aria-hidden="true" />
              </div>
            </div>
            {proofPoints.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="border-t border-outline-variant/30 px-1 py-5 md:px-0 md:py-6"
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className="size-6 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <h3 className="font-headline text-lg font-bold text-primary">
                    {title}
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                  {description}
                </p>
              </article>
            ))}
          </section>

          <section aria-labelledby="video-title">
            <div className="flex items-end justify-between gap-4 px-1">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
                  Listen and look closer
                </p>
                <h2
                  id="video-title"
                  className="mt-2 font-headline text-2xl font-bold text-primary sm:text-3xl"
                >
                  See the product in motion
                </h2>
              </div>
              <p className="hidden max-w-xs text-right text-sm leading-6 text-on-surface-variant sm:block">
                Short demos give you a better sense of sound, scale, and feel.
              </p>
            </div>

            <StorefrontCard className="mt-5 overflow-hidden p-0">
              <div className="divide-y divide-outline-variant/20">
                {productVideos.map(({ title, description, src, poster }) => (
                  <AboutVideoPreview
                    key={title}
                    title={title}
                    description={description}
                    src={src}
                    poster={poster}
                  />
                ))}
              </div>
            </StorefrontCard>
          </section>
        </main>
      </div>
      </StorefrontPageFrame>
    </CmsEditableStorefrontPage>
  );
}
