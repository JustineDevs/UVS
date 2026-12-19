// Item in the order actions menu (order.details.action, headless): read the order through the Open API and show a toast.
import { defineExtension } from '@pancake-pos/ui-extensions';

type OrderResponse = { data?: { items?: unknown[]; total_price?: number } };

export default defineExtension('order.details.action', async (data) => {
  if (!data.record) return { message: 'Save the order first.' };
  const response = await pos.api.get<OrderResponse>(`/shops/${pos.shop.id}/orders/${data.record.system_id}`);
  const items = response.data?.items?.length ?? 0;
  return { message: `Order ${data.record.id}: ${items} line(s)`, refresh: false };
});
