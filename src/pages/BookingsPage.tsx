import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Clock3, X } from 'lucide-react';
import type { User } from '../types';
import { supabase } from '../lib/supabase';

type Guide = { id: string; full_name: string; department: string | null; profile: string | null };
type FreeSlot = { id: string; date: string; start: string; end: string };
type Booking = {
  id: string;
  student_id: string;
  guide_id: string;
  date: string;
  start: string;
  end: string;
  purpose: string;
  agenda: string;
  status: string;
  guide_response: string | null;
  scheduled_by: string | null;
  person_name?: string;
};
type FacultyStudent = { id: string; full_name: string; group_id: string; group_name: string; key: string };

const MEETING_PURPOSES = [
  'Project progress review',
  'Research paper guidance',
  'Technical discussion',
  'Academic guidance',
  'Career guidance',
  'Other',
];

const activeStatuses = ['pending', 'confirmed', 'reschedule_requested'];

function errorText(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
}

function localDateString(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function upcomingWeekStart() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  const untilMonday = date.getDay() === 0 ? 1 : 8 - date.getDay();
  date.setDate(date.getDate() + untilMonday);
  return date;
}

function toMinutes(value: string) {
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function toDatabaseTime(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`;
}

function formatTime(value: string) {
  const minutes = toMinutes(value);
  if (minutes === null) return value;
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

function statusStyle(status: string) {
  if (status === 'confirmed') return 'bg-emerald-400/10 text-emerald-200';
  if (status === 'rejected') return 'bg-rose-400/10 text-rose-200';
  if (status === 'pending') return 'bg-amber-400/10 text-amber-200';
  if (status === 'cancelled') return 'bg-slate-700 text-slate-300';
  return 'bg-sky-400/10 text-sky-200';
}

export default function BookingsPage({ user }: { user: User }) {
  const [groupId, setGroupId] = useState('');
  const [guides, setGuides] = useState<Guide[]>([]);
  const [selectedGuideId, setSelectedGuideId] = useState('');
  const [facultyStudents, setFacultyStudents] = useState<FacultyStudent[]>([]);
  const [selectedFacultyStudentKey, setSelectedFacultyStudentKey] = useState('');
  const [slots, setSlots] = useState<FreeSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [purpose, setPurpose] = useState(MEETING_PURPOSES[0]);
  const [customPurpose, setCustomPurpose] = useState('');
  const [agenda, setAgenda] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');

  const isStudent = user.role === 'student';
  const selectedGuide = guides.find((guide) => guide.id === selectedGuideId);
  const selectedFacultyStudent = facultyStudents.find((student) => student.key === selectedFacultyStudentKey);
  const selectedSlot = slots.find((slot) => slot.id === selectedSlotId);
  const submittedPurpose = purpose === 'Other' ? customPurpose.trim() : purpose;

  const loadBookings = async () => {
    const column = isStudent ? 'student_id' : 'guide_id';
    const { data, error: bookingsError } = await supabase
      .from('bookings')
      .select('id, student_id, guide_id, date, start, end, purpose, agenda, status, guide_response, scheduled_by')
      .eq(column, user.id)
      .order('date', { ascending: false });
    if (bookingsError) throw bookingsError;
    const rows = (data ?? []) as Booking[];
    const otherIds = [...new Set(rows.map((row) => isStudent ? row.guide_id : row.student_id))];
    let names = new Map<string, string>();
    if (otherIds.length) {
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', otherIds);
      if (profilesError) throw profilesError;
      names = new Map((profiles ?? []).map((profile) => [profile.id, profile.full_name || 'EduBridge member']));
    }
    setBookings(rows.map((row) => ({
      ...row,
      start: String(row.start).slice(0, 5),
      end: String(row.end).slice(0, 5),
      person_name: names.get(isStudent ? row.guide_id : row.student_id) ?? (isStudent ? 'Faculty guide' : 'Student'),
    })));
  };

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      setLoading(true);
      setError('');
      try {
        if (isStudent) {
          const { data: membership, error: membershipError } = await supabase
            .from('group_members')
            .select('group_id')
            .eq('user_id', user.id)
            .eq('membership_role', 'student')
            .limit(1)
            .maybeSingle();
          if (membershipError) throw membershipError;
          if (membership?.group_id) {
            setGroupId(membership.group_id);
            const { data: guideRows, error: guidesError } = await supabase
              .from('group_members')
              .select('user_id')
              .eq('group_id', membership.group_id)
              .eq('membership_role', 'guide');
            if (guidesError) throw guidesError;
            const guideIds = [...new Set((guideRows ?? []).map((row) => row.user_id))];
            if (guideIds.length) {
              const { data: profileRows, error: profilesError } = await supabase
                .from('profiles')
                .select('id, full_name, department, profile')
                .in('id', guideIds);
              if (profilesError) throw profilesError;
              const list = (profileRows ?? []).map((profile) => ({
                id: profile.id,
                full_name: profile.full_name || 'Faculty guide',
                department: profile.department,
                profile: profile.profile,
              }));
              if (active) {
                setGuides(list);
                setSelectedGuideId(list[0]?.id ?? '');
              }
            }
            if (!guideIds.length) {
              const { data: facultyRows, error: facultyError } = await supabase
                .from('profiles')
                .select('id, full_name, department, profile')
                .eq('role', 'faculty')
                .order('full_name');
              if (facultyError) throw facultyError;
              const list = (facultyRows ?? []).map((profile) => ({
                id: profile.id,
                full_name: profile.full_name || 'Faculty guide',
                department: profile.department,
                profile: profile.profile,
              }));
              if (active) {
                setGuides(list);
                setSelectedGuideId(list[0]?.id ?? '');
              }
            }
          }
        } else if (user.role === 'faculty') {
          const { data: memberships, error: membershipsError } = await supabase
            .from('group_members')
            .select('group_id')
            .eq('user_id', user.id)
            .eq('membership_role', 'guide');
          if (membershipsError) throw membershipsError;
          const groupIds = [...new Set((memberships ?? []).map((membership) => membership.group_id))];
          if (groupIds.length) {
            const [{ data: groupRows, error: groupsError }, { data: studentMemberships, error: studentsError }] = await Promise.all([
              supabase.from('edi_groups').select('id, name').in('id', groupIds),
              supabase.from('group_members').select('group_id, user_id').in('group_id', groupIds).eq('membership_role', 'student'),
            ]);
            if (groupsError) throw groupsError;
            if (studentsError) throw studentsError;
            const studentIds = [...new Set((studentMemberships ?? []).map((membership) => membership.user_id))];
            if (studentIds.length) {
              const { data: profiles, error: profilesError } = await supabase
                .from('profiles')
                .select('id, full_name')
                .in('id', studentIds);
              if (profilesError) throw profilesError;
              const options = (studentMemberships ?? []).flatMap((membership) => {
                const profile = profiles?.find((item) => item.id === membership.user_id);
                const group = groupRows?.find((item) => item.id === membership.group_id);
                return profile ? [{
                  id: profile.id,
                  full_name: profile.full_name || 'Student',
                  group_id: membership.group_id,
                  group_name: group?.name || 'Academic group',
                  key: `${membership.group_id}:${profile.id}`,
                }] : [];
              });
              if (active) {
                setFacultyStudents(options);
                setSelectedFacultyStudentKey(options[0]?.key ?? '');
                setGroupId(options[0]?.group_id ?? '');
              }
            } else if (active) {
              setFacultyStudents([]);
              setSelectedFacultyStudentKey('');
            }
          } else if (active) {
            setFacultyStudents([]);
            setSelectedFacultyStudentKey('');
          }
        }
        await loadBookings();
      } catch (loadError) {
        console.error('Schedule loading failed:', loadError);
        if (active) setError(errorText(loadError, 'Could not load the schedule.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void initialize();
    return () => { active = false; };
  }, [user.id, user.role]);

  useEffect(() => {
    let active = true;
    const loadAvailability = async () => {
      setSlots([]);
      setSelectedSlotId('');
      setAvailabilityError('');
      const peerId = isStudent ? selectedGuideId : selectedFacultyStudent?.id;
      if (!peerId || (user.role === 'faculty' && !selectedFacultyStudent)) return;
      try {
        const { data, error: availabilityLoadError } = await supabase
          .from('student_availability')
          .select('user_id, day, start_time, end_time')
          .in('user_id', isStudent ? [peerId] : [user.id, peerId]);
        if (availabilityLoadError) throw availabilityLoadError;
        const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const dateStart = upcomingWeekStart();
        const generated = new Map<string, FreeSlot>();
        for (let offset = 0; offset < 6; offset++) {
          const date = new Date(dateStart);
          date.setDate(dateStart.getDate() + offset);
          const dayName = weekdayNames[date.getDay()];
          const peerIntervals = (data ?? []).filter((item) => item.user_id === peerId && item.day === dayName);
          const ownIntervals = isStudent
            ? []
            : (data ?? []).filter((item) => item.user_id === user.id && item.day === dayName);
          const ranges = isStudent
            ? peerIntervals.map((item) => [toMinutes(item.start_time), toMinutes(item.end_time)] as const)
            : ownIntervals.flatMap((own) => peerIntervals.map((peer) => [
                Math.max(toMinutes(own.start_time) ?? 1440, toMinutes(peer.start_time) ?? 1440),
                Math.min(toMinutes(own.end_time) ?? 0, toMinutes(peer.end_time) ?? 0),
              ] as const));
          for (const [rangeStart, rangeEnd] of ranges) {
            if (rangeStart === null || rangeEnd === null) continue;
            for (let start = rangeStart; start + 45 <= rangeEnd; start += 45) {
              const startTime = toDatabaseTime(start);
              const endTime = toDatabaseTime(start + 45);
              const slot = { id: `${localDateString(date)}|${startTime}`, date: localDateString(date), start: startTime, end: endTime };
              generated.set(slot.id, slot);
            }
          }
        }
        if (active) setSlots([...generated.values()].sort((first, second) => `${first.date}${first.start}`.localeCompare(`${second.date}${second.start}`)));
      } catch (availabilityLoadError) {
        console.error('Could not load faculty timetable availability:', availabilityLoadError);
        if (active) setAvailabilityError(errorText(availabilityLoadError, 'Could not load timetable availability.'));
      }
    };
    void loadAvailability();
    return () => { active = false; };
  }, [isStudent, selectedGuideId, selectedFacultyStudent?.id, selectedFacultyStudent?.group_id, user.id, user.role]);

  const availableSlots = useMemo(() => slots.filter((slot) => !bookings.some((booking) =>
    booking.guide_id === (isStudent ? selectedGuideId : user.id) &&
    booking.date === slot.date &&
    activeStatuses.includes(booking.status) &&
    booking.start < slot.end.slice(0, 5) &&
    slot.start.slice(0, 5) < booking.end,
  )), [bookings, isStudent, selectedGuideId, slots, user.id]);

  const sendRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedGuide || !selectedSlot || !groupId || !submittedPurpose || !agenda.trim()) {
      setError('Choose your faculty guide, an open time, and enter the meeting details.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: insertError } = await supabase.from('bookings').insert({
        group_id: groupId,
        student_id: user.id,
        guide_id: selectedGuide.id,
        date: selectedSlot.date,
        start: selectedSlot.start,
        end: selectedSlot.end,
        purpose: submittedPurpose,
        agenda: agenda.trim(),
        status: 'pending',
        guide_response: null,
        scheduled_by: user.id,
      });
      if (insertError) throw insertError;
      await loadBookings();
      setSelectedSlotId('');
      setAgenda('');
      setNotice('Meeting request sent. Your guide’s reply will appear in your schedule history.');
    } catch (requestError) {
      console.error('Could not send meeting request:', requestError);
      setError(errorText(requestError, 'Could not send the meeting request.'));
    } finally {
      setSaving(false);
    }
  };

  const scheduleForStudent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFacultyStudent || !selectedSlot || !submittedPurpose || !agenda.trim()) {
      setError('Choose a student, a shared open time, and enter the meeting details.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { error: scheduleError } = await supabase.rpc('schedule_meeting_as_guide', {
        p_group_id: selectedFacultyStudent.group_id,
        p_student_id: selectedFacultyStudent.id,
        p_date: selectedSlot.date,
        p_start: selectedSlot.start,
        p_end: selectedSlot.end,
        p_purpose: submittedPurpose,
        p_agenda: agenda.trim(),
      });
      if (scheduleError) throw scheduleError;
      await loadBookings();
      setSelectedSlotId('');
      setAgenda('');
      setNotice(`Meeting scheduled with ${selectedFacultyStudent.full_name}. They will receive a notification.`);
    } catch (scheduleError) {
      console.error('Could not schedule a meeting with the student:', scheduleError);
      setError(errorText(scheduleError, 'Could not schedule the meeting.'));
    } finally {
      setSaving(false);
    }
  };

  const replyToRequest = async (booking: Booking, nextStatus: 'confirmed' | 'rejected') => {
    setSaving(true);
    setError('');
    const enteredReply = responses[booking.id]?.trim();
    const guideResponse = enteredReply || (nextStatus === 'confirmed' ? 'Your meeting request is confirmed.' : 'Your meeting request was declined. Please contact me to arrange another time.');
    try {
      const { error: updateError } = await supabase.rpc('reply_to_meeting_request', {
        p_booking_id: booking.id,
        p_status: nextStatus,
        p_guide_response: guideResponse,
      });
      if (updateError) throw updateError;
      await loadBookings();
      setNotice(nextStatus === 'confirmed' ? 'Meeting confirmed and reply sent.' : 'Request declined and reply sent.');
    } catch (replyError) {
      console.error('Could not respond to meeting request:', replyError);
      setError(errorText(replyError, 'Could not save your reply.'));
    } finally {
      setSaving(false);
    }
  };

  const scheduleError = error || availabilityError;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Academic workspace</p>
        <h2 className="mt-2 text-3xl font-bold text-white">Schedule</h2>
        <p className="mt-2 text-sm text-slate-400">{isStudent ? 'Find your assigned faculty guide, choose an open time, and follow the request and reply.' : 'Select a student, find a time you are both free, schedule meetings, and respond to student requests.'}</p>
      </header>

      {scheduleError ? <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{scheduleError}</p> : null}
      {notice ? <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</p> : null}
      {loading ? <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-400">Loading your schedule…</div> : null}

      {isStudent ? (
        <>
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Step 1 · Your guide</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Find your faculty guide</h3>
            {guides.length ? <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              <div>
                <label htmlFor="schedule-guide" className="text-sm text-slate-300">Faculty guide linked to your group</label>
                <select id="schedule-guide" value={selectedGuideId} onChange={(event) => setSelectedGuideId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">{guides.map((guide) => <option key={guide.id} value={guide.id}>{guide.full_name}{guide.department ? ` · ${guide.department}` : ''}</option>)}</select>
                {selectedGuide ? <div className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4"><p className="font-semibold text-white">{selectedGuide.full_name}</p><p className="mt-1 text-sm text-sky-300">{selectedGuide.department || 'Faculty guide'}</p>{selectedGuide.profile ? <p className="mt-3 text-sm leading-6 text-slate-300">{selectedGuide.profile}</p> : null}</div> : null}
              </div>
              <div>
                <div className="mb-3 flex items-end justify-between"><div><p className="text-xs uppercase tracking-[0.2em] text-sky-300">Step 2 · Choose a time</p><h4 className="mt-1 text-lg font-semibold text-white">Next week’s open times</h4></div><span className="text-xs text-slate-400">{availableSlots.length} open</span></div>
                {availableSlots.length ? <div className="grid gap-3 sm:grid-cols-2">{availableSlots.map((slot) => <button key={slot.id} type="button" aria-pressed={selectedSlotId === slot.id} onClick={() => setSelectedSlotId(slot.id)} className={`rounded-2xl border p-4 text-left ${selectedSlotId === slot.id ? 'border-sky-400 bg-sky-500/10' : 'border-slate-800 bg-slate-950/60 hover:border-sky-500/50'}`}><span className="block text-sm font-semibold text-white">{new Date(`${slot.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span><span className="mt-1 block text-sm text-slate-300">{formatTime(slot.start)}–{formatTime(slot.end)}</span><span className="mt-3 inline-flex rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">{selectedSlotId === slot.id ? 'Selected' : 'Available'}</span></button>)}</div> : <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">{availabilityError ? 'The guide’s timetable could not be loaded.' : 'Your guide has no free periods published for next week yet.'}</div>}
              </div>
            </div> : <div className="mt-5 rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">{groupId ? 'No faculty accounts are available to select yet.' : 'You are not linked to a project group yet. Join or create a project group to request a meeting.'}</div>}
          </section>

          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Step 3 · Meeting request</p>
            <h3 className="mt-2 text-xl font-bold text-white">Request to meet your guide</h3>
            <form onSubmit={(event) => void sendRequest(event)} className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm"><p className="text-slate-400">Selected guide</p><p className="mt-1 font-medium text-white">{selectedGuide?.full_name ?? 'Choose a guide above'}</p></div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm"><p className="text-slate-400">Selected time</p><p className="mt-1 font-medium text-white">{selectedSlot ? `${selectedSlot.date} · ${formatTime(selectedSlot.start)}–${formatTime(selectedSlot.end)}` : 'Choose an open time above'}</p></div>
              <label className="text-sm text-slate-300 md:col-span-2">Meeting purpose<select value={purpose} onChange={(event) => setPurpose(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">{MEETING_PURPOSES.map((item) => <option key={item}>{item}</option>)}</select></label>
              {purpose === 'Other' ? <label className="text-sm text-slate-300 md:col-span-2">Purpose details<input required value={customPurpose} onChange={(event) => setCustomPurpose(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" placeholder="Describe what you want to discuss" /></label> : null}
              <label className="text-sm text-slate-300 md:col-span-2">Agenda<textarea required value={agenda} onChange={(event) => setAgenda(event.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" placeholder="What would you like to cover?" /></label>
              <button type="submit" disabled={saving || !selectedSlot || !selectedGuide || !agenda.trim()} className="md:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"><CalendarDays className="h-4 w-4" />{saving ? 'Sending…' : 'Send meeting request'}</button>
            </form>
          </section>
        </>
      ) : user.role === 'faculty' ? (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Schedule a student meeting</p>
          <h3 className="mt-2 text-2xl font-bold text-white">Choose a student and a shared free time</h3>
          {facultyStudents.length ? (
            <>
              <label className="mt-5 block text-sm text-slate-300">Select student
                <select value={selectedFacultyStudentKey} onChange={(event) => {
                  setSelectedFacultyStudentKey(event.target.value);
                  setSelectedSlotId('');
                }} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
                  {facultyStudents.map((student) => <option key={student.key} value={student.key}>{student.full_name} · {student.group_name}</option>)}
                </select>
              </label>
              <div className="mt-6">
                <div className="mb-3 flex items-end justify-between"><div><p className="text-xs uppercase tracking-[0.2em] text-sky-300">Shared availability</p><h4 className="mt-1 text-lg font-semibold text-white">Next week’s open times</h4></div><span className="text-xs text-slate-400">{availableSlots.length} open</span></div>
                {availableSlots.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{availableSlots.map((slot) => <button key={slot.id} type="button" aria-pressed={selectedSlotId === slot.id} onClick={() => setSelectedSlotId(slot.id)} className={`rounded-2xl border p-4 text-left ${selectedSlotId === slot.id ? 'border-sky-400 bg-sky-500/10' : 'border-slate-800 bg-slate-950/60 hover:border-sky-500/50'}`}><span className="block text-sm font-semibold text-white">{new Date(`${slot.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span><span className="mt-1 block text-sm text-slate-300">{formatTime(slot.start)}–{formatTime(slot.end)}</span><span className="mt-3 inline-flex rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">{selectedSlotId === slot.id ? 'Selected' : 'Available'}</span></button>)}</div> : <p className="rounded-2xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">No shared free periods were found. Both you and the selected student need timetable availability for the same 45-minute period.</p>}
              </div>
              <form onSubmit={(event) => void scheduleForStudent(event)} className="mt-6 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm"><p className="text-slate-400">Meeting with</p><p className="mt-1 font-medium text-white">{selectedFacultyStudent?.full_name ?? 'Choose a student'}</p></div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm"><p className="text-slate-400">Selected time</p><p className="mt-1 font-medium text-white">{selectedSlot ? `${selectedSlot.date} · ${formatTime(selectedSlot.start)}–${formatTime(selectedSlot.end)}` : 'Choose an open time above'}</p></div>
                <label className="text-sm text-slate-300 md:col-span-2">Meeting purpose<select value={purpose} onChange={(event) => setPurpose(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">{MEETING_PURPOSES.map((item) => <option key={item}>{item}</option>)}</select></label>
                {purpose === 'Other' ? <label className="text-sm text-slate-300 md:col-span-2">Purpose details<input required value={customPurpose} onChange={(event) => setCustomPurpose(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" placeholder="Describe what you want to discuss" /></label> : null}
                <label className="text-sm text-slate-300 md:col-span-2">Agenda<textarea required value={agenda} onChange={(event) => setAgenda(event.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" placeholder="What would you like to cover?" /></label>
                <button type="submit" disabled={saving || !selectedSlot || !selectedFacultyStudent || !agenda.trim()} className="md:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"><CalendarDays className="h-4 w-4" />{saving ? 'Scheduling…' : 'Schedule meeting'}</button>
              </form>
            </>
          ) : <p className="mt-5 rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">No students were found in your guided groups yet.</p>}
        </section>
      ) : null}

      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between"><div><p className="text-xs uppercase tracking-[0.25em] text-sky-300">History</p><h3 className="mt-2 text-2xl font-bold text-white">Meeting requests and replies</h3></div><span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{bookings.length} total</span></div>
        {bookings.length ? <div className="space-y-4">{bookings.map((booking) => {
          const scheduledByMe = booking.scheduled_by === user.id;
          const personLabel = isStudent
            ? booking.scheduled_by === booking.guide_id ? `Scheduled by ${booking.person_name}` : `Guide: ${booking.person_name}`
            : scheduledByMe ? `You scheduled this with ${booking.person_name}` : `Requested by ${booking.person_name}`;
          const statusMessage = booking.guide_response || (booking.status === 'pending'
            ? 'Meeting requested. Waiting for your guide to reply.'
            : booking.status === 'confirmed'
              ? isStudent
                ? booking.scheduled_by === booking.guide_id ? 'Your guide scheduled this meeting.' : 'Your guide confirmed this meeting.'
                : scheduledByMe ? 'You scheduled this meeting; the student was notified.' : 'Meeting confirmed; the student was notified.'
              : booking.status === 'rejected'
                ? 'Your guide declined this request.'
                : `Request ${booking.status.replace(/_/g, ' ')}.`);
          return <article key={booking.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex flex-col justify-between gap-3 md:flex-row"><div><p className="font-semibold text-white">{booking.purpose || 'Meeting'}</p><p className="mt-1 text-sm text-slate-300">{booking.date} · {formatTime(booking.start)}–{formatTime(booking.end)}</p><p className="mt-1 text-sm text-slate-400">{personLabel}</p><p className="mt-2 text-sm text-slate-400">{booking.agenda}</p></div><span className={`h-fit rounded-full px-3 py-1 text-xs capitalize ${statusStyle(booking.status)}`}>{booking.status.replace(/_/g, ' ')}</span></div>
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/50 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{booking.guide_response ? 'Guide’s reply' : 'Meeting status'}</p><p className="mt-1 text-sm text-slate-200">{statusMessage}</p></div>
            {!isStudent && booking.status === 'pending' ? <div className="mt-4 space-y-3"><label className="block text-xs text-slate-400">Reply to student (optional)<textarea value={responses[booking.id] ?? ''} onChange={(event) => setResponses((current) => ({ ...current, [booking.id]: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white" placeholder="Add a message with your response" /></label><div className="flex gap-2"><button type="button" disabled={saving} onClick={() => void replyToRequest(booking, 'confirmed')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"><Check className="h-3.5 w-3.5" />Confirm</button><button type="button" disabled={saving} onClick={() => void replyToRequest(booking, 'rejected')} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-semibold text-rose-200 disabled:opacity-50"><X className="h-3.5 w-3.5" />Decline</button></div></div> : null}
          </article>;
        })}</div> : <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center"><Clock3 className="mx-auto h-8 w-8 text-slate-500" /><p className="mt-3 font-medium text-white">No meeting requests yet</p><p className="mt-1 text-sm text-slate-400">Requests and replies will appear here.</p></div>}
      </section>
    </div>
  );
}
