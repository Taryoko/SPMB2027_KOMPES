import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Check,
  Share2,
  LogOut,
  Search,
  Download,
  Printer,
  Eye,
  RefreshCw,
} from 'lucide-react';
import type { AuthSession, DashboardGuruResponse, PendaftaranRecord } from '../types/ppdb';
import { apiRequest } from '../lib/api';
import {
  REGISTRATION_STATUSES,
  SCHOOL_ASSETS,
  formatDateId,
  getStatusColorClass,
} from '../lib/constants';
import { downloadServerCsv, exportStudentsToExcel } from '../lib/export';
import { StudentDetailModal } from './StudentDetailModal';

interface GuruDashboardProps {
  session: AuthSession;
  schoolName: string;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function GuruDashboard({ session, schoolName, onLogout, onNotify }: GuruDashboardProps) {
  const [data, setData] = useState<DashboardGuruResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [majorFilter, setMajorFilter] = useState('');
  const [selectedStudent, setSelectedStudent] = useState<PendaftaranRecord | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const res = await apiRequest<DashboardGuruResponse>('/api/guru/dashboard', {}, session.token);
    setLoading(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.message || 'Gagal memuat dashboard guru.');
      return;
    }
    setData(res.data);
  }, [session.token, onNotify]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredStudents = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.students.filter((s) => {
      if (statusFilter && s.status_pendaftaran !== statusFilter) return false;
      if (majorFilter && s.jurusan !== majorFilter) return false;
      if (q) {
        return (
          s.nama_lengkap.toLowerCase().includes(q) ||
          s.nomor_registrasi.toLowerCase().includes(q) ||
          s.nisn.includes(q) ||
          s.asal_sekolah.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, search, statusFilter, majorFilter]);

  const uniqueMajors = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.students.map((s) => s.jurusan)));
  }, [data]);

  const handleCopyToken = async () => {
    if (!data?.guru.token) return;
    try {
      await navigator.clipboard.writeText(data.guru.token);
      setCopied(true);
      onNotify('success', `Token ${data.guru.token} berhasil disalin.`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Gagal menyalin token secara otomatis.');
    }
  };

  const handleShareWhatsApp = () => {
    if (!data?.guru.token) return;
    const regUrl = `${window.location.origin}/?token=${encodeURIComponent(data.guru.token)}`;
    const text = `Assalamu'alaikum / Halo! Untuk mendaftar PPDB Online ${schoolName} Tahun Ajaran 2027/2028, silakan gunakan token pendaftaran resmi saya:\n\nToken: *${data.guru.token}*\nGuru Pembimbing: ${data.guru.nama_guru}\n\nLink Pendaftaran: ${regUrl}`;
    const waHref = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const a = document.createElement('a');
    a.href = waHref;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleExportExcel = async () => {
    if (!filteredStudents.length) {
      onNotify('info', 'Belum ada data siswa untuk diekspor.');
      return;
    }
    try {
      await exportStudentsToExcel(filteredStudents, `laporan_siswa_${data?.guru.token || 'guru'}`);
      onNotify('success', 'Laporan Excel (.xlsx) berhasil diunduh.');
    } catch {
      onNotify('error', 'Gagal membuat file Excel.');
    }
  };

  const handleExportCsv = async () => {
    const err = await downloadServerCsv(session.token, `laporan_siswa_${data?.guru.token || 'guru'}`);
    if (err) onNotify('error', err);
    else onNotify('success', 'Laporan CSV berhasil diunduh.');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <header className="bg-[#0B1F3A] text-white sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={SCHOOL_ASSETS.logo}
              alt="Logo sekolah"
              referrerPolicy="no-referrer"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">Dashboard Guru PPDB</p>
              <p className="text-xs text-slate-300 truncate">{session.user.nama}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDashboard}
              className="p-2 text-slate-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              aria-label="Muat ulang data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Memuat data dashboard guru...
          </div>
        ) : !data ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-rose-600">
            Data guru tidak dapat dimuat.
          </div>
        ) : (
          <>
            {/* Personal Token Card */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <p className="text-xs font-medium text-slate-500">Token Pendaftaran Unik Anda</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="font-mono text-2xl sm:text-3xl font-bold text-[#0B1F3A] tracking-wider tabular-nums">
                    {data.guru.token}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      data.guru.status === 'Aktif' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    · {data.guru.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{data.guru.nama_guru}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
                <button
                  type="button"
                  onClick={handleCopyToken}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Tersalin' : 'Salin Token'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan WhatsApp</span>
                </button>
              </div>
            </section>

            {/* KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatTile label="Total Pendaftar Anda" value={data.stats.total_pendaftar} />
              <StatTile label="Pendaftar Hari Ini" value={data.stats.pendaftar_hari_ini} />
              <StatTile label="Menunggu Verifikasi" value={data.stats.menunggu_verifikasi} accent="amber" />
              <StatTile label="Diterima" value={data.stats.diterima} accent="emerald" />
            </section>

            {data.stats.by_major.length > 0 && (
              <section className="bg-white rounded-xl border border-slate-200 px-5 py-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <span className="font-semibold text-[#0B1F3A]">Rekap per Jurusan:</span>
                {data.stats.by_major.map((m) => (
                  <span key={m.jurusan} className="text-slate-700 tabular-nums">
                    <span className="font-mono font-semibold text-[#0284C7]">{m.jurusan}</span>: {m.jumlah} siswa
                  </span>
                ))}
              </section>
            )}

            {/* Students Table */}
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden print-sheet">
              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A]">Daftar Calon Siswa Milik Token Anda</h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Menampilkan {filteredStudents.length} dari {data.students.length} pendaftar
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama, no. reg, NISN, sekolah..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="">Semua Status</option>
                  {REGISTRATION_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  value={majorFilter}
                  onChange={(e) => setMajorFilter(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="">Semua Jurusan</option>
                  {uniqueMajors.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">No. Registrasi</th>
                      <th className="px-4 py-3 whitespace-nowrap">Nama Siswa</th>
                      <th className="px-4 py-3 whitespace-nowrap">Asal Sekolah</th>
                      <th className="px-4 py-3 whitespace-nowrap">Jurusan</th>
                      <th className="px-4 py-3 whitespace-nowrap">Tanggal</th>
                      <th className="px-4 py-3 whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap no-print">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                          Belum ada calon siswa yang mendaftar menggunakan token Anda.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s) => (
                        <tr key={s.id_pendaftaran} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3 font-mono text-xs font-medium text-[#0B1F3A] tabular-nums whitespace-nowrap">
                            {s.nomor_registrasi}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900">{s.nama_lengkap}</td>
                          <td className="px-4 py-3 text-slate-600">{s.asal_sekolah}</td>
                          <td className="px-4 py-3 font-mono text-xs text-[#0284C7] font-semibold">{s.jurusan}</td>
                          <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateId(s.tanggal_daftar)}
                          </td>
                          <td className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${getStatusColorClass(s.status_pendaftaran)}`}>
                            {s.status_pendaftaran}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                            <button
                              type="button"
                              onClick={() => setSelectedStudent(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Detail</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      <StudentDetailModal
        student={selectedStudent}
        token={session.token}
        role="GURU"
        onClose={() => setSelectedStudent(null)}
        onNotify={onNotify}
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: 'amber' | 'emerald';
}) {
  const color =
    accent === 'emerald' ? 'text-emerald-700' : accent === 'amber' ? 'text-amber-700' : 'text-[#0B1F3A]';
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}
