import React, { useEffect, useMemo, useState } from 'react';
import MessagesPage from './pages/MessagesPage';
import { supabase } from './lib/supabase';
import SummaryCard from './components/SummaryCard';
import FeatureCard from './components/FeatureCard';
import MetricTile from './components/MetricTile';
import SmartTimetable from './pages/SmartTimetable';
import ResearchPage from './pages/ResearchPage';
import BookingsPage from './pages/BookingsPage';
import FacultyGroupsOverview from './components/FacultyGroupsOverview';
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Users,
  Bell,
  FileUp,
  Search,
  BookMarked,
  BriefcaseBusiness,
  ClipboardList,
  Copy,
  GanttChartSquare,
  Settings,
  Plus,
  ShieldAlert,
  NotebookPen,
  Award,
  MapPinned,
  Clock3,
  GraduationCap as TeacherIcon,
  Lock,
  UserRound,
  FolderKanban,
  Target,
  BookHeart,
  Newspaper,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  createAnnouncement,
  createGroupInvitation,
  createTaskDeadlineReminders,
  loadState,
  respondToGroupInvitation,
  saveState,
} from './lib/store';
import type { AppState, User } from './types';

function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const syncNotifications = () => setState(loadState());
    window.addEventListener('edubridge-notifications-updated', syncNotifications);
    return () => window.removeEventListener('edubridge-notifications-updated', syncNotifications);
  }, []);

  const profileToUser = (profile: any): User => ({
    id: profile.id,
    fullName: profile.full_name || profile.email || 'EduBridge User',
    email: profile.email || '',
    password: '',
    role: profile.role || 'student',
    department: profile.department || '',
    year: profile.year || '',
    rollNumber: profile.roll_number || '',
    phone: profile.phone || '',
    profile: profile.profile || '',
  });

  const loadAuthenticatedUser = async (authUserId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUserId)
      .single();

    if (error) {
      console.error('Could not load EduBridge profile:', error.message);
      setCurrentUser(null);
      return null;
    }

    const user = profileToUser(data);
    setCurrentUser(user);
    return user;
  };

  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      const { data, error } = await supabase.auth.getSession();
      if (error) console.error('Session restore error:', error.message);
      if (mounted && data.session?.user) await loadAuthenticatedUser(data.session.user.id);
      if (mounted) setAuthLoading(false);
    }

    restoreSession();
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        // Fetch profile after the auth callback completes.
        Promise.resolve().then(() => {
          if (mounted) void loadAuthenticatedUser(session.user.id);
        });
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleLogin = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    if (!data.user) return null;
    const profileUser = await loadAuthenticatedUser(data.user.id);
    setState(loadState());
    return profileUser;
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) console.error('Logout error:', error.message);
    setCurrentUser(null);
    setState(loadState());
  };

  const handleRegister = async (payload: {
    fullName: string;
    email: string;
    password: string;
    department: string;
    role: 'student' | 'faculty';
    year?: string;
    prn?: string;
  }) => {
    const { data, error } = await supabase.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: { data: {
        full_name: payload.fullName.trim(),
        role: payload.role,
        department: payload.department,
        year: payload.year || '',
        prn: payload.prn || '',
      } },
    });
    if (error) throw error;
    if (!data.user) return null;
    const profileUser = await loadAuthenticatedUser(data.user.id);
    setState(loadState());
    return profileUser;
  };

  const refresh = () => setState(loadState());

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage initialMode="login" onLogin={handleLogin} onRegister={handleRegister} currentUser={currentUser} authLoading={authLoading} />} />
        <Route path="/register" element={<AuthPage initialMode="register" onLogin={handleLogin} onRegister={handleRegister} currentUser={currentUser} authLoading={authLoading} />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute currentUser={currentUser} allowedRoles={['student', 'faculty', 'admin']}>
              <DashboardShell user={currentUser!} state={state} refresh={refresh} onLogout={() => { void handleLogout(); }} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student"
          element={
            <ProtectedRoute currentUser={currentUser} allowedRoles={['student']}>
              <DashboardShell user={currentUser!} state={state} refresh={refresh} onLogout={() => { void handleLogout(); }} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/faculty"
          element={
            <ProtectedRoute currentUser={currentUser} allowedRoles={['faculty']}>
              <DashboardShell user={currentUser!} state={state} refresh={refresh} onLogout={() => { void handleLogout(); }} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute currentUser={currentUser} allowedRoles={['admin']}>
              <DashboardShell user={currentUser!} state={state} refresh={refresh} onLogout={() => { void handleLogout(); }} />
            </ProtectedRoute>
          }
        />
        <Route path="/access-denied" element={<AccessDenied />} />
        <Route
          path="/:section"
          element={
            <ProtectedRoute currentUser={currentUser} allowedRoles={['student', 'faculty', 'admin']}>
              <DashboardShell user={currentUser!} state={state} refresh={refresh} onLogout={() => { void handleLogout(); }} />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

function ProtectedRoute({
  currentUser,
  allowedRoles,
  children,
}: {
  currentUser: User | null;
  allowedRoles: string[];
  children: React.ReactNode;
}) {
  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(currentUser.role)) {
    return <Navigate to="/access-denied" replace />;
  }

  return <>{children}</>;
}

function LandingPage() {
  const highlights = [
    'Secure academic collaboration across groups, guides, and administrators',
    'Appointment scheduling with conflict-aware booking logic',
    'Shared project storage, research library, and progress tracking',
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto max-w-7xl px-6 py-6">
        <nav className="flex items-center justify-between rounded-full border border-slate-800 bg-slate-900/80 px-5 py-3 shadow-lg shadow-slate-950/30 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-sky-500/15 p-2 text-sky-400">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-semibold text-white">EduBridge</p>
              <p className="text-[10px] uppercase tracking-[0.25em] text-slate-400">Connecting Students, Guides, and Ideas</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login" className="rounded-full border border-slate-700 px-4 py-2 text-sm hover:border-sky-500 hover:text-sky-300">
              Log in
            </Link>
            <Link to="/register" className="rounded-full bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400">
              Get started
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 pb-20">
        <section className="grid items-center gap-12 py-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Secure academic collaboration platform
            </div>
            <h1 className="max-w-xl text-5xl font-black tracking-tight text-white sm:text-6xl">
              Bridge the work between students, guides, and college teams.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-slate-300">
              Manage EDI groups, bookings, milestones, research, and document approvals in one secure and reliable workspace built for academic progress.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link to="/register" className="inline-flex items-center gap-2 rounded-full bg-sky-500 px-6 py-3 font-medium text-slate-950 transition hover:bg-sky-400">
                Start onboarding <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="inline-flex items-center gap-2 rounded-full border border-slate-700 px-6 py-3 font-medium text-white transition hover:border-sky-500 hover:text-sky-300">
                Demo login
              </Link>
            </div>
            <ul className="mt-8 space-y-3">
              {highlights.map((item) => (
                <li key={item} className="flex items-start gap-3 text-slate-300">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/50 p-6 shadow-2xl shadow-sky-950/20">
            <div className="mb-4 flex items-center justify-between">
              <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-medium uppercase tracking-[0.2em] text-sky-300">
                live overview
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">
                98.7% active
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <SummaryCard title="Groups" value="24" subtitle="Across 6 departments" icon={Users} />
              <SummaryCard title="Bookings" value="184" subtitle="99% conflict-free" icon={CalendarDays} />
              <SummaryCard title="Docs" value="1,220" subtitle="Protected storage" icon={FileText} />
              <SummaryCard title="Milestones" value="76" subtitle="On schedule" icon={Target} />
            </div>
            <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-medium text-slate-200">Semester pipeline</span>
                <span className="text-xs text-slate-400">Updated today</span>
              </div>
              <div className="space-y-3">
                {[
                  { label: 'Proposal approvals', score: '87%' },
                  { label: 'Milestone completion', score: '71%' },
                  { label: 'Meeting attendance', score: '94%' },
                ].map((metric) => (
                  <div key={metric.label}>
                    <div className="mb-1 flex justify-between text-xs text-slate-300">
                      <span>{metric.label}</span>
                      <span>{metric.score}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800">
                      <div className="h-2 rounded-full bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: metric.score }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 py-12 md:grid-cols-3">
          <FeatureCard icon={BookMarked} title="Booking intelligence" text="Guard against slot conflicts and keep guide availability transparent for students and administrators." />
          <FeatureCard icon={FolderKanban} title="Academic project workspace" text="Store proposals, reports, minutes, and revision history in private group-backed repositories." />
          <FeatureCard icon={Sparkles} title="Research & publication tracking" text="Track papers, deadlines, and relevant conferences while preserving verified metadata." />
        </section>
      </main>
    </div>
  );
}


function AuthPage({
  initialMode,
  onLogin,
  onRegister,
  currentUser,
  authLoading,
}: {
  initialMode: 'login' | 'register';
  onLogin: (email: string, password: string) => Promise<User | null>;
  onRegister: (payload: { fullName: string; email: string; password: string; department: string; role: 'student' | 'faculty'; year?: string; prn?: string }) => Promise<User | null>;
  currentUser: User | null;
  authLoading: boolean;
}) {
  const navigate = useNavigate();
  const [portal, setPortal] = useState<'student' | 'faculty'>('student');
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', department: '', year: 'First Year', prn: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authLoading && currentUser) navigate('/dashboard');
  }, [currentUser, authLoading, navigate]);

  const switchPortal = (next: 'student' | 'faculty') => {
    setPortal(next);
    setError('');
    setMessage('');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await onLogin(form.email, form.password);
        if (!user) throw new Error('Could not load your profile. Please contact the administrator.');
        if (user.role !== portal && user.role !== 'admin') {
          await supabase.auth.signOut();
          throw new Error(`This account belongs to the ${user.role === 'faculty' ? 'Teacher' : 'Student'} portal. Please switch portals and try again.`);
        }
        navigate('/dashboard');
      } else {
        if (!form.fullName.trim() || !form.email.trim() || !form.password || !form.department.trim()) {
          throw new Error('Please fill in all required fields.');
        }
        if (portal === 'student' && !form.prn.trim()) throw new Error('Please enter your PRN.');
        if (form.password.length < 6) throw new Error('Password must be at least 6 characters.');
        const user = await onRegister({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          department: form.department,
          role: portal,
          ...(portal === 'student' ? { year: form.year, prn: form.prn } : {}),
        });
        if (user) navigate('/dashboard');
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const isStudent = portal === 'student';
  const title = mode === 'login' ? 'Welcome back' : `Create ${isStudent ? 'student' : 'teacher'} account`;

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100 flex items-center justify-center">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 p-6 sm:p-8 shadow-2xl shadow-slate-950/60">
        <div className="mb-7 flex items-center gap-3">
          <div className="rounded-2xl bg-sky-500/10 p-3 text-sky-300"><GraduationCap className="h-6 w-6" /></div>
          <div><p className="text-xs uppercase tracking-[0.25em] text-sky-300">EduBridge</p><p className="text-sm text-slate-400">Academic collaboration workspace</p></div>
        </div>
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{title}</h1>
          <p className="mt-2 text-sm text-slate-400">Choose your portal to continue.</p>
        </div>

        {/* Sliding Student / Teacher portal selector */}
        <div className="relative mb-7 grid grid-cols-2 rounded-2xl border border-slate-800 bg-slate-950 p-1.5">
          <div className={`absolute inset-y-1.5 left-1.5 w-[calc(50%-6px)] rounded-xl bg-sky-500 shadow-lg shadow-sky-950/30 transition-transform duration-300 ease-in-out ${isStudent ? 'translate-x-0' : 'translate-x-full'}`} />
          <button type="button" onClick={() => switchPortal('student')} className={`relative z-10 rounded-xl py-3 text-sm font-semibold transition-colors ${isStudent ? 'text-slate-950' : 'text-slate-400 hover:text-white'}`}><GraduationCap className="mr-2 inline h-4 w-4" />Student</button>
          <button type="button" onClick={() => switchPortal('faculty')} className={`relative z-10 rounded-xl py-3 text-sm font-semibold transition-colors ${!isStudent ? 'text-slate-950' : 'text-slate-400 hover:text-white'}`}><TeacherIcon className="mr-2 inline h-4 w-4" />Teacher</button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <>
          {mode === 'register' && <div className="animate-in fade-in slide-in-from-right-3 duration-300"><label className="mb-2 block text-sm text-slate-300">Full name</label><input required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} placeholder="Your full name" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>}
          <div><label className="mb-2 block text-sm text-slate-300">{isStudent ? 'College email' : 'Official college email'}</label><input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@college.edu" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
          {mode === 'register' && <div className="animate-in fade-in slide-in-from-right-3 duration-300"><label className="mb-2 block text-sm text-slate-300">Department</label><input required value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} placeholder="e.g. Computer Science" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>}
          {mode === 'register' && isStudent && <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-right-3 duration-300"><div><label className="mb-2 block text-sm text-slate-300">Year</label><select value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white"><option>First Year</option><option>Second Year</option><option>Third Year</option><option>Fourth Year</option></select></div><div><label className="mb-2 block text-sm text-slate-300">PRN</label><input required value={form.prn} onChange={e => setForm({ ...form, prn: e.target.value })} placeholder="Your PRN" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div></div>}
          <div><label className="mb-2 block text-sm text-slate-300">Password</label><input required type="password" minLength={6} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="At least 6 characters" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
          </>
          {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{message}</p>}
          <button type="submit" disabled={submitting || authLoading} className="w-full rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60">{submitting ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : (mode === 'login' ? 'Sign in' : 'Create account')}</button>
        </form>
        <div className="mt-5 flex items-center justify-between text-sm text-slate-400">
          {mode === 'login' ? <Link to="/forgot-password" className="hover:text-sky-300">Forgot password?</Link> : <span>Already registered?</span>}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setMessage(''); }} className="font-medium text-sky-300 hover:text-sky-200">{mode === 'login' ? 'Create account' : 'Sign in instead'}</button>
        </div>
        <Link to="/" className="mt-6 block text-center text-sm text-slate-500 hover:text-slate-300">← Back to home</Link>
      </div>
    </div>
  );
}

function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 p-8 text-slate-200">
        <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Password recovery</p>
        <h1 className="mt-3 text-3xl font-bold text-white">Reset access</h1>
        <p className="mt-4 text-slate-400">
          Use the institutional recovery flow or contact the academic admin to verify the user account before resetting the password.
        </p>
        <Link to="/login" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-medium text-slate-950 hover:bg-sky-400">
          Back to sign in <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function AccessDenied() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="max-w-xl rounded-3xl border border-amber-500/30 bg-slate-900 p-8 text-center">
        <ShieldAlert className="mx-auto mb-4 h-12 w-12 text-amber-400" />
        <h1 className="text-3xl font-bold text-white">Access denied</h1>
        <p className="mt-4 text-slate-300">This account does not have access to the requested dashboard. Please sign in with the correct role or contact the college admin.</p>
        <Link to="/login" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-medium text-slate-950 hover:bg-sky-400">
          Return to login <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="max-w-xl rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center">
        <div className="mx-auto mb-4 inline-flex rounded-full bg-slate-800 p-3 text-sky-300"><Search className="h-6 w-6" /></div>
        <h1 className="text-3xl font-bold text-white">Page not found</h1>
        <p className="mt-4 text-slate-300">The requested module could not be located. Please use the dashboard navigation or head back home.</p>
        <Link to="/" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-medium text-slate-950 hover:bg-sky-400">
          Go home <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function DashboardShell({
  user,
  state,
  refresh,
  onLogout,
}: {
  user: User;
  state: AppState;
  refresh: () => void;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    let active = true;

    const loadUnreadNotifications = async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) {
        console.error('Could not load unread notifications:', error.message);
        return;
      }

      if (active) setUnreadNotifications(count ?? 0);
    };

    void loadUnreadNotifications();

    const channel = supabase
      .channel(`notifications-bell-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => { void loadUnreadNotifications(); }
      )
      .subscribe();

    window.addEventListener('edubridge-notifications-updated', loadUnreadNotifications);

    return () => {
      active = false;
      window.removeEventListener('edubridge-notifications-updated', loadUnreadNotifications);
      void supabase.removeChannel(channel);
    };
  }, [user.id, pathname]);


    const navItems = useMemo(() => {
    if (user.role === 'student') {
        return [
        { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
        { label: 'Groups', path: '/groups', icon: Users },
        { label: 'Schedule', path: '/bookings', icon: CalendarDays },
        { label: 'Smart Timetable', path: '/smart-timetable', icon: CalendarDays },
        { label: 'Documents', path: '/documents', icon: FileText },
        { label: 'Conferences', path: '/research', icon: Newspaper },
        { label: 'Tasks', path: '/tasks', icon: ClipboardList },
        { label: 'Meetings', path: '/meetings', icon: NotebookPen },
        { label: 'Messages', path: '/messages', icon: MessageSquareText },
        { label: 'Announcements', path: '/announcements', icon: MessageSquareText },
        { label: 'Notifications', path: '/notifications', icon: Bell },
        ];
    }

        if (user.role === 'faculty') {
        return [
            { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
            { label: 'Timetable / Availability', path: '/smart-timetable', icon: CalendarDays },
            { label: 'Schedule', path: '/bookings', icon: CalendarDays },
            { label: 'Groups', path: '/groups', icon: Users },
            { label: 'Documents', path: '/documents', icon: FileText },
            { label: 'Conferences', path: '/research', icon: Newspaper },
            { label: 'Tasks', path: '/tasks', icon: ClipboardList },
            { label: 'Meetings', path: '/meetings', icon: NotebookPen },
            { label: 'Messages', path: '/messages', icon: MessageSquareText },
            { label: 'Announcements', path: '/announcements', icon: MessageSquareText },
            { label: 'Notifications', path: '/notifications', icon: Bell },
        ];
        }

    return [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Groups', path: '/groups', icon: Users },
      { label: 'Faculty', path: '/faculty-overview', icon: TeacherIcon },
      { label: 'Documents', path: '/documents', icon: FileText },
      { label: 'Semesters', path: '/semesters', icon: GanttChartSquare },
      { label: 'Announcements', path: '/announcements', icon: MessageSquareText },
      { label: 'Reports', path: '/reports', icon: BriefcaseBusiness },
      { label: 'Settings', path: '/settings', icon: Settings },
    ];
  }, [user.role]);

  const currentGroup = state.groups[0];

  const handleNav = (path: string) => {
    navigate(path);
  };

  const currentRoute = pathname;
  const currentPage = navItems.find((item) => item.path === currentRoute);
  const pageTitle = currentPage?.label ?? (currentRoute === '/faculty-overview' ? 'Faculty' : 'Academic workspace');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <aside className="fixed inset-y-0 left-0 hidden w-72 border-r border-slate-800 bg-slate-900/90 p-6 lg:block">
        <div className="flex items-center gap-3 pb-8">
          <div className="rounded-full bg-sky-500/10 p-2 text-sky-300"><GraduationCap className="h-5 w-5" /></div>
          <div>
            <p className="text-lg font-semibold text-white">EduBridge</p>
            <p className="text-[10px] uppercase tracking-[0.22em] text-slate-400">{user.role}</p>
          </div>
        </div>

        <nav className="space-y-2">
          {navItems.map(({ label, path, icon: Icon }) => {
            const active = currentRoute === path || (path === '/dashboard' && currentRoute.startsWith('/dashboard'));
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNav(path)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left ${active ? 'bg-sky-500/15 text-sky-200' : 'text-slate-300 hover:bg-slate-800'}`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {label}
                </span>
                <ChevronRight className="h-4 w-4" />
              </button>
            );
          })}
        </nav>

        <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-300">Signed in as</p>
            <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-emerald-300">online</span>
          </div>
          <p className="mt-3 text-lg font-semibold text-white">{user.fullName}</p>
          <p className="text-sm text-slate-400">{user.email}</p>
          <button onClick={onLogout} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-sm hover:border-slate-500">
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="lg:pl-72">
        <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/75 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-slate-400">Academic workspace</p>
              <h2 className="mt-1 text-2xl font-bold text-white">{pageTitle === 'Dashboard' ? `${user.role === 'student' ? 'Student' : user.role === 'faculty' ? 'Faculty' : 'Administrator'} dashboard` : pageTitle}</h2>
            </div>
            <div className="flex items-center gap-4">
              <div className="relative">
                <button type="button" onClick={() => navigate('/notifications')} aria-label="Open notifications" className="rounded-full border border-slate-700 p-2 text-slate-200 hover:border-sky-500 hover:text-sky-300">
                  <Bell className="h-5 w-5" />
                </button>
                {unreadNotifications > 0 ? (
                  <span className="absolute -right-1 -top-1 rounded-full bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">{unreadNotifications}</span>
                ) : null}
              </div>
              <button onClick={onLogout} className="rounded-full border border-slate-700 px-4 py-2 text-sm hover:border-slate-500">
                Log out
              </button>
            </div>
          </div>
        </header>

        <nav aria-label="Workspace navigation" className="flex gap-2 overflow-x-auto border-b border-slate-800 px-4 py-3 lg:hidden">
          {navItems.map(({ label, path }) => {
            const active = currentRoute === path;
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNav(path)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm ${active ? 'bg-sky-500/15 text-sky-200' : 'border border-slate-800 text-slate-300'}`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="mx-auto max-w-7xl px-6 py-10">
          {currentRoute === '/dashboard' || currentRoute === '/student' || currentRoute === '/faculty' || currentRoute === '/admin' ? (
            <RoleDashboard user={user} state={state} refresh={refresh} group={currentGroup} />
          ) : (
            <PageRouter user={user} state={state} refresh={refresh} />
          )}
        </div>
      </main>
    </div>
  );
}

function PageRouter({ user, state, refresh }: { user: User; state: AppState; refresh: () => void }) {
  const { pathname } = useLocation();

  if (pathname === '/bookings') {
    return <BookingsPage user={user} />;
  }
  if (pathname === '/documents') {
    return <DocumentsPage user={user} state={state} refresh={refresh} />;
  }
  if (pathname === '/research') {
    return <ResearchPage user={user} />;
  }
  if (pathname === '/conferences') {
    return <Navigate to="/research" replace />;
  }
  if (pathname === '/tasks') {
    return <TasksPage user={user} state={state} refresh={refresh} />;
  }
  if (pathname === '/meetings') {
    return <MeetingsPage user={user} state={state} />;
  }
  if (pathname === '/notifications') {
    return <NotificationsPage user={user} state={state} />;
  }
  if (pathname === '/announcements') {
    return <AnnouncementsPage user={user} state={state} refresh={refresh} />;
  }
  if (pathname === '/groups') {
    return <GroupsPage user={user} state={state} refresh={refresh} />;
  }
  if (pathname === '/faculty-overview') {
    return user.role === 'admin' ? <FacultyOverviewPage state={state} /> : <AccessDenied />;
  }
  if (pathname === '/reports') {
    return <ReportsPage state={state} />;
  }
  if (pathname === '/settings') {
    return <SettingsPage user={user} />;
  }
  if (pathname === '/semesters') {
    return <SemestersPage />;
  }
  if (pathname === '/smart-timetable') {
  return <SmartTimetable userId={user.id} role={user.role} />;
  }
  if (pathname === '/messages') {
  return user.role === 'student' || user.role === 'faculty'
    ? <MessagesPage user={user} />
    : <AccessDenied />;
  }

  return <NotFound />;
}

function RoleDashboard({ user, refresh }: { user: User; state: AppState; refresh: () => void; group?: any }) {
  const [loading, setLoading] = useState(true);

  // Student stats
  const [activeProjects, setActiveProjects] = useState(0);
  const [upcomingMeetings, setUpcomingMeetings] = useState(0);
  const [unreadUpdates, setUnreadUpdates] = useState(0);
  const [openTasks, setOpenTasks] = useState(0);
  const [myTasks, setMyTasks] = useState<any[]>([]);
  const [myGroup, setMyGroup] = useState<any>(null);
  const [groupMembers, setGroupMembers] = useState<any[]>([]);
  const [guideName, setGuideName] = useState('');

  // Faculty stats
  const [assignedGroups, setAssignedGroups] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [weeklyReviews, setWeeklyReviews] = useState(0);
  const [overdueMilestones, setOverdueMilestones] = useState(0);


  useEffect(() => {
    if (!supabase) { setLoading(false); return; }

    const fetchData = async () => {
      setLoading(true);
      try {
        if (user.role === 'student') {
          // 1. Find group membership
          const { data: membership } = await supabase
            .from('group_members')
            .select('group_id')
            .eq('user_id', user.id)
            .eq('membership_role', 'student')
            .maybeSingle();

          if (membership?.group_id) {
            setActiveProjects(1);

            // Load group info
            const { data: grpData } = await supabase
              .from('edi_groups')
              .select('*')
              .eq('id', membership.group_id)
              .single();
            setMyGroup(grpData ?? null);

            // Load members
            const { data: memberRows } = await supabase
              .from('group_members')
              .select('user_id, membership_role')
              .eq('group_id', membership.group_id);
            const memberIds = (memberRows ?? []).map((r: any) => r.user_id);
            if (memberIds.length) {
              const { data: profileRows } = await supabase
                .from('profiles')
                .select('id, full_name, role')
                .in('id', memberIds);
              setGroupMembers(profileRows ?? []);
              const guide = (profileRows ?? []).find((p: any) => p.role === 'faculty');
              setGuideName(guide?.full_name ?? '');
            }

            // Open tasks for this group
            const { data: taskRows } = await supabase
              .from('tasks')
              .select('id, title, description, due_date, status, priority')
              .eq('group_id', membership.group_id)
              .neq('status', 'done');
            const sortedTasks = (taskRows ?? []).sort((a: any, b: any) => (a.due_date || '').localeCompare(b.due_date || ''));
            const remindersCreated = createTaskDeadlineReminders(user.id, sortedTasks);
            if (remindersCreated) refresh();
            setOpenTasks(sortedTasks.length);
            setMyTasks(sortedTasks.slice(0, 4));
          } else {
            setActiveProjects(0);
            setMyGroup(null);
            setGroupMembers([]);
            setMyTasks([]);
            setOpenTasks(0);
          }

          // Upcoming meetings (bookings confirmed/pending, date >= today)
          const today = new Date().toISOString().slice(0, 10);
          const { data: meetingRows } = await supabase
            .from('bookings')
            .select('id')
            .eq('student_id', user.id)
            .in('status', ['confirmed', 'pending'])
            .gte('date', today);
          setUpcomingMeetings((meetingRows ?? []).length);

          // Unread announcements (treat all announcements as "unread" placeholder)
          const { count: annoCount } = await supabase
            .from('announcements')
            .select('id', { count: 'exact', head: true });
          setUnreadUpdates(annoCount ?? 0);

        } else if (user.role === 'faculty') {
          // Groups guided by this faculty
          const { data: guidedMemberships } = await supabase
            .from('group_members')
            .select('group_id')
            .eq('user_id', user.id)
            .eq('membership_role', 'guide');
          const groupIds = (guidedMemberships ?? []).map((r: any) => r.group_id);
          setAssignedGroups(groupIds.length);

          // Pending booking approvals
          const { data: pendingRows } = await supabase
            .from('bookings')
            .select('id')
            .eq('guide_id', user.id)
            .eq('status', 'pending');
          setPendingApprovals((pendingRows ?? []).length);

          // Reviews this week (confirmed bookings this week)
          const weekStart = new Date();
          weekStart.setDate(weekStart.getDate() - weekStart.getDay());
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 6);
          const { data: weeklyRows } = await supabase
            .from('bookings')
            .select('id')
            .eq('guide_id', user.id)
            .eq('status', 'confirmed')
            .gte('date', weekStart.toISOString().slice(0, 10))
            .lte('date', weekEnd.toISOString().slice(0, 10));
          setWeeklyReviews((weeklyRows ?? []).length);

          // Overdue tasks (past due_date, not done) across guided groups
          if (groupIds.length) {
            const todayStr = new Date().toISOString().slice(0, 10);
            const { data: overdueRows } = await supabase
              .from('tasks')
              .select('id')
              .in('group_id', groupIds)
              .neq('status', 'done')
              .lt('due_date', todayStr);
            setOverdueMilestones((overdueRows ?? []).length);
          } else {
            setOverdueMilestones(0);
          }
        }
      } catch (err) {
        console.error('RoleDashboard fetch error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user.id, user.role]);

  // Loading skeleton
  if (loading) {
    return (
      <div className="space-y-8">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 animate-pulse">
              <div className="mb-5 h-4 w-24 rounded bg-slate-700" />
              <div className="h-8 w-16 rounded bg-slate-700" />
            </div>
          ))}
        </section>
        <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 animate-pulse h-48" />
      </div>
    );
  }

  // ── Admin dashboard ──────────────────────────────────────────────
  if (user.role === 'admin') {
    return (
      <div className="space-y-8">
        <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-8 text-center">
          <ShieldAlert className="mx-auto mb-4 h-12 w-12 text-sky-400" />
          <h3 className="text-2xl font-bold text-white">Administrator Dashboard</h3>
          <p className="mt-2 text-slate-400">Use the sidebar to manage faculty, groups, and institutional settings.</p>
        </div>
      </div>
    );
  }

  // ── Faculty dashboard ────────────────────────────────────────────
  if (user.role === 'faculty') {
    const facultyCards = [
      { label: 'Assigned groups', value: String(assignedGroups), icon: Users },
      { label: 'Pending approvals', value: String(pendingApprovals), icon: ShieldCheck },
      { label: 'Reviews this week', value: String(weeklyReviews), icon: FileText },
      { label: 'Overdue milestones', value: String(overdueMilestones), icon: Clock3 },
    ];
    return (
      <div className="space-y-8">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {facultyCards.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-3xl border border-slate-800 bg-transparent p-5">
              <div className="mb-5 flex items-center justify-between">
                <span className="text-sm text-slate-400">{label}</span>
                <span className="rounded-xl bg-sky-500/10 p-2 text-sky-300"><Icon className="h-4 w-4" /></span>
              </div>
              <div className="text-3xl font-bold text-white">{value}</div>
            </div>
          ))}
        </section>
        <FacultyGroupsOverview user={user} />
      </div>
    );
  }

  // ── Student dashboard ────────────────────────────────────────────
  const studentCards = [
    { label: 'Active projects', value: String(activeProjects), icon: FolderKanban },
    { label: 'Upcoming meetings', value: String(upcomingMeetings), icon: CalendarDays },
    { label: 'Unread updates', value: String(unreadUpdates), icon: Bell },
    { label: 'Open team tasks', value: String(openTasks), icon: ClipboardList },
  ];

  return (
    <div className="space-y-8">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {studentCards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-3xl border border-slate-800 bg-transparent p-5">
            <div className="mb-5 flex items-center justify-between">
              <span className="text-sm text-slate-400">{label}</span>
              <span className="rounded-xl bg-sky-500/10 p-2 text-sky-300"><Icon className="h-4 w-4" /></span>
            </div>
            <div className="text-3xl font-bold text-white">{value}</div>
          </div>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Task pipeline */}
        <div className="rounded-3xl border border-slate-800 bg-transparent p-6">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-xl font-bold text-white">Project pipeline</h3>
            <button onClick={refresh} className="rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500 hover:text-sky-300">Refresh</button>
          </div>
          {myTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <ClipboardList className="mb-3 h-8 w-8 text-slate-600" />
              <p className="text-slate-400 text-sm">No open tasks yet.</p>
              <p className="text-slate-500 text-xs mt-1">Group tasks and their deadlines will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myTasks.map((task: any) => (
                <div key={task.id} className="rounded-2xl border border-slate-800 bg-transparent p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-white">{task.title}</p>
                      <p className="text-sm text-slate-400">{task.description || 'No description added.'}</p>
                    </div>
                    <span className="rounded-full bg-sky-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-sky-300">{task.priority}</span>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                    <span>Due {task.due_date ?? '—'}</span>
                    <span className="rounded-full border border-slate-700 px-2 py-1">{task.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active group */}
        <div className="rounded-3xl border border-slate-800 bg-transparent p-6">
          <h3 className="mb-5 text-xl font-bold text-white">Active group</h3>
          {!myGroup ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Users className="mb-3 h-8 w-8 text-slate-600" />
              <p className="text-slate-400 text-sm">You're not in a group yet.</p>
              <p className="text-slate-500 text-xs mt-1">Create or join a group from the Groups section.</p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-sky-400/30 bg-transparent p-4">
                <p className="text-sm uppercase tracking-[0.2em] text-sky-300">{myGroup.name}</p>
                <h4 className="mt-2 text-xl font-bold text-white">{myGroup.project_title ?? myGroup.projectTitle ?? '—'}</h4>
                <p className="mt-3 text-sm text-slate-300">{myGroup.abstract ?? ''}</p>
              </div>
              <div className="mt-5 space-y-3 text-sm text-slate-300">
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-transparent px-3 py-2">
                  <span>Assigned guide</span>
                  <span className="font-medium text-white">{guideName || 'Not assigned'}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-transparent px-3 py-2">
                  <span>Group members</span>
                  <span className="font-medium text-white">{groupMembers.filter((m: any) => m.role === 'student').length}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-transparent px-3 py-2">
                  <span>Semester</span>
                  <span className="font-medium text-white">{myGroup.semester ?? '—'}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function DocumentsPage({ user }: { user: User; state: AppState; refresh: () => void }) {
  const [groupId, setGroupId] = useState('');
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadDocuments = async () => {
    setLoading(true);
    setError('');

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const authUserId = authData.user?.id;
      if (!authUserId || authUserId !== user.id) {
        throw new Error('Please log in again.');
      }

      const { data: membership, error: membershipError } =
        await supabase
          .from('group_members')
          .select('group_id, membership_role')
          .eq('user_id', authUserId)
          .in('membership_role', ['student', 'guide'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

      if (membershipError) throw membershipError;

      if (!membership) {
        setGroupId('');
        setDocuments([]);
        return;
      }

      setGroupId(membership.group_id);

      const { data, error: documentsError } = await supabase
        .from('edi_group_documents')
        .select('*')
        .eq('group_id', membership.group_id)
        .order('created_at', { ascending: false });

      if (documentsError) throw documentsError;

      setDocuments(data || []);
    } catch (err: any) {
      console.error('Document loading error:', err);
      setError(err.message || 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocuments();
  }, [user.id]);

  const uploadDocument = async (event: React.FormEvent) => {
    event.preventDefault();

    setError('');
    setMessage('');

    if (!selectedFile) {
      setError('Please select a file first.');
      return;
    }

    if (!groupId) {
      setError('You are not assigned to a group.');
      return;
    }

    if (user.role !== 'student') {
      setError('Only students can upload group documents.');
      return;
    }

    setUploading(true);

    const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${groupId}/${crypto.randomUUID()}-${safeName}`;

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const authUserId = authData.user?.id;
      if (!authUserId || authUserId !== user.id) {
        throw new Error('Your session is invalid. Please log in again.');
      }

      // Upload the actual file to private Supabase Storage.
      const { error: storageError } = await supabase.storage
        .from('group-documents')
        .upload(filePath, selectedFile);

      if (storageError) throw storageError;

      // Save the file details in the database.
      const { error: databaseError } = await supabase
        .from('edi_group_documents')
        .insert({
          group_id: groupId,
          uploaded_by: authUserId,
          file_name: selectedFile.name,
          file_path: filePath,
          file_type: selectedFile.type || 'application/octet-stream',
          file_size: selectedFile.size,
        });

      if (databaseError) {
        await supabase.storage
          .from('group-documents')
          .remove([filePath]);

        throw databaseError;
      }

      setSelectedFile(null);
      setMessage('Document uploaded successfully!');
      await loadDocuments();
    } catch (err: any) {
      console.error('Document upload error:', err);
      setError(err.message || 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const openDocument = async (filePath: string) => {
    try {
      const { data, error: urlError } = await supabase.storage
        .from('group-documents')
        .createSignedUrl(filePath, 60);

      if (urlError) throw urlError;

      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setError(err.message || 'Unable to open this document.');
    }
  };

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-sky-300">
              Group repository
            </p>
            <h3 className="mt-2 text-2xl font-bold text-white">
              Project documents
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadDocuments()}
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-white"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="mt-5 text-slate-400">Loading documents...</p>
        ) : !groupId ? (
          <p className="mt-5 text-slate-400">
            You are not currently assigned to a group.
          </p>
        ) : documents.length === 0 ? (
          <p className="mt-5 text-slate-400">
            No documents have been uploaded to this group yet.
          </p>
        ) : (
          <div className="mt-6 space-y-3">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950 p-4"
              >
                <div>
                  <p className="font-semibold text-white">
                    {doc.file_name}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {(doc.file_size / 1024).toFixed(1)} KB ·{' '}
                    {new Date(doc.created_at).toLocaleString()}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void openDocument(doc.file_path)}
                  className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950"
                >
                  Open document
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {user.role === 'student' && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="text-xl font-bold text-white">
            Upload new document
          </h3>

          <form onSubmit={uploadDocument} className="mt-5 space-y-4">
            <input
              type="file"
              onChange={(event) =>
                setSelectedFile(event.target.files?.[0] || null)
              }
              className="block w-full text-sm text-slate-300"
              disabled={uploading}
            />

            {selectedFile && (
              <p className="text-sm text-slate-400">
                Selected: {selectedFile.name}
              </p>
            )}

            {error && (
              <p className="text-sm text-rose-300">{error}</p>
            )}

            {message && (
              <p className="text-sm text-emerald-300">{message}</p>
            )}

            <button
              type="submit"
              disabled={uploading || !selectedFile || !groupId}
              className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : 'Upload document'}
            </button>
          </form>
        </section>
      )}

      {error && user.role !== 'student' && (
        <p className="text-sm text-rose-300">{error}</p>
      )}
    </div>
  );
}


function TasksPage({ user }: { user: User; state: AppState; refresh: () => void }) {
  const [groups, setGroups] = useState<any[]>([]);
  const [groupId, setGroupId] = useState('');
  const [students, setStudents] = useState<any[]>([]);
  const [assignmentType, setAssignmentType] = useState<'group' | 'individual'>('group');
  const [assigneeId, setAssigneeId] = useState('');
  const [tasks, setTasks] = useState<any[]>([]);
  const [form, setForm] = useState({ title: '', description: '', dueDate: '', priority: 'medium' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completingTaskId, setCompletingTaskId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  
const loadGroupsAndTasks = async (selectedId?: string) => {
  setLoading(true);
  setError('');

  try {
    const { data: memberships, error: membershipError } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', user.id)
      .eq('membership_role', user.role === 'faculty' ? 'guide' : 'student');

    if (membershipError) throw membershipError;

    const ids = [...new Set((memberships ?? []).map((membership) => membership.group_id))];

    const { data: groupRows, error: groupError } = ids.length
      ? await supabase
          .from('edi_groups')
          .select('id, name')
          .in('id', ids)
          .order('created_at', { ascending: false })
      : { data: [], error: null };

    if (groupError) throw groupError;

    const nextGroups = groupRows ?? [];
    setGroups(nextGroups);

    const activeGroupId =
      selectedId && ids.includes(selectedId)
        ? selectedId
        : nextGroups[0]?.id || '';

    setGroupId(activeGroupId);
    const { data: studentRows, error: studentError } = await supabase
  .from('group_members')
  .select('user_id, profiles(id, full_name)')
  .eq('group_id', activeGroupId)
  .eq('membership_role', 'student');

  if (studentError) throw studentError;

  setStudents(
    (studentRows ?? []).map((row: any) => ({
      id: row.user_id,
      full_name: row.profiles?.full_name || 'Unknown student',
    }))
  );

    if (!activeGroupId) {
      setTasks([]);
      return;
    }

    const { data: taskRows, error: taskError } = await supabase
      .from('tasks')
      .select('id, title, description, due_date, status, priority, created_at, completed_at, completed_by, created_by, assignee_id')
      .eq('group_id', activeGroupId)
      .order('due_date', { ascending: true });

    if (taskError) throw taskError;

    
    const taskIds = (taskRows ?? []).map((task) => task.id);

    let submissionRows: any[] = [];
    let studentProfiles: any[] = [];

    if (taskIds.length > 0) {
      const { data, error: submissionError } = await supabase
        .from('task_submissions')
        .select('id, task_id, student_id, status, submitted_at, updated_at')
        .in('task_id', taskIds);

      if (submissionError) throw submissionError;

      submissionRows = data ?? [];

      const studentIds = [
        ...new Set(submissionRows.map((submission) => submission.student_id)),
      ];

      if (studentIds.length > 0) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', studentIds);

        if (profileError) throw profileError;

        studentProfiles = profiles ?? [];
      }
    }

    const tasksWithSubmissions = (taskRows ?? []).map((task) => ({
      ...task,
      submissions: submissionRows
        .filter((submission) => submission.task_id === task.id)
        .map((submission) => ({
          ...submission,
          student_name:
            studentProfiles.find(
              (profile) => profile.id === submission.student_id
            )?.full_name || 'Unknown student',
        })),
    }));

    setTasks(
      user.role === 'student'
        ? tasksWithSubmissions.filter(
            (task) => !task.assignee_id || task.assignee_id === user.id
          )
        : tasksWithSubmissions
    );


    if (createTaskDeadlineReminders(user.id, taskRows ?? [])) {
      window.dispatchEvent(new Event('edubridge-notifications-updated'));
    }
  } catch (loadError) {
    console.error('Could not load group tasks:', loadError);
    setError(
      loadError instanceof Error
        ? loadError.message
        : 'Could not load group tasks.'
    );
  } finally {
    setLoading(false);
  }
};


  useEffect(() => { void loadGroupsAndTasks(); }, [user.id]);

  
  const markTaskCompleted = async (taskId: string) => {
    setCompletingTaskId(taskId);
    setError('');
    setNotice('');

    try {
      const { error: updateError } = await supabase
        .from('task_submissions')
        .update({
          status: 'submitted',
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('task_id', taskId)
        .eq('student_id', user.id);

      if (updateError) throw updateError;

      setNotice('Your task has been marked as submitted.');
      await loadGroupsAndTasks(groupId);
    } catch (updateError) {
      console.error('Could not submit task:', updateError);
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Could not submit this task.'
      );
    } finally {
      setCompletingTaskId('');
    }
  };


  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!groupId) { setError('Join a project group before adding a group task.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      if (assignmentType === 'individual' && !assigneeId) {
        throw new Error('Please select a student for this individual task.');
      }

      const { error: insertError } = await supabase.from('tasks').insert({
        group_id: groupId,
        title: form.title.trim(),
        description: form.description.trim(),
        due_date: form.dueDate || null,
        priority: form.priority,
        status: 'todo',
        assignee_id: assignmentType === 'individual' ? assigneeId : null,
      });
      if (insertError) throw insertError;
      setForm({ title: '', description: '', dueDate: '', priority: 'medium' });
      setAssignmentType('group');
      setAssigneeId('');
      setNotice('Group task added.');
      await loadGroupsAndTasks(groupId);
    } catch (saveError) {
      console.error('Could not save group task:', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Could not save the task. Check the tasks table migration and permissions.');
    } finally {
      setSaving(false);
    }
  };

  const statuses = ['todo', 'done'];
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><h3 className="text-xl font-bold text-white">Group task board</h3><p className="mt-1 text-sm text-slate-400">View group tasks and tasks assigned to individual students.</p></div>
          {groups.length > 1 ? <select value={groupId} onChange={(event) => void loadGroupsAndTasks(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-white">{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select> : groups[0] ? <span className="text-sm text-slate-300">{groups[0].name}</span> : null}
        </div>
        {error ? <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p> : null}
        {notice ? <p role="status" className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p> : null}
        {loading ? <p className="mt-6 text-sm text-slate-400">Loading group tasks…</p> : !groups.length ? <p className="mt-6 text-sm text-slate-400">Join a group to see and add shared tasks.</p> : <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {statuses.map((status) => {
            const columnTasks = status === 'done' ? tasks.filter((task) => task.status === 'done') : tasks.filter((task) => task.status !== 'done');
            return <div key={status} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4"><div className="mb-4 flex items-center justify-between"><p className="font-semibold text-white">{status === 'done' ? 'Done' : 'Pending'}</p><span className="text-xs text-slate-400">{columnTasks.length}</span></div><div className="space-y-3">{columnTasks.map((task) => <article key={task.id} className="rounded-xl border border-slate-800 bg-slate-900 p-3"><div className="flex items-start justify-between gap-2"><p className="font-medium text-white">{task.title}</p><span className="rounded-full bg-sky-500/15 px-2 py-1 text-[10px] font-semibold uppercase text-sky-200">{task.priority}</span></div>{task.description ? <p className="mt-2 text-sm text-slate-300">{task.description}</p> : null}<p className="mt-2 text-xs text-slate-400">Due {task.due_date || 'No deadline'}</p>
{user.role === 'student' ? (
  (() => {
    const mySubmission = task.submissions?.find(
      (submission: any) => submission.student_id === user.id
    );

    if (mySubmission?.status === 'submitted') {
      return (
        <p className="mt-3 text-xs font-medium text-emerald-300">
          Submitted
          {mySubmission.submitted_at
            ? ` on ${new Date(mySubmission.submitted_at).toLocaleString()}`
            : ''}
        </p>
      );
    }

    return (
      <button
        type="button"
        disabled={completingTaskId === task.id || !mySubmission}
        onClick={() => void markTaskCompleted(task.id)}
        className="mt-3 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-50"
      >
        {completingTaskId === task.id
          ? 'Saving…'
          : mySubmission
            ? 'Mark as submitted'
            : 'Submission unavailable'}
      </button>
    );
  })()
) : (
  <div className="mt-3 space-y-2">
    <p className="text-xs font-semibold text-slate-300">
      Student submissions ({task.submissions?.filter(
        (submission: any) => submission.status === 'submitted'
      ).length ?? 0}/{task.submissions?.length ?? 0})
    </p>

    {task.submissions?.length ? (
      task.submissions.map((submission: any) => (
        <div
          key={submission.id}
          className="flex items-center justify-between gap-2 text-xs"
        >
          <span className="text-slate-300">
            {submission.student_name}
          </span>
          <span
            className={
              submission.status === 'submitted'
                ? 'font-medium text-emerald-300'
                : 'text-amber-300'
            }
          >
            {submission.status === 'submitted'
              ? 'Submitted'
              : 'Pending'}
          </span>
        </div>
      ))
    ) : (
      <p className="text-xs text-slate-400">
        No student submissions found.
      </p>
    )}
  </div>
)}
</article>)}</div></div>;
          })}
        </div>}
      </section>

      {!loading && groups.length > 0 ? <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6"><div className="mb-4 flex items-center justify-between"><div><h3 className="text-xl font-bold text-white">Task history</h3><p className="mt-1 text-sm text-slate-400">Review when each task was assigned and, if completed, when it was finished.</p></div><span className="text-sm text-slate-400">{tasks.length} total</span></div>{tasks.length ? <div className="space-y-3">{[...tasks].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).map((task) => <article key={task.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-white">{task.title}</p><p className="mt-1 text-sm text-slate-300">{task.description || 'No description added.'}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.status === 'done' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>{task.status === 'done' ? 'Completed' : 'Pending'}</span></div><div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400"><span>Assigned {task.created_at ? new Date(task.created_at).toLocaleString() : 'date unavailable'}</span><span>Deadline {task.due_date || 'not set'}</span>{task.status === 'done' ? <span>Completed {task.completed_at ? new Date(task.completed_at).toLocaleString() : 'date unavailable'}</span> : null}</div></article>)}</div> : <p className="text-sm text-slate-400">Tasks will appear here as your group adds them.</p>}</section> : null}

      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">Add a task</h3>
        <form onSubmit={handleSubmit} className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2"><label className="mb-2 block text-sm text-slate-300">Task title</label><input required maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" /></div>
          <div className="md:col-span-2"><label className="mb-2 block text-sm text-slate-300">Description</label><textarea required rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Describe the work agreed on in your review" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white placeholder:text-slate-500" /></div>
              <div>
      <label className="mb-2 block text-sm text-slate-300">
        Assign to
      </label>
      <select
        value={assignmentType}
        onChange={(event) => {
          setAssignmentType(event.target.value as 'group' | 'individual');
          setAssigneeId('');
        }}
        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white"
      >
        <option value="group">Whole group</option>
        <option value="individual">Individual student</option>
      </select>
    </div>

  {assignmentType === 'individual' && (
    <div>
      <label className="mb-2 block text-sm text-slate-300">
        Select student
      </label>
      <select
        required
        value={assigneeId}
        onChange={(event) => setAssigneeId(event.target.value)}
        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white"
      >
        <option value="">Choose a student</option>
        {students.map((student) => (
          <option key={student.id} value={student.id}>
            {student.full_name}
          </option>
        ))}
      </select>
    </div>
  )}
          <div><label className="mb-2 block text-sm text-slate-300">Due date</label><input required type="date" min={new Date().toISOString().slice(0, 10)} value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" /></div>
          <div><label className="mb-2 block text-sm text-slate-300">Priority</label><select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          <button disabled={saving || !groups.length} type="submit" className="md:col-span-2 rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Saving…' : 'Add task'}</button>
        </form>
      </section>
    </div>
  );
}

function MeetingsPage({ user }: { user: User; state: AppState }) {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    const fetchBookings = async () => {
      setLoading(true);
      setError('');
      try {
        const col = user.role === 'faculty' ? 'guide_id' : 'student_id';
        const { data, error: bookingsError } = await supabase
          .from('bookings')
          .select('*')
          .eq(col, user.id)
          .order('date', { ascending: false });
        if (bookingsError) throw bookingsError;
        setBookings(data ?? []);
      } catch (err) {
        console.error('MeetingsPage fetch error:', err);
        setError(err instanceof Error ? err.message : 'Could not load meeting history.');
      } finally {
        setLoading(false);
      }
    };
    fetchBookings();
  }, [user.id, user.role]);

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      confirmed: 'bg-emerald-500/10 text-emerald-300',
      pending: 'bg-amber-500/10 text-amber-300',
      cancelled: 'bg-red-500/10 text-red-300',
      reschedule_requested: 'bg-sky-500/10 text-sky-300',
    };
    return colors[status] ?? 'bg-slate-700 text-slate-300';
  };

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Meetings</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Meeting history</h3>
          </div>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{bookings.length} total</span>
        </div>

        {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</p> : null}

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 animate-pulse h-20" />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <CalendarDays className="mb-3 h-10 w-10 text-slate-600" />
            <p className="text-slate-400">No meetings yet.</p>
            <p className="mt-1 text-xs text-slate-500">Your meeting requests and history will appear here.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b: any) => (
              <div key={b.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{b.purpose ?? 'Meeting'}</p>
                    <p className="mt-1 text-xs text-slate-500">{user.role === 'student' ? 'You requested this meeting' : 'Student requested this meeting'}{b.created_at ? ` · ${new Date(b.created_at).toLocaleDateString()}` : ''}</p>
                    <p className="mt-1 text-sm text-slate-400">{b.date} · {b.start}–{b.end}</p>
                    {b.agenda && <p className="mt-2 text-sm text-slate-300">{b.agenda}</p>}
                    <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{b.guide_response ? 'Guide’s reply' : 'Request status'}</p><p className="mt-1 text-sm text-slate-200">{b.guide_response || (b.status === 'pending' ? 'Meeting requested. Waiting for a reply.' : b.status === 'confirmed' ? 'The guide confirmed this meeting.' : b.status === 'rejected' ? 'The guide declined this request.' : `Request ${String(b.status).replace(/_/g, ' ')}.`)}</p></div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] uppercase tracking-[0.15em] ${statusBadge(b.status)}`}>{b.status?.replace(/_/g, ' ')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function NotificationsPage({ user }: { user: User; state: AppState }) {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = async () => {
    setLoading(true);
    setError('');

    const { data, error: fetchError } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      console.error('Could not load notifications:', fetchError.message);
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    setNotifications(data ?? []);
    setLoading(false);

    const unreadIds = (data ?? [])
      .filter((item: any) => !item.is_read)
      .map((item: any) => item.id);

    if (unreadIds.length) {
      const { error: updateError } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .in('id', unreadIds);

      if (updateError) {
        console.error('Could not mark notifications as read:', updateError.message);
        setError(`Could not mark notifications as read: ${updateError.message}`);
      } else {
        setNotifications((current) =>
          current.map((item) => unreadIds.includes(item.id) ? { ...item, is_read: true } : item)
        );
        window.dispatchEvent(new Event('edubridge-notifications-updated'));
      }
    }
  };

  useEffect(() => {
    void loadNotifications();

    const channel = supabase
      .channel(`notifications-page-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => { void loadNotifications(); }
      )
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [user.id]);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Inbox</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Notifications</h3>
          </div>
          <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs text-sky-300">
            {notifications.length} total
          </span>
        </div>

        {error && (
          <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
            Could not load notifications: {error}
          </p>
        )}

        {loading ? (
          <p className="py-8 text-center text-slate-400">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="py-10 text-center">
            <Bell className="mx-auto mb-3 h-8 w-8 text-slate-600" />
            <p className="text-slate-300">You're all caught up.</p>
            <p className="mt-1 text-sm text-slate-500">New updates will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification: any) => (
              <div
                key={notification.id}
                className={`rounded-2xl border p-4 ${
                  notification.is_read
                    ? 'border-slate-800 bg-slate-950/60'
                    : 'border-sky-500/30 bg-sky-500/5'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-white">
                    {notification.title || 'EduBridge notification'}
                  </p>
                  {!notification.is_read && (
                    <span className="rounded-full bg-sky-500 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-slate-950">
                      New
                    </span>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">
                  {notification.message || notification.body || notification.content || 'You have a new update.'}
                </p>
                <p className="mt-3 text-xs text-slate-500">
                  {notification.created_at
                    ? new Date(notification.created_at).toLocaleString()
                    : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function AnnouncementsPage({ user, refresh }: { user: User; state: AppState; refresh: () => void }) {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);

  useEffect(() => {
    const fetchGroups = async () => {
      if (!supabase || user.role !== 'faculty') return;

      const { data: memberships, error: membershipError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('membership_role', 'guide');

      if (membershipError) {
        console.error('Could not load guided groups:', membershipError);
        return;
      }

      const groupIds = (memberships ?? []).map((row: any) => row.group_id);
      if (!groupIds.length) {
        setGroups([]);
        setSelectedGroupIds([]);
        return;
      }

      const { data: groupRows, error: groupsError } = await supabase
        .from('edi_groups')
        .select('id, name')
        .in('id', groupIds);

      if (groupsError) {
        console.error('Could not load group details:', groupsError);
        return;
      }

      const availableGroups = groupRows ?? [];
      setGroups(availableGroups);
      setSelectedGroupIds(availableGroups.map((group: any) => group.id));
    };

    void fetchGroups();
  }, [user.id, user.role]);

  const fetchAnnouncements = async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    try {
      const { data } = await supabase
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false });
      setAnnouncements(data ?? []);
    } catch (err) {
      console.error('AnnouncementsPage fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAnnouncements(); }, []);

  const deleteAnnouncement = async (announcement: any) => {
    const confirmed = window.confirm(
      `Delete "${announcement.title}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    if (!supabase) {
      setDeleteError('Cannot delete announcements because Supabase is unavailable.');
      return;
    }

    setDeletingId(announcement.id);
    setDeleteError('');

    try {
      // Remove group links first, while the parent announcement still exists.
      const { error: linksError } = await supabase
        .from('announcement_groups')
        .delete()
        .eq('announcement_id', announcement.id);

      if (linksError) throw linksError;

      const { error: announcementError } = await supabase
        .from('announcements')
        .delete()
        .eq('id', announcement.id);

      if (announcementError) throw announcementError;

      setAnnouncements((current) =>
        current.filter((item) => item.id !== announcement.id)
      );
    } catch (err: any) {
      setDeleteError(err.message ?? 'Failed to delete announcement.');
    } finally {
      setDeletingId(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;

    if (user.role === 'faculty' && selectedGroupIds.length === 0) {
      setPostError('Select at least one group for this announcement.');
      return;
    }

    setPosting(true);
    setPostError('');
    try {
      if (supabase) {
        const { data: announcement, error: insertErr } = await supabase
          .from('announcements')
          .insert({
            title: body.trim().slice(0, 80),
            body: body.trim(),
            created_by: user.id,
            group_id: null,
          })
          .select('id')
          .single();

        if (insertErr) throw insertErr;

        if (user.role === 'faculty') {
          const targets = selectedGroupIds.map((groupId) => ({
            announcement_id: announcement.id,
            group_id: groupId,
          }));

          const { error: targetErr } = await supabase
            .from('announcement_groups')
            .insert(targets);

          if (targetErr) {
            throw new Error(
              `The announcement was created, but its group targeting failed: ${targetErr.message}`
            );
          }

          const { error: notifyError } = await supabase.rpc('notify_announcement_groups', {
            p_announcement_id: announcement.id,
          });
          if (notifyError) {
            throw new Error(`The announcement was created, but group notifications failed: ${notifyError.message}`);
          }
        }
      } else {
        createAnnouncement(body.trim());
        refresh();
      }

      setBody('');
      await fetchAnnouncements();
    } catch (err: any) {
      setPostError(err.message ?? 'Failed to publish.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-xl font-bold text-white">Announcements</h3>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{announcements.length} total</span>
        </div>
        {deleteError && (
          <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
            Could not delete announcement: {deleteError}
          </p>
        )}
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => <div key={n} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 animate-pulse h-20" />)}
          </div>
        ) : announcements.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Bell className="mb-3 h-10 w-10 text-slate-600" />
            <p className="text-slate-400">No announcements yet.</p>
            <p className="mt-1 text-xs text-slate-500">{user.role === 'student' ? 'Announcements shared with your groups will appear here.' : 'Faculty can publish announcements for their groups here.'}</p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {announcements.map((announcement: any) => {
              const canDelete =
                user.role === 'admin' ||
                (user.role === 'faculty' && announcement.created_by === user.id);

              return (
                <div key={announcement.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-white">{announcement.title}</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{announcement.body}</p>
                      <p className="mt-3 text-xs text-slate-400">{announcement.created_at ? new Date(announcement.created_at).toLocaleString() : ''}</p>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void deleteAnnouncement(announcement)}
                        disabled={deletingId === announcement.id}
                        className="shrink-0 rounded-lg border border-rose-500/40 px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
                      >
                        {deletingId === announcement.id ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {(user.role === 'faculty' || user.role === 'admin') && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="text-xl font-bold text-white">Publish announcement</h3>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={4} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" placeholder="Share institutional guidance, review reminders, or policy updates." />

            {user.role === 'faculty' && (
              <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium text-white">Choose groups to notify</p>
                  <button
                    type="button"
                    onClick={() => setSelectedGroupIds(
                      selectedGroupIds.length === groups.length
                        ? []
                        : groups.map((group) => group.id)
                    )}
                    disabled={groups.length === 0}
                    className="text-sm text-sky-300 hover:text-sky-200 disabled:opacity-50"
                  >
                    {groups.length > 0 && selectedGroupIds.length === groups.length
                      ? 'Clear selection'
                      : 'Select all groups'}
                  </button>
                </div>

                {groups.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No supervised groups were found for your account.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {groups.map((group) => (
                      <label key={group.id} className="flex cursor-pointer items-center gap-3 text-sm text-slate-300">
                        <input
                          type="checkbox"
                          checked={selectedGroupIds.includes(group.id)}
                          onChange={(event) => setSelectedGroupIds((current) =>
                            event.target.checked
                              ? [...current, group.id]
                              : current.filter((id) => id !== group.id)
                          )}
                          className="h-4 w-4 accent-sky-500"
                        />
                        {group.name}
                      </label>
                    ))}
                    <p className="pt-2 text-xs text-slate-400">Members of selected groups will receive an in-app notification.</p>
                  </div>
                )}
              </div>
            )}

            {postError && <p className="text-sm text-red-400">{postError}</p>}
            <button type="submit" disabled={posting} className="rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50">{posting ? 'Publishing…' : 'Publish'}</button>
          </form>
        </section>
      )}
    </div>
  );
}

function GroupsPage({ user }: { user: User; state: AppState; refresh: () => void }) {
  const [loading, setLoading] = useState(true);
  const [group, setGroup] = useState<any>(null);
  const [facultyGroups, setFacultyGroups] = useState<any[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createNotice, setCreateNotice] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [joinNotice, setJoinNotice] = useState('');
  const [copyError, setCopyError] = useState('');
  const [form, setForm] = useState({ name: '', projectTitle: '', abstract: '', semester: '' });

  const loadMyGroup = async (preferredGroupId?: string) => {
    setLoading(true);
    setError('');
    try {
      if (user.role === 'admin') {
        setGroup(null);
        setFacultyGroups([]);
        setMembers([]);
        return;
      }
      const membershipRole = user.role === 'faculty' ? 'guide' : 'student';
      const { data: memberships, error: membershipError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('membership_role', membershipRole)
        .order('created_at', { ascending: false });
      if (membershipError) throw membershipError;
      const groupIds = [...new Set((memberships ?? []).map((membership: any) => membership.group_id))];
      if (!groupIds.length) {
        setGroup(null);
        setFacultyGroups([]);
        setSelectedGroupId('');
        setMembers([]);
        return;
      }

      const { data: groupRows, error: groupError } = await supabase
        .from('edi_groups')
        .select('*')
        .in('id', groupIds)
        .order('created_at', { ascending: false });
      if (groupError) throw groupError;
      const availableGroups = groupRows ?? [];
      setFacultyGroups(user.role === 'faculty' ? availableGroups : []);
      const groupData = availableGroups.find((item: any) => item.id === preferredGroupId)
        ?? availableGroups.find((item: any) => item.id === selectedGroupId)
        ?? availableGroups[0];
      if (!groupData) {
        setGroup(null);
        setMembers([]);
        setSelectedGroupId('');
        return;
      }
      setSelectedGroupId(groupData.id);

      const { data: memberRows, error: membersError } = await supabase
        .from('group_members')
        .select('id, group_id, user_id, membership_role, created_at')
        .eq('group_id', groupData.id);
      if (membersError) throw membersError;

      const memberIds = (memberRows ?? []).map((row: any) => row.user_id);
      let profiles: any[] = [];
      if (memberIds.length) {
        const { data: profileRows, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name, email, department, role')
          .in('id', memberIds);
        if (profilesError) throw profilesError;
        profiles = profileRows ?? [];
      }
      const mappedMembers = (memberRows ?? []).map((row: any) => ({
        ...row,
        profile: profiles.find((profile: any) => profile.id === row.user_id) ?? null,
      }));
      setGroup(groupData);
      setMembers(mappedMembers);
    } catch (loadError) {
      console.error('Groups page load error:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load your group from Supabase.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMyGroup();
  }, [user.id]);

  const createGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError('');
    setCreateNotice('');
    if (!form.name.trim() || !form.projectTitle.trim() || !form.semester.trim()) {
      setCreateError('Please enter your group name, project title, and semester.');
      return;
    }
    setCreating(true);
    try {
      // Confirm the real Supabase Auth user before inserting. RLS compares created_by
      // against auth.uid(), so use the Auth ID directly instead of relying on UI state.
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      const authUserId = authData.user?.id;
      if (!authUserId) throw new Error('Your Supabase session is missing. Please log out and log in again.');
      if (authUserId !== user.id) {
        throw new Error(`Account ID mismatch. Auth ID: ${authUserId}; profile ID: ${user.id}. Please log out and log in again.`);
      }

      const { data: createdGroup, error: insertError } = await supabase
        .from('edi_groups')
        .insert({
          name: form.name.trim(),
          project_title: form.projectTitle.trim(),
          abstract: form.abstract.trim(),
          semester: form.semester.trim(),
          status: 'active',
          created_by: authUserId,
          leader_id: authUserId,
        })
        .select('id, join_code')
        .single();
      if (insertError) throw insertError;
      const { error: memberInsertError } = await supabase
  .from('group_members')
  .upsert(
    {
      group_id: createdGroup.id,
      user_id: authUserId,
      membership_role: 'student',
    },
    {
      onConflict: 'group_id,user_id',
      ignoreDuplicates: true,
    }
  );

if (memberInsertError) throw memberInsertError;
      setCreateNotice(`Group "${form.name.trim()}" created successfully. Share code ${createdGroup.join_code} with your faculty guide.`);
      setForm({ name: '', projectTitle: '', abstract: '', semester: '' });
      await loadMyGroup();
    } catch (createErr: any) {
      console.error('Create group error:', createErr);
      const detailedMessage = createErr?.message || createErr?.details || createErr?.hint || createErr?.error_description;
      setCreateError(detailedMessage ? String(detailedMessage) : 'Unable to create group. Check the browser console for details.');
    } finally {
      setCreating(false);
    }
  };

  
const joinGroup = async (event: React.FormEvent) => {
  event.preventDefault();
  setJoinError('');
  setJoinNotice('');

  const normalizedCode = joinCode.trim().toUpperCase();

  if (!normalizedCode) {
    setJoinError('Please enter a group code.');
    return;
  }

  setJoining(true);

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!authData.user || authData.user.id !== user.id) {
      throw new Error(
        'Your Supabase session does not match this account. Please log out and log in again.'
      );
    }

    // Students use the new student-only SQL function.
    // Faculty continue using the existing faculty invitation function.
    const { data, error: rpcError } =
      user.role === 'student'
        ? await supabase.rpc('join_group_with_code', {
            p_join_code: normalizedCode,
          })
        : await supabase.rpc('join_edi_group_with_code', {
            p_code: normalizedCode,
          });

    if (rpcError) throw rpcError;

    const joinedGroup = Array.isArray(data) ? data[0] : data;

    setJoinCode('');

    setJoinNotice(
      user.role === 'student'
        ? `You successfully joined ${joinedGroup?.joined_group_name || 'the group'} as a student member!`
        : `You successfully joined ${joinedGroup?.joined_group_name || 'the group'} as its faculty guide!`
    );

    await loadMyGroup(joinedGroup?.joined_group_id);
  } catch (joinErr: any) {
    console.error('Join group error:', joinErr);

    const detailedMessage =
      joinErr?.message ||
      joinErr?.details ||
      joinErr?.hint ||
      joinErr?.error_description;

    setJoinError(
      detailedMessage || 'Unable to join this group. Please check the group code.'
    );
  } finally {
    setJoining(false);
  }
};


  return (
    <div className="space-y-8">
      {error && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          {error}
        </p>
      )}

      {user.role === 'student' && !group && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="text-xl font-bold text-white">Create a new group</h3>

          <form onSubmit={createGroup} className="mt-5 space-y-3">
            <input
              required
              placeholder="Group name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white"
            />

            <input
              required
              placeholder="Project title"
              value={form.projectTitle}
              onChange={(e) => setForm({ ...form, projectTitle: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white"
            />

            <textarea
              placeholder="Project description"
              value={form.abstract}
              onChange={(e) => setForm({ ...form, abstract: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white"
            />

            <input
              required
              placeholder="Semester"
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-white"
            />

            {createError && (
              <p className="text-sm text-rose-300">{createError}</p>
            )}
            {createNotice && (
              <p className="text-sm text-emerald-300">{createNotice}</p>
            )}

            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create group'}
            </button>
          </form>
        </section>
      )}

      {(user.role === 'student' && !group || user.role === 'faculty') && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="text-xl font-bold text-white">
            Join an existing group
          </h3>

          <p className="mt-2 text-sm text-slate-400">
            Enter the group invitation code shared by the group leader.
          </p>

          <form onSubmit={joinGroup} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              required
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Enter group code"
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono uppercase text-white"
            />

            <button
              type="submit"
              disabled={joining || !joinCode.trim()}
              className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 disabled:opacity-50"
            >
              {joining ? 'Joining...' : 'Join group'}
            </button>
          </form>

          {joinError && (
            <p className="mt-3 text-sm text-rose-300">{joinError}</p>
          )}
          {joinNotice && (
            <p className="mt-3 text-sm text-emerald-300">{joinNotice}</p>
          )}
        </section>
      )}

      {user.role === 'faculty' && facultyGroups.length > 0 && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="text-xl font-bold text-white">Your guided groups</h3>
          <p className="mt-1 text-sm text-slate-400">Join and manage more than one project group.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {facultyGroups.map((facultyGroup) => (
              <button key={facultyGroup.id} type="button" onClick={() => void loadMyGroup(facultyGroup.id)} className={`rounded-xl border p-4 text-left ${selectedGroupId === facultyGroup.id ? 'border-sky-400 bg-sky-500/10' : 'border-slate-700 hover:border-sky-500/60'}`}>
                <p className="font-semibold text-white">{facultyGroup.name}</p>
                <p className="mt-1 text-sm text-slate-400">{facultyGroup.project_title || 'Project'}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <p className="text-slate-400">Loading your group...</p>
      ) : group ? (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-sky-300">
                Your group
              </p>
              <h3 className="mt-2 text-2xl font-bold text-white">
                {group.name}
              </h3>
              <p className="mt-2 text-sm text-slate-400">
                {group.project_title || 'Project'}
              </p>
            </div>

            {group.join_code && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4">
                <p className="text-xs text-sky-300">Group invitation code</p>
                <p className="mt-1 font-mono text-xl font-bold tracking-widest text-white">
                  {group.join_code}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(group.join_code);
                  }}
                  className="mt-2 text-xs text-sky-300 underline"
                >
                  Copy code
                </button>
              </div>
            )}
          </div>

          {group.abstract && (
            <p className="mt-4 text-sm text-slate-300">{group.abstract}</p>
          )}

          <div className="mt-6">
            <h4 className="mb-4 font-semibold text-white">
              Group members ({members.length})
            </h4>

            <div className="space-y-3">
              {members.map((member: any) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 p-4"
                >
                  <div>
                    <p className="font-medium text-white">
                      {member.profile?.full_name || 'EduBridge member'}
                    </p>
                    <p className="text-sm text-slate-400">
                      {member.profile?.email || ''}
                    </p>
                  </div>

                  <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs capitalize text-sky-300">
                    {member.membership_role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadMyGroup()}
            className="mt-6 rounded-xl border border-slate-700 px-4 py-2 text-sm text-white hover:border-sky-500"
          >
            Refresh group
          </button>
        </section>
      ) : null}
    </div>
  );
}


function FacultyOverviewPage({ state }: { state: AppState }) {
  const faculty = state.users.filter((user) => user.role === 'faculty');

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Institution directory</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Faculty overview</h3>
          </div>
          <span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{faculty.length} faculty members</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {faculty.map((member) => {
            const groups = state.groups.filter((group) => group.guideIds.includes(member.id));
            const pendingBookings = state.bookings.filter((booking) => booking.guideId === member.id && booking.status === 'pending').length;

            return (
              <article key={member.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-300">
                    <TeacherIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-semibold text-white">{member.fullName}</h4>
                    <p className="mt-1 text-sm text-slate-400">{member.department}</p>
                    <p className="mt-2 break-all text-sm text-slate-300">{member.email}</p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-slate-300">{member.profile}</p>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <MetricTile label="Guided groups" value={String(groups.length)} />
                  <MetricTile label="Pending bookings" value={String(pendingBookings)} />
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function ReportsPage({ state }: { state: AppState }) {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">Institutional reporting</h3>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <MetricTile label="Groups active" value={String(state.groups.length)} />
          <MetricTile label="Bookings this week" value={String(state.bookings.length)} />
          <MetricTile label="Submitted papers" value={String(state.papers.length)} />
        </div>
      </section>
    </div>
  );
}

function SettingsPage({ user }: { user: User }) {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">Account settings</h3>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <SettingRow label="Full name" value={user.fullName} />
          <SettingRow label="Department" value={user.department} />
          <SettingRow label="Email" value={user.email} />
          <SettingRow label="Role" value={user.role} />
        </div>
      </section>
    </div>
  );
}

function SemestersPage() {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">Semester planning</h3>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <MetricTile label="Semester" value="2026-27 Sem 2" />
          <MetricTile label="Proposal deadline" value="Oct 28" />
          <MetricTile label="Final review" value="Dec 09" />
        </div>
      </section>
    </div>
  );
}


function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-lg font-medium text-white">{value}</p>
    </div>
  );
}

export default App;
