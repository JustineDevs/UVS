"use client";

import Image from "next/image";
import Link from "next/link";
import { ExternalLink, Phone, Truck } from "lucide-react";

type FooterColumn = { title: string; links: { label: string; href: string }[] };
type FooterLink = { label: string; href: string };
const facebookLogoDataUri =
  "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20666.667%20666.667%22%3E%3Cdefs%3E%3CclipPath%20id%3D%22a%22%20clipPathUnits%3D%22userSpaceOnUse%22%3E%3Cpath%20d%3D%22M0%20700h700V0H0Z%22%2F%3E%3C%2FclipPath%3E%3C%2Fdefs%3E%3Cg%20clip-path%3D%22url(%23a)%22%20transform%3D%22matrix(1.33333%200%200%20-1.33333%20-133.333%20800)%22%3E%3Cpath%20d%3D%22M0%200c0%20138.071-111.929%20250-250%20250S-500%20138.071-500%200c0-117.245%2080.715-215.622%20189.606-242.638v166.242h-51.552V0h51.552v32.919c0%2085.092%2038.508%20124.532%20122.048%20124.532%2015.838%200%2043.167-3.105%2054.347-6.211V81.986c-5.901.621-16.149.932-28.882.932-40.993%200-56.832-15.528-56.832-55.9V0h81.659l-14.028-76.396h-67.631v-171.773C-95.927-233.218%200-127.818%200%200%22%20style%3D%22fill%3A%230866ff%3Bfill-opacity%3A1%3Bfill-rule%3Anonzero%3Bstroke%3Anone%22%20transform%3D%22translate(600%20350)%22%2F%3E%3Cpath%20d%3D%22m0%200%2014.029%2076.396H-67.63v27.019c0%2040.372%2015.838%2055.899%2056.831%2055.899%2012.733%200%2022.981-.31%2028.882-.931v69.253c-11.18%203.106-38.509%206.212-54.347%206.212-83.539%200-122.048-39.441-122.048-124.533V76.396h-51.552V0h51.552v-166.242a250.559%20250.559%200%200%201%2060.394-7.362c10.254%200%2020.358%200%2030.288%201.831V0Z%22%20style%3D%22fill%3A%23fff%3Bfill-opacity%3A1%3Bfill-rule%3Anonzero%3Bstroke%3Anone%22%20transform%3D%22translate(447.918%20273.604)%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E";

export function StorefrontFooterClient({
  columns,
  bottomLinks,
  socialLinks,
  copyright,
}: {
  columns: FooterColumn[];
  bottomLinks: FooterLink[];
  socialLinks: FooterLink[];
  copyright: string;
}) {
  return (
    <footer
      className="storefront-footer w-full overflow-x-clip border-t border-neutral-200 bg-white text-neutral-900"
      data-cms-id="storefront-footer"
      data-cms-label="Storefront footer"
    >
      <div className="mx-auto w-full max-w-[1440px] px-6 py-12 sm:px-10 sm:py-16 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-[minmax(280px,1fr)_minmax(0,1.35fr)] lg:gap-20">
          <div className="space-y-8">
            <Link
              href="/"
              className="inline-flex items-center"
              aria-label="Universal Music Store, home"
            >
              <Image
                src="/brand/universal-music-store-logo-landscape.png"
                alt="Universal Music Store"
                width={960}
                height={240}
                priority
                className="h-auto w-full max-w-[300px] object-contain object-left"
              />
            </Link>
            <div className="max-w-sm">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
                Payment method
              </h2>
              <div className="mt-3 inline-flex w-fit items-center gap-2 text-sm font-semibold text-neutral-900">
                <Truck aria-hidden="true" className="size-5 shrink-0" />
                <span>Cash on delivery, QR Ph, and cards</span>
              </div>
            </div>
          </div>

          <nav
            aria-label="Footer navigation"
            className="grid w-full grid-cols-2 gap-x-8 gap-y-12"
          >
            {columns.map((column) => (
              <div key={column.title}>
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
                  {column.title}
                </h2>
                <ul className="mt-5 space-y-3">
                  {column.links.map((link) => (
                    <li key={`${link.href}-${link.label}`}>
                      <a
                        href={link.href}
                        className="inline-flex min-h-6 items-center text-sm text-neutral-600 transition-colors hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
                {column.title.trim().toLowerCase() === "support" ? (
                  <div className="mt-7 space-y-3">
                    <a
                      href="tel:09063897581"
                      title="090-638-975-81"
                      aria-label="Call Universal Music Store at 090-638-975-81"
                      className="group inline-flex min-h-8 w-full max-w-sm items-center gap-3 text-sm font-medium text-neutral-900 transition-colors hover:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                    >
                      <Phone
                        aria-hidden="true"
                        className="size-4 shrink-0 text-neutral-500 transition-colors group-hover:text-neutral-900"
                      />
                      <span>090-638-975-81</span>
                    </a>
                    <a
                      href="https://www.facebook.com/MusicandSportsInterprise"
                      target="_blank"
                      rel="noreferrer"
                      title="Universal Music Store on Facebook"
                      aria-label="Universal Music Store on Facebook"
                      className="group inline-flex min-h-8 w-full max-w-sm items-center gap-2 text-sm font-medium text-neutral-900 transition-colors hover:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                    >
                      <Image
                        src={facebookLogoDataUri}
                        alt=""
                        width={16}
                        height={16}
                        unoptimized
                        aria-hidden="true"
                        className="size-4 shrink-0"
                      />
                      <span>Universal Music Store</span>
                      <ExternalLink
                        aria-hidden="true"
                        className="size-3.5 text-neutral-400 transition-colors group-hover:text-neutral-900"
                      />
                    </a>
                    <a
                      href="https://maps.app.goo.gl/DX7rFjeY8yJaKAjH9"
                      target="_blank"
                      rel="noreferrer"
                      title="Google Maps"
                      className="group mt-5 flex w-full min-w-0 max-w-sm items-start gap-3 text-left transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                      aria-label="Open Universal Music Store location in Google Maps"
                    >
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white p-2 transition-transform group-hover:scale-105">
                        <Image
                          src="/brand/google-maps.png"
                          alt=""
                          width={100}
                          height={98}
                          aria-hidden="true"
                          className="size-6 object-contain"
                        />
                      </span>
                      <span className="min-w-0 flex-1 text-xs leading-5 text-neutral-600">
                        Beside of Phoenix Gasoline Station, Cornerspoint
                        Commercial 3rd Floor Building, 159 F. Manalo, General
                        Trias, 4107 Cavite
                      </span>
                    </a>
                  </div>
                ) : null}
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-neutral-200 pt-6 text-sm text-neutral-600">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {socialLinks.length > 0 ? (
              <div
                className="flex items-center gap-4"
                aria-label="Social links"
              >
                {socialLinks.map((link) => (
                  <a
                    key={`${link.href}-${link.label}`}
                    href={link.href}
                    aria-label={link.label}
                    className="transition-colors hover:text-neutral-950"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            ) : null}
            <p className="text-xs text-neutral-500">{copyright}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
          {bottomLinks.length > 0 ? (
            <nav
              aria-label="Footer secondary"
              className="flex flex-wrap gap-x-4 gap-y-2"
            >
              {bottomLinks.map((link) => (
                <a
                  key={`${link.href}-${link.label}`}
                  href={link.href}
                  className="hover:text-neutral-900 hover:underline"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
