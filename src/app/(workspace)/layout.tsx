import { redirect } from "next/navigation";
import { Suspense } from "react";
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
  const content = (
    <Suspense fallback={<div className="page-loading">Loading workspace…</div>}>
      <AuthenticatedWorkspace liveMode={liveMode}>{children}</AuthenticatedWorkspace>
    </Suspense>
  );

  return liveMode ? content : children;
}

