import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { AuthSession, UserRole } from '../types/ppdb';
import { apiRequest } from '../lib/api';
import { SCHOOL_ASSETS } from '../lib/constants';

interface LoginViewProps {
  initialRole: UserRole;
  needsAdminSetup: boolean;
  backendMode: 'gas' | 'local';
  schoolName: string;
  onSuccess: (session: AuthSession) => void;
  onAdminClaimed: () => void;
  onBackHome: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function LoginView({
  initialRole,
  needsAdminSetup: initialNeedsSetup,
  backendMode: initialBackendMode,
  schoolName,
  onSuccess,
  onAdminClaimed,
  onBackHome,
  onNotify,
}: LoginViewProps) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(initialNeedsSetup);
  const [backendMode, setBackendMode] = useState<'gas' | 'local'>(initialBackendMode);
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<{ needsAdminSetup: boolean; backendMode: 'gas' | 'local' }>('/api/auth/status').then(
      (res) => {
        if (!active || !res.ok || !res.data) return;
        setNeedsAdminSetup(res.data.needsAdminSetup);
        setBackendMode(res.data.backendMode);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const showSetupForm = role === 'ADMIN' && needsAdminSetup;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await apiRequest<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password, role }),
    });
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message || 'Email atau password tidak sesuai.');
      return;
    }
    onNotify('success', `Selamat datang, ${res.data.user.nama}`);
    onSuccess(res.data);
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password admin minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setLoading(true);
    const res = await apiRequest<AuthSession>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ nama: nama.trim(), email: email.trim(), password }),
    });
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message || 'Gagal mengaktifkan akun admin.');
      return;
    }
    setNeedsAdminSetup(false);
    onAdminClaimed();
    onNotify('success', 'Akun admin utama berhasil dibuat dan diaktifkan.');
    onSuccess(res.data);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Beranda</span>
          </button>
          <span className="text-sm font-bold text-[#0B1F3A] truncate">{schoolName}</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <img
              src={SCHOOL_ASSETS.logo}
              alt="Logo SMK Komputama Pesahangan"
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain shrink-0"
            />
            <h1 className="text-lg font-bold text-[#0B1F3A]">Login PPDB</h1>
          </div>

          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setRole('GURU');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                role === 'GURU' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Login Guru</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('ADMIN');
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                role === 'ADMIN' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Login Admin</span>
            </button>
          </div>

          {showSetupForm ? (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 leading-relaxed">
                Buat akun admin utama pertama untuk mulai mengelola data guru, token, dan pendaftar.
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nama Lengkap Admin</label>
                <input
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Panitia PPDB Utama"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email Admin</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@sekolah.sch.id"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Password Baru (min. 8 karakter)</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Ulangi Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={inputCls}
                />
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Aktifkan Akun Admin Pertama</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {role === 'GURU' && needsAdminSetup && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <p className="leading-relaxed">
                    Belum ada akun admin dan guru yang aktif. Buat akun admin terlebih dahulu untuk menambahkan akun guru.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRole('ADMIN');
                      setError('');
                    }}
                    className="font-semibold text-[#0B1F3A] underline underline-offset-2"
                  >
                    Buat Akun Admin Pertama
                  </button>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === 'ADMIN' ? 'admin@sekolah.sch.id' : 'guru@sekolah.sch.id'}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password akun"
                    className={`${inputCls} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                  {backendMode === 'gas' && (
                    <p className="text-[11px] text-rose-600/90 pl-6 leading-relaxed">
                      Aplikasi sedang terhubung ke Google Apps Script. Pastikan email dan password sesuai akun yang dibuat melalui <span className="font-mono">createInitialAdmin()</span> di sheet <span className="font-mono">AKUN</span> (bukan password teks biasa).
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{role === 'ADMIN' ? 'Masuk Admin' : 'Masuk Guru'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

const inputCls =
  'w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]';
