import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight,
  Boxes,
  Cable,
  ChevronRight,
  CircleCheck,
  CircleUserRound,
  PanelsTopLeft,
  Star,
  Store,
  TrendingUp,
} from "lucide-react";

import {
  isStaffRole,
  staffHasPermission,
  staffPermissionListForSession,
} from "@universal-music-store/database";
import { AdminPageShell } from "@/components/admin-console";
import { getAdminSession } from "@/lib/auth";
import { isLocalAuthBypassEnabled } from "@/lib/auth-policy";
import { fetchWorkerAdminReviewsForAdmin } from "@/lib/worker-admin-bridge";

export const dynamic = "force-dynamic";

const workspaceRoutes = [
  {
    title: "Storefront builder",
    eyebrow: "Customer experience",
    description:
      "Landing pages, navigation, branding, SEO, and published content.",
    href: "/admin/build",
    action: "Open builder",
    icon: PanelsTopLeft,
    tone: "bg-primary/10 text-primary",
  },
  {
    title: "Catalog",
    eyebrow: "Commerce source",
    description:
      "Products, variants, price, stock, and sellability from the connected catalog.",
    href: "/shop",
    action: "View catalog",
    icon: Boxes,
    tone: "bg-emerald-500/10 text-emerald-700",
  },
  {
    title: "Runtime settings",
    eyebrow: "Connection controls",
    description:
      "Review the bounded connection and recovery controls available to this account.",
    href: "/admin/settings/runtime",
    action: "Open settings",
    icon: Cable,
    tone: "bg-amber-500/10 text-amber-700",
  },
] as const;

type ReviewRow = {
  rating: number;
  status: string;
};

type ReviewOverview = {
  total: number;
  pending: number;
  average: number | null;
};

async function getReviewOverview(): Promise<ReviewOverview> {
  const response = await fetchWorkerAdminReviewsForAdmin("limit=200");
  if (!response?.ok) {
    return { total: 0, pending: 0, average: null };
  }

  try {
    const payload = (await response.json()) as { reviews?: ReviewRow[] };
    const reviews = Array.isArray(payload.reviews) ? payload.reviews : [];
    const rated = reviews.filter((review) => Number.isFinite(Number(review.rating)));
    const totalRating = rated.reduce((sum, review) => sum + Number(review.rating), 0);
    return {
      total: reviews.length,
      pending: reviews.filter((review) => review.status === "pending").length,
      average: rated.length ? totalRating / rated.length : null,
    };
  } catch {
    return { total: 0, pending: 0, average: null };
  }
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Star;
}) {
  return (
    <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-on-surface-variant">{label}</p>
        <Icon className="size-4 text-primary" aria-hidden="true" />
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-on-surface">{value}</p>
      <p className="mt-1 text-xs text-on-surface-variant">{detail}</p>
    </div>
  );
}

function WorkspaceRow({
  title,
  eyebrow,
  description,
  href,
  action,
  icon: Icon,
  tone,
}: (typeof workspaceRoutes)[number]) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 items-center gap-4 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 transition-[border-color,background-color,box-shadow,transform] motion-safe:duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:p-5"
    >
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-on-surface">{title}</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-on-surface-variant">
            {eyebrow}
          </span>
        </span>
        <span className="mt-1 block text-sm leading-5 text-on-surface-variant">
          {description}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-on-surface-variant sm:flex">
        {action}
        <ChevronRight
          className="size-4 transition-transform motion-safe:duration-200 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
      <ArrowUpRight
        className="size-4 shrink-0 text-on-surface-variant sm:hidden"
        aria-hidden="true"
      />
    </Link>
  );
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const [{ denied }, session] = await Promise.all([
    searchParams,
    getAdminSession(),
  ]);
  const authDisabled = isLocalAuthBypassEnabled();
  if (
    !authDisabled &&
    (!session?.user || !isStaffRole(session.user.role ?? ""))
  )
    redirect(`/login?callbackUrl=${encodeURIComponent("/admin")}`);

  const canDashboard =
    authDisabled ||
    staffHasPermission(
      staffPermissionListForSession(session),
      "dashboard:read",
    );
  if (!canDashboard) {
    return (
      <AdminPageShell
        title="Storefront control room"
        subtitle="Your account does not have dashboard access."
        bannerSlot={
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Ask an administrator to grant dashboard access. Reference:{" "}
            {denied ?? "dashboard:read"}
          </p>
        }
      >
        <p className="text-sm text-on-surface-variant">
          The connected commerce platform remains the source of truth for operations.
        </p>
      </AdminPageShell>
    );
  }

  const reviewOverview = await getReviewOverview();

  return (
    <AdminPageShell
      title="Storefront control room"
      subtitle="A focused view of the customer experience and the systems behind it."
      bannerSlot={
        denied ? (
          <p className="text-sm text-amber-800">Reference: {denied}</p>
        ) : null
      }
    >
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
          <section
            className="rounded-[1.5rem] border border-outline-variant/20 bg-surface-container-lowest p-5 shadow-sm sm:p-6"
            aria-labelledby="workspace-heading"
          >
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                  Workspace map
                </p>
                <h2
                  id="workspace-heading"
                  className="mt-2 text-xl font-semibold tracking-tight text-on-surface"
                >
                  Choose a surface
                </h2>
              </div>
              <Store
                className="size-5 text-on-surface-variant"
                aria-hidden="true"
              />
            </div>
            <div className="mt-5 space-y-3">
              {workspaceRoutes.map((route) => (
                <WorkspaceRow key={route.title} {...route} />
              ))}
            </div>
          </section>

          <section
            className="rounded-[1.5rem] border border-outline-variant/20 bg-surface-container-low p-5 sm:p-6"
            aria-labelledby="user-overview-heading"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                  User overview
                </p>
                <h2
                  id="user-overview-heading"
                  className="mt-2 text-xl font-semibold tracking-tight text-on-surface"
                >
                  Your workspace access
                </h2>
              </div>
              <CircleUserRound
                className="size-5 text-on-surface-variant"
                aria-hidden="true"
              />
            </div>
            <div className="mt-6 space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-primary/15 bg-surface-container-lowest p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><CircleUserRound className="size-5" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-on-surface">{session?.user.name || "Local admin"}</p>
                  <p className="truncate text-sm text-on-surface-variant">{session?.user.email || "No email available"}</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-on-surface-variant">Role</p>
                  <p className="mt-2 text-sm font-semibold capitalize text-on-surface">{session?.user.role || "Staff"}</p>
                </div>
                <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-on-surface-variant">Access</p>
                  <p className="mt-2 text-sm font-semibold text-on-surface">Dashboard enabled</p>
                </div>
              </div>
              <Link href="/account/profile" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                Manage profile <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Review and revenue metrics">
          <MetricCard label="Reviews" value={String(reviewOverview.total)} detail="All available reviews" icon={Star} />
          <MetricCard label="Average rating" value={reviewOverview.average ? `${reviewOverview.average.toFixed(1)} / 5` : "No data"} detail="Based on submitted ratings" icon={Star} />
          <MetricCard label="Pending" value={String(reviewOverview.pending)} detail="Awaiting moderation" icon={CircleCheck} />
          <MetricCard label="MRR" value="Not configured" detail="Connect recurring billing" icon={TrendingUp} />
        </section>
      </div>
    </AdminPageShell>
  );
}
