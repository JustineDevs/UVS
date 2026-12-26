import Link from "next/link";

export function CheckoutTrustBadges({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  return (
    <section
      className={
        embedded
          ? "mt-8 border-t border-outline-variant/20 pt-6"
          : "mt-10 rounded-lg border border-outline-variant/15 bg-surface-container-low/50 px-4 py-6"
      }
    >
      <p className="mb-4 font-headline text-xs font-bold uppercase tracking-widest text-primary">
        Good to know
      </p>
      <ul className="grid gap-x-5 gap-y-4 text-sm text-on-surface-variant sm:grid-cols-2 lg:grid-cols-3">
        <li className="flex flex-col gap-1">
          <span className="font-medium text-primary">Cash on delivery</span>
          <span className="text-xs leading-relaxed">
            Pay the courier when your order arrives.
          </span>
        </li>
        <li className="flex flex-col gap-1">
          <span className="font-medium text-primary">Order tracking</span>
          <span className="text-xs leading-relaxed">
            Keep your order link handy to check delivery updates anytime.
          </span>
        </li>
        <li className="flex flex-col gap-1">
          <span className="font-medium text-primary">Nationwide delivery</span>
          <span className="text-xs leading-relaxed">
            Delivery is available across the Philippines. Your estimated arrival
            window appears at checkout.
          </span>
        </li>
        <li className="flex flex-col gap-1">
          <span className="font-medium text-primary">
            Responsible packaging
          </span>
          <span className="text-xs leading-relaxed">
            We minimize excess packaging where we can. Materials vary by product
            and carrier.
          </span>
        </li>
        <li className="flex flex-col gap-1">
          <span className="font-medium text-primary">
            Returns &amp; warranty
          </span>
          <span className="text-xs leading-relaxed">
            <Link
              href="/returns"
              className="min-h-11 inline-flex items-center underline hover:opacity-80"
            >
              Review our return policy
            </Link>
            {" · "}
            <Link
              href="/warranty"
              className="min-h-11 inline-flex items-center underline hover:opacity-80"
            >
              Warranty info
            </Link>
          </span>
        </li>
        <li className="flex flex-col gap-1">
          <span className="font-medium text-primary">Need help?</span>
          <Link
            href="/help#contact"
            className="min-h-11 inline-flex items-center underline hover:opacity-80"
          >
            Contact customer support
          </Link>
        </li>
      </ul>
    </section>
  );
}
