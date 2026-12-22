import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  UserSquare2,
  KeyRound,
  GraduationCap,
  FileCheck2,
  FileBarChart2,
  Settings,
  History,
  LogOut,
  Menu,
  X,
  Plus,
  Search,
  Copy,
  RefreshCw,
  Trash2,
  Edit3,
  Eye,
  Download,
  Printer,
  Share2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Code2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type {
  AuthSession,
  DashboardAdminResponse,
  GuruRecord,
  JurusanRecord,
  LogAktivitasRecord,
  PendaftaranRecord,
  PengaturanRecord,
} from '../types/ppdb';
import { apiRequest } from '../lib/api';
import {
  REGISTRATION_STATUSES,
  SCHOOL_ASSETS,
  formatDateId,
  formatDateTimeId,
  getStatusColorClass,
} from '../lib/constants';
import { downloadServerCsv, downloadTextFile, exportStudentsToExcel } from '../lib/export';
import { StudentDetailModal } from './StudentDetailModal';
import { ConfirmModal } from './ConfirmModal';

type AdminTab =
  | 'dashboard'
  | 'pendaftaran'
  | 'guru'
  | 'token'
  | 'jurusan'
  | 'verifikasi'
  | 'laporan'
  | 'pengaturan'
  | 'log';

interface AdminDashboardProps {
  session: AuthSession;
  backendMode: 'gas' | 'local';
  onLogout: () => void;
  onPublicInfoRefresh: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MENU_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pendaftaran', label: 'Data Pendaftaran', icon: Users },
  { id: 'guru', label: 'Data Guru', icon: UserSquare2 },
  { id: 'token', label: 'Token Guru', icon: KeyRound },
  { id: 'jurusan', label: 'Data Jurusan', icon: GraduationCap },
  { id: 'verifikasi', label: 'Verifikasi Dokumen', icon: FileCheck2 },
  { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  { id: 'log', label: 'Log Aktivitas', icon: History },
];

export function AdminDashboard({
  session,
  backendMode,
  onLogout,
  onPublicInfoRefresh,
  onNotify,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Core datasets
  const [dashboard, setDashboard] = useState<DashboardAdminResponse | null>(null);
  const [students, setStudents] = useState<PendaftaranRecord[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [teachers, setTeachers] = useState<GuruRecord[]>([]);
  const [majors, setMajors] = useState<JurusanRecord[]>([]);
  const [settings, setSettings] = useState<PengaturanRecord | null>(null);
  const [logs, setLogs] = useState<LogAktivitasRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Student filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [majorFilter, setMajorFilter] = useState('');
  const [guruFilter, setGuruFilter] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Modals
  const [detailStudent, setDetailStudent] = useState<PendaftaranRecord | null>(null);
  const [editStudent, setEditStudent] = useState<PendaftaranRecord | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    destructive?: boolean;
    action: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // Teacher modal
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<GuruRecord | null>(null);
  const [tName, setTName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tPassword, setTPassword] = useState('');
  const [tStatus, setTStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');

  // Major modal
  const [majorModalOpen, setMajorModalOpen] = useState(false);
  const [editingMajor, setEditingMajor] = useState<JurusanRecord | null>(null);
  const [mKode, setMKode] = useState('');
  const [mNama, setMNama] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mStatus, setMStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');

  // Code.gs & live Spreadsheet status
  const [codeGsLoading, setCodeGsLoading] = useState(false);
  const [gasStatusLoading, setGasStatusLoading] = useState(false);
  const [gasStatus, setGasStatus] = useState<{
    configured: boolean;
    connected: boolean;
    supports_full_sync: boolean;
    version?: string;
    spreadsheet_name?: string;
    secret_configured?: boolean;
    api_secret_env_set?: boolean;
    drive_configured?: boolean;
    sheets?: Record<string, number>;
    message?: string;
  } | null>(null);

  const checkGasStatus = useCallback(async () => {
    setGasStatusLoading(true);
    const res = await apiRequest<{
      configured: boolean;
      connected: boolean;
      supports_full_sync: boolean;
      version?: string;
      spreadsheet_name?: string;
      secret_configured?: boolean;
      api_secret_env_set?: boolean;
      drive_configured?: boolean;
      sheets?: Record<string, number>;
      message?: string;
    }>('/api/admin/gas-status', {}, session.token);
    setGasStatusLoading(false);
    if (res.ok && res.data) {
      setGasStatus(res.data);
    } else {
      onNotify('error', res.message || 'Gagal memeriksa koneksi Google Spreadsheet.');
    }
  }, [session.token, onNotify]);

  const loadDashboard = useCallback(async () => {
    const res = await apiRequest<DashboardAdminResponse>('/api/admin/dashboard', {}, session.token);
    if (res.ok && res.data) setDashboard(res.data);
    else if (res.message) onNotify('error', res.message);
  }, [session.token, onNotify]);

  const loadTeachers = useCallback(async () => {
    const res = await apiRequest<GuruRecord[]>('/api/teachers', {}, session.token);
    if (res.ok && res.data) setTeachers(res.data);
    else if (res.message) onNotify('error', res.message);
  }, [session.token, onNotify]);

  const loadMajors = useCallback(async () => {
    const res = await apiRequest<JurusanRecord[]>('/api/majors', {}, session.token);
    if (res.ok && res.data) setMajors(res.data);
  }, [session.token]);

  const loadSettings = useCallback(async () => {
    const res = await apiRequest<PengaturanRecord>('/api/settings', {}, session.token);
    if (res.ok && res.data) setSettings(res.data);
  }, [session.token]);

  const loadLogs = useCallback(async () => {
    const res = await apiRequest<{ items: LogAktivitasRecord[] }>('/api/logs?limit=50', {}, session.token);
    if (res.ok && res.data) setLogs(res.data.items);
  }, [session.token]);

  const loadStudents = useCallback(
    async (page = 1, overrideStatus?: string) => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        sortDir,
      });
      if (search.trim()) params.set('search', search.trim());
      const st = overrideStatus !== undefined ? overrideStatus : statusFilter;
      if (st) params.set('status', st);
      if (majorFilter) params.set('jurusan', majorFilter);
      if (guruFilter) params.set('id_guru', guruFilter);

      const res = await apiRequest<{
        items: PendaftaranRecord[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/api/students?${params.toString()}`, {}, session.token);
      if (res.ok && res.data) {
        setStudents(res.data.items);
        setPagination(res.data.pagination);
      }
    },
    [session.token, search, statusFilter, majorFilter, guruFilter, sortDir],
  );

  const refreshActiveTab = useCallback(async () => {
    setLoading(true);
    await Promise.all([loadDashboard(), loadTeachers(), loadMajors()]);
    if (tab === 'pendaftaran' || tab === 'laporan') await loadStudents(pagination.page);
    if (tab === 'verifikasi') await loadStudents(1, statusFilter);
    if (tab === 'pengaturan') await Promise.all([loadSettings(), checkGasStatus()]);
    if (tab === 'log') await loadLogs();
    setLoading(false);
  }, [tab, loadDashboard, loadTeachers, loadMajors, loadStudents, loadSettings, checkGasStatus, loadLogs, pagination.page, statusFilter]);

  useEffect(() => {
    refreshActiveTab();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (tab === 'pendaftaran' || tab === 'verifikasi' || tab === 'laporan') {
      loadStudents(1);
    }
  }, [tab, search, statusFilter, majorFilter, guruFilter, sortDir, loadStudents]);

  const openConfirm = (
    title: string,
    description: string,
    action: () => Promise<void>,
    destructive = false,
  ) => {
    setConfirmState({ open: true, title, description, destructive, action });
  };

  const runConfirmed = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    await confirmState.action();
    setConfirmLoading(false);
    setConfirmState(null);
  };

  // Teacher actions
  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTName('');
    setTEmail('');
    setTPassword('');
    setTStatus('Aktif');
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (g: GuruRecord) => {
    setEditingTeacher(g);
    setTName(g.nama_guru);
    setTEmail(g.email);
    setTPassword('');
    setTStatus(g.status);
    setTeacherModalOpen(true);
  };

  const saveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTeacher) {
      const res = await apiRequest(
        `/api/teachers/${editingTeacher.id_guru}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            nama_guru: tName,
            email: tEmail,
            status: tStatus,
            password: tPassword || undefined,
          }),
        },
        session.token,
      );
      if (!res.ok) {
        onNotify('error', res.message || 'Gagal memperbarui akun guru.');
        return;
      }
      onNotify('success', 'Data akun guru diperbarui.');
    } else {
      const res = await apiRequest(
        '/api/teachers',
        {
          method: 'POST',
          body: JSON.stringify({ nama_guru: tName, email: tEmail, password: tPassword }),
        },
        session.token,
      );
      if (!res.ok) {
        onNotify('error', res.message || 'Gagal membuat akun guru.');
        return;
      }
      onNotify('success', res.message || 'Akun guru dan token berhasil dibuat.');
    }
    setTeacherModalOpen(false);
    await Promise.all([loadTeachers(), loadDashboard()]);
  };

  const regenerateToken = (g: GuruRecord) => {
    openConfirm(
      'Buat Ulang Token Guru',
      `Token lama ${g.token} milik ${g.nama_guru} akan otomatis dinonaktifkan dan diganti dengan token baru.`,
      async () => {
        const res = await apiRequest<GuruRecord>(`/api/teachers/${g.id_guru}/token`, { method: 'POST' }, session.token);
        if (!res.ok) onNotify('error', res.message || 'Gagal mengganti token.');
        else onNotify('success', res.message || 'Token baru berhasil dibuat.');
        await loadTeachers();
      },
    );
  };

  const toggleTokenStatus = async (g: GuruRecord) => {
    const next = g.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    const res = await apiRequest(
      `/api/teachers/${g.id_guru}/token-status`,
      { method: 'PATCH', body: JSON.stringify({ status: next }) },
      session.token,
    );
    if (!res.ok) onNotify('error', res.message || 'Gagal mengubah status token.');
    else onNotify('success', `Token ${g.token} sekarang ${next}.`);
    await loadTeachers();
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('success', `${label} disalin ke clipboard.`);
    } catch {
      onNotify('error', 'Gagal menyalin teks.');
    }
  };

  const shareGuruWa = (g: GuruRecord) => {
    const url = `${window.location.origin}/?token=${encodeURIComponent(g.token)}`;
    const text = `Token PPDB Online SMK Komputama Pesahangan 2027/2028\nGuru: ${g.nama_guru}\nToken: *${g.token}*\nLink: ${url}`;
    const a = document.createElement('a');
    a.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // Major actions
  const openAddMajor = () => {
    setEditingMajor(null);
    setMKode('');
    setMNama('');
    setMDesc('');
    setMStatus('Aktif');
    setMajorModalOpen(true);
  };

  const openEditMajor = (m: JurusanRecord) => {
    setEditingMajor(m);
    setMKode(m.kode_jurusan);
    setMNama(m.nama_jurusan);
    setMDesc(m.deskripsi);
    setMStatus(m.status);
    setMajorModalOpen(true);
  };

  const saveMajor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingMajor) {
      const res = await apiRequest(
        `/api/majors/${editingMajor.id_jurusan}`,
        {
          method: 'PUT',
          body: JSON.stringify({ nama_jurusan: mNama, deskripsi: mDesc, status: mStatus }),
        },
        session.token,
      );
      if (!res.ok) return onNotify('error', res.message || 'Gagal memperbarui jurusan.');
      onNotify('success', 'Jurusan berhasil diperbarui.');
    } else {
      const res = await apiRequest(
        '/api/majors',
        {
          method: 'POST',
          body: JSON.stringify({ kode_jurusan: mKode, nama_jurusan: mNama, deskripsi: mDesc, status: mStatus }),
        },
        session.token,
      );
      if (!res.ok) return onNotify('error', res.message || 'Gagal menambahkan jurusan.');
      onNotify('success', 'Jurusan baru ditambahkan.');
    }
    setMajorModalOpen(false);
    await loadMajors();
    onPublicInfoRefresh();
  };

  // Settings save
  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await apiRequest<PengaturanRecord>(
      '/api/settings',
      { method: 'PUT', body: JSON.stringify(settings) },
      session.token,
    );
    if (!res.ok) return onNotify('error', res.message || 'Gagal menyimpan pengaturan.');
    onNotify('success', 'Pengaturan PPDB berhasil disimpan.');
    onPublicInfoRefresh();
  };

  // Edit Student Save
  const saveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudent) return;
    const res = await apiRequest<PendaftaranRecord>(
      `/api/students/${editStudent.id_pendaftaran}`,
      { method: 'PUT', body: JSON.stringify(editStudent) },
      session.token,
    );
    if (!res.ok) return onNotify('error', res.message || 'Gagal menyimpan perubahan data siswa.');
    onNotify('success', 'Data pendaftar berhasil diperbarui.');
    setEditStudent(null);
    await loadStudents(pagination.page);
    await loadDashboard();
  };

  // Download / Copy Code.gs
  const handleDownloadCodeGs = async (copyOnly = false) => {
    setCodeGsLoading(true);
    const res = await apiRequest<{ filename: string; content: string }>('/api/setup/code-gs', {}, session.token);
    setCodeGsLoading(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.message || 'Gagal mengambil source Code.gs.');
      return;
    }
    if (copyOnly) {
      await copyText(res.data.content, 'Kode Google Apps Script (Code.gs)');
    } else {
      downloadTextFile(res.data.content, 'Code.gs', 'text/javascript;charset=utf-8');
      onNotify('success', 'File Code.gs berhasil diunduh.');
    }
  };

  const handleExportAllExcel = async () => {
    const res = await apiRequest<{ items: PendaftaranRecord[] }>('/api/students?limit=100', {}, session.token);
    const list = res.data?.items || students;
    if (list.length === 0) return onNotify('info', 'Belum ada data pendaftaran untuk diekspor.');
    try {
      await exportStudentsToExcel(list, 'laporan_ppdb_smk_komputama_2027_2028');
      onNotify('success', 'File Excel (.xlsx) berhasil diunduh.');
    } catch {
      onNotify('error', 'Gagal membuat file Excel.');
    }
  };

  const handleExportAllCsv = async () => {
    const err = await downloadServerCsv(session.token, 'laporan_ppdb_smk_komputama_2027_2028');
    if (err) onNotify('error', err);
    else onNotify('success', 'File CSV berhasil diunduh.');
  };

  const activeTitle = MENU_ITEMS.find((m) => m.id === tab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#0B1F3A] text-slate-200 flex flex-col shrink-0 transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={SCHOOL_ASSETS.logo}
              alt="Logo sekolah"
              referrerPolicy="no-referrer"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">Admin PPDB</p>
              <p className="text-[11px] text-slate-300 truncate">SMK Komputama</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-300 hover:text-white"
            aria-label="Tutup sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0284C7] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <div className="px-3 py-2 text-xs text-slate-400 truncate mb-1">
            {session.user.nama}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-rose-600/20 hover:text-rose-200 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-[#0B1F3A] truncate">{activeTitle}</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500">
              Mode: {backendMode === 'gas' ? 'Google Spreadsheet' : 'Database Lokal'}
            </span>
            <button
              type="button"
              onClick={refreshActiveTab}
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Segarkan data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 space-y-6 max-w-7xl w-full mx-auto">
          {/* TAB 1: DASHBOARD */}
          {tab === 'dashboard' && dashboard && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard label="Total Pendaftar" value={dashboard.stats.total_pendaftar} />
                <KpiCard label="Pendaftar Hari Ini" value={dashboard.stats.pendaftar_hari_ini} />
                <KpiCard label="Total Guru" value={dashboard.stats.total_guru} />
                <KpiCard label="Pendaftar TJKT" value={dashboard.stats.pendaftar_tjkt} />
                <KpiCard label="Jurusan Lainnya" value={dashboard.stats.pendaftar_lainnya} />
                <KpiCard label="Menunggu Verifikasi" value={dashboard.stats.menunggu_verifikasi} tone="amber" />
                <KpiCard label="Diterima" value={dashboard.stats.diterima} tone="emerald" />
                <KpiCard label="Ditolak" value={dashboard.stats.ditolak} tone="rose" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <ChartBox title="Pendaftaran per Tanggal">
                  {dashboard.charts.by_date.length === 0 ? (
                    <EmptyChart />
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <LineChart data={dashboard.charts.by_date}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="jumlah" stroke="#0284C7" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </ChartBox>

                <ChartBox title="Pendaftaran per Jurusan">
                  {dashboard.charts.by_major.length === 0 ? (
                    <EmptyChart />
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={dashboard.charts.by_major}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="jurusan" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="jumlah" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </ChartBox>

                <ChartBox title="Pendaftaran per Guru">
                  {dashboard.charts.by_teacher.length === 0 ? (
                    <EmptyChart />
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={dashboard.charts.by_teacher} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="guru" width={90} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="jumlah" fill="#0284C7" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </ChartBox>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">Pendaftar Terbaru</h2>
                  <button
                    type="button"
                    onClick={() => setTab('pendaftaran')}
                    className="text-xs font-semibold text-[#0284C7] hover:underline"
                  >
                    Lihat Semua
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">No. Reg</th>
                        <th className="px-4 py-3">Nama</th>
                        <th className="px-4 py-3">Jurusan</th>
                        <th className="px-4 py-3">Guru / Token</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dashboard.recent_students.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                            Belum ada pendaftar masuk. Tambahkan guru & token terlebih dahulu agar siswa dapat mulai mendaftar.
                          </td>
                        </tr>
                      ) : (
                        dashboard.recent_students.map((s) => (
                          <tr key={s.id_pendaftaran} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B1F3A]">{s.nomor_registrasi}</td>
                            <td className="px-4 py-3 font-medium">{s.nama_lengkap}</td>
                            <td className="px-4 py-3 font-mono text-xs text-[#0284C7]">{s.jurusan}</td>
                            <td className="px-4 py-3 text-xs text-slate-600">{s.nama_guru} ({s.token_guru})</td>
                            <td className={`px-4 py-3 text-xs font-semibold ${getStatusColorClass(s.status_pendaftaran)}`}>
                              {s.status_pendaftaran}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* TAB 2 & 6: DATA PENDAFTARAN & VERIFIKASI */}
          {(tab === 'pendaftaran' || tab === 'verifikasi') && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A]">
                    {tab === 'verifikasi' ? 'Antrian Verifikasi Dokumen & Status' : 'Seluruh Data Pendaftaran'}
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Total {pagination.total} data pendaftar
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={handleExportAllExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAllCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
                <div className="relative lg:col-span-2">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, no. reg, NISN, NIK, sekolah..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg">
                  <option value="">Semua Status</option>
                  {REGISTRATION_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select value={majorFilter} onChange={(e) => setMajorFilter(e.target.value)} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg">
                  <option value="">Semua Jurusan</option>
                  {majors.map((m) => (
                    <option key={m.id_jurusan} value={m.kode_jurusan}>{m.kode_jurusan}</option>
                  ))}
                </select>
                <select value={guruFilter} onChange={(e) => setGuruFilter(e.target.value)} className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg">
                  <option value="">Semua Guru</option>
                  {teachers.map((g) => (
                    <option key={g.id_guru} value={g.id_guru}>{g.nama_guru}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">No. Reg</th>
                      <th className="px-4 py-3 whitespace-nowrap">Nama Siswa</th>
                      <th className="px-4 py-3 whitespace-nowrap">NISN</th>
                      <th className="px-4 py-3 whitespace-nowrap">Jurusan</th>
                      <th className="px-4 py-3 whitespace-nowrap">Guru (Token)</th>
                      <th className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                          className="hover:text-[#0B1F3A]"
                        >
                          Tanggal {sortDir === 'desc' ? '↓' : '↑'}
                        </button>
                      </th>
                      <th className="px-4 py-3 whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap no-print">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                          Tidak ada data pendaftar yang cocok.
                        </td>
                      </tr>
                    ) : (
                      students.map((s) => (
                        <tr key={s.id_pendaftaran} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B1F3A] whitespace-nowrap">
                            {s.nomor_registrasi}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">{s.nama_lengkap}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{s.nisn}</td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0284C7]">{s.jurusan}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{s.nama_guru} · {s.token_guru}</td>
                          <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateId(s.tanggal_daftar)}
                          </td>
                          <td className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${getStatusColorClass(s.status_pendaftaran)}`}>
                            {s.status_pendaftaran}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDetailStudent(s)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{tab === 'verifikasi' ? 'Periksa' : 'Detail'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditStudent({ ...s })}
                                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                                aria-label="Edit data siswa"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openConfirm(
                                    'Hapus Pendaftar',
                                    `Yakin menghapus data ${s.nomor_registrasi} (${s.nama_lengkap}) beserta dokumennya?`,
                                    async () => {
                                      const res = await apiRequest(`/api/students/${s.id_pendaftaran}`, { method: 'DELETE' }, session.token);
                                      if (!res.ok) onNotify('error', res.message || 'Gagal menghapus data.');
                                      else onNotify('success', 'Data pendaftar dihapus.');
                                      await Promise.all([loadStudents(pagination.page), loadDashboard()]);
                                    },
                                    true,
                                  )
                                }
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                                aria-label="Hapus pendaftar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 no-print">
                <span className="tabular-nums">
                  Halaman {pagination.page} dari {pagination.totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => loadStudents(pagination.page - 1)}
                    className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => loadStudents(pagination.page + 1)}
                    className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DATA GURU */}
          {tab === 'guru' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A]">Manajemen Akun Guru</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Setiap akun guru otomatis mendapatkan satu token unik untuk pendaftaran siswa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddTeacher}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Guru</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Nama Guru</th>
                      <th className="px-4 py-3">Email Login</th>
                      <th className="px-4 py-3">Token Unik</th>
                      <th className="px-4 py-3 text-right">Siswa</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teachers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                          Belum ada akun guru. Klik &ldquo;Tambah Guru&rdquo; untuk membuat akun dan token pendaftaran pertama.
                        </td>
                      </tr>
                    ) : (
                      teachers.map((g) => (
                        <tr key={g.id_guru} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-slate-900">{g.nama_guru}</td>
                          <td className="px-4 py-3 text-slate-600">{g.email}</td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0284C7]">{g.token}</td>
                          <td className="px-4 py-3 text-right tabular-nums font-medium">{g.total_pendaftar || 0}</td>
                          <td className={`px-4 py-3 text-xs font-semibold ${g.status === 'Aktif' ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {g.status}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditTeacher(g)}
                                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md"
                                aria-label="Edit guru"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openConfirm(
                                    'Hapus Akun Guru',
                                    `Hapus akun guru ${g.nama_guru} (${g.email})? Akun tidak akan bisa login lagi.`,
                                    async () => {
                                      const res = await apiRequest(`/api/teachers/${g.id_guru}`, { method: 'DELETE' }, session.token);
                                      if (!res.ok) onNotify('error', res.message || 'Gagal menghapus guru.');
                                      else onNotify('success', 'Akun guru berhasil dihapus.');
                                      await Promise.all([loadTeachers(), loadDashboard()]);
                                    },
                                    true,
                                  )
                                }
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                                aria-label="Hapus guru"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: TOKEN GURU */}
          {tab === 'token' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A]">Pengelolaan Token Pendaftaran Guru</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Nonaktifkan atau regenerasi token kapan saja. Token lama otomatis tidak dapat digunakan saat diganti.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddTeacher}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Guru & Token Baru</span>
                </button>
              </div>

              <div className="divide-y divide-slate-200">
                {teachers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Belum ada token guru tersedia.
                  </div>
                ) : (
                  teachers.map((g) => (
                    <div key={g.id_guru} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-lg font-bold text-[#0B1F3A] tracking-wider">{g.token}</span>
                          <span className={`text-xs font-semibold ${g.status === 'Aktif' ? 'text-emerald-700' : 'text-rose-700'}`}>
                            · {g.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 mt-1">
                          {g.nama_guru} · <span className="tabular-nums">{g.total_pendaftar || 0}</span> siswa terdaftar
                        </p>
                        {g.token_history && g.token_history.length > 0 && (
                          <p className="text-xs text-slate-400 mt-1 font-mono">
                            Riwayat token nonaktif: {g.token_history.join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(g.token, `Token ${g.token}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => shareGuruWa(g)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-700 border border-sky-200 bg-sky-50 hover:bg-sky-100 rounded-lg"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleTokenStatus(g)}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          {g.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => regenerateToken(g)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Buat Token Baru</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: DATA JURUSAN */}
          {tab === 'jurusan' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A]">Konfigurasi Program Keahlian</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hanya jurusan berstatus Aktif yang ditampilkan di halaman utama dan formulir pendaftaran siswa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddMajor}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Jurusan</span>
                </button>
              </div>
              <div className="divide-y divide-slate-200">
                {majors.map((m) => (
                  <div key={m.id_jurusan} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#0284C7]">{m.kode_jurusan}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${m.status === 'Aktif' ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {m.status}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[#0B1F3A] mt-0.5">{m.nama_jurusan}</h3>
                      <p className="text-sm text-slate-600 mt-1 max-w-2xl">{m.deskripsi}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditMajor(m)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        Edit / Ubah Status
                      </button>
                      {m.kode_jurusan !== 'TJKT' && (
                        <button
                          type="button"
                          onClick={() =>
                            openConfirm(
                              'Hapus Jurusan',
                              `Hapus jurusan ${m.kode_jurusan} (${m.nama_jurusan})?`,
                              async () => {
                                const res = await apiRequest(`/api/majors/${m.id_jurusan}`, { method: 'DELETE' }, session.token);
                                if (!res.ok) onNotify('error', res.message || 'Gagal menghapus jurusan.');
                                else onNotify('success', 'Jurusan dihapus.');
                                await loadMajors();
                                onPublicInfoRefresh();
                              },
                              true,
                            )
                          }
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md"
                          aria-label="Hapus jurusan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: LAPORAN */}
          {tab === 'laporan' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A]">Unduh & Cetak Laporan PPDB</h2>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Pilih format ekspor laporan seluruh pendaftar Tahun Ajaran 2027/2028.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportAllExcel}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportAllCsv}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg"
                  >
                    <Download className="w-4 h-4" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Cetak PDF</span>
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6 print-sheet">
                <div className="pb-4 mb-4 border-b border-slate-200">
                  <h3 className="text-lg font-bold text-[#0B1F3A]">Rekapitulasi Pendaftaran PPDB 2027/2028</h3>
                  <p className="text-xs text-slate-500">SMK Komputama Pesahangan · Dicetak {formatDateTimeId(new Date().toISOString())}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2">No. Reg</th>
                        <th className="px-3 py-2">Nama</th>
                        <th className="px-3 py-2">NISN</th>
                        <th className="px-3 py-2">Asal Sekolah</th>
                        <th className="px-3 py-2">Jurusan</th>
                        <th className="px-3 py-2">Guru</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((s) => (
                        <tr key={s.id_pendaftaran}>
                          <td className="px-3 py-2 font-mono text-xs">{s.nomor_registrasi}</td>
                          <td className="px-3 py-2 font-medium">{s.nama_lengkap}</td>
                          <td className="px-3 py-2 font-mono text-xs">{s.nisn}</td>
                          <td className="px-3 py-2 text-xs">{s.asal_sekolah}</td>
                          <td className="px-3 py-2 font-mono text-xs">{s.jurusan}</td>
                          <td className="px-3 py-2 text-xs">{s.nama_guru}</td>
                          <td className="px-3 py-2 text-xs">{s.status_pendaftaran}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: PENGATURAN & GAS */}
          {tab === 'pengaturan' && settings && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={saveSettings} className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-bold text-[#0B1F3A]">Pengaturan Umum PPDB</h2>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Sekolah</label>
                  <input
                    type="text"
                    value={settings.nama_sekolah}
                    onChange={(e) => setSettings({ ...settings, nama_sekolah: e.target.value })}
                    className={inp}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tahun Ajaran</label>
                    <input
                      type="text"
                      value={settings.tahun_ajaran}
                      onChange={(e) => setSettings({ ...settings, tahun_ajaran: e.target.value })}
                      className={inp}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Batas Pendaftaran</label>
                    <input
                      type="date"
                      value={settings.batas_pendaftaran}
                      onChange={(e) => setSettings({ ...settings, batas_pendaftaran: e.target.value })}
                      className={inp}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Status PPDB</label>
                    <select
                      value={settings.status_ppdb}
                      onChange={(e) => setSettings({ ...settings, status_ppdb: e.target.value as 'Dibuka' | 'Ditutup' })}
                      className={inp}
                    >
                      <option value="Dibuka">Dibuka</option>
                      <option value="Ditutup">Ditutup</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.token_wajib}
                        onChange={(e) => setSettings({ ...settings, token_wajib: e.target.checked })}
                        className="rounded border-slate-300 text-[#0284C7]"
                      />
                      <span>Token guru wajib diisi</span>
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Alamat Sekolah</label>
                  <input
                    type="text"
                    value={settings.alamat_sekolah}
                    onChange={(e) => setSettings({ ...settings, alamat_sekolah: e.target.value })}
                    className={inp}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Telepon</label>
                    <input
                      type="text"
                      value={settings.telepon_sekolah}
                      onChange={(e) => setSettings({ ...settings, telepon_sekolah: e.target.value })}
                      className={inp}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Email Panitia</label>
                    <input
                      type="email"
                      value={settings.email_sekolah}
                      onChange={(e) => setSettings({ ...settings, email_sekolah: e.target.value })}
                      className={inp}
                    />
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg"
                  >
                    Simpan Pengaturan
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#0B1F3A]">
                    <Code2 className="w-5 h-5 text-[#0284C7]" />
                    <h2 className="text-base font-bold">Koneksi Google Spreadsheet</h2>
                  </div>
                  <button
                    type="button"
                    disabled={gasStatusLoading}
                    onClick={checkGasStatus}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${gasStatusLoading ? 'animate-spin' : ''}`} />
                    <span>Cek Koneksi</span>
                  </button>
                </div>

                <div className="text-xs space-y-2 border border-slate-200 rounded-lg p-3.5 bg-slate-50">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Mode Penyimpanan</span>
                    <span className="font-semibold text-[#0B1F3A]">
                      {backendMode === 'gas' ? 'Google Spreadsheet' : 'Database Lokal'}
                    </span>
                  </div>
                  {gasStatus && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Status Apps Script</span>
                        <span
                          className={`font-semibold ${
                            gasStatus.connected && gasStatus.supports_full_sync
                              ? 'text-emerald-700'
                              : gasStatus.connected
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {gasStatus.connected && gasStatus.supports_full_sync
                            ? `Terhubung (v${gasStatus.version || '2'})`
                            : gasStatus.connected
                              ? 'Perlu Update Code.gs'
                              : 'Belum Terhubung'}
                        </span>
                      </div>
                      {gasStatus.spreadsheet_name && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 shrink-0">File Spreadsheet</span>
                          <span className="font-mono text-[#0B1F3A] truncate">{gasStatus.spreadsheet_name}</span>
                        </div>
                      )}
                      {gasStatus.secret_configured === false && (
                        <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2">
                          Tambahkan <span className="font-mono">API_SECRET</span> di Script Properties Apps Script agar sinkronisasi aman aktif.
                        </p>
                      )}
                      {gasStatus.message && (
                        <p className="text-rose-800 bg-rose-50 border border-rose-200 rounded-md p-2 leading-relaxed">
                          {gasStatus.message}
                        </p>
                      )}
                      {gasStatus.sheets && (
                        <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-x-4 gap-y-1">
                          {Object.entries(gasStatus.sheets).map(([name, count]) => (
                            <div key={name} className="flex items-center justify-between font-mono text-[11px]">
                              <span className="text-slate-600">{name}</span>
                              <span className={count < 0 ? 'text-rose-600 font-semibold' : 'text-[#0B1F3A] font-semibold'}>
                                {count < 0 ? 'Belum ada' : `${count} baris`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>Salin atau unduh <span className="font-mono text-slate-800">Code.gs</span> terbaru di bawah.</li>
                  <li>Tempel ke Ekstensi → Apps Script di Spreadsheet Anda.</li>
                  <li>Pastikan Script Properties: <span className="font-mono">SPREADSHEET_ID</span>, <span className="font-mono">DRIVE_ROOT_FOLDER_ID</span>, <span className="font-mono">API_SECRET</span>.</li>
                  <li>Jalankan <span className="font-mono">initializeDatabase()</span> lalu <span className="font-semibold">Deploy → Manage deployments → Edit → New version</span>.</li>
                </ol>
                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={codeGsLoading}
                    onClick={() => handleDownloadCodeGs(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    {codeGsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Salin Code.gs</span>
                  </button>
                  <button
                    type="button"
                    disabled={codeGsLoading}
                    onClick={() => handleDownloadCodeGs(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh Code.gs</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 9: LOG AKTIVITAS */}
          {tab === 'log' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200">
                <h2 className="text-base font-bold text-[#0B1F3A]">Log Aktivitas Sistem</h2>
                <p className="text-xs text-slate-500 mt-0.5">Rekam jejak login, perubahan token, verifikasi, dan pendaftaran siswa.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Pengguna</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Aktivitas</th>
                      <th className="px-4 py-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">Belum ada catatan aktivitas.</td>
                      </tr>
                    ) : (
                      logs.map((l) => (
                        <tr key={l.id_log} className="hover:bg-slate-50">
                          <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">{formatDateTimeId(l.tanggal)}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{l.nama_pengguna}</td>
                          <td className="px-4 py-3 font-mono text-xs text-[#0284C7]">{l.role}</td>
                          <td className="px-4 py-3 font-medium text-slate-800">{l.aktivitas}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{l.keterangan}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Teacher Create/Edit Modal */}
      {teacherModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form onSubmit={saveTeacher} className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0B1F3A]">{editingTeacher ? 'Edit Akun Guru' : 'Tambah Guru & Token Baru'}</h3>
              <button type="button" onClick={() => setTeacherModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap Guru</label>
              <input type="text" required value={tName} onChange={(e) => setTName(e.target.value)} className={inp} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Email Login</label>
              <input type="email" required value={tEmail} onChange={(e) => setTEmail(e.target.value)} className={inp} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {editingTeacher ? 'Password Baru (kosongkan jika tidak diubah)' : 'Password Awal (min. 8 karakter)'}
              </label>
              <input
                type="password"
                required={!editingTeacher}
                minLength={editingTeacher ? undefined : 8}
                value={tPassword}
                onChange={(e) => setTPassword(e.target.value)}
                className={inp}
              />
            </div>
            {editingTeacher && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status Akun & Token</label>
                <select value={tStatus} onChange={(e) => setTStatus(e.target.value as 'Aktif' | 'Nonaktif')} className={inp}>
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
            )}
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setTeacherModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">Batal</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {/* Major Create/Edit Modal */}
      {majorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form onSubmit={saveMajor} className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0B1F3A]">{editingMajor ? 'Edit Jurusan' : 'Tambah Jurusan'}</h3>
              <button type="button" onClick={() => setMajorModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            {!editingMajor && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kode Jurusan (contoh: RPL)</label>
                <input type="text" required value={mKode} onChange={(e) => setMKode(e.target.value.toUpperCase())} className={`${inp} font-mono`} />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap Jurusan</label>
              <input type="text" required value={mNama} onChange={(e) => setMNama(e.target.value)} className={inp} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Deskripsi</label>
              <textarea rows={3} value={mDesc} onChange={(e) => setMDesc(e.target.value)} className={inp} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
              <select value={mStatus} onChange={(e) => setMStatus(e.target.value as 'Aktif' | 'Nonaktif')} className={inp}>
                <option value="Aktif">Aktif (tampil di formulir)</option>
                <option value="Nonaktif">Nonaktif (disembunyikan)</option>
              </select>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setMajorModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">Batal</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Student Modal */}
      {editStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form onSubmit={saveStudentEdit} className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0B1F3A]">Edit Data — {editStudent.nomor_registrasi}</h3>
              <button type="button" onClick={() => setEditStudent(null)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap</label>
                <input type="text" value={editStudent.nama_lengkap} onChange={(e) => setEditStudent({ ...editStudent, nama_lengkap: e.target.value })} className={inp} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Asal Sekolah</label>
                <input type="text" value={editStudent.asal_sekolah} onChange={(e) => setEditStudent({ ...editStudent, asal_sekolah: e.target.value })} className={inp} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NISN (10 digit)</label>
                <input type="text" maxLength={10} value={editStudent.nisn} onChange={(e) => setEditStudent({ ...editStudent, nisn: e.target.value.replace(/\D/g, '') })} className={`${inp} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">NIK (16 digit)</label>
                <input type="text" maxLength={16} value={editStudent.nik} onChange={(e) => setEditStudent({ ...editStudent, nik: e.target.value.replace(/\D/g, '') })} className={`${inp} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">No. WA Siswa</label>
                <input type="text" value={editStudent.no_hp_siswa} onChange={(e) => setEditStudent({ ...editStudent, no_hp_siswa: e.target.value.replace(/\D/g, '') })} className={`${inp} font-mono`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jurusan</label>
                <select value={editStudent.jurusan} onChange={(e) => setEditStudent({ ...editStudent, jurusan: e.target.value })} className={inp}>
                  {majors.map((m) => (
                    <option key={m.id_jurusan} value={m.kode_jurusan}>{m.kode_jurusan}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setEditStudent(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">Batal</button>
              <button type="submit" className="px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] rounded-lg">Simpan Perubahan</button>
            </div>
          </form>
        </div>
      )}

      <StudentDetailModal
        student={detailStudent}
        token={session.token}
        role="ADMIN"
        onClose={() => setDetailStudent(null)}
        onUpdated={async () => {
          await Promise.all([loadStudents(pagination.page), loadDashboard()]);
        }}
        onNotify={onNotify}
      />

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        destructive={confirmState?.destructive}
        loading={confirmLoading}
        onConfirm={runConfirmed}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}

const inp =
  'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]';

function KpiCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: 'amber' | 'emerald' | 'rose';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'amber'
        ? 'text-amber-700'
        : tone === 'rose'
          ? 'text-rose-700'
          : 'text-[#0B1F3A]';
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

function ChartBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <h3 className="text-sm font-bold text-[#0B1F3A] mb-4">{title}</h3>
      {children}
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="h-[220px] flex items-center justify-center text-xs text-slate-400">
      Belum ada data grafik
    </div>
  );
}
