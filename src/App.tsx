import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';
import SummaryCard from './components/SummaryCard';
import FeatureCard from './components/FeatureCard';
import MetricTile from './components/MetricTile';
import { extractPDFData } from './lib/pdfExtractor';
import { parseTimetableItems } from './lib/timetableParser';
import SmartTimetable from './pages/SmartTimetable';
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
  BookOpen,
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
  ExternalLink,
  UserRound,
  FolderKanban,
  Target,
  BookHeart,
  Newspaper,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  createAnnouncement,
  createBooking,
  createGroupInvitation,
  createGuideAvailability,
  createTask,
  loadState,
  markNotificationsRead,
  removeGuideAvailability,
  respondToGroupInvitation,
  saveState,
  updateBookingStatus,
} from './lib/store';
import type { AppState, User } from './types';

function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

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
    // If email confirmation is enabled, registration succeeds without a session.
    if (!data.session || !data.user) return null;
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
        else setMessage('Account created successfully! Check your college email to confirm your address, then sign in.');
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
          {mode === 'register' && <div className="animate-in fade-in slide-in-from-right-3 duration-300"><label className="mb-2 block text-sm text-slate-300">Full name</label><input required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} placeholder="Your full name" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>}
          <div><label className="mb-2 block text-sm text-slate-300">{isStudent ? 'College email' : 'Official college email'}</label><input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@college.edu" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
          {mode === 'register' && <div className="animate-in fade-in slide-in-from-right-3 duration-300"><label className="mb-2 block text-sm text-slate-300">Department</label><input required value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} placeholder="e.g. Computer Science" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>}
          {mode === 'register' && isStudent && <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-right-3 duration-300"><div><label className="mb-2 block text-sm text-slate-300">Year</label><select value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white"><option>First Year</option><option>Second Year</option><option>Third Year</option><option>Fourth Year</option></select></div><div><label className="mb-2 block text-sm text-slate-300">PRN</label><input required value={form.prn} onChange={e => setForm({ ...form, prn: e.target.value })} placeholder="Your PRN" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div></div>}
          <div><label className="mb-2 block text-sm text-slate-300">Password</label><input required type="password" minLength={6} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="At least 6 characters" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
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

    const navItems = useMemo(() => {
    if (user.role === 'student') {
        return [
        { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
        { label: 'Groups', path: '/groups', icon: Users },
        { label: 'Schedule', path: '/bookings', icon: CalendarDays },
        { label: 'Smart Timetable', path: '/smart-timetable', icon: CalendarDays },
        { label: 'Documents', path: '/documents', icon: FileText },
        { label: 'Research', path: '/research', icon: BookOpen },
        { label: 'Conferences', path: '/conferences', icon: Newspaper },
        { label: 'Tasks', path: '/tasks', icon: ClipboardList },
        { label: 'Meetings', path: '/meetings', icon: NotebookPen },
        { label: 'Notifications', path: '/notifications', icon: Bell },
        ];
    }

        if (user.role === 'faculty') {
        return [
            { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
            { label: 'Availability', path: '/bookings', icon: CalendarDays },
            { label: 'Groups', path: '/groups', icon: Users },
            { label: 'Documents', path: '/documents', icon: FileText },
            { label: 'Research', path: '/research', icon: BookOpen },
            { label: 'Meetings', path: '/meetings', icon: NotebookPen },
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
  const unreadNotifications = state.notifications.filter((item) => item.userId === user.id && !item.read).length;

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
    return <BookingPage user={user} state={state} refresh={refresh} />;
  }
  if (pathname === '/documents') {
    return <DocumentsPage user={user} state={state} refresh={refresh} />;
  }
  if (pathname === '/research') {
    return <ResearchPage user={user} state={state} />;
  }
  if (pathname === '/conferences') {
    return <ConferencePage state={state} />;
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
  return <SmartTimetable userId={user.id} />;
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
              .select('id, title, due_date, status, priority, milestone, assignee_id')
              .eq('group_id', membership.group_id)
              .neq('status', 'done');
            setOpenTasks((taskRows ?? []).length);
            setMyTasks((taskRows ?? []).slice(0, 4));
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
            <div key={label} className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
              <div className="mb-5 flex items-center justify-between">
                <span className="text-sm text-slate-400">{label}</span>
                <span className="rounded-xl bg-sky-500/10 p-2 text-sky-300"><Icon className="h-4 w-4" /></span>
              </div>
              <div className="text-3xl font-bold text-white">{value}</div>
            </div>
          ))}
        </section>
        {assignedGroups === 0 ? (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-8 text-center">
            <Users className="mx-auto mb-4 h-10 w-10 text-slate-500" />
            <h3 className="text-lg font-semibold text-white">No groups assigned yet</h3>
            <p className="mt-2 text-sm text-slate-400">Students will invite you as their project guide. You'll see your groups here once you accept an invitation.</p>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
            <h3 className="text-xl font-bold text-white mb-4">Your Groups</h3>
            <p className="text-slate-400 text-sm">Navigate to <span className="text-sky-300">Groups</span> in the sidebar to manage your assigned student groups.</p>
          </div>
        )}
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
          <div key={label} className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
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
        <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-xl font-bold text-white">Project pipeline</h3>
            <button onClick={refresh} className="rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500 hover:text-sky-300">Refresh</button>
          </div>
          {myTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <ClipboardList className="mb-3 h-8 w-8 text-slate-600" />
              <p className="text-slate-400 text-sm">No open tasks yet.</p>
              <p className="text-slate-500 text-xs mt-1">Tasks assigned to your group will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myTasks.map((task: any) => (
                <div key={task.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-white">{task.title}</p>
                      <p className="text-sm text-slate-400">Milestone: {task.milestone ?? '—'}</p>
                    </div>
                    <span className="rounded-full bg-sky-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-sky-300">{task.priority}</span>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                    <span>{task.due_date ?? '—'}</span>
                    <span className="rounded-full border border-slate-700 px-2 py-1">{task.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active group */}
        <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="mb-5 text-xl font-bold text-white">Active group</h3>
          {!myGroup ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Users className="mb-3 h-8 w-8 text-slate-600" />
              <p className="text-slate-400 text-sm">You're not in a group yet.</p>
              <p className="text-slate-500 text-xs mt-1">Create or join a group from the Groups section.</p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
                <p className="text-sm uppercase tracking-[0.2em] text-sky-300">{myGroup.name}</p>
                <h4 className="mt-2 text-xl font-bold text-white">{myGroup.project_title ?? myGroup.projectTitle ?? '—'}</h4>
                <p className="mt-3 text-sm text-slate-300">{myGroup.abstract ?? ''}</p>
              </div>
              <div className="mt-5 space-y-3 text-sm text-slate-300">
                <div className="flex items-center justify-between rounded-xl border border-slate-800 px-3 py-2">
                  <span>Assigned guide</span>
                  <span className="font-medium text-white">{guideName || 'Not assigned'}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-800 px-3 py-2">
                  <span>Group members</span>
                  <span className="font-medium text-white">{groupMembers.filter((m: any) => m.role === 'student').length}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-800 px-3 py-2">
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

function BookingPage({ user, state, refresh }: { user: User; state: AppState; refresh: () => void }) {
  const faculty = state.users.filter((person) => person.role === 'faculty');
  const assignedGuideId = state.groups
    .find((group) => group.memberIds.includes(user.id))
    ?.guideIds.find((guideId) => faculty.some((person) => person.id === guideId));
  const [selectedGuideId, setSelectedGuideId] = useState(assignedGuideId ?? faculty[0]?.id ?? '');
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [purpose, setPurpose] = useState('Prototype review');
  const [agenda, setAgenda] = useState('Review the latest project progress and agree on next steps.');
  const [requestError, setRequestError] = useState('');
  const [requestNotice, setRequestNotice] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityNotice, setAvailabilityNotice] = useState('');
  const [isUploadingTimetable, setIsUploadingTimetable] = useState(false);
  const canBook = user.role === 'student';
  const activeBookingStatuses = ['pending', 'confirmed', 'reschedule_requested'];
  const selectedGuide = faculty.find((person) => person.id === selectedGuideId);
  // Show only the upcoming Monday-Saturday availability week.
  const availabilityWeekStart = new Date();
  availabilityWeekStart.setHours(0, 0, 0, 0);
  const currentDay = availabilityWeekStart.getDay();
  const daysUntilMonday = currentDay === 0 ? 1 : currentDay === 1 ? 0 : 8 - currentDay;
  availabilityWeekStart.setDate(availabilityWeekStart.getDate() + daysUntilMonday);
  const availabilityWeekEnd = new Date(availabilityWeekStart);
  availabilityWeekEnd.setDate(availabilityWeekStart.getDate() + 5);
  const availabilityWeekStartString = availabilityWeekStart.toISOString().slice(0, 10);
  const availabilityWeekEndString = availabilityWeekEnd.toISOString().slice(0, 10);
  const availableSlots = state.guideAvailability
    .filter((slot) => {
      const occupied = state.bookings.some((booking) =>
        booking.guideId === slot.guideId &&
        booking.date === slot.date &&
        activeBookingStatuses.includes(booking.status) &&
        booking.start < slot.end &&
        slot.start < booking.end,
      );
      return slot.guideId === selectedGuideId &&
        slot.date >= availabilityWeekStartString &&
        slot.date <= availabilityWeekEndString &&
        new Date(`${slot.date}T00:00:00`).getDay() !== 0 &&
        !occupied;
    })
    .sort((first, second) => `${first.date}${first.start}`.localeCompare(`${second.date}${second.start}`));
  const selectedSlot = availableSlots.find((slot) => slot.id === selectedSlotId);
  const requests = state.bookings
    .filter((booking) => user.role === 'student'
      ? booking.studentId === user.id
      : user.role === 'faculty'
        ? booking.guideId === user.id
        : true)
    .sort((first, second) => `${second.date}${second.start}`.localeCompare(`${first.date}${first.start}`));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canBook || !selectedGuide || !selectedSlot) {
      setRequestError('Choose a guide and one of their available times before requesting a meeting.');
      return;
    }
    if (!purpose.trim() || !agenda.trim()) {
      setRequestError('Enter a meeting purpose and agenda.');
      return;
    }
    try {
      createBooking({
        groupId: state.groups.find((group) => group.memberIds.includes(user.id))?.id ?? state.groups[0]?.id ?? 'g-edu-01',
        studentId: user.id,
        guideId: selectedGuide.id,
        date: selectedSlot.date,
        start: selectedSlot.start,
        end: selectedSlot.end,
        purpose: purpose.trim(),
        agenda: agenda.trim(),
      });
      refresh();
      setSelectedSlotId('');
      setRequestError('');
      setRequestNotice('Your meeting request has been sent to the selected guide.');
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'Unable to create booking.');
    }
  };

  const toMinutes = (time: string) => {
    const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) throw new Error(`Could not understand timetable time: ${time}`);
    let hour = Number(match[1]) % 12;
    if (match[3].toUpperCase() === 'PM') hour += 12;
    return hour * 60 + Number(match[2]);
  };
  const to24Hour = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const handleTimetableUpload = async (
  event: React.ChangeEvent<HTMLInputElement>
) => {
  const input = event.currentTarget;
  const file = input.files?.[0];

  if (!file) return;

  setAvailabilityError('');
  setAvailabilityNotice('');
  setIsUploadingTimetable(true);

  try {
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      throw new Error('Please upload a PDF timetable.');
    }

    const pdfData = await extractPDFData(file);
    const parsed = parseTimetableItems(pdfData.items);

    if (!parsed.freeSlots || parsed.freeSlots.length === 0) {
      throw new Error(
        'No free periods detected. Please upload a timetable containing clearly labelled days and time periods.'
      );
    }

    const meetingDuration = 45;

    const weekdayNames = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ];

    const toMinutes = (time: string) => {
      const match = time.match(
        /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i
      );

      if (!match) {
        throw new Error(`Invalid time format: ${time}`);
      }

      let hour = Number(match[1]) % 12;

      if (match[3].toUpperCase() === 'PM') {
        hour += 12;
      }

      return hour * 60 + Number(match[2]);
    };

    const to24Hour = (minutes: number) =>
      `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(
        minutes % 60
      ).padStart(2, '0')}`;

    /*
     * STEP 1:
     * Merge overlapping and consecutive free periods for each weekday.
     */

    const freePeriodsByDay: Record<
      string,
      { start: number; end: number }[]
    > = {};

    for (const slot of parsed.freeSlots) {
      const start = toMinutes(slot.start);
      const end = toMinutes(slot.end);

      if (end <= start) continue;

      if (!freePeriodsByDay[slot.day]) {
        freePeriodsByDay[slot.day] = [];
      }

      freePeriodsByDay[slot.day].push({
        start,
        end,
      });
    }

    for (const day of Object.keys(freePeriodsByDay)) {
      const periods = freePeriodsByDay[day].sort(
        (a, b) => a.start - b.start
      );

      const merged: { start: number; end: number }[] = [];

      for (const period of periods) {
        const previous = merged[merged.length - 1];

        if (previous && period.start <= previous.end) {
          previous.end = Math.max(previous.end, period.end);
        } else {
          merged.push({ ...period });
        }
      }

      freePeriodsByDay[day] = merged;
    }

    /*
 * STEP 2:
 * Generate meeting slots for Monday to Saturday
 * of the current/upcoming week only.
 */

const today = new Date();
today.setHours(0, 0, 0, 0);

const generated: {
  date: string;
  start: string;
  end: string;
}[] = [];

// Publish the upcoming Monday-Saturday week (never Sunday).
const weekStart = new Date(today);
const dayOfWeek = today.getDay();
const daysUntilNextMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
weekStart.setDate(today.getDate() + daysUntilNextMonday);

for (let offset = 0; offset < 6; offset++) {
  const date = new Date(weekStart);
  date.setDate(weekStart.getDate() + offset);
  const dayName = weekdayNames[date.getDay()];
  if (dayName === 'Sunday') continue;

  const periods = freePeriodsByDay[dayName] ?? [];
  if (!periods.length) continue;

  const dateString = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

  for (const period of periods) {
    for (let start = period.start; start + meetingDuration <= period.end; start += meetingDuration) {
      generated.push({ date: dateString, start: to24Hour(start), end: to24Hour(start + meetingDuration) });
    }
  }
}

    /*
     * STEP 3:
     * Remove exact duplicates from the generated list.
     */

    const uniqueGenerated = Array.from(
      new Map(
        generated.map((slot) => [
          `${slot.date}|${slot.start}|${slot.end}`,
          slot,
        ])
      ).values()
    );

    if (!uniqueGenerated.length) {
      throw new Error(
        'The timetable was read, but no 45-minute meeting slots could be generated.'
      );
    }

    /*
     * STEP 4:
     * Remove the guide's old future availability,
     * but preserve slots that have meeting requests.
     */

      const currentState = loadState();

  // Ensure the authenticated Supabase faculty account exists
  // in EduBridge's local store as well.
  const localGuide = currentState.users.find(
    (storedUser) => storedUser.id === user.id
  );

  if (!localGuide) {
    currentState.users.push({
      ...user,
      password: '',
      role: 'faculty',
    });

    saveState(currentState);
  }

    const todayString = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');

    const removableSlots = currentState.guideAvailability.filter(
      (slot) => {
        if (slot.guideId !== user.id) return false;
        if (slot.date < todayString) return false;

        const hasBooking = currentState.bookings.some(
          (booking) =>
            booking.guideId === user.id &&
            booking.date === slot.date &&
            activeBookingStatuses.includes(booking.status) &&
            booking.start < slot.end &&
            slot.start < booking.end
        );

        return !hasBooking;
      }
    );

    // Remove old unbooked future slots in one state update. This avoids
    // stale IDs causing "availability slot could not be found" errors.
    currentState.guideAvailability = currentState.guideAvailability.filter(
      (slot) => !removableSlots.some((removable) => removable.id === slot.id)
    );
    saveState(currentState);

    /*
     * STEP 5:
     * Publish slots, preserving existing bookings.
     */

    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const slot of uniqueGenerated) {
      const latestState = loadState();

      const hasBooking = latestState.bookings.some(
        (booking) =>
          booking.guideId === user.id &&
          booking.date === slot.date &&
          activeBookingStatuses.includes(booking.status) &&
          booking.start < slot.end &&
          slot.start < booking.end
      );

      if (hasBooking) {
        skipped++;
        continue;
      }

      const alreadyExists = latestState.guideAvailability.some(
        (existing) =>
          existing.guideId === user.id &&
          existing.date === slot.date &&
          existing.start === slot.start &&
          existing.end === slot.end
      );

      if (alreadyExists) {
        skipped++;
        continue;
      }

      try {
        createGuideAvailability({
          guideId: user.id,
          ...slot,
        });

        created++;
      } catch (error) {
        skipped++;

        if (errors.length < 5) {
          errors.push(
            error instanceof Error
              ? error.message
              : String(error)
          );
        }
      }
    }

    refresh();

    setAvailabilityNotice(
      `Timetable processed successfully. ${created} meeting slots published for the upcoming Monday–Saturday week. ${
        skipped > 0 ? `${skipped} slots skipped.` : ''
      } ${
        errors.length
          ? `Errors: ${errors.join(' | ')}`
          : ''
      }`
    );

  } catch (error) {
    setAvailabilityError(
      error instanceof Error
        ? error.message
        : 'Unable to process timetable PDF.'
    );
  } finally {
    setIsUploadingTimetable(false);
    input.value = '';
  }
};

  const handleRemoveAvailability = (slotId: string) => {
    try {
      removeGuideAvailability(slotId, user.id);
      setAvailabilityError('');
      setAvailabilityNotice('Availability removed.');
      refresh();
    } catch (error) {
      setAvailabilityError(error instanceof Error ? error.message : 'Unable to remove availability.');
    }
  };

  return (
    <div className="space-y-8">
      {canBook ? (
        <>
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
            <div className="mb-6">
              <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Step 1 · Select your guide</p>
              <h3 className="mt-2 text-2xl font-bold text-white">Find a faculty guide</h3>
              <p className="mt-2 text-sm text-slate-400">Choose a guide to see only the meeting times they have published as available.</p>
            </div>
            {faculty.length ? (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <div>
                  <label htmlFor="guide-select" className="mb-2 block text-sm text-slate-300">Faculty guide</label>
                  <select id="guide-select" value={selectedGuideId} onChange={(event) => { setSelectedGuideId(event.target.value); setSelectedSlotId(''); setRequestNotice(''); }} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
                    {faculty.map((guide) => <option key={guide.id} value={guide.id}>{guide.fullName} · {guide.department}</option>)}
                  </select>
                  {selectedGuide ? <div className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/5 p-4"><p className="font-semibold text-white">{selectedGuide.fullName}</p><p className="mt-1 text-sm text-sky-300">{selectedGuide.department}</p><p className="mt-3 text-sm leading-6 text-slate-300">{selectedGuide.profile}</p></div> : null}
                </div>
                <div>
                  <div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.2em] text-sky-300">Step 2 · Check availability</p><h4 className="mt-1 text-lg font-semibold text-white">Open meeting times</h4></div><span className="text-xs text-slate-400">{availableSlots.length} available</span></div>
                  {availableSlots.length ? <div className="grid gap-3 sm:grid-cols-2">{availableSlots.map((slot) => { const selected = selectedSlotId === slot.id; return <button key={slot.id} type="button" aria-pressed={selected} onClick={() => { setSelectedSlotId(slot.id); setRequestError(''); setRequestNotice(''); }} className={`rounded-2xl border p-4 text-left transition ${selected ? 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/40' : 'border-slate-800 bg-slate-950/60 hover:border-sky-500/50'}`}><span className="block text-sm font-semibold text-white">{new Date(`${slot.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className="mt-1 block text-sm text-slate-300">{slot.start}–{slot.end}</span><span className={`mt-3 inline-flex rounded-full px-2 py-1 text-xs ${selected ? 'bg-sky-500 text-slate-950' : 'bg-emerald-500/10 text-emerald-300'}`}>{selected ? 'Selected' : 'Available'}</span></button>; })}</div> : <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-sm text-slate-400">This guide has no open times published right now. Select another guide or check again later.</div>}
                </div>
              </div>
            ) : <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">No faculty guides are available to select yet.</div>}
          </section>
          <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6"><div className="mb-5"><p className="text-xs uppercase tracking-[0.25em] text-sky-300">Step 3 · Send a request</p><h3 className="mt-2 text-xl font-bold text-white">Request to meet your guide</h3></div><form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2"><div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm"><p className="text-slate-400">Selected guide</p><p className="mt-1 font-medium text-white">{selectedGuide?.fullName ?? 'Choose a guide above'}</p></div><div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm"><p className="text-slate-400">Selected time</p><p className="mt-1 font-medium text-white">{selectedSlot ? `${selectedSlot.date} · ${selectedSlot.start}–${selectedSlot.end}` : 'Choose an available time above'}</p></div><div className="md:col-span-2"><label htmlFor="meeting-purpose" className="mb-2 block text-sm text-slate-300">Meeting purpose</label><input id="meeting-purpose" required value={purpose} onChange={(event) => setPurpose(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" /></div><div className="md:col-span-2"><label htmlFor="meeting-agenda" className="mb-2 block text-sm text-slate-300">Agenda for your guide</label><textarea id="meeting-agenda" required value={agenda} onChange={(event) => setAgenda(event.target.value)} rows={3} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" /></div>{requestError ? <p role="alert" className="md:col-span-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{requestError}</p> : null}{requestNotice ? <p role="status" className="md:col-span-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{requestNotice}</p> : null}<button type="submit" disabled={!selectedSlot || !selectedGuide} className="md:col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"><CalendarDays className="h-4 w-4" />Send meeting request</button></form></section>
        </>
      ) : user.role === 'faculty' ? (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="mb-5"><p className="text-xs uppercase tracking-[0.25em] text-sky-300">Guide availability</p><h3 className="mt-2 text-2xl font-bold text-white">Upload your timetable</h3><p className="mt-2 text-sm text-slate-400">Upload your weekly timetable PDF. EduBridge will detect your free periods and publish 45-minute meeting slots for the upcoming Monday–Saturday week. Your timetable refreshes when you upload it again.</p></div>
          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 p-5"><label htmlFor="faculty-timetable-pdf" className="mb-3 block text-sm font-medium text-slate-200">Faculty timetable PDF</label><input id="faculty-timetable-pdf" type="file" accept=".pdf,application/pdf" onChange={handleTimetableUpload} disabled={isUploadingTimetable} className="block w-full text-sm text-slate-300 file:mr-4 file:rounded-xl file:border-0 file:bg-sky-500 file:px-4 file:py-2 file:font-semibold file:text-slate-950 hover:file:bg-sky-400 disabled:opacity-60" />{isUploadingTimetable ? <p className="mt-3 text-sm text-sky-300">Reading timetable and generating availability…</p> : null}</div>
          {availabilityError ? <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{availabilityError}</p> : null}{availabilityNotice ? <p role="status" className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{availabilityNotice}</p> : null}
          <div className="mt-6 space-y-4">
            {(() => {
              const facultySlots = state.guideAvailability
                .filter((slot) =>
                  slot.guideId === user.id &&
                  slot.date >= availabilityWeekStartString &&
                  slot.date <= availabilityWeekEndString &&
                  new Date(`${slot.date}T00:00:00`).getDay() !== 0
                )
                .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
              const byDate = new Map<string, typeof facultySlots>();
              facultySlots.forEach((slot) => {
                const daySlots = byDate.get(slot.date) ?? [];
                daySlots.push(slot);
                byDate.set(slot.date, daySlots);
              });
              return byDate.size ? Array.from(byDate.entries()).map(([date, daySlots]) => (
                <div key={date} className="rounded-2xl border border-slate-800 bg-slate-950/50 p-4">
                  <h4 className="mb-3 font-semibold text-white">{new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</h4>
                  <div className="flex flex-wrap gap-2">
                    {daySlots.map((slot) => {
                      const occupied = state.bookings.some((booking) => booking.guideId === user.id && booking.date === slot.date && activeBookingStatuses.includes(booking.status) && booking.start < slot.end && slot.start < booking.end);
                      return <div key={slot.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${occupied ? 'border-amber-500/30 bg-amber-500/5' : 'border-emerald-500/20 bg-emerald-500/5'}`}>
                        <span className="text-sm text-white">{slot.start}–{slot.end}</span>
                        <span className={`text-xs ${occupied ? 'text-amber-300' : 'text-emerald-300'}`}>{occupied ? 'Booked' : 'Open'}</span>
                        <button type="button" disabled={occupied} onClick={() => handleRemoveAvailability(slot.id)} className="text-xs text-slate-400 hover:text-rose-300 disabled:opacity-40" aria-label={`Remove ${slot.start} slot`}>×</button>
                      </div>;
                    })}
                  </div>
                </div>
              )) : <p className="rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">No availability published for the upcoming week. Upload your timetable to generate blocks.</p>;
            })()}
          </div>
        </section>
      ) : null}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6"><div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.25em] text-sky-300">{canBook ? 'Your schedule' : 'Meeting management'}</p><h3 className="mt-2 text-2xl font-bold text-white">{canBook ? 'Your meeting requests' : 'Meeting request queue'}</h3></div><span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{requests.length} total</span></div><div className="space-y-3">{requests.length ? requests.map((booking) => {const guideName = state.users.find((person) => person.id === booking.guideId)?.fullName ?? 'Faculty guide';const studentName = state.users.find((person) => person.id === booking.studentId)?.fullName ?? 'Student';const canReview = user.role !== 'student' && booking.status === 'pending';return <div key={booking.id} className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4 md:flex-row md:items-center md:justify-between"><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-white">{booking.purpose}</p><span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-300">{booking.status.replace('_', ' ')}</span></div><p className="mt-2 text-sm text-slate-300">{booking.date} · {booking.start}–{booking.end}</p><p className="mt-1 text-sm text-slate-400">{canBook ? `Guide: ${guideName}` : `Student: ${studentName}`}</p><p className="mt-2 text-sm text-slate-400">{booking.agenda}</p></div>{canReview ? <div className="flex shrink-0 gap-2"><button type="button" onClick={() => { updateBookingStatus(booking.id, 'confirmed'); refresh(); }} className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-medium text-slate-950">Approve</button><button type="button" onClick={() => { updateBookingStatus(booking.id, 'rejected'); refresh(); }} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200">Reject</button></div> : null}</div>;}) : <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">{canBook ? 'You have not sent any meeting requests yet.' : 'There are no meeting requests to review.'}</div>}</div></section>
    </div>
  );
}
function DocumentsPage({ user, state, refresh }: { user: User; state: AppState; refresh: () => void }) {
  const [draft, setDraft] = useState({ title: 'Project charter', category: 'Project Proposal', description: 'Latest milestone submission and review notes.' });

  const addDocument = (event: React.FormEvent) => {
    event.preventDefault();

    const next = {
      id: `d-${Date.now()}`,
      groupId: state.groups[0]?.id ?? 'g-edu-01',
      title: draft.title,
      category: draft.category,
      uploadedBy: user.id,
      size: '1.2 MB',
      updatedAt: new Date().toISOString().slice(0, 10),
      status: 'submitted' as const,
      description: draft.description,
    };

    state.documents.unshift(next);
    saveState(state);
    refresh();
    setDraft({ title: '', category: 'Project Proposal', description: '' });
  };

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Repository</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Project documents</h3>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300">
            <FileUp className="h-4 w-4" />
            Private storage
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {state.documents.map((document) => (
            <div key={document.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-white">{document.title}</p>
                <span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] text-slate-300">{document.status}</span>
              </div>
              <p className="mt-2 text-sm text-slate-400">{document.category}</p>
              <p className="mt-2 text-sm text-slate-300">{document.description}</p>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                <span>{document.size}</span>
                <span>{document.updatedAt}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">Upload new document</h3>
        <form onSubmit={addDocument} className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm text-slate-300">Title</label>
            <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" />
          </div>
          <div>
            <label className="mb-2 block text-sm text-slate-300">Category</label>
            <select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
              <option>Project Proposal</option>
              <option>Literature Review</option>
              <option>Methodology</option>
              <option>Presentation</option>
              <option>Final Report</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm text-slate-300">Description</label>
            <textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={4} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" />
          </div>
          <button type="submit" className="md:col-span-2 rounded-xl bg-sky-500 px-4 py-3 font-medium text-slate-950 hover:bg-sky-400">Save document metadata</button>
        </form>
      </section>
    </div>
  );
}

function ResearchPage({ user, state }: { user: User; state: AppState }) {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Research workspace</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Literature review manager</h3>
          </div>
          <button className="inline-flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-sky-500"><Search className="h-4 w-4" /> Search sources</button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {state.papers.map((paper) => (
            <div key={paper.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-white">{paper.title}</p>
                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-sky-300">{paper.status}</span>
              </div>
              <p className="mt-3 text-sm text-slate-400">{paper.authors} · {paper.venue} ({paper.year})</p>
              <p className="mt-2 text-sm text-slate-300">Relevance: {paper.relevance}%</p>
              <p className="mt-3 text-sm text-slate-300">{paper.notes}</p>
              <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                <span>DOI {paper.doi}</span>
                <span>{paper.topic}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ConferencePage({ state }: { state: AppState }) {
  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Publications</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Conference tracker</h3>
          </div>
          <div className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">Verified sources only</div>
        </div>

        <div className="space-y-4">
          {state.conferences.map((conference) => (
            <div key={conference.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row">
                <div>
                  <p className="text-lg font-semibold text-white">{conference.name}</p>
                  <p className="text-sm text-slate-400">{conference.topic} · {conference.date}</p>
                </div>
                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-sky-300">{conference.status}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-300">
                <span>Deadline: {conference.deadline}</span>
                <span>Fee: {conference.fee}</span>
                <span>Source verified: {conference.verified ? 'yes' : 'pending'}</span>
              </div>
              <a href={conference.website} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm text-sky-300 hover:text-sky-200">
                Visit official page <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function TasksPage({ user, state, refresh }: { user: User; state: AppState; refresh: () => void }) {
  const group = state.groups.find((item) => item.memberIds.includes(user.id));
  const groupMembers = group ? state.users.filter((member) => group.memberIds.includes(member.id)) : [user];
  const [taskForm, setTaskForm] = useState({ title: '', assigneeId: user.id, dueDate: '2026-10-28', priority: 'medium', milestone: 'Prototype' });
  const visibleTasks = group
    ? state.tasks.filter((task) => task.groupId === group.id)
    : state.tasks.filter((task) => task.assigneeId === user.id);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    createTask({
      title: taskForm.title,
      assigneeId: taskForm.assigneeId,
      dueDate: taskForm.dueDate,
      priority: taskForm.priority as 'low' | 'medium' | 'high',
      milestone: taskForm.milestone,
      groupId: group?.id ?? state.groups[0]?.id ?? 'g-edu-01',
    });
    refresh();
    setTaskForm({ title: '', assigneeId: user.id, dueDate: '2026-10-28', priority: 'medium', milestone: 'Prototype' });
  };

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">{group ? `${group.name} team task planner` : 'Task planner'}</h3>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {['todo', 'in_progress', 'review', 'done'].map((status) => (
            <div key={status} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-semibold text-white">{status.replace('_', ' ')}</p>
                <span className="text-xs text-slate-400">{visibleTasks.filter((task) => task.status === status).length}</span>
              </div>
              <div className="space-y-3">
                {visibleTasks
                  .filter((task) => task.status === status)
                  .map((task) => (
                    <div key={task.id} className="rounded-xl border border-slate-800 bg-slate-900 p-3">
                      <p className="font-medium text-white">{task.title}</p>
                      <p className="mt-1 text-xs text-slate-400">Due {task.dueDate}</p>
                      <p className="mt-1 text-xs text-slate-400">Assigned to {groupMembers.find((member) => member.id === task.assigneeId)?.fullName ?? 'Team member'}</p>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <h3 className="text-xl font-bold text-white">Create task</h3>
        <form onSubmit={handleSubmit} className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm text-slate-300">Task title</label>
            <input value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" />
          </div>
          <div>
            <label className="mb-2 block text-sm text-slate-300">Due date</label>
            <input value={taskForm.dueDate} type="date" onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" />
          </div>
          <div>
            <label className="mb-2 block text-sm text-slate-300">Assign to teammate</label>
            <select value={taskForm.assigneeId} onChange={(event) => setTaskForm({ ...taskForm, assigneeId: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
              {groupMembers.map((member) => <option key={member.id} value={member.id}>{member.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm text-slate-300">Priority</label>
            <select value={taskForm.priority} onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm text-slate-300">Milestone</label>
            <input value={taskForm.milestone} onChange={(event) => setTaskForm({ ...taskForm, milestone: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" />
          </div>
          <button type="submit" className="md:col-span-2 rounded-xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 hover:bg-sky-400">Add task</button>
        </form>
      </section>
    </div>
  );
}

function MeetingsPage({ user }: { user: User; state: AppState }) {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    const fetchBookings = async () => {
      setLoading(true);
      try {
        const col = user.role === 'faculty' ? 'guide_id' : 'student_id';
        const { data } = await supabase
          .from('bookings')
          .select('*')
          .eq(col, user.id)
          .order('date', { ascending: false });
        setBookings(data ?? []);
      } catch (err) {
        console.error('MeetingsPage fetch error:', err);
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
                    <p className="mt-1 text-sm text-slate-400">{b.date} · {b.start}–{b.end}</p>
                    {b.agenda && <p className="mt-2 text-sm text-slate-300">{b.agenda}</p>}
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

function NotificationsPage({ user, state }: { user: User; state: AppState }) {
  useEffect(() => {
    markNotificationsRead(user.id);
  }, [user.id]);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Inbox</p>
            <h3 className="mt-2 text-2xl font-bold text-white">Notifications</h3>
          </div>
          <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs text-sky-300">{state.notifications.filter((item) => item.userId === user.id).length} total</span>
        </div>

        <div className="space-y-3">
          {state.notifications
            .filter((item) => item.userId === user.id)
            .map((notification) => (
              <div key={notification.id} className={`rounded-2xl border p-4 ${notification.read ? 'border-slate-800 bg-slate-950/60' : 'border-sky-500/30 bg-sky-500/5'}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-white">{notification.title}</p>
                  {!notification.read ? <span className="rounded-full bg-sky-500 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-slate-950">New</span> : null}
                </div>
                <p className="mt-2 text-sm text-slate-300">{notification.body}</p>
                <p className="mt-3 text-xs text-slate-400">{notification.createdAt}</p>
              </div>
            ))}
        </div>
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

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;
    setPosting(true);
    setPostError('');
    try {
      if (supabase) {
        const { error: insertErr } = await supabase.from('announcements').insert({
          title: body.trim().slice(0, 80),
          body: body.trim(),
          created_by: user.id,
        });
        if (insertErr) throw insertErr;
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
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => <div key={n} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 animate-pulse h-20" />)}
          </div>
        ) : announcements.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Bell className="mb-3 h-10 w-10 text-slate-600" />
            <p className="text-slate-400">No announcements yet.</p>
            <p className="mt-1 text-xs text-slate-500">Faculty can publish announcements for their groups here.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {announcements.map((announcement: any) => (
              <div key={announcement.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-lg font-semibold text-white">{announcement.title}</p>
                <p className="mt-2 text-sm text-slate-300">{announcement.body}</p>
                <p className="mt-3 text-xs text-slate-400">{announcement.created_at ? new Date(announcement.created_at).toLocaleString() : ''}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {(user.role === 'faculty' || user.role === 'admin') && (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <h3 className="text-xl font-bold text-white">Publish announcement</h3>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={4} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white" placeholder="Share institutional guidance, review reminders, or policy updates." />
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

  const loadMyGroup = async () => {
    setLoading(true);
    setError('');
    try {
      if (user.role === 'admin') {
        setGroup(null);
        setMembers([]);
        return;
      }
      const membershipRole = user.role === 'faculty' ? 'guide' : 'student';
      const { data: membership, error: membershipError } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('membership_role', membershipRole)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) {
        setGroup(null);
        setMembers([]);
        return;
      }

      const { data: groupData, error: groupError } = await supabase
        .from('edi_groups')
        .select('*')
        .eq('id', membership.group_id)
        .single();
      if (groupError) throw groupError;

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
      setJoinError('Enter the group code shared by your student team.');
      return;
    }

    setJoining(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== user.id) {
        throw new Error('Your Supabase session does not match this account. Please log out and log in again.');
      }

      const { data, error: joinError } = await supabase.rpc('join_edi_group_with_code', {
        p_code: normalizedCode,
      });
      if (joinError) throw joinError;
      const joinedGroup = Array.isArray(data) ? data[0] : data;
      setJoinCode('');
      setJoinNotice(`You joined ${joinedGroup?.joined_group_name || 'the student group'} as its faculty guide.`);
      await loadMyGroup();
    } catch (joinErr: any) {
      console.error('Join group error:', joinErr);
      const detailedMessage = joinErr?.message || joinErr?.details || joinErr?.hint || joinErr?.error_description;
      setJoinError(detailedMessage ? String(detailedMessage) : 'Unable to join this group. Check the browser console for details.');
    } finally {
      setJoining(false);
    }
  };

  const copyJoinCode = async () => {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(group.join_code);
    } catch (clipboardError) {
      console.error('Could not copy group code:', clipboardError);
      setCopyError('Clipboard access is unavailable. Select and copy the code manually.');
    }
  };

  const isLeader = group?.leader_id === user.id;
  const studentMembers = members.filter((member) => member.membership_role === 'student');
  const leader = members.find((member) => member.user_id === group?.leader_id);

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Groups · Supabase connected</p>
            <h3 className="mt-2 text-2xl font-bold text-white">My academic team</h3>
            <p className="mt-2 text-sm text-slate-400">{user.role === 'faculty' ? 'Join your students’ group with their invite code.' : 'Your group and membership are loaded from the database.'}</p>
          </div>
          <button type="button" onClick={() => void loadMyGroup()} disabled={loading} className="rounded-full border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:border-sky-500 hover:text-sky-300 disabled:opacity-50">
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-8 text-center text-slate-400">Loading your group…</div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-200"><p className="font-semibold">We couldn't load your group.</p><p className="mt-2">{error}</p><button type="button" onClick={() => void loadMyGroup()} className="mt-4 rounded-lg border border-rose-400/30 px-3 py-2 hover:bg-rose-500/10">Try again</button></div>
        ) : !group ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-8 text-center">
            <Users className="mx-auto h-10 w-10 text-sky-300" />
            <h4 className="mt-4 text-lg font-semibold text-white">You're not in a group yet</h4>
            <p className="mt-2 text-sm text-slate-400">{user.role === 'faculty' ? 'Enter the code shared by your student team to connect to their group.' : 'Create your team below or accept an invitation when you receive one.'}</p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs uppercase tracking-[0.18em] text-sky-300">{group.status || 'Active'}</span><span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{studentMembers.length}/6 students</span></div>
              <h4 className="mt-4 text-2xl font-bold text-white">{group.name}</h4><p className="mt-2 text-lg text-sky-200">{group.project_title || 'Project title not added yet'}</p><p className="mt-4 text-sm leading-6 text-slate-300">{group.abstract || 'Your group has not added a project abstract yet.'}</p>
              <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-400">{group.semester ? <span className="rounded-full border border-slate-700 px-3 py-1">Semester: {group.semester}</span> : null}{isLeader ? <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">You are the group leader</span> : null}</div>
              {user.role === 'student' && isLeader ? (
                <div className="mt-5 rounded-xl border border-sky-500/20 bg-slate-950/50 p-4">
                  <p className="text-sm font-semibold text-white">Invite your faculty guide</p>
                  <p className="mt-1 text-xs text-slate-400">Share this code with your teacher. They can enter it from their own faculty account.</p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <code className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 font-mono text-lg tracking-[0.2em] text-sky-200">{group.join_code || 'Code unavailable'}</code>
                    <button type="button" onClick={() => void copyJoinCode()} disabled={!group.join_code} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:border-sky-500 disabled:opacity-50">
                      <Copy className="h-4 w-4" /> Copy code
                    </button>
                  </div>
                  {copyError ? <p className="mt-2 text-xs text-rose-300">{copyError}</p> : null}
                </div>
              ) : null}
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5"><h4 className="font-semibold text-white">Team details</h4><div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 px-3 py-3"><span className="text-slate-400">Group leader</span><span className="text-right font-medium text-white">{leader?.profile?.full_name || (isLeader ? user.fullName : 'Not found')}</span></div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 px-3 py-3"><span className="text-slate-400">Students</span><span className="font-medium text-white">{studentMembers.length} / 6</span></div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 px-3 py-3"><span className="text-slate-400">Faculty guide</span><span className="font-medium text-white">{members.filter((member) => member.membership_role === 'guide').map((member) => member.profile?.full_name || 'Faculty').join(', ') || 'Not assigned'}</span></div>
            </div></div>
          </div>
        )}
      </section>

      {!loading && !error && !group && user.role === 'student' ? (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Create a team</p><h3 className="mt-2 text-2xl font-bold text-white">Start your EDI project group</h3><p className="mt-2 text-sm text-slate-400">You will automatically become the group leader. You can invite students after creating the team.</p>
          {createError ? <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{createError}</div> : null}
          {createNotice ? <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{createNotice}</div> : null}
          <form onSubmit={createGroup} className="mt-5 grid gap-4 md:grid-cols-2">
            <div><label className="mb-2 block text-sm text-slate-300">Group name *</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Team Innovators" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
            <div><label className="mb-2 block text-sm text-slate-300">Project title *</label><input value={form.projectTitle} onChange={(e) => setForm({ ...form, projectTitle: e.target.value })} placeholder="Your EDI project title" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
            <div><label className="mb-2 block text-sm text-slate-300">Semester *</label><input value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} placeholder="e.g. 2026-27 Semester 1" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
            <div className="md:col-span-2"><label className="mb-2 block text-sm text-slate-300">Project abstract (optional)</label><textarea value={form.abstract} onChange={(e) => setForm({ ...form, abstract: e.target.value })} rows={3} placeholder="Briefly describe your project idea…" className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-sky-500" /></div>
            <div className="md:col-span-2"><button type="submit" disabled={creating} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"><Plus className="h-4 w-4" />{creating ? 'Creating group…' : 'Create group'}</button></div>
          </form>
        </section>
      ) : null}

      {user.role === 'faculty' ? (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6">
          <p className="text-xs uppercase tracking-[0.25em] text-sky-300">Connect to a student team</p>
          <h3 className="mt-2 text-2xl font-bold text-white">Join a group with a code</h3>
          <p className="mt-2 text-sm text-slate-400">Ask the group leader for their invite code. Joining links your faculty account to the same group and its members.</p>
          {joinError ? <div role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{joinError}</div> : null}
          {joinNotice ? <div role="status" className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{joinNotice}</div> : null}
          <form onSubmit={joinGroup} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="faculty-group-code">Student group invite code</label>
            <input id="faculty-group-code" value={joinCode} onChange={(event) => setJoinCode(event.target.value)} autoCapitalize="characters" autoComplete="off" maxLength={32} placeholder="Enter group code" className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 font-mono uppercase tracking-wider text-white outline-none focus:border-sky-500" />
            <button type="submit" disabled={joining || !joinCode.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60">
              <Users className="h-4 w-4" />{joining ? 'Joining group…' : 'Join group'}
            </button>
          </form>
        </section>
      ) : null}

      {group ? (
        <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6"><div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.25em] text-sky-300">Team directory</p><h3 className="mt-2 text-2xl font-bold text-white">Group members</h3></div><span className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">{members.length} total</span></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{members.map((member) => {const profile = member.profile; const memberIsLeader = member.user_id === group.leader_id; return <div key={member.id} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4"><div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/10 text-sky-300"><UserRound className="h-5 w-5" /></div><div className="min-w-0"><p className="font-semibold text-white">{profile?.full_name || 'EduBridge member'}{member.user_id === user.id ? ' (You)' : ''}</p><p className="mt-1 text-xs text-slate-400">{profile?.department || 'Department not specified'}</p><div className="mt-2 flex flex-wrap gap-1.5">{memberIsLeader ? <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">Leader</span> : null}{member.membership_role === 'guide' ? <span className="rounded-full bg-violet-500/10 px-2 py-1 text-[10px] text-violet-300">Faculty guide</span> : null}</div></div></div></div>;})}</div>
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
