import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <main className="workspace-entry-page" dir="rtl">
      <header className="workspace-entry-brand"><span><Compass size={19} /></span><strong>IEEE Branch Hub</strong></header>
      <section className="workspace-entry-card workspace-not-found">
        <div className="workspace-entry-icon"><Compass size={22} /></div>
        <p className="welcome-kicker">IEEE Branch Hub</p>
        <h1>الصفحة مش موجودة</h1>
        <p>الرابط قديم أو الصفحة مش متاحة لحسابك. ارجع لمساحة الفرع عشان تكمّل شغلك.</p>
        <Link className="button button-primary workspace-entry-action" href="/dashboard">العودة لمساحة الفرع <ArrowRight size={16} /></Link>
      </section>
    </main>
  );
}
