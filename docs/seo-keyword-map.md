# Universal Music Store SEO keyword map

This map is an intent and page-ownership contract, not a promise of search volume. Search volume and competitiveness must be validated in Search Console, Google Ads Keyword Planner, or another approved source before using them for forecasting.

## Page ownership

| Intent | Primary topic cluster | Canonical page | Content requirement |
| --- | --- | --- | --- |
| Brand / local discovery | Universal Music Store, music store Philippines, instrument shop Philippines | `/` | Clear store proposition, Philippines delivery context, organization identity, and prominent shop path |
| Category shopping | guitars Philippines, bass guitars, drums, keyboards, amplifiers, instrument accessories | `/collections/[handle]` | Live category name, useful introduction, product count, crawlable product links, and category-specific CMS copy |
| Product shopping | buy guitar online Philippines, [product] price, [brand] [product] | `/shop/[slug]` | POS name, description, category, brand, tags, attributes, image URLs, SKU/barcode, price, availability, and purchase action |
| Catalog exploration | shop musical instruments online, music gear | `/shop` | Browsable catalog and filters; filtered/search/paginated variants remain noindex unless promoted to a dedicated collection |
| Education | guitar buying guide, instrument guide, music gear guide | `/blog/[slug]` | First-hand useful advice, author/date data, internal links to relevant products and collections |
| Service / trust | shipping, returns, warranty, order help | `/shipping`, `/returns`, `/warranty`, `/help` | Plain-language answers, delivery coverage, contact path, and FAQ content where appropriate |

## AEO answer targets

The help and category content should answer these questions directly in the first paragraph or a visible FAQ:

- Where can I buy musical instruments online in the Philippines?
- What guitars and accessories does Universal Music Store carry?
- How much does delivery cost and where do you deliver?
- Can I pay cash on delivery, and when is payment collected?
- How do I track an order after checkout?
- What is the return or warranty process for an instrument?

## Implementation rules

- POS is the source of truth for product facts; CMS supplies editorial context and merchandising copy.
- Keep one canonical URL per search intent. Do not index arbitrary filter, search, sort, or pagination combinations.
- Use the same product name, image, price, availability, SKU/barcode, and category in visible HTML and Product JSON-LD.
- Do not invent ratings, review counts, stock, shipping promises, or keyword volume.
- Add internal links from educational content to the owning collection/product pages.
