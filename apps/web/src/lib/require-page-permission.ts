import { staffHasPermission, staffPermissionListForSession } from "@universal-music-store/database";
import { redirect } from "next/navigation";
import { getAdminSession } from "./auth";
import { isLocalAuthBypassEnabled } from "./auth-policy";

export async function requirePagePermission(permissionKey: string): Promise<void> {
  if (isLocalAuthBypassEnabled()) return;
  const session = await getAdminSession();
  if (!session?.user) {
    redirect("/login");
  }
  const perms = staffPermissionListForSession(session);
  if (!staffHasPermission(perms, permissionKey)) {
    // `/admin` must not call `requirePagePermission("dashboard:read")` or this becomes an infinite redirect.
    redirect("/admin?denied=" + encodeURIComponent(permissionKey));
  }
}
