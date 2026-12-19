"use client";

import { signOut } from "@/lib/auth-actions";

export function AccountSignOutButton() {
  return (
    <button
      type="button"
      onClick={() => void signOut({ callbackUrl: "/" })}
      className="inline-flex min-h-11 items-center rounded-xl border border-error bg-error px-4 py-2 text-sm font-semibold text-on-error hover:bg-error/90 focus:outline-2 focus:outline-solid focus:outline-offset-2 focus:outline-error"
    >
      Sign out
    </button>
  );
}
