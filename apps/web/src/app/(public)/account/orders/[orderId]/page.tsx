import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getStorefrontSession } from "@/lib/auth";
import {
  fetchWorkerCustomerOrderDetail,
  formatCustomerOrderReference,
} from "@/lib/account-orders";
import { fetchProductsPage } from "@/lib/catalog-worker-fetch";
import {
  AccountOrderDetailView,
  type OrderItemRow,
  type OrderRow,
} from "./AccountOrderDetailView";

export const metadata: Metadata = {
  title: "Order details",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function isCashOnDelivery(metadata?: Record<string, unknown> | null) {
  const method = String(
    metadata?.payment_provider ??
      metadata?.payment_method ??
      metadata?.paymentMethod ??
      "",
  )
    .trim()
    .toLowerCase();
  return ["cod", "cash", "cash_on_delivery", "cash-on-delivery"].includes(
    method,
  );
}

function orderStatusSteps(status: string | undefined) {
  const steps = [
    "pending_payment",
    "paid",
    "ready_to_ship",
    "shipped",
    "delivered",
  ];
  const currentIndex = steps.indexOf(String(status ?? ""));
  return { steps, currentIndex: currentIndex >= 0 ? currentIndex : 0 };
}

export default async function AccountOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const [{ orderId }, session] = await Promise.all([
    params,
    getStorefrontSession(),
  ]);
  const userEmail = session?.user?.email?.trim().toLowerCase();
  if (!session || !userEmail) {
    redirect(
      `/login?callbackUrl=/account/orders/${encodeURIComponent(orderId)}`,
    );
  }

  const isSupportedOrderId =
    orderId?.startsWith("order_") ||
    /^stress_checkout-[A-Za-z0-9_-]+_\d+$/.test(orderId ?? "") ||
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(orderId ?? "");
  if (!isSupportedOrderId) notFound();

  const workerDetail = await fetchWorkerCustomerOrderDetail(orderId);
  if (!workerDetail || workerDetail.error !== null || !workerDetail.order) {
    notFound();
  }
  const order: OrderRow = workerDetail.order;
  if (!order.id) notFound();

  const currency = String(order.currency_code ?? "PHP").toUpperCase();
  const displayId = formatCustomerOrderReference(order.id, order.display_id);
  const { steps, currentIndex } = orderStatusSteps(order.status);
  const cashOnDelivery = isCashOnDelivery(order.metadata);
  const rawItems = order.items ?? [];
  const missingImageTitles = [
    ...new Set(
      rawItems
        .filter((item) => !item.thumbnail && item.title)
        .map((item) => item.title!.trim()),
    ),
  ];
  const catalogResult = missingImageTitles.length
    ? await fetchProductsPage(Math.min(missingImageTitles.length, 100), {
        names: missingImageTitles,
        includeCount: false,
        revalidate: 0,
      })
    : { kind: "ok" as const, products: [] };
  const imageByTitle = new Map(
    catalogResult.kind === "ok"
      ? catalogResult.products.flatMap((product) => {
          const imageUrl = product.images[0]?.imageUrl;
          return imageUrl
            ? [[product.name.trim().toLowerCase(), imageUrl] as const]
            : [];
        })
      : [],
  );
  const items: OrderItemRow[] = rawItems.map((item) => ({
    ...item,
    thumbnail:
      item.thumbnail ??
      (item.title ? (imageByTitle.get(item.title.trim()) ?? null) : null),
  }));

  return (
    <AccountOrderDetailView
      order={order}
      items={items}
      currency={currency}
      displayId={displayId}
      steps={steps}
      currentIndex={currentIndex}
      cashOnDelivery={cashOnDelivery}
    />
  );
}
