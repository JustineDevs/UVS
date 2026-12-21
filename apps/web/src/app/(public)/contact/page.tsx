import { redirect } from "next/navigation";
import { CmsEditableStorefrontPage } from "@/components/storefront/CmsEditableStorefrontPage";

function ContactFallback(): never {
  redirect("/help#contact");
}

export default function ContactPage() {
  return (
    <CmsEditableStorefrontPage slug="contact">
      <ContactFallback />
    </CmsEditableStorefrontPage>
  );
}
