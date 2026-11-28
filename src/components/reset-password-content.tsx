"use client";

import { useSearchParams } from "next/navigation";
import { AuthCard } from "@/components/auth-card";

export function ResetPasswordContent() {
  const searchParams = useSearchParams();

  return (
    <AuthCard
      mode="reset"
      resetToken={searchParams.get("token") ?? undefined}
      invalidResetToken={searchParams.get("error") === "INVALID_TOKEN"}
      allowBranchRequest={false}
    />
  );
}
