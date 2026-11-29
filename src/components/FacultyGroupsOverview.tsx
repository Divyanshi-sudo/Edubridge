import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, FolderOpen, Users } from 'lucide-react';
import type { User } from '../types';
import { supabase } from '../lib/supabase';

type FacultyGroup = {
  id: string;
  name: string;
  project_title: string | null;
  abstract: string | null;
  status: string;
  semester: string | null;
};

type GroupOverview = {
  members: any[];
  tasks: any[];
  meetings: any[];
  documents: any[];
  papers: any[];
  sectionErrors: Record<string, string>;
};

function statusClasses(status: string) {
  if (['completed', 'done', 'confirmed', 'accepted', 'approved'].includes(status)) return 'border border-emerald-200 bg-emerald-100 text-emerald-900';
  if (['active', 'in_progress', 'pending', 'submitted', 'review', 'under_review'].includes(status)) return 'border border-sky-200 bg-sky-100 text-sky-900';
  if (['rejected', 'overdue', 'needs_revision'].includes(status)) return 'border border-rose-200 bg-rose-100 text-rose-900';
  return 'border border-slate-300 bg-slate-100 text-slate-900';
}

function StatusPill({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-1 text-[11px] capitalize ${statusClasses(status)}`}>{status.replace(/_/g, ' ')}</span>;
}

export default function FacultyGroupsOverview({ user }: { user: User }) {
  const [groups, setGroups] = useState<FacultyGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [overview, setOverview] = useState<GroupOverview | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadGroups = async () => {
      setLoadingGroups(true);
      setError('');
      try {
        const { data: memberships, error: membershipError } = await supabase
          .from('group_members')
          .select('group_id')
          .eq('user_id', user.id)
          .eq('membership_role', 'guide');
        if (membershipError) throw membershipError;
        const groupIds = [...new Set((memberships ?? []).map((membership) => membership.group_id))];
        if (!groupIds.length) {
          if (active) setGroups([]);
          return;
        }
        const { data, error: groupsError } = await supabase
          .from('edi_groups')
          .select('id, name, project_title, abstract, status, semester')
          .in('id', groupIds)
          .order('created_at', { ascending: false });
        if (groupsError) throw groupsError;
        if (active) setGroups((data ?? []) as FacultyGroup[]);
      } catch (loadError) {
        console.error('Could not load faculty groups:', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load your groups.');
      } finally {
        if (active) setLoadingGroups(false);
      }
    };
    void loadGroups();
    return () => { active = false; };
  }, [user.id]);

  const openGroup = async (group: FacultyGroup) => {
    setSelectedGroupId(group.id);
    setOverview(null);
    setLoadingOverview(true);
    const sectionErrors: Record<string, string> = {};
    const trySection = async <T,>(name: string, request: PromiseLike<{ data: T | null; error: any }>): Promise<T[]> => {
      const result = await request;
      if (result.error) {
        sectionErrors[name] = result.error.message || `Could not load ${name.toLowerCase()}.`;
        return [];
      }
      return (result.data ?? []) as T[];
    };

    try {
      const { data: memberRows, error: memberError } = await supabase
        .from('group_members')
        .select('id, user_id, membership_role, created_at')
        .eq('group_id', group.id)
        .order('created_at');
      if (memberError) throw memberError;
      const memberIds = [...new Set((memberRows ?? []).map((member) => member.user_id))];
      const { data: profiles, error: profileError } = memberIds.length
        ? await supabase.from('profiles').select('id, full_name, email, role, department, year').in('id', memberIds)
        : { data: [], error: null };
      if (profileError) throw profileError;
      const members = (memberRows ?? []).map((member) => ({
        ...member,
        profile: (profiles ?? []).find((profile) => profile.id === member.user_id),
      }));
      const studentIds = members.filter((member) => member.membership_role === 'student').map((member) => member.user_id);

      const taskPromise = trySection<any>('Tasks', supabase.from('tasks')
        .select('id, title, description, due_date, status, priority, created_at, completed_at')
        .eq('group_id', group.id)
        .order('due_date', { ascending: true }));
      const meetingPromise = trySection<any>('Meetings', supabase.from('bookings')
        .select('id, student_id, date, start, end, purpose, agenda, status, guide_response')
        .eq('group_id', group.id)
        .eq('guide_id', user.id)
        .order('date', { ascending: false }));
      const documentPromise = trySection<any>('Documents', supabase.from('edi_group_documents')
        .select('id, uploaded_by, file_name, file_path, file_size, created_at')
        .eq('group_id', group.id)
        .order('created_at', { ascending: false }));
      const paperPromise = studentIds.length
        ? trySection<any>('Research papers', supabase.from('research_submissions')
          .select('id, user_id, paper_title, conference_name, submitted_at, status, research_submission_versions(id, version_label, file_path, created_at)')
          .in('user_id', studentIds)
          .order('submitted_at', { ascending: false }))
        : Promise.resolve([]);

      const [tasks, meetings, documents, papers] = await Promise.all([taskPromise, meetingPromise, documentPromise, paperPromise]);
      setOverview({ members, tasks, meetings, documents, papers, sectionErrors });
    } catch (detailError) {
      console.error('Could not load group overview:', detailError);
      setError(detailError instanceof Error ? detailError.message : 'Could not load the group overview.');
    } finally {
      setLoadingOverview(false);
    }
  };

  const openFile = async (bucket: string, path: string) => {
    setError('');
    const { data, error: linkError } = await supabase.storage.from(bucket).createSignedUrl(path, 60);
    if (linkError) {
      setError(linkError.message);
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const selectedGroup = groups.find((group) => group.id === selectedGroupId);

  return (
    <section className="rounded-3xl border border-slate-800 bg-transparent p-6">
      <div className="mb-5 flex items-center gap-3">
        <div className="rounded-xl bg-sky-500/10 p-2 text-sky-300"><Users className="h-5 w-5" /></div>
        <div><h3 className="text-xl font-bold text-white">Your groups</h3><p className="mt-1 text-sm text-slate-400">Open a group to review its people, progress, meetings, and uploaded work.</p></div>
      </div>

      {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</p> : null}
      {loadingGroups ? <p className="py-6 text-sm text-slate-400">Loading your groups…</p> : groups.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => <button key={group.id} type="button" onClick={() => void openGroup(group)} className={`rounded-2xl border bg-transparent p-4 text-left transition ${selectedGroupId === group.id ? 'border-sky-400 ring-1 ring-sky-400/40' : 'border-slate-800 hover:border-sky-500/50'}`}><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-white">{group.name}</p><p className="mt-1 text-sm text-slate-300">{group.project_title || 'Project not named'}</p></div><ArrowUpRight className="h-4 w-4 shrink-0 text-sky-300" /></div><div className="mt-3 flex items-center justify-between gap-2"><StatusPill status={group.status || 'active'} /><span className="text-xs text-slate-400">{group.semester || 'Semester not set'}</span></div></button>)}
        </div>
      ) : <div className="rounded-2xl border border-dashed border-slate-800 bg-transparent p-7 text-center"><Users className="mx-auto h-8 w-8 text-sky-300" /><p className="mt-3 font-medium text-white">No guided groups yet</p><p className="mt-1 text-sm text-slate-300">Groups you join as a guide will appear here.</p></div>}

      {selectedGroup && <div className="mt-6 border-t border-slate-800 pt-6">
        {loadingOverview || !overview ? <p className="text-sm text-slate-400">Loading {selectedGroup.name} overview…</p> : <>
          <div className="mb-6"><div className="flex flex-wrap items-center gap-3"><h4 className="text-2xl font-bold text-white">{selectedGroup.name}</h4><StatusPill status={selectedGroup.status || 'active'} /></div><p className="mt-2 text-sky-200">{selectedGroup.project_title || 'Project'}</p><p className="mt-1 text-sm text-slate-400">{selectedGroup.semester || 'Semester not set'}</p>{selectedGroup.abstract ? <p className="mt-3 max-w-4xl text-sm leading-6 text-slate-300">{selectedGroup.abstract}</p> : null}</div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[{ label: 'Members', value: overview.members.length, icon: Users }, { label: 'Tasks', value: overview.tasks.length, icon: FolderOpen }, { label: 'Meetings', value: overview.meetings.length, icon: CalendarDays }, { label: 'Uploads', value: overview.documents.length + overview.papers.length, icon: FolderOpen }].map((metric) => <div key={metric.label} className="rounded-xl border border-slate-800 bg-transparent p-4"><div className="flex items-center justify-between text-sm text-slate-300"><span>{metric.label}</span><metric.icon className="h-4 w-4 text-sky-300" /></div><p className="mt-2 text-2xl font-semibold text-white">{metric.value}</p></div>)}
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-transparent p-4"><div className="mb-3 flex items-center justify-between"><h5 className="font-semibold text-white">Group members</h5><span className="text-xs text-slate-400">{overview.members.length}</span></div>{overview.members.length ? <div className="space-y-2">{overview.members.map((member) => <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-transparent p-3"><div><p className="font-medium text-white">{member.profile?.full_name || 'EduBridge member'}</p><p className="text-xs text-slate-300">{member.profile?.email || member.profile?.department || ''}</p></div><StatusPill status={member.membership_role} /></div>)}</div> : <p className="text-sm text-slate-300">No group members found.</p>}</div>

            <div className="rounded-2xl border border-slate-800 bg-transparent p-4 xl:col-span-2">
              <div className="mb-3 flex items-center justify-between"><h5 className="font-semibold text-white">Group task overview</h5><span className="text-xs text-slate-400">{overview.tasks.length}</span></div>
              {overview.sectionErrors.Tasks ? <p className="text-sm text-rose-300">{overview.sectionErrors.Tasks}</p> : overview.tasks.length ? <div className="grid gap-3 md:grid-cols-2">{overview.tasks.map((task) => <article key={task.id} className="rounded-xl border border-slate-800 bg-transparent p-3"><div className="flex flex-wrap items-start justify-between gap-2"><p className="font-medium text-white">{task.title}</p><div className="flex gap-2"><StatusPill status={`${task.priority} priority`} /><StatusPill status={task.status} /></div></div><p className="mt-2 text-sm text-slate-300">{task.description || 'No description added.'}</p><p className="mt-3 text-xs text-slate-400">Assigned {task.created_at ? new Date(task.created_at).toLocaleDateString() : 'date unavailable'} · Deadline {task.due_date || 'not set'}{task.status === 'done' ? ` · Completed ${task.completed_at ? new Date(task.completed_at).toLocaleString() : 'date unavailable'}` : ''}</p></article>)}</div> : <p className="text-sm text-slate-300">No tasks have been added to this group yet.</p>}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-transparent p-4"><div className="mb-3 flex items-center justify-between"><h5 className="font-semibold text-white">Meetings</h5><span className="text-xs text-slate-400">{overview.meetings.length}</span></div>{overview.sectionErrors.Meetings ? <p className="text-xs text-rose-300">{overview.sectionErrors.Meetings}</p> : overview.meetings.length ? <div className="space-y-2">{overview.meetings.map((meeting) => <div key={meeting.id} className="rounded-xl border border-slate-800 bg-transparent p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium text-white">{meeting.purpose || 'Meeting'}</p><StatusPill status={meeting.status} /></div><p className="mt-1 text-xs text-slate-300">{meeting.date} · {meeting.start}–{meeting.end}</p><p className="mt-2 text-xs text-slate-200">{meeting.guide_response || (meeting.status === 'pending' ? 'Waiting for your response' : 'No written reply')}</p></div>)}</div> : <p className="text-sm text-slate-300">No meetings have been requested yet.</p>}</div>

            <div className="rounded-2xl border border-slate-800 bg-transparent p-4"><div className="mb-3 flex items-center justify-between"><h5 className="font-semibold text-white">Uploaded documents</h5><span className="text-xs text-slate-400">{overview.documents.length}</span></div>{overview.sectionErrors.Documents ? <p className="text-xs text-rose-300">{overview.sectionErrors.Documents}</p> : overview.documents.length ? <div className="space-y-2">{overview.documents.map((document) => <div key={document.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-transparent p-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-white">{document.file_name}</p><p className="text-xs text-slate-300">{(document.file_size / 1024).toFixed(1)} KB · {new Date(document.created_at).toLocaleDateString()}</p></div><button type="button" onClick={() => void openFile('group-documents', document.file_path)} className="shrink-0 text-xs text-sky-300 hover:underline">Open file</button></div>)}</div> : <p className="text-sm text-slate-300">No documents uploaded yet.</p>}</div>

            <div className="rounded-2xl border border-slate-800 bg-transparent p-4 xl:col-span-2"><div className="mb-3 flex items-center justify-between"><h5 className="font-semibold text-white">Student research submissions</h5><span className="text-xs text-slate-400">{overview.papers.length}</span></div>{overview.sectionErrors['Research papers'] ? <p className="text-xs text-rose-300">{overview.sectionErrors['Research papers']}</p> : overview.papers.length ? <div className="grid gap-2 md:grid-cols-2">{overview.papers.map((paper) => <div key={paper.id} className="rounded-xl border border-slate-800 bg-transparent p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-medium text-white">{paper.paper_title}</p><p className="mt-1 text-xs text-slate-300">{overview.members.find((member) => member.user_id === paper.user_id)?.profile?.full_name || 'Student'} · {paper.conference_name}</p></div><StatusPill status={paper.status} /></div><div className="mt-3 flex flex-wrap gap-2">{(paper.research_submission_versions ?? []).map((version: any) => <button key={version.id} type="button" onClick={() => void openFile('research-submissions', version.file_path)} className="text-xs text-sky-300 hover:underline">Open {version.version_label}</button>)}</div></div>)}</div> : <p className="text-sm text-slate-300">No student research submissions yet.</p>}</div>
          </div>
        </>}
      </div>}
    </section>
  );
}
