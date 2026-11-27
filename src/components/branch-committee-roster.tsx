"use client";

import { UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

type Person = { userId: string; name: string };
type RosterPerson = Person & { position: "head" | "member" };

export function BranchCommitteeRoster({ slug, committeeId, members, roster }: { slug: string; committeeId: string; members: Person[]; roster: RosterPerson[] }) {
  const router = useRouter();
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [position, setPosition] = useState<"head" | "member">("member");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch(`/api/b/${slug}/committees/${committeeId}/members`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, position }),
    });
    const result = await response.json() as { error?: string };
    setBusy(false);
    if (!response.ok) {
      const messages: Record<string, string> = {
        MEMBER_ALREADY_HEAD: ar ? "العضو رئيس لجنة تانية بالفعل." : "This member already leads another committee.",
        REMOVE_OTHER_COMMITTEE_MEMBERSHIPS_FIRST: ar ? "شيل العضو من اللجان التانية قبل تعيينه رئيس." : "Remove the member from other committees before appointing them head.",
        COMMITTEE_HEAD_CANNOT_JOIN_ANOTHER_COMMITTEE: ar ? "رئيس اللجنة ماينفعش يبقى عضو في لجنة تانية." : "A committee head cannot join another committee.",
      };
      setError(messages[result.error ?? ""] ?? result.error ?? (ar ? "تعذر إضافة العضو." : "Could not add this member."));
      return;
    }
    setUserId("");
    router.refresh();
  }

  async function removeMember(member: RosterPerson) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/b/${slug}/committees/${committeeId}/members/${member.userId}`, { method: "DELETE" });
    const result = await response.json() as { error?: string };
    setBusy(false);
    if (!response.ok) { setError(result.error ?? (ar ? "تعذر إزالة العضو." : "Could not remove this member.")); return; }
    router.refresh();
  }

  return <><button className="button button-secondary committee-manage-button" onClick={() => setOpen(true)}><UserPlus size={14} />{ar ? `إدارة (${roster.length})` : `Manage (${roster.length})`}</button>{open && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}><section className="create-modal committee-modal" role="dialog" aria-modal="true" dir={ar ? "rtl" : "ltr"}><header className="create-modal-head"><div><span className="panel-kicker">{ar ? "تشكيل اللجنة" : "Committee roster"}</span><h2>{ar ? "إدارة الأعضاء والرئيس" : "Manage members and head"}</h2></div><button className="icon-button" aria-label={ar ? "إغلاق" : "Close"} onClick={() => setOpen(false)}><X size={17} /></button></header><div className="committee-roster-list">{roster.length ? roster.map((member) => <div className="committee-roster-row" key={member.userId}><span className="collection-avatar">{member.name.slice(0, 1)}</span><div><strong>{member.name}</strong><small>{member.position === "head" ? (ar ? "رئيس اللجنة" : "Committee head") : (ar ? "عضو" : "Member")}</small></div><button className="button button-secondary" disabled={busy} onClick={() => void removeMember(member)}>{ar ? "إزالة" : "Remove"}</button></div>) : <div className="collection-empty"><strong>{ar ? "لسه مفيش أعضاء" : "No members yet"}</strong></div>}</div><form className="create-form committee-add-form" onSubmit={(event) => void addMember(event)}><label>{ar ? "اختيار عضو نشط" : "Choose an active member"}<select value={userId} onChange={(event) => setUserId(event.target.value)} required><option value="">{ar ? "اختار عضو" : "Select a member"}</option>{members.map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}</select></label><div className="create-form-row"><label>{ar ? "الصفة" : "Position"}<select value={position} onChange={(event) => setPosition(event.target.value as "head" | "member")}><option value="member">{ar ? "عضو" : "Member"}</option><option value="head">{ar ? "رئيس لجنة" : "Committee head"}</option></select></label><button className="button button-primary committee-add-button" disabled={busy}><UserPlus size={14} />{ar ? "إضافة" : "Add"}</button></div>{error && <div className="form-error" role="alert">{error}</div>}</form></section></div>}</>;
}
