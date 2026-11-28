import { AuthCard } from "@/components/auth-card";
import { connection } from "next/server";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  await connection();
  const params = await searchParams;

  return (
    <AuthCard
      mode="reset"
      resetToken={params.token}
      invalidResetToken={params.error === "INVALID_TOKEN"}
      allowBranchRequest={false}
    />
  );
}
