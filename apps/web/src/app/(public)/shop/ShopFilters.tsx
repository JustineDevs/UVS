import Link from "next/link";
import type { ShopQuery } from "@/lib/shop-url";
import { cssColorForVariantColorLabel } from "@/lib/variant-color-swatch";
import { ShopPriceRangeForm } from "@/components/ShopPriceRangeForm";
import { ShopFilterDrawer } from "@/components/ShopFilterDrawer";
import { ShopFilterGroup } from "@/components/ShopFilterGroup";

export type ShopFacetValues = {
  types: string[];
  finishes: string[];
  brands: string[];
  tags: string[];
  pickupConfigs: string[];
  bodyWoods: string[];
  conditions: string[];
};

type ShopFiltersProps = {
  activeFilterCount: number;
  facets: ShopFacetValues;
  category: string;
  type?: string;
  finish?: string;
  brand?: string;
  tag?: string;
  pickupConfig?: string;
  bodyWood?: string;
  condition?: string;
  sort: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  href: (_patch: Partial<ShopQuery>) => string;
};

export function ShopFilters({
  activeFilterCount,
  facets,
  category,
  type,
  finish,
  brand,
  tag,
  pickupConfig,
  bodyWood,
  condition,
  sort,
  search,
  minPrice,
  maxPrice,
  href,
}: ShopFiltersProps) {
  return (
    <ShopFilterDrawer activeFilterCount={activeFilterCount}>
      <aside className="w-full space-y-5 rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm lg:p-5">
        <ShopFilterGroup title="Type" defaultOpen>
          {facets.types.length === 0 ? (
            <p className="text-xs text-on-surface-variant">No types in this view.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {facets.types.map((value) => {
                const active = type === value;
                return (
                  <Link
                    key={value}
                    href={href({ type: active ? undefined : value, finish, pickupConfig, bodyWood, condition })}
                    aria-current={active ? "page" : undefined}
                    className={`aspect-square flex items-center justify-center rounded text-[10px] font-bold transition-colors ${active ? "bg-primary text-on-primary" : "bg-surface-container-low hover:bg-primary hover:text-on-primary"}`}
                  >
                    {value}
                  </Link>
                );
              })}
            </div>
          )}
        </ShopFilterGroup>

        <ShopFilterGroup title="Finish">
          {facets.finishes.length === 0 ? (
            <p className="text-xs text-on-surface-variant">No finishes in this view.</p>
          ) : (
            <div className="space-y-2">
              {facets.finishes.map((value) => {
                const active = finish === value;
                return (
                  <Link
                    key={value}
                    href={href({ type, finish: active ? undefined : value, pickupConfig, bodyWood, condition })}
                    aria-current={active ? "page" : undefined}
                    className={`group -mx-1 flex min-h-11 w-full items-center gap-3 rounded px-1 py-0.5 lg:min-h-9 ${active ? "ring-1 ring-primary" : ""}`}
                  >
                    <span className="h-4 w-4 shrink-0 rounded-full border border-outline-variant" style={{ backgroundColor: cssColorForVariantColorLabel(value) }} />
                    <span className="text-xs font-medium uppercase tracking-wider text-on-surface-variant transition-colors group-hover:text-primary">{value}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </ShopFilterGroup>

        <ShopFilterGroup title="Brand">
          {facets.brands.length === 0 ? (
            <p className="text-xs text-on-surface-variant">Set brand on products in store metadata to filter here.</p>
          ) : (
            <FilterLinkList values={facets.brands} active={brand} href={(value, isActive) => href({ brand: isActive ? undefined : value, pickupConfig, bodyWood, condition })} />
          )}
        </ShopFilterGroup>

        <ShopFilterGroup title="Tag">
          {facets.tags.length === 0 ? (
            <p className="text-xs text-on-surface-variant">POS tags will appear here when products are tagged.</p>
          ) : (
            <FilterLinkList values={facets.tags} active={tag} href={(value, isActive) => href({ tag: isActive ? undefined : value })} />
          )}
        </ShopFilterGroup>

        <ShopFilterGroup title="Price (PHP)">
          <ShopPriceRangeForm
            category={category}
            type={type}
            finish={finish}
            brand={brand}
            pickupConfig={pickupConfig}
            bodyWood={bodyWood}
            condition={condition}
            sort={sort}
            search={search}
            minPrice={minPrice}
            maxPrice={maxPrice}
          />
        </ShopFilterGroup>

        <MetadataFilter title="Pickup config" values={facets.pickupConfigs} active={pickupConfig} empty="Add pickup config metadata to variants to filter here." href={(value, isActive) => href({ pickupConfig: isActive ? undefined : value })} />
        <MetadataFilter title="Body wood" values={facets.bodyWoods} active={bodyWood} empty="Add body wood metadata to variants to filter here." href={(value, isActive) => href({ bodyWood: isActive ? undefined : value })} />
        <MetadataFilter title="Condition" values={facets.conditions} active={condition} empty="Add condition metadata to variants to filter here." href={(value, isActive) => href({ condition: isActive ? undefined : value })} />
      </aside>
    </ShopFilterDrawer>
  );
}

function FilterLinkList({
  values,
  active,
  href,
}: {
  values: string[];
  active?: string;
  href: (_value: string, _active: boolean) => string;
}) {
  return (
    <ul className="space-y-1">
      {values.map((value) => {
        const isActive = active === value;
        return (
          <li key={value}>
            <Link
              href={href(value, isActive)}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-11 items-center text-sm lg:min-h-9 ${isActive ? "font-medium text-primary" : "text-on-surface-variant hover:text-primary"}`}
            >
              {value}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function MetadataFilter({
  title,
  values,
  active,
  empty,
  href,
}: {
  title: string;
  values: string[];
  active?: string;
  empty: string;
  href: (_value: string, _active: boolean) => string;
}) {
  return (
    <ShopFilterGroup title={title}>
      {values.length === 0 ? (
        <p className="text-xs text-on-surface-variant">{empty}</p>
      ) : (
        <FilterLinkList values={values} active={active} href={href} />
      )}
    </ShopFilterGroup>
  );
}
