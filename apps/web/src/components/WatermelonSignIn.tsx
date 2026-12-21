"use client";

import { signIn } from "@/lib/auth-actions";
import { StorefrontAuthCard } from "@/components/StorefrontAuthCard";
import { useRouter } from "next/navigation";

export function WatermelonSignIn({
  callbackUrl,
  reauth,
}: {
  callbackUrl: string;
  reauth: boolean;
}) {
  const router = useRouter();
  const handleGoogleLogin = async () => {
    try {
      await signIn(
        "google",
        { callbackUrl },
        reauth ? { prompt: "login" } : undefined,
      );
    } catch {
      router.push(
        `/login?callbackUrl=${encodeURIComponent(callbackUrl)}&error=ClientConfiguration`,
      );
    }
  };

  return (
    <StorefrontAuthCard
      heading="Login"
      subheading="Log in to continue to your account."
      googleLabel="Continue with Google"
      onGoogleLogin={() => void handleGoogleLogin()}
      googleTestId="sign-in-google"
    />
  );
}
