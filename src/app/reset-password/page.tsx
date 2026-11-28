import { Suspense } from "react";
import { ResetPasswordContent } from "@/components/reset-password-content";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="page-loading">Loading password reset…</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
