import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/session";

async function AuthenticatedWorkspace({ children, liveMode }: { children: React.ReactNode; liveMode: boolean }) {
  if (liveMode) {
    const session = await getSession();
    if (!session?.user) redirect("/");
  }

  return children;
}

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const liveMode = Boolean(process.env.DATABASE_URL);

  return (
    <AppShell demo={!liveMode}>
      <Suspense fallback={<div className="page-loading">Loading workspace…</div>}>
        <AuthenticatedWorkspace liveMode={liveMode}>{children}</AuthenticatedWorkspace>
      </Suspense>
    </AppShell>
  );
}

