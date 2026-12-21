import { redirect } from "next/navigation";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

function FaqFallback(): never {
  redirect("/help#faq");
}

export default function FaqPage() {
  return (
    <CmsEditableStorefrontPage slug="faq">
      <FaqFallback />
    </CmsEditableStorefrontPage>
  );
}
