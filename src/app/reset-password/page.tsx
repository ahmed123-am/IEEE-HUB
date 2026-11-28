import { AuthCard } from "@/components/auth-card";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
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
