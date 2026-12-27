/**
 * Upserts a Supabase `users` row and `user_roles` = staff for E2E admin credentials sign-in.
 * Uses the first email in ADMIN_ALLOWED_EMAILS (same list as admin promotion). No separate E2E_* email var.
 * Grants `staff_permission_grants` = `*` so Playwright can hit protected routes (same as admin wildcard).
 *
 * Usage (from repo root): pnpm e2e:ensure-staff
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = resolve(__dirname, "../../../");
config({ path: resolve(repoRoot, ".env.local"), override: true });

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function main(): Promise<void> {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  const listRaw = process.env.ADMIN_ALLOWED_EMAILS?.trim();
  const firstFromList = listRaw?.split(",")[0]?.trim();
  if (!url || !key) {
    console.error("SUPABASE_URL and SUPABASE_SECRET_KEY are required.");
    process.exit(1);
  }
  if (!firstFromList) {
    console.error(
      "ADMIN_ALLOWED_EMAILS must list at least one email (same source as admin staff promotion).",
    );
    process.exit(1);
  }
  const email = normalizeEmail(firstFromList);
  const supabase = createClient(url, key);
  const password = process.env.AUTH_SECRET?.trim();
  if (!password) {
    console.error("AUTH_SECRET is required to provision the Supabase E2E password.");
    process.exit(1);
  }

  async function ensureOrganizationMembership(userId: string): Promise<void> {
    // Reuse the local Preview tenant when one is configured. Creating a second
    // active membership for an already-provisioned admin makes the server-side
    // tenant resolver fail closed because it cannot safely choose a tenant.
    const organizationId =
      process.env.UVS_E2E_LOCAL_ORGANIZATION_ID?.trim() ||
      process.env.DEFAULT_ORGANIZATION_ID?.trim() ||
      process.env.CMS_ORGANIZATION_ID?.trim() ||
      "uvs-preview";
    const { error: organizationError } = await supabase
      .from("organizations")
      .upsert(
        { id: organizationId, name: "E2E Admin Organization" },
        { onConflict: "id" },
      );
    if (organizationError) throw organizationError;
    const { error: membershipError } = await supabase
      .from("organization_memberships")
      .upsert(
        {
          organization_id: organizationId,
          user_email: email,
          auth_user_id: userId,
          role: "admin",
          active: true,
        },
        { onConflict: "organization_id,user_email" },
      );
    if (membershipError) throw membershipError;
  }

  async function ensureWildcardGrants(userId: string): Promise<void> {
    const { error: delErr } = await supabase
      .from("staff_permission_grants")
      .delete()
      .eq("user_id", userId);
    if (delErr) throw delErr;
    const { error: insErr } = await supabase
      .from("staff_permission_grants")
      .insert({
        user_id: userId,
        permission_key: "*",
      });
    if (insErr) throw insErr;
  }

  const { data: existingUser } = await supabase
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  const { data: authUsers, error: authListError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (authListError) throw authListError;
  const authUser = authUsers.users.find((candidate) => candidate.email?.toLowerCase() === email);
  const authResult = authUser
    ? await supabase.auth.admin.updateUserById(authUser.id, { password, email_confirm: true })
    : await supabase.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "E2E Staff" } });
  if (authResult.error) throw authResult.error;

  if (existingUser?.id) {
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", existingUser.id)
      .maybeSingle();
    const role = roleRow?.role as string | undefined;
    if (role === "staff") {
      await ensureWildcardGrants(existingUser.id);
      await ensureOrganizationMembership(existingUser.id);
      console.log(
        `E2E staff user already present (${email}); refreshed staff_permission_grants (*).`,
      );
      return;
    }
    if (role === "admin") {
      await ensureOrganizationMembership(existingUser.id);
      console.log(
        `E2E allow-list user already admin (${email}). No database changes (admin uses wildcard in session).`,
      );
      return;
    }
  }

  const { data: user, error: uErr } = await supabase
    .from("users")
    .upsert(
      { email, name: "E2E Staff", updated_at: new Date().toISOString() },
      { onConflict: "email" },
    )
    .select("id")
    .single();
  if (uErr) throw uErr;
  if (!user?.id) throw new Error("upsert users returned no id");

  const { error: rErr } = await supabase
    .from("user_roles")
    .upsert({ user_id: user.id, role: "staff" }, { onConflict: "user_id" });
  if (rErr) throw rErr;

  await ensureWildcardGrants(user.id);
  await ensureOrganizationMembership(user.id);

  console.log(`E2E staff user ready: ${email} (role staff, grants *)`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
