import { AdminDashboardChrome } from "@/components/AdminDashboardChrome";
import { SupabaseSessionProvider } from "@/components/SupabaseSessionProvider";
import { adminCommandPaletteEnabled } from "@/lib/flags";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { isLocalAuthBypassEnabled } from "@/lib/auth-policy";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const commandPaletteEnabled = await adminCommandPaletteEnabled();
  const localAuthBypass = isLocalAuthBypassEnabled();
  return (
    <SupabaseSessionProvider>
      <NuqsAdapter>
        <AdminDashboardChrome
          commandPaletteEnabled={commandPaletteEnabled}
          localAuthBypass={localAuthBypass}
        >
          {children}
        </AdminDashboardChrome>
      </NuqsAdapter>
    </SupabaseSessionProvider>
  );
}
