// Worker UI page (app.page, render "worker") laid out like other POS screens (docs: components › Standard screens):
// pos-page frame, one filter bar, metric cards, a chart section and a list section with status chips.
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';

type Order = { id: number; status: number; total_price?: number; inserted_at: string; bill_full_name?: string; bill_phone_number?: string };
type Range = { from: string; to: string };

const PAGE_SIZE = 20;
const API_PAGE_SIZE = 100;
const MAX_PAGES = 3; // bounded deliberately; the UI must never imply that a capped result is complete
const DONE = [3, 16]; // received, money collected
const RETURNED = [4, 5, 15]; // returning, returned, partially returned
// Order status codes of the Open API (GET /shops/{SHOP_ID}/orders, field `status`).
const STATUS: Record<number, string> = { 0: "New", 17: "Waiting for confirmation", 11: "Restocking", 12: "Waiting to print", 13: "Printed", 20: "Ordered", 1: "Confirmed", 8: "Packing", 9: "Waiting for pickup", 2: "Shipped", 3: "Received", 16: "Money collected", 4: "Returning", 15: "Partially returned", 5: "Returned", 6: "Canceled", 7: "Recently deleted" };
const TONES = Object.fromEntries([
  ...DONE.map((code) => [STATUS[code], 'success']),
  ...RETURNED.map((code) => [STATUS[code], 'warning']),
  [STATUS[6], 'critical'],
]) as Record<string, 'success' | 'warning' | 'critical'>;

const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const unix = (day: string, endOfDay = false) => Math.floor(new Date(`${day}T${endOfDay ? '23:59:59' : '00:00:00'}`).getTime() / 1000);
const groupOf = (order: Order) => (DONE.includes(order.status) ? 'done' : RETURNED.includes(order.status) ? 'returned' : 'other');

function Report() {
  const [range, setRange] = useState<Range>(() => ({ from: isoDay(new Date(Date.now() - 6 * 86_400_000)), to: isoDay(new Date()) }));
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [partial, setPartial] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);

  async function load() {
    setLoading(true);
    setError('');
    setPartial(false);
    try {
      const all: Order[] = [];
      let stoppedAtPageLimit = false;
      let reportedTotal = 0;
      for (let number = 1; number <= MAX_PAGES; number += 1) {
        const query = { page_size: API_PAGE_SIZE, page_number: number, startDateTime: unix(range.from), endDateTime: unix(range.to, true) };
        const response = await pos.api.get(`/shops/${pos.shop.id}/orders`, { query });
        all.push(...(response.data ?? []));
        reportedTotal = Number(response.total_entries ?? all.length);
        setTotal(reportedTotal);
        if ((response.data ?? []).length < API_PAGE_SIZE) break;
        stoppedAtPageLimit = number === MAX_PAGES;
      }
      setOrders(all);
      // `total_entries` is assigned above for display. A full final page means the
      // bounded reader cannot prove that no fourth page exists, even when the API
      // omits its total. Keep that uncertainty visible instead of publishing a
      // misleading complete-looking report.
      setPartial(stoppedAtPageLimit || reportedTotal > all.length);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [range.from, range.to]);

  const count = (group: string) => orders.filter((order) => group === 'all' || groupOf(order) === group).length;
  const revenue = orders.filter((order) => groupOf(order) === 'done').reduce((sum, order) => sum + (order.total_price ?? 0), 0);
  const days = new Map<string, { day: string; done: number; returned: number; other: number }>();
  for (const order of orders) {
    const day = order.inserted_at.slice(0, 10);
    const row = days.get(day) ?? { day: `${day.slice(8, 10)}/${day.slice(5, 7)}`, done: 0, returned: 0, other: 0 };
    row[groupOf(order) as 'done' | 'returned' | 'other'] += 1;
    days.set(day, row);
  }
  const byDay = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row);
  const shown = orders.filter((order) => tab === 'all' || groupOf(order) === tab);
  // pos-table only takes flat rows (string, number, boolean, null): pick the columns instead of passing API objects.
  const rows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((order) => ({
    id: order.id,
    bill_full_name: order.bill_full_name ?? null,
    bill_phone_number: order.bill_phone_number ?? null,
    status: STATUS[order.status] ?? String(order.status),
    total_price: order.total_price ?? null,
    inserted_at: order.inserted_at,
  }));

  const incomplete = partial || total > orders.length;

  const exportCsv = () => {
    const quote = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [['Order', 'Customer', 'Status', 'Total', 'Created at'].map(quote).join(',')];
    for (const order of shown) lines.push([order.id, order.bill_full_name, STATUS[order.status] ?? order.status, order.total_price, order.inserted_at].map(quote).join(','));
    pos.download({ filename: `orders-${range.from}-${range.to}.csv`, content: lines.join('\n') }).catch((err) => pos.toast.show(String(err.message ?? err), { tone: 'error' }));
  };

  return (
    <pos-page description="Orders, delivery results and revenue in the selected period" width="full">
      <pos-button slot="actions" icon="download" disabled={!shown.length} onClick={exportCsv}>
        Export
      </pos-button>
      <pos-filter-bar>
        <pos-date-range label="Created between" value={range} onChange={(event) => event.detail && setRange(event.detail)} />
        <pos-button icon="refresh" tooltip="Reload" onClick={() => void load()} />
      </pos-filter-bar>
      {error ? <pos-banner tone="critical">{error}</pos-banner> : null}
      {incomplete ? (
        <pos-banner tone="warning">
          This report is partial: only the first {orders.length} orders were loaded. Revenue, return rate, chart data, and export may be incomplete.
        </pos-banner>
      ) : null}
      <pos-grid columns={4}>
        <pos-stat label="Orders" value={orders.length} loading={loading} help={incomplete ? `${orders.length}${total > orders.length ? `/${total}` : '+'} loaded` : undefined} />
        <pos-stat label="Delivered" value={count('done')} tone="success" loading={loading} selected={tab === 'done'} onClick={() => setTab(tab === 'done' ? 'all' : 'done')} />
        <pos-stat label="Return rate" value={orders.length ? (count('returned') / orders.length) * 100 : 0} format="percent" loading={loading} selected={tab === 'returned'} onClick={() => setTab(tab === 'returned' ? 'all' : 'returned')} />
        <pos-stat label="Revenue" value={revenue} format="money" loading={loading} />
      </pos-grid>
      <pos-section heading="By day">
        <pos-chart
          type="bar"
          stacked
          xKey="day"
          height={240}
          loading={loading}
          data={byDay}
          series={[
            { key: 'done', label: 'Delivered' },
            { key: 'returned', label: 'Returned' },
            { key: 'other', label: 'In progress' },
          ]}
        />
      </pos-section>
      <pos-section heading="Orders">
        <pos-tabs
          tabs={[
            { id: 'all', label: 'All', badge: count('all') },
            { id: 'done', label: 'Delivered', badge: count('done') },
            { id: 'returned', label: 'Returned', badge: count('returned') },
          ]}
          selected={tab}
          onChange={(event) => {
            setTab(event.detail);
            setPage(1);
          }}
        >
          <pos-table
            rowKey="id"
            loading={loading}
            columns={[
              { key: 'id', title: 'Order' },
              { key: 'bill_full_name', title: 'Customer', subtitle: 'bill_phone_number' },
              { key: 'status', title: 'Status', format: 'badge', tones: TONES },
              { key: 'total_price', title: 'Total', format: 'money', align: 'right' },
              { key: 'inserted_at', title: 'Created at', format: 'datetime' },
            ]}
            rows={rows}
            pagination={{ page, pageSize: PAGE_SIZE, total: shown.length }}
            onPageChange={(event) => setPage(event.detail.page)}
          />
        </pos-tabs>
      </pos-section>
    </pos-page>
  );
}

export default function () {
  render(<Report />, document.body);
}
