import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSession } from "@/lib/session";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const liveMode = Boolean(process.env.DATABASE_URL);
  if (liveMode) {
    const session = await getSession();
    if (!session?.user) redirect("/");
  }

  return <AppShell demo={!liveMode}>{children}</AppShell>;
}
