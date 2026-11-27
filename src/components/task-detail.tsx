"use client";

import { ArrowUpRight, Check, Clock3, FileCheck2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLanguage } from "@/components/language-provider";

type SubmissionRecord = {
  id: string;
  versionNumber: number;
  textAnswer: string | null;
  links: string[];
  files: Array<{ id: string; name: string; url: string }>;
  submittedAt: string;
  reviews: Array<{ decision: string; comment: string | null; createdAt: string }>;
};

type AssignmentRecord = {
  id: string;
  userId: string;
  memberName: string;
  status: string;
  submissions: SubmissionRecord[];
};

export function TaskDetail({
  slug,
  task,
  assignments,
  currentUserId,
  canReview,
  readOnly = false,
}: {
  slug: string;
  task: { id: string; title: string; titleEn: string | null; description: string | null; hours: string; dueAt: string | null; status: string; allowLateSubmission: boolean };
  assignments: AssignmentRecord[];
  currentUserId: string;
  canReview: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const [textAnswer, setTextAnswer] = useState("");
  const [linksText, setLinksText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [comment, setComment] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const myAssignment = assignments.find((assignment) => assignment.userId === currentUserId);
  const myAccepted = myAssignment?.status === "accepted";
  const latest = myAssignment?.submissions[0];
  const deadlinePassed = Boolean(task.dueAt && new Date(task.dueAt) < new Date());
  const canSubmit = Boolean(myAssignment && !myAccepted && task.status === "published" && (!deadlinePassed || task.allowLateSubmission));

  async function submitWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(myAssignment!.id);
    setNotice("");
    const links = linksText.split(/\n|,/).map((item) => item.trim()).filter(Boolean);
    try {
      const fileIds: string[] = [];
      for (const file of selectedFiles) {
        const upload = new FormData();
        upload.set("category", "submission");
        upload.set("file", file);
        const uploadResponse = await fetch(`/api/b/${slug}/files`, { method: "POST", body: upload });
        const uploaded = await uploadResponse.json() as { file?: { id: string }; error?: string };
        if (!uploadResponse.ok || !uploaded.file) {
          setNotice(uploaded.error ?? (ar ? "تعذر رفع الملف." : "Could not upload the file."));
          return;
        }
        fileIds.push(uploaded.file.id);
      }
      const response = await fetch(`/api/b/${slug}/tasks/${task.id}/submissions`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ textAnswer, links, fileIds }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setNotice(result.error === "TASK_DEADLINE_PASSED" ? (ar ? "انتهى موعد التسليم." : "The deadline has passed.") : result.error ?? (ar ? "تعذر إرسال الحل." : "Could not submit your work."));
        return;
      }
      setTextAnswer("");
      setLinksText("");
      setSelectedFiles([]);
      setNotice(ar ? "وصل الحل للمراجعة." : "Your work was submitted for review.");
      router.refresh();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setBusy(null);
    }
  }

  async function review(submissionId: string, decision: "accepted" | "revision_requested" | "rejected") {
    const note = comment[submissionId] ?? "";
    if (decision !== "accepted" && !note.trim()) {
      setNotice(ar ? "اكتب تعليق يوضح المطلوب قبل الإرجاع." : "Add a comment before returning this work.");
      return;
    }
    setBusy(submissionId);
    setNotice("");
    try {
      const response = await fetch(`/api/b/${slug}/tasks/${task.id}/submissions/${submissionId}/reviews`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, comment: note || undefined }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setNotice(result.error ?? (ar ? "تعذر حفظ المراجعة." : "Could not save the review."));
        return;
      }
      setNotice(ar ? "اتحفظ قرار المراجعة واتحدث سجل الساعات." : "Review saved and the hour ledger updated.");
      router.refresh();
    } catch {
      setNotice(ar ? "تعذر الاتصال بالفرع." : "Could not connect to the branch.");
    } finally {
      setBusy(null);
    }
  }

  return <section className="task-detail-page" dir={direction}>
    <header className="task-detail-heading"><div><span className="welcome-kicker"><FileCheck2 size={14} />{ar ? "متابعة المهمة" : "Task workspace"}</span><h1>{ar ? task.title : task.titleEn || task.title}</h1><p>{task.description || (ar ? "مفيش وصف إضافي للمهمة." : "No additional task description.")}</p></div><div className="task-hour-pill"><strong>{task.hours}</strong><span>{ar ? "ساعة عند القبول" : "hours on acceptance"}</span></div></header>
    <div className="task-meta-strip"><span><Clock3 size={14} />{task.dueAt ? `${ar ? "موعد التسليم" : "Due"}: ${new Date(task.dueAt).toLocaleString(ar ? "ar-EG" : "en-US")}` : (ar ? "من غير موعد نهائي" : "No deadline")}</span><span>{ar ? "الحالة" : "Status"}: {task.status}</span></div>
    {readOnly && <div className="settings-success" role="status">{ar ? "وضع العرض فقط" : "View-only mode"}</div>}
    {notice && <div className="settings-success" role="status">{notice}</div>}

    {myAssignment && <article className="surface-card task-work-card">
      <div className="section-title-row"><h2>{ar ? "حلك" : "Your work"}</h2><span className={`collection-status state-${myAssignment.status}`}>{assignmentLabel(myAssignment.status, ar)}</span></div>
      {latest && <div className="submission-version"><span>{ar ? `نسخة ${latest.versionNumber}` : `Version ${latest.versionNumber}`}</span><small>{new Date(latest.submittedAt).toLocaleString(ar ? "ar-EG" : "en-US")}</small></div>}
      {latest?.textAnswer && <p className="submission-answer">{latest.textAnswer}</p>}
      {latest?.links.map((link) => <a key={link} className="submission-url" href={link} target="_blank" rel="noreferrer">{link}<ArrowUpRight size={13} /></a>)}
      {latest?.files.map((file) => <a key={file.id} className="submission-url" href={file.url}>{file.name}<FileCheck2 size={13} /></a>)}
      {latest?.reviews.map((reviewRecord, index) => <div className="review-note" key={`${reviewRecord.createdAt}-${index}`}><strong>{reviewLabel(reviewRecord.decision, ar)}</strong>{reviewRecord.comment && <span>{reviewRecord.comment}</span>}</div>)}
      {canSubmit && !readOnly && <form className="task-submit-form" onSubmit={(event) => void submitWork(event)}><label>{ar ? "اكتب الحل أو ملاحظاتك" : "Write your answer or notes"}<textarea value={textAnswer} onChange={(event) => setTextAnswer(event.target.value)} rows={5} maxLength={50000} /></label><label>{ar ? "روابط للحل (كل رابط في سطر)" : "Links to your work (one per line)"}<textarea value={linksText} onChange={(event) => setLinksText(event.target.value)} rows={2} /></label><label>{ar ? "ملفات الحل" : "Work files"}<input type="file" multiple accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp" onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []))} /></label>{selectedFiles.length > 0 && <small className="selected-files-note">{selectedFiles.map((file) => file.name).join(" · ")}</small>}<button className="button button-primary" disabled={busy === myAssignment.id}><Send size={15} />{busy === myAssignment.id ? (ar ? "جارٍ الإرسال..." : "Submitting...") : latest ? (ar ? "إرسال نسخة جديدة" : "Submit a new version") : (ar ? "إرسال الحل" : "Submit work")}</button></form>}
      {myAccepted && <div className="accepted-note"><Check size={16} />{ar ? "اتقبل الحل واتضافت الساعات لسجلك." : "Your work was accepted and the hours were added to your record."}</div>}
      {!myAssignment.submissions.length && !canSubmit && <p className="empty-task-note">{ar ? "المهمة مش مفتوحة للتسليم حاليًا." : "This task is not open for submissions."}</p>}
    </article>}

    {canReview && <section className="task-review-section"><div className="section-title-row"><h2>{ar ? "التسليمات" : "Submissions"}<span className="platform-count">{assignments.reduce((total, item) => total + item.submissions.length, 0)}</span></h2></div>
      {assignments.map((assignment) => assignment.submissions.map((submission) => <article className="surface-card reviewer-card" key={submission.id}>
        <div className="reviewer-card-head"><div className="collection-avatar">{assignment.memberName.slice(0, 1)}</div><div><strong>{assignment.memberName}</strong><small>{ar ? `نسخة ${submission.versionNumber}` : `Version ${submission.versionNumber}`} · {new Date(submission.submittedAt).toLocaleString(ar ? "ar-EG" : "en-US")}</small></div><span className={`collection-status state-${assignment.status}`}>{assignmentLabel(assignment.status, ar)}</span></div>
        {submission.textAnswer && <p className="submission-answer">{submission.textAnswer}</p>}
        {submission.links.map((link) => <a key={link} className="submission-url" href={link} target="_blank" rel="noreferrer">{link}<ArrowUpRight size={13} /></a>)}
        {submission.files.map((file) => <a key={file.id} className="submission-url" href={file.url}>{file.name}<FileCheck2 size={13} /></a>)}
        {assignment.status !== "accepted" && !readOnly && <div className="review-decision-area"><textarea value={comment[submission.id] ?? ""} onChange={(event) => setComment((current) => ({ ...current, [submission.id]: event.target.value }))} placeholder={ar ? "تعليق عند طلب التعديل أو الرفض" : "Comment for a revision request or rejection"} rows={2} /><div><button className="button button-primary" disabled={busy === submission.id} onClick={() => void review(submission.id, "accepted")}><Check size={14} />{ar ? "قبول وإضافة الساعات" : "Accept and credit hours"}</button><button className="button button-secondary" disabled={busy === submission.id} onClick={() => void review(submission.id, "revision_requested")}>{ar ? "طلب تعديل" : "Request revision"}</button><button className="button button-secondary" disabled={busy === submission.id} onClick={() => void review(submission.id, "rejected")}>{ar ? "رفض" : "Reject"}</button></div></div>}
        {submission.reviews.map((reviewRecord, index) => <div className="review-note" key={`${reviewRecord.createdAt}-${index}`}><strong>{reviewLabel(reviewRecord.decision, ar)}</strong>{reviewRecord.comment && <span>{reviewRecord.comment}</span>}</div>)}
      </article>))}
      {!assignments.some((assignment) => assignment.submissions.length) && <div className="surface-card collection-empty"><strong>{ar ? "لسه مفيش تسليمات" : "No submissions yet"}</strong></div>}
    </section>}
  </section>;
}

function assignmentLabel(status: string, ar: boolean) {
  const labels: Record<string, [string, string]> = {
    not_started: ["لم يبدأ", "Not started"], submitted: ["مُسلّم", "Submitted"], revision_requested: ["مطلوب تعديل", "Revision requested"], accepted: ["مقبول", "Accepted"], late_submitted: ["تسليم متأخر", "Submitted late"],
  };
  return labels[status]?.[ar ? 0 : 1] ?? status;
}

function reviewLabel(decision: string, ar: boolean) {
  const labels: Record<string, [string, string]> = { accepted: ["اتقبل", "Accepted"], revision_requested: ["مطلوب تعديل", "Revision requested"], rejected: ["مرفوض", "Rejected"] };
  return labels[decision]?.[ar ? 0 : 1] ?? decision;
}
