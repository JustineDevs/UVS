import Image from "next/image";
import Link from "next/link";
import { Info } from "lucide-react";
import type { CmsNavigationPayload } from "@universal-music-store/platform-data";
import { IconPerson } from "./NavActionIcons";
import { StorefrontMainNav } from "./StorefrontMainNav";
import type { StorefrontNavigationSource } from "./StorefrontHeader";
import { CartNavLink } from "./CartNavLink";

export function StorefrontNav({
  navigation,
  navigationSource = "empty",
}: {
  navigation?: CmsNavigationPayload;
  navigationSource?: StorefrontNavigationSource;
}) {
  return (
    <nav
      className="storefront-navigation relative w-full min-w-0 max-w-full font-headline tracking-tight shadow-[0px_8px_24px_rgba(0,0,0,0.06)]"
      aria-label="Primary navigation"
      data-cms-id="header-navigation"
      data-cms-label="Header navigation"
      data-navigation-source={navigationSource}
    >
      <div className="bg-primary text-on-primary">
        <div className="mx-auto flex w-full max-w-[1600px] items-center gap-3 px-[clamp(0.75rem,3vw,2rem)] py-2.5 sm:gap-5 sm:py-3 max-[379px]:gap-1 max-[379px]:px-3">
          <div
            data-cms-id="header-brand"
            data-cms-label="Brand"
            className="min-w-0 shrink-0"
          >
            <Link
              href="/"
              data-testid="nav-home"
              aria-label="Universal Music Store, home"
              className="inline-flex items-center gap-2 transition-opacity duration-200 hover:opacity-85"
            >
              <Image
                src="/brand/uvs-logo-mark.png"
                alt=""
                width={1080}
                height={1080}
                aria-hidden="true"
                className="size-11 object-contain"
                priority
              />
              <span className="text-sm font-semibold leading-none tracking-tight max-[379px]:sr-only sm:text-base">Universal Music Store</span>
            </Link>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3 sm:gap-5 max-[379px]:gap-0" data-cms-id="header-actions" data-cms-label="Header actions">
            <div className="group relative max-[379px]:hidden">
              <Link
                href="/about"
                data-testid="nav-about"
                aria-describedby="nav-about-tooltip"
                aria-label="About Us"
                className="grid min-h-11 min-w-11 place-items-center text-on-primary transition-[color,transform] duration-150 hover:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary"
              >
                <Info aria-hidden="true" className="size-[22px] sm:size-6" />
              </Link>
              <span
                id="nav-about-tooltip"
                role="tooltip"
                className="pointer-events-none absolute right-0 top-full z-20 mt-2 w-max rounded-md bg-surface-container-lowest px-3 py-2 text-xs font-medium text-primary opacity-0 shadow-lg ring-1 ring-outline-variant/20 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
              >
                About Us
              </span>
            </div>
            <CartNavLink />
            <Link href="/account/profile" data-testid="nav-account" className="grid min-h-11 min-w-11 place-items-center text-on-primary transition-[color,transform] duration-150 hover:scale-[0.96]" aria-label="Account"><IconPerson /></Link>
          </div>
        </div>
        <div
          className={
            navigation && (navigation.headerLinks.length > 0 || navigation.headerLinksMobile.length > 0)
              ? "border-t border-primary-foreground/15 bg-white text-primary"
              : "sm:hidden"
          }
        >
          <div className="mx-auto flex min-h-11 w-full max-w-[1600px] items-center px-[clamp(0.75rem,3vw,2rem)]">
            <StorefrontMainNav navigation={navigation} navigationSource={navigationSource} />
          </div>
        </div>
      </div>
    </nav>
  );
}
