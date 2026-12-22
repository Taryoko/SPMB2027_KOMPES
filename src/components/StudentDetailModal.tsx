import { useEffect, useState } from 'react';
import { X, FileText, Eye, Download, Save, Loader2, ExternalLink, Printer } from 'lucide-react';
import type { PendaftaranRecord, RegistrationStatus, UserRole } from '../types/ppdb';
import { apiRequest, fetchProtectedBlob } from '../lib/api';
import { downloadRegistrationProofPdf } from '../lib/pdf';
import {
  REGISTRATION_STATUSES,
  formatBytes,
  formatDateTimeId,
  getDocStatusColorClass,
  getStatusColorClass,
} from '../lib/constants';

interface StudentDetailModalProps {
  student: PendaftaranRecord | null;
  token: string;
  role: UserRole;
  onClose: () => void;
  onUpdated?: (updated: PendaftaranRecord) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function StudentDetailModal({
  student,
  token,
  role,
  onClose,
  onUpdated,
  onNotify,
}: StudentDetailModalProps) {
  const [status, setStatus] = useState<RegistrationStatus>('Menunggu Verifikasi');
  const [catatan, setCatatan] = useState('');
  const [docStatuses, setDocStatuses] = useState<Record<string, 'Menunggu' | 'Valid' | 'Perlu Perbaikan'>>({});
  const [saving, setSaving] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState('');
  const [previewName, setPreviewName] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    if (!student) return;
    setStatus(student.status_pendaftaran);
    setCatatan(student.catatan_admin || '');
    const map: Record<string, 'Menunggu' | 'Valid' | 'Perlu Perbaikan'> = {};
    for (const d of student.dokumen || []) {
      map[d.id_dokumen] = d.status;
    }
    setDocStatuses(map);
    return () => {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [student]);

  if (!student) return null;

  const handleOpenDoc = async (docId: string, filename: string, downloadOnly = false) => {
    setPreviewLoading(true);
    const result = await fetchProtectedBlob(`/api/documents/${docId}/download`, token);
    setPreviewLoading(false);
    if (result.error || !result.blobUrl) {
      onNotify('error', result.error || 'Dokumen gagal dibuka.');
      return;
    }
    if (downloadOnly) {
      const a = document.createElement('a');
      a.href = result.blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(result.blobUrl);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(result.blobUrl);
    setPreviewMime(result.mimeType || '');
    setPreviewName(filename);
  };

  const handleSaveVerification = async () => {
    setSaving(true);
    const res = await apiRequest<PendaftaranRecord>(
      `/api/students/${student.id_pendaftaran}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status_pendaftaran: status,
          catatan_admin: catatan,
          dokumen_status: Object.entries(docStatuses).map(([id_dokumen, s]) => ({
            id_dokumen,
            status: s,
          })),
        }),
      },
      token,
    );
    setSaving(false);
    if (!res.ok || !res.data) {
      onNotify('error', res.message || 'Gagal menyimpan verifikasi.');
      return;
    }
    onNotify('success', `Status ${student.nomor_registrasi} diperbarui menjadi ${status}.`);
    onUpdated?.(res.data);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-3 sm:p-6 no-print">
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-[#0284C7]">{student.nomor_registrasi}</p>
            <h2 className="text-lg font-bold text-[#0B1F3A] mt-0.5 truncate">{student.nama_lengkap}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar: {formatDateTimeId(student.tanggal_daftar)} · Jurusan: {student.jurusan} · Guru: {student.nama_guru || '-'} ({student.token_guru})
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={pdfLoading}
              onClick={async () => {
                setPdfLoading(true);
                try {
                  await downloadRegistrationProofPdf(student);
                  onNotify('success', `Bukti pendaftaran ${student.nomor_registrasi} berhasil diunduh.`);
                } catch {
                  onNotify('error', 'Gagal membuat file PDF bukti pendaftaran.');
                } finally {
                  setPdfLoading(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {pdfLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{pdfLoading ? 'Membuat PDF...' : 'Bukti PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
              aria-label="Tutup detail"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Biodata Grid */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-sm">
            <DetailItem label="Jenis Kelamin" value={student.jenis_kelamin} />
            <DetailItem label="NISN" value={student.nisn} mono />
            <DetailItem label="NIK" value={student.nik} mono />
            <DetailItem label="Tempat, Tanggal Lahir" value={`${student.tempat_lahir}, ${student.tanggal_lahir}`} />
            <DetailItem label="Agama" value={student.agama} />
            <DetailItem label="No. WA Siswa" value={student.no_hp_siswa} mono />
            <DetailItem label="Asal Sekolah" value={`${student.asal_sekolah} (${student.tahun_lulus})`} />
            <DetailItem label="Nama Ayah" value={student.nama_ayah} />
            <DetailItem label="Nama Ibu" value={student.nama_ibu} />
            <DetailItem label="No. WA Orang Tua" value={student.no_hp_orang_tua} mono />
            <div className="sm:col-span-2">
              <DetailItem
                label="Alamat Lengkap"
                value={`${student.alamat}, ${student.desa}, ${student.kecamatan}, ${student.kabupaten}`}
              />
            </div>
          </section>

          {/* Documents */}
          <section className="pt-5 border-t border-slate-200">
            <h3 className="text-sm font-bold text-[#0B1F3A] mb-3">Dokumen Pendaftaran</h3>
            {(!student.dokumen || student.dokumen.length === 0) ? (
              <p className="text-sm text-slate-500">Belum ada berkas dokumen tercatat.</p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {student.dokumen.map((d) => (
                  <div
                    key={d.id_dokumen}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {d.jenis_dokumen} — {d.nama_file}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatBytes(d.ukuran_bytes)} · Status:{' '}
                          <span className={`font-medium ${getDocStatusColorClass(d.status)}`}>
                            {d.status}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {role === 'ADMIN' && (
                        <select
                          value={docStatuses[d.id_dokumen] || d.status}
                          onChange={(e) =>
                            setDocStatuses((prev) => ({
                              ...prev,
                              [d.id_dokumen]: e.target.value as 'Menunggu' | 'Valid' | 'Perlu Perbaikan',
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="Menunggu">Menunggu</option>
                          <option value="Valid">Valid</option>
                          <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenDoc(d.id_dokumen, d.nama_file, false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenDoc(d.id_dokumen, d.nama_file, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Unduh</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {previewLoading && (
              <div className="mt-4 p-4 border border-slate-200 rounded-lg text-sm text-slate-600 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memuat pratinjau dokumen aman...</span>
              </div>
            )}
            {previewUrl && !previewLoading && (
              <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                <div className="px-4 py-2 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 truncate">Pratinjau: {previewName}</span>
                  <div className="flex items-center gap-3 shrink-0">
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#0284C7] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Tab Baru</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(previewUrl);
                        setPreviewUrl(null);
                      }}
                      className="text-slate-500 hover:text-slate-800"
                    >
                      Tutup Pratinjau
                    </button>
                  </div>
                </div>
                <div className="p-3 flex justify-center max-h-96 overflow-auto">
                  {previewMime.startsWith('image/') ? (
                    <img src={previewUrl} alt={previewName} className="max-h-80 object-contain rounded" />
                  ) : (
                    <iframe src={previewUrl} title={previewName} className="w-full h-80 rounded bg-white" />
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Admin Verification Panel */}
          {role === 'ADMIN' ? (
            <section className="pt-5 border-t border-slate-200 space-y-4">
              <h3 className="text-sm font-bold text-[#0B1F3A]">Keputusan Verifikasi Admin</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Status Pendaftaran</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as RegistrationStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]"
                  >
                    {REGISTRATION_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Status Saat Ini</label>
                  <p className={`py-2 text-sm font-semibold ${getStatusColorClass(student.status_pendaftaran)}`}>
                    {student.status_pendaftaran}
                  </p>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Catatan Admin</label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Tuliskan catatan verifikasi atau instruksi perbaikan jika diperlukan..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveVerification}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors disabled:opacity-60"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Simpan Verifikasi</span>
                </button>
              </div>
            </section>
          ) : (
            <section className="pt-5 border-t border-slate-200 text-sm">
              <p className="text-xs font-semibold text-slate-500">Status & Catatan Admin</p>
              <p className={`mt-1 font-semibold ${getStatusColorClass(student.status_pendaftaran)}`}>
                {student.status_pendaftaran}
              </p>
              {student.catatan_admin && (
                <p className="mt-1 text-slate-700">{student.catatan_admin}</p>
              )}
            </section>
          )}

          {/* Status History */}
          {student.riwayat_status && student.riwayat_status.length > 0 && (
            <section className="pt-5 border-t border-slate-200">
              <h3 className="text-sm font-bold text-[#0B1F3A] mb-3">Riwayat Perubahan Status</h3>
              <div className="space-y-2 text-xs">
                {student.riwayat_status.map((h, i) => (
                  <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2 border-b border-slate-100 last:border-b-0">
                    <div>
                      <span className={`font-semibold ${getStatusColorClass(h.status)}`}>{h.status}</span>
                      <span className="text-slate-500"> · {h.catatan}</span>
                    </div>
                    <span className="text-slate-400 tabular-nums shrink-0">
                      {formatDateTimeId(h.tanggal)} · {h.oleh}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailItem({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-slate-900 font-medium break-words ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value || '-'}
      </p>
    </div>
  );
}
