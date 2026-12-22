import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { AuthSession, PublicInfoResponse, UserRole } from './types/ppdb';
import { apiRequest } from './lib/api';
import { LandingPage } from './components/LandingPage';
import { RegistrationWizard } from './components/RegistrationWizard';
import { LoginView } from './components/LoginView';
import { AdminDashboard } from './components/AdminDashboard';
import { GuruDashboard } from './components/GuruDashboard';
import { ToastContainer, type ToastMessage } from './components/Toast';

type AppView = 'landing' | 'register' | 'login' | 'admin' | 'guru';

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [loginRole, setLoginRole] = useState<UserRole>('GURU');
  const [initialToken, setInitialToken] = useState('');
  const [publicInfo, setPublicInfo] = useState<PublicInfoResponse | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const fetchPublicInfo = useCallback(async () => {
    const res = await apiRequest<PublicInfoResponse>('/api/public/info');
    if (res.ok && res.data) {
      setPublicInfo(res.data);
    }
    setLoadingInfo(false);
  }, []);

  useEffect(() => {
    fetchPublicInfo();
    const params = new URLSearchParams(window.location.search);
    const tok = params.get('token');
    if (tok) {
      setInitialToken(tok.toUpperCase());
      setView('register');
    }
  }, [fetchPublicInfo]);

  const handleLogout = async () => {
    if (session?.token) {
      await apiRequest('/api/auth/logout', { method: 'POST' }, session.token);
    }
    setSession(null);
    setView('landing');
    notify('info', 'Anda telah keluar dari sesi.');
    fetchPublicInfo();
  };

  if (loadingInfo || !publicInfo) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
          <span>Memuat portal PPDB SMK Komputama Pesahangan...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {view === 'landing' && (
        <LandingPage
          pengaturan={publicInfo.pengaturan}
          jurusan={publicInfo.jurusan}
          onStartRegister={() => {
            setView('register');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLoginGuru={() => {
            setLoginRole('GURU');
            setView('login');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLoginAdmin={() => {
            setLoginRole('ADMIN');
            setView('login');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {view === 'register' && (
        <RegistrationWizard
          pengaturan={publicInfo.pengaturan}
          jurusan={publicInfo.jurusan}
          initialToken={initialToken}
          onBackHome={() => {
            setView('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNotify={notify}
        />
      )}

      {view === 'login' && (
        <LoginView
          initialRole={loginRole}
          needsAdminSetup={publicInfo.status.needsAdminSetup}
          backendMode={publicInfo.status.backendMode}
          schoolName={publicInfo.pengaturan.nama_sekolah}
          onAdminClaimed={() => {
            setPublicInfo((prev) =>
              prev ? { ...prev, status: { ...prev.status, needsAdminSetup: false } } : prev,
            );
          }}
          onSuccess={(auth) => {
            setSession(auth);
            setView(auth.user.role === 'ADMIN' ? 'admin' : 'guru');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onBackHome={() => {
            setView('landing');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNotify={notify}
        />
      )}

      {view === 'admin' && session?.user.role === 'ADMIN' && (
        <AdminDashboard
          session={session}
          backendMode={publicInfo.status.backendMode}
          onLogout={handleLogout}
          onPublicInfoRefresh={fetchPublicInfo}
          onNotify={notify}
        />
      )}

      {view === 'guru' && session?.user.role === 'GURU' && (
        <GuruDashboard
          session={session}
          schoolName={publicInfo.pengaturan.nama_sekolah}
          onLogout={handleLogout}
          onNotify={notify}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}
