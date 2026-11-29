import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowDownToLine, FileText, Plus, Save } from 'lucide-react';
import type { User } from '../types';
import { supabase } from '../lib/supabase';

type SubmissionStatus = 'submitted' | 'under_review' | 'accepted' | 'rejected' | 'revision_requested' | 'withdrawn';

type ResearchVersion = {
  id: string;
  version_label: string;
  file_path: string;
  created_at: string;
};

type ResearchSubmission = {
  id: string;
  user_id: string;
  owner_name: string;
  paper_title: string;
  conference_name: string;
  conference_website: string | null;
  submitted_at: string;
  status: SubmissionStatus;
  created_at: string;
  versions: ResearchVersion[];
};

type SubmissionForm = {
  paperTitle: string;
  conferenceName: string;
  conferenceWebsite: string;
  submittedAt: string;
  versionLabel: string;
};

const STATUS_OPTIONS: { value: SubmissionStatus; label: string }[] = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'revision_requested', label: 'Revision requested' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

const emptyForm = (): SubmissionForm => ({
  paperTitle: '',
  conferenceName: '',
  conferenceWebsite: '',
  submittedAt: (() => {
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    return today.toISOString().slice(0, 10);
  })(),
  versionLabel: 'v1.0',
});

const statusStyles: Record<SubmissionStatus, string> = {
  submitted: 'border-sky-400/20 bg-sky-400/10 text-sky-200',
  under_review: 'border-amber-400/20 bg-amber-400/10 text-amber-200',
  accepted: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200',
  rejected: 'border-rose-400/20 bg-rose-400/10 text-rose-200',
  revision_requested: 'border-violet-400/20 bg-violet-400/10 text-violet-200',
  withdrawn: 'border-slate-400/20 bg-slate-400/10 text-slate-300',
};

function readableStatus(status: SubmissionStatus) {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;
}

function safeFileName(fileName: string) {
  return fileName.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-100) || 'paper.pdf';
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
}

function inputClassName() {
  return 'mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-sky-400';
}

export default function ResearchPage({ user }: { user: User }) {
  const [submissions, setSubmissions] = useState<ResearchSubmission[]>([]);
  const [form, setForm] = useState<SubmissionForm>(emptyForm);
  const [initialLoading, setInitialLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [versionTarget, setVersionTarget] = useState('');
  const [versionLabel, setVersionLabel] = useState('v2.0');
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [downloadingVersion, setDownloadingVersion] = useState('');

  const loadSubmissions = async () => {
    let visibleUserIds = [user.id];
    const ownerNames = new Map<string, string>([[user.id, user.fullName]]);

    if (user.role === 'faculty') {
      const { data: guideMemberships, error: membershipsError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('membership_role', 'guide');
      if (membershipsError) throw membershipsError;
      const groupIds = [...new Set((guideMemberships ?? []).map((membership) => membership.group_id))];
      if (groupIds.length) {
        const { data: studentMemberships, error: studentsError } = await supabase
          .from('group_members')
          .select('user_id')
          .in('group_id', groupIds)
          .eq('membership_role', 'student');
        if (studentsError) throw studentsError;
        const studentIds = [...new Set((studentMemberships ?? []).map((membership) => membership.user_id))];
        if (studentIds.length) {
          const { data: profiles, error: profilesError } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', studentIds);
          if (profilesError) throw profilesError;
          (profiles ?? []).forEach((profile) => ownerNames.set(profile.id, profile.full_name || 'Student'));
          visibleUserIds = [...new Set([user.id, ...studentIds])];
        }
      }
    }

    const { data, error: queryError } = await supabase
      .from('research_submissions')
      .select('id, user_id, paper_title, conference_name, conference_website, submitted_at, status, created_at, research_submission_versions(id, version_label, file_path, created_at)')
      .in('user_id', visibleUserIds)
      .order('submitted_at', { ascending: false });

    if (queryError) throw queryError;
    const rows = (data ?? []).map((row: any) => ({
      ...row,
      owner_name: ownerNames.get(row.user_id) ?? 'Student',
      versions: [...(row.research_submission_versions ?? [])].sort(
        (first: ResearchVersion, second: ResearchVersion) => second.created_at.localeCompare(first.created_at),
      ),
    })) as ResearchSubmission[];
    setSubmissions(rows);
  };

  useEffect(() => {
    let active = true;
    void loadSubmissions()
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error('Could not load research submissions:', loadError);
        setError(errorMessage(loadError, 'Could not load your research submissions.'));
      })
      .finally(() => { if (active) setInitialLoading(false); });
    return () => { active = false; };
  }, [user.id, user.role]);

  const counts = useMemo(() => ({
    submitted: submissions.filter((submission) => submission.user_id === user.id).length,
    inReview: submissions.filter((submission) => submission.user_id === user.id && (submission.status === 'submitted' || submission.status === 'under_review')).length,
    accepted: submissions.filter((submission) => submission.user_id === user.id && submission.status === 'accepted').length,
    needsAction: submissions.filter((submission) => submission.user_id === user.id && (submission.status === 'revision_requested' || submission.status === 'rejected')).length,
  }), [submissions, user.id]);

  const handleCreateSubmission = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const file = (formElement.elements.namedItem('first-version-file') as HTMLInputElement | null)?.files?.[0];
    if (!file || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
      setError('Choose a PDF file for the submitted paper version.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('The PDF must be smaller than 25 MB.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const submissionId = crypto.randomUUID();
    const filePath = `${user.id}/${submissionId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    let submissionCreated = false;
    let fileUploaded = false;
    try {
      const { error: insertError } = await supabase.from('research_submissions').insert({
        id: submissionId,
        user_id: user.id,
        paper_title: form.paperTitle.trim(),
        conference_name: form.conferenceName.trim(),
        conference_website: form.conferenceWebsite.trim() || null,
        submitted_at: form.submittedAt,
        status: 'submitted',
      });
      if (insertError) throw insertError;
      submissionCreated = true;

      const { error: uploadError } = await supabase.storage
        .from('research-submissions')
        .upload(filePath, file, { contentType: 'application/pdf', upsert: false });
      if (uploadError) throw uploadError;
      fileUploaded = true;

      const { error: versionError } = await supabase.from('research_submission_versions').insert({
        submission_id: submissionId,
        user_id: user.id,
        version_label: form.versionLabel.trim(),
        file_path: filePath,
      });
      if (versionError) throw versionError;

      await loadSubmissions();
      setForm(emptyForm());
      setNotice('Paper submission and PDF version saved.');
      formElement.reset();
    } catch (saveError) {
      console.error('Could not save research submission:', saveError);
      if (fileUploaded) await supabase.storage.from('research-submissions').remove([filePath]);
      if (submissionCreated) await supabase.from('research_submissions').delete().eq('id', submissionId).eq('user_id', user.id);
      setError(errorMessage(saveError, 'Could not save the submission.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddVersion = async (submission: ResearchSubmission) => {
    if (!versionFile || (versionFile.type !== 'application/pdf' && !versionFile.name.toLowerCase().endsWith('.pdf'))) {
      setError('Choose a PDF file for the new paper version.');
      return;
    }
    if (versionFile.size > 25 * 1024 * 1024) {
      setError('The PDF must be smaller than 25 MB.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const filePath = `${user.id}/${submission.id}/${crypto.randomUUID()}-${safeFileName(versionFile.name)}`;
    let fileUploaded = false;
    try {
      const { error: uploadError } = await supabase.storage
        .from('research-submissions')
        .upload(filePath, versionFile, { contentType: 'application/pdf', upsert: false });
      if (uploadError) throw uploadError;
      fileUploaded = true;
      const { error: versionError } = await supabase.from('research_submission_versions').insert({
        submission_id: submission.id,
        user_id: user.id,
        version_label: versionLabel.trim(),
        file_path: filePath,
      });
      if (versionError) throw versionError;
      await loadSubmissions();
      setVersionTarget('');
      setVersionFile(null);
      setVersionLabel('v2.0');
      setNotice(`Added ${versionLabel.trim()} to “${submission.paper_title}”.`);
    } catch (saveError) {
      console.error('Could not upload paper version:', saveError);
      if (fileUploaded) await supabase.storage.from('research-submissions').remove([filePath]);
      setError(errorMessage(saveError, 'Could not upload the paper version.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (submission: ResearchSubmission, status: SubmissionStatus) => {
    const previousStatus = submission.status;
    setError('');
    setSubmissions((current) => current.map((item) => item.id === submission.id ? { ...item, status } : item));
    const { error: updateError } = await supabase
      .from('research_submissions')
      .update({ status })
      .eq('id', submission.id)
      .eq('user_id', user.id);
    if (updateError) {
      setSubmissions((current) => current.map((item) => item.id === submission.id ? { ...item, status: previousStatus } : item));
      setError(updateError.message);
    }
  };

  const handleDownload = async (version: ResearchVersion) => {
    setDownloadingVersion(version.id);
    setError('');
    try {
      const { data, error: downloadError } = await supabase.storage
        .from('research-submissions')
        .createSignedUrl(version.file_path, 60);
      if (downloadError) throw downloadError;
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (downloadError) {
      setError(errorMessage(downloadError, 'Could not open the paper version.'));
    } finally {
      setDownloadingVersion('');
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Research workspace</p>
        <h2 className="mt-2 text-3xl font-bold text-white">Paper submissions</h2>
        <p className="mt-2 text-sm text-slate-400">Track the conferences you have submitted to, keep each paper version, and update its decision status.</p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Conference submissions', value: counts.submitted },
          { label: 'Awaiting decision', value: counts.inReview },
          { label: 'Accepted', value: counts.accepted },
          { label: 'Needs action', value: counts.needsAction },
        ].map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <p className="text-sm text-slate-400">{metric.label}</p>
            <p className="mt-2 text-3xl font-semibold text-white">{metric.value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl bg-sky-400/10 p-2 text-sky-300"><Plus className="h-5 w-5" /></div>
          <div>
            <h3 className="text-xl font-semibold text-white">Add a conference submission</h3>
            <p className="mt-1 text-sm text-slate-400">Save where you submitted and attach the exact paper version.</p>
          </div>
        </div>
        <form onSubmit={handleCreateSubmission} className="grid gap-4 md:grid-cols-2">
          <label className="text-sm text-slate-300 md:col-span-2">Paper title<input required maxLength={300} value={form.paperTitle} onChange={(event) => setForm({ ...form, paperTitle: event.target.value })} className={inputClassName()} placeholder="Enter the submitted paper title" /></label>
          <label className="text-sm text-slate-300">Conference name<input required maxLength={200} value={form.conferenceName} onChange={(event) => setForm({ ...form, conferenceName: event.target.value })} className={inputClassName()} placeholder="Conference or journal" /></label>
          <label className="text-sm text-slate-300">Submission date<input required type="date" value={form.submittedAt} onChange={(event) => setForm({ ...form, submittedAt: event.target.value })} className={inputClassName()} /></label>
          <label className="text-sm text-slate-300 md:col-span-2">Conference website (optional)<input type="url" maxLength={1000} value={form.conferenceWebsite} onChange={(event) => setForm({ ...form, conferenceWebsite: event.target.value })} className={inputClassName()} placeholder="https://conference.example" /></label>
          <label className="text-sm text-slate-300">Version label<input required maxLength={40} value={form.versionLabel} onChange={(event) => setForm({ ...form, versionLabel: event.target.value })} className={inputClassName()} placeholder="v1.0, submitted draft, camera-ready" /></label>
          <label className="text-sm text-slate-300">Paper PDF<input required name="first-version-file" type="file" accept="application/pdf,.pdf" className={`${inputClassName()} file:mr-3 file:rounded-lg file:border-0 file:bg-sky-400 file:px-3 file:py-1.5 file:font-semibold file:text-slate-950`} /></label>
          <div className="md:col-span-2"><button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-60"><Save className="h-4 w-4" />{saving ? 'Saving submission…' : 'Save submission'}</button></div>
        </form>
      </section>

      {error ? <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p> : null}
      {notice ? <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-200">{notice}</p> : null}

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div><p className="text-xs uppercase tracking-[0.25em] text-sky-300">Your record</p><h3 className="mt-2 text-2xl font-bold text-white">Submitted papers</h3></div>
          <span className="text-sm text-slate-400">{submissions.length} {submissions.length === 1 ? 'submission' : 'submissions'}</span>
        </div>
        {initialLoading ? <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">Loading your submissions…</div> : null}
        {!initialLoading && submissions.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center"><FileText className="mx-auto h-8 w-8 text-slate-500" /><p className="mt-3 font-medium text-white">No paper submissions yet</p><p className="mt-1 text-sm text-slate-400">Add your first conference submission above to start tracking it.</p></div> : null}
        {submissions.map((submission) => (
          <article key={submission.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
              <div className="min-w-0">
                <h4 className="text-lg font-semibold text-white">{submission.paper_title}</h4>
                {submission.user_id !== user.id ? <p className="mt-1 text-xs text-violet-300">Submitted by {submission.owner_name}</p> : null}
                <p className="mt-1 text-sm text-slate-300">{submission.conference_website ? <a href={submission.conference_website} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">{submission.conference_name}</a> : submission.conference_name}</p>
                <p className="mt-1 text-xs text-slate-500">Submitted {new Date(`${submission.submitted_at}T00:00:00`).toLocaleDateString()}</p>
              </div>
              <div className="text-xs text-slate-400">Status{submission.user_id === user.id ? <select aria-label={`Status for ${submission.paper_title}`} value={submission.status} onChange={(event) => void handleStatusChange(submission, event.target.value as SubmissionStatus)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">{STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : null}<span className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-xs ${statusStyles[submission.status]}`}>{readableStatus(submission.status)}</span></div>
            </div>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="mb-3 flex items-center justify-between"><h5 className="text-sm font-semibold text-slate-200">Paper versions</h5>{submission.user_id === user.id ? <button type="button" onClick={() => { setVersionTarget(versionTarget === submission.id ? '' : submission.id); setVersionFile(null); setVersionLabel(`v${submission.versions.length + 1}.0`); }} className="text-xs font-medium text-sky-300 hover:text-sky-200">{versionTarget === submission.id ? 'Cancel' : 'Add version'}</button> : null}</div>
              <div className="space-y-2">
                {submission.versions.map((version) => (
                  <div key={version.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950/70 px-3 py-2.5">
                    <div><p className="text-sm font-medium text-white">{version.version_label}</p><p className="text-xs text-slate-500">Uploaded {new Date(version.created_at).toLocaleDateString()}</p></div>
                    <button type="button" disabled={downloadingVersion === version.id} onClick={() => void handleDownload(version)} className="inline-flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 disabled:opacity-50"><ArrowDownToLine className="h-3.5 w-3.5" />{downloadingVersion === version.id ? 'Preparing…' : 'Open PDF'}</button>
                  </div>
                ))}
              </div>
              {versionTarget === submission.id ? <div className="mt-3 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 md:grid-cols-[1fr_2fr_auto] md:items-end"><label className="text-xs text-slate-400">Version<input value={versionLabel} maxLength={40} onChange={(event) => setVersionLabel(event.target.value)} className={inputClassName()} /></label><label className="text-xs text-slate-400">PDF file<input type="file" accept="application/pdf,.pdf" onChange={(event) => setVersionFile(event.target.files?.[0] ?? null)} className={`${inputClassName()} file:mr-2 file:rounded-md file:border-0 file:bg-slate-700 file:px-2 file:py-1 file:text-white`} /></label><button type="button" disabled={saving || !versionFile || !versionLabel.trim()} onClick={() => void handleAddVersion(submission)} className="rounded-lg bg-sky-400 px-4 py-2.5 text-xs font-semibold text-slate-950 disabled:opacity-50">{saving ? 'Uploading…' : 'Save version'}</button></div> : null}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
