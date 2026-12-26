// Box in the order form (order.details.block). Runs in a Web Worker: render pos-* elements with Preact.
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { DetailsData } from '@pancake-pos/ui-extensions';

function OrderBlock({ initial }: { initial: DetailsData<'order'> }) {
  const [data, setData] = useState(initial);
  // POS sends data-change whenever the user edits the form.
  useEffect(() => pos.on('data-change', setData), []);

  const quantity = data.draft.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <pos-section heading="Order summary">
      <pos-stack gap="small">
        <pos-stack direction="horizontal" justify="space-between">
          <pos-text tone="subdued">Items</pos-text>
          <pos-text weight="bold">{quantity}</pos-text>
        </pos-stack>
        <pos-stack direction="horizontal" justify="space-between">
          <pos-text tone="subdued">Total</pos-text>
          <pos-money value={data.draft.total_price} />
        </pos-stack>
        {quantity === 0 ? <pos-banner tone="info">Add products to see the summary.</pos-banner> : null}
      </pos-stack>
    </pos-section>
  );
}

export default function (data: DetailsData<'order'>) {
  render(<OrderBlock initial={data} />, document.body);
}
