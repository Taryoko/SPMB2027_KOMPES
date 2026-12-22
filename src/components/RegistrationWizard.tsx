import { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileUp,
  KeyRound,
  Printer,
  Trash2,
  AlertCircle,
  Loader2,
  Home,
} from 'lucide-react';
import type {
  DocumentKind,
  JurusanRecord,
  PendaftaranRecord,
  PengaturanRecord,
  UploadedDocumentInput,
} from '../types/ppdb';
import { apiRequest, fileToBase64 } from '../lib/api';
import { AGAMA_OPTIONS, SCHOOL_ASSETS, formatBytes, formatDateId, formatDateTimeId } from '../lib/constants';
import { downloadRegistrationProofPdf } from '../lib/pdf';

interface RegistrationWizardProps {
  pengaturan: PengaturanRecord;
  jurusan: JurusanRecord[];
  initialToken?: string;
  onBackHome: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

interface LocalDocFile extends UploadedDocumentInput {
  ukuran_bytes: number;
}

export function RegistrationWizard({
  pengaturan,
  jurusan,
  initialToken = '',
  onBackHome,
  onNotify,
}: RegistrationWizardProps) {
  const errorBoxRef = useRef<HTMLDivElement | null>(null);

  // Token Guru
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [tokenChecking, setTokenChecking] = useState(false);
  const [tokenError, setTokenError] = useState('');
  const [validatedGuru, setValidatedGuru] = useState<{ token: string; nama_guru: string } | null>(null);

  // Data Diri
  const [namaLengkap, setNamaLengkap] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<'Laki-laki' | 'Perempuan' | ''>('');
  const [nisn, setNisn] = useState('');
  const [nik, setNik] = useState('');
  const [tempatLahir, setTempatLahir] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [agama, setAgama] = useState('Islam');

  // Alamat & Kontak
  const [alamat, setAlamat] = useState('');
  const [desa, setDesa] = useState('');
  const [kecamatan, setKecamatan] = useState('');
  const [kabupaten, setKabupaten] = useState('Cilacap');
  const [noHpSiswa, setNoHpSiswa] = useState('');

  // Sekolah Asal
  const [asalSekolah, setAsalSekolah] = useState('');
  const [tahunLulus, setTahunLulus] = useState('2027');

  // Orang Tua
  const [namaAyah, setNamaAyah] = useState('');
  const [namaIbu, setNamaIbu] = useState('');
  const [noHpOrtu, setNoHpOrtu] = useState('');
  const [sameAddress, setSameAddress] = useState(true);
  const [alamatOrtu, setAlamatOrtu] = useState('');

  // Jurusan
  const [selectedJurusan, setSelectedJurusan] = useState(jurusan[0]?.kode_jurusan || 'TJKT');

  // Dokumen
  const [docKK, setDocKK] = useState<LocalDocFile | null>(null);
  const [docAkta, setDocAkta] = useState<LocalDocFile | null>(null);
  const [docLainnya, setDocLainnya] = useState<LocalDocFile | null>(null);

  // Submit State
  const [persetujuan, setPersetujuan] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedData, setSubmittedData] = useState<(PendaftaranRecord & { nama_jurusan?: string }) | null>(null);

  const showError = (msg: string) => {
    setFormError(msg);
    setTimeout(() => {
      errorBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  const handleValidateToken = async () => {
    setTokenError('');
    setFormError('');
    const code = tokenInput.trim().toUpperCase();
    if (!code) {
      setTokenError('Masukkan kode token guru terlebih dahulu.');
      return;
    }
    setTokenChecking(true);
    const res = await apiRequest<{ valid: boolean; token: string; nama_guru: string }>(
      '/api/validate-token',
      {
        method: 'POST',
        body: JSON.stringify({ token: code }),
      },
    );
    setTokenChecking(false);
    if (!res.ok || !res.data?.valid) {
      setValidatedGuru(null);
      setTokenError(res.message || 'Token tidak valid atau nonaktif.');
      return;
    }
    setValidatedGuru({ token: res.data.token, nama_guru: res.data.nama_guru });
    setTokenInput(res.data.token);
    onNotify('success', `Token valid. Terhubung dengan ${res.data.nama_guru}.`);
  };

  const handleFilePick = async (kind: DocumentKind, file: File | undefined) => {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      onNotify('error', 'Format file tidak didukung. Gunakan PDF, JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      onNotify('error', 'Ukuran file melebihi batas maksimal 5 MB.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      const item: LocalDocFile = {
        jenis_dokumen: kind,
        nama_file: file.name,
        mime_type: file.type,
        data_base64: base64,
        ukuran_bytes: file.size,
      };
      if (kind === 'KK') setDocKK(item);
      else if (kind === 'AKTA') setDocAkta(item);
      else setDocLainnya(item);
      setFormError('');
    } catch {
      onNotify('error', 'Gagal membaca berkas yang dipilih.');
    }
  };

  const validateAll = (): string => {
    if (pengaturan.token_wajib && !validatedGuru) {
      return 'Silakan verifikasi token guru terlebih dahulu.';
    }
    if (namaLengkap.trim().length < 3) return 'Nama lengkap wajib diisi minimal 3 karakter.';
    if (!jenisKelamin) return 'Pilih jenis kelamin.';
    if (nisn.replace(/\D/g, '').length !== 10) return 'NISN wajib terdiri dari tepat 10 digit angka.';
    if (nik.replace(/\D/g, '').length !== 16) return 'NIK wajib terdiri dari tepat 16 digit angka.';
    if (!tempatLahir.trim() || !tanggalLahir) return 'Tempat dan tanggal lahir wajib diisi.';
    if (!agama) return 'Pilih agama.';
    if (!alamat.trim() || !desa.trim() || !kecamatan.trim() || !kabupaten.trim()) {
      return 'Alamat lengkap, desa, kecamatan, dan kabupaten wajib diisi.';
    }
    if (noHpSiswa.replace(/\D/g, '').length < 9) return 'Nomor WhatsApp siswa minimal 9 digit angka.';
    if (asalSekolah.trim().length < 3) return 'Nama SMP/MTs asal wajib diisi.';
    if (tahunLulus.replace(/\D/g, '').length !== 4) return 'Tahun lulus harus 4 digit angka.';
    if (!namaAyah.trim() || !namaIbu.trim()) return 'Nama ayah dan nama ibu wajib diisi.';
    if (noHpOrtu.replace(/\D/g, '').length < 9) return 'Nomor WhatsApp orang tua minimal 9 digit angka.';
    if (!sameAddress && !alamatOrtu.trim()) return 'Alamat orang tua wajib diisi.';
    if (!selectedJurusan) return 'Pilih satu jurusan.';
    if (!docKK) return 'Dokumen wajib Kartu Keluarga (KK) belum diunggah.';
    if (!docAkta) return 'Dokumen wajib Akta Kelahiran belum diunggah.';
    if (!persetujuan) return 'Centang pernyataan kebenaran data sebelum mengirim pendaftaran.';
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateAll();
    if (err) {
      showError(err);
      return;
    }
    setFormError('');
    setSubmitting(true);

    const dokumen: UploadedDocumentInput[] = [];
    if (docKK) {
      dokumen.push({
        jenis_dokumen: docKK.jenis_dokumen,
        nama_file: docKK.nama_file,
        mime_type: docKK.mime_type,
        data_base64: docKK.data_base64,
      });
    }
    if (docAkta) {
      dokumen.push({
        jenis_dokumen: docAkta.jenis_dokumen,
        nama_file: docAkta.nama_file,
        mime_type: docAkta.mime_type,
        data_base64: docAkta.data_base64,
      });
    }
    if (docLainnya) {
      dokumen.push({
        jenis_dokumen: docLainnya.jenis_dokumen,
        nama_file: docLainnya.nama_file,
        mime_type: docLainnya.mime_type,
        data_base64: docLainnya.data_base64,
      });
    }

    const res = await apiRequest<PendaftaranRecord & { nama_jurusan?: string }>('/api/register', {
      method: 'POST',
      body: JSON.stringify({
        token_guru: validatedGuru?.token || '',
        nama_lengkap: namaLengkap.trim(),
        jenis_kelamin: jenisKelamin,
        nisn: nisn.replace(/\D/g, ''),
        nik: nik.replace(/\D/g, ''),
        tempat_lahir: tempatLahir.trim(),
        tanggal_lahir: tanggalLahir,
        agama,
        alamat: alamat.trim(),
        desa: desa.trim(),
        kecamatan: kecamatan.trim(),
        kabupaten: kabupaten.trim(),
        no_hp_siswa: noHpSiswa.replace(/\D/g, ''),
        asal_sekolah: asalSekolah.trim(),
        tahun_lulus: tahunLulus.replace(/\D/g, ''),
        nama_ayah: namaAyah.trim(),
        nama_ibu: namaIbu.trim(),
        no_hp_orang_tua: noHpOrtu.replace(/\D/g, ''),
        alamat_orang_tua: sameAddress
          ? `${alamat.trim()}, ${desa.trim()}, ${kecamatan.trim()}, ${kabupaten.trim()}`
          : alamatOrtu.trim(),
        jurusan: selectedJurusan,
        persetujuan,
        dokumen,
      }),
    });

    setSubmitting(false);
    if (!res.ok || !res.data) {
      showError(res.message || 'Gagal mengirim pendaftaran.');
      onNotify('error', res.message || 'Gagal mengirim pendaftaran.');
      return;
    }

    setSubmittedData(res.data);
    onNotify('success', `Pendaftaran berhasil! Nomor registrasi: ${res.data.nomor_registrasi}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadPdf = async () => {
    if (!submittedData) return;
    setPdfLoading(true);
    try {
      await downloadRegistrationProofPdf(submittedData, pengaturan.tahun_ajaran);
      onNotify('success', 'Bukti pendaftaran PDF berhasil diunduh.');
    } catch {
      onNotify('error', 'Gagal membuat file PDF bukti pendaftaran.');
    } finally {
      setPdfLoading(false);
    }
  };

  // Success / Printable PDF Proof View
  if (submittedData) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] py-8 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-[#0B1F3A]"
            >
              <Home className="w-4 h-4" />
              <span>Kembali ke Beranda</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak</span>
              </button>
              <button
                type="button"
                disabled={pdfLoading}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors disabled:opacity-60"
              >
                {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{pdfLoading ? 'Membuat PDF...' : 'Unduh Bukti (PDF)'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-10 print-sheet">
            <div className="no-print mb-5 pb-4 border-b border-slate-200 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <h1 className="text-base font-bold text-[#0B1F3A]">Pendaftaran Berhasil</h1>
            </div>

            {/* Official School Letterhead (KOP SURAT) */}
            <div className="mb-5">
              <img
                src={SCHOOL_ASSETS.kopSurat}
                alt="Kop Surat SMK Komputama Pesahangan"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block"
              />
            </div>

            <div className="text-center mb-5">
              <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A] uppercase tracking-wide">
                Bukti Pendaftaran Peserta Didik Baru
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Tahun Ajaran {pengaturan.tahun_ajaran}
              </p>
            </div>

            <div className="my-5 p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Nomor Registrasi</p>
                <p className="font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
                  {submittedData.nomor_registrasi}
                </p>
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-medium text-slate-500">Status</p>
                <p className="text-sm font-semibold text-amber-700">{submittedData.status_pendaftaran}</p>
                <p className="text-xs text-slate-500 mt-0.5">{formatDateTimeId(submittedData.tanggal_daftar)}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
              <SummaryRow label="Nama Lengkap" value={submittedData.nama_lengkap} />
              <SummaryRow label="Jenis Kelamin" value={submittedData.jenis_kelamin} />
              <SummaryRow label="NISN" value={submittedData.nisn} mono />
              <SummaryRow label="NIK" value={submittedData.nik} mono />
              <SummaryRow label="Tempat, Tanggal Lahir" value={`${submittedData.tempat_lahir}, ${formatDateId(submittedData.tanggal_lahir)}`} />
              <SummaryRow label="Agama" value={submittedData.agama} />
              <SummaryRow label="Asal Sekolah" value={`${submittedData.asal_sekolah} (${submittedData.tahun_lulus})`} />
              <SummaryRow label="No. WA Siswa" value={submittedData.no_hp_siswa} mono />
              <SummaryRow
                label="Alamat"
                value={`${submittedData.alamat}, ${submittedData.desa}, ${submittedData.kecamatan}, ${submittedData.kabupaten}`}
              />
              <SummaryRow label="Orang Tua" value={`${submittedData.nama_ayah} / ${submittedData.nama_ibu}`} />
              <SummaryRow label="No. WA Orang Tua" value={submittedData.no_hp_orang_tua} mono />
              <SummaryRow
                label="Jurusan"
                value={`${submittedData.jurusan}${submittedData.nama_jurusan ? ` — ${submittedData.nama_jurusan}` : ''}`}
              />
              <SummaryRow label="Token Guru" value={submittedData.token_guru} mono />
              <SummaryRow label="Guru Pembimbing" value={submittedData.nama_guru || '-'} />
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-700">
              {(submittedData.dokumen || []).map((d) => (
                <span key={d.id_dokumen}>
                  {d.jenis_dokumen}: <span className="font-medium">{d.nama_file}</span>
                </span>
              ))}
            </div>

            {/* Official Signature Area */}
            <div className="mt-10 grid grid-cols-2 gap-6 text-center text-sm text-slate-800">
              <div>
                <p className="text-xs text-slate-600">Mengetahui,</p>
                <p className="font-medium">Calon Peserta Didik</p>
                <div className="h-16" />
                <p className="font-semibold underline underline-offset-4">{submittedData.nama_lengkap}</p>
              </div>
              <div>
                <p className="text-xs text-slate-600">Pesahangan, {formatDateId(new Date().toISOString())}</p>
                <p className="font-medium">Panitia PPDB</p>
                <div className="h-16" />
                <p className="text-slate-600">( _____________________ )</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Beranda</span>
          </button>
          <span className="text-sm font-bold text-[#0B1F3A] truncate">
            Formulir PPDB {pengaturan.tahun_ajaran}
          </span>
          <img
            src={SCHOOL_ASSETS.logo}
            alt="Logo sekolah"
            referrerPolicy="no-referrer"
            className="w-8 h-8 object-contain shrink-0"
          />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {pengaturan.status_ppdb !== 'Dibuka' && (
            <div className="p-4 sm:p-5 bg-rose-50 text-sm text-rose-800 flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>Pendaftaran PPDB saat ini sedang ditutup.</span>
            </div>
          )}

          {/* 1. Token Guru */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">1. Token Guru</h2>
            <div className="flex flex-col sm:flex-row gap-2.5 max-w-lg">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="token-input"
                  type="text"
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value.toUpperCase());
                    setValidatedGuru(null);
                    setTokenError('');
                  }}
                  placeholder="Contoh: KMP-BD82K9"
                  className="w-full pl-10 pr-4 py-2.5 font-mono uppercase tracking-wider text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]"
                />
              </div>
              <button
                type="button"
                onClick={handleValidateToken}
                disabled={tokenChecking || pengaturan.status_ppdb !== 'Dibuka'}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {tokenChecking && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Verifikasi</span>
              </button>
            </div>
            {tokenError && (
              <p className="mt-2.5 text-sm text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{tokenError}</span>
              </p>
            )}
            {validatedGuru && (
              <p className="mt-2.5 text-sm text-emerald-700 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Token valid · Guru: {validatedGuru.nama_guru}</span>
              </p>
            )}
          </section>

          {/* 2. Data Diri */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">2. Data Diri</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel text="Nama Lengkap" required />
                <input
                  type="text"
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                  placeholder="Sesuai akta / ijazah"
                  className={inputCls}
                />
              </div>
              <div>
                <FieldLabel text="Jenis Kelamin" required />
                <select
                  value={jenisKelamin}
                  onChange={(e) => setJenisKelamin(e.target.value as 'Laki-laki' | 'Perempuan' | '')}
                  className={inputCls}
                >
                  <option value="">-- Pilih --</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div>
                <FieldLabel text="Agama" required />
                <select value={agama} onChange={(e) => setAgama(e.target.value)} className={inputCls}>
                  {AGAMA_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel text="NISN (10 digit)" required />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={nisn}
                  onChange={(e) => setNisn(e.target.value.replace(/\D/g, ''))}
                  placeholder="0012345678"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <FieldLabel text="NIK (16 digit)" required />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, ''))}
                  placeholder="3301012345670001"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <FieldLabel text="Tempat Lahir" required />
                <input
                  type="text"
                  value={tempatLahir}
                  onChange={(e) => setTempatLahir(e.target.value)}
                  placeholder="Cilacap"
                  className={inputCls}
                />
              </div>
              <div>
                <FieldLabel text="Tanggal Lahir" required />
                <input
                  type="date"
                  value={tanggalLahir}
                  onChange={(e) => setTanggalLahir(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 3. Alamat & Kontak */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">3. Alamat & Kontak</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel text="Alamat Lengkap (Jalan / Dusun / RT / RW)" required />
                <textarea
                  rows={2}
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Dusun Pesahangan RT 02 RW 01"
                  className={inputCls}
                />
              </div>
              <div>
                <FieldLabel text="Desa / Kelurahan" required />
                <input type="text" value={desa} onChange={(e) => setDesa(e.target.value)} className={inputCls} />
              </div>
              <div>
                <FieldLabel text="Kecamatan" required />
                <input type="text" value={kecamatan} onChange={(e) => setKecamatan(e.target.value)} className={inputCls} />
              </div>
              <div>
                <FieldLabel text="Kabupaten / Kota" required />
                <input type="text" value={kabupaten} onChange={(e) => setKabupaten(e.target.value)} className={inputCls} />
              </div>
              <div>
                <FieldLabel text="Nomor WhatsApp Siswa" required />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={noHpSiswa}
                  onChange={(e) => setNoHpSiswa(e.target.value.replace(/\D/g, ''))}
                  placeholder="081234567890"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </section>

          {/* 4. Sekolah Asal */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">4. Sekolah Asal</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel text="Nama SMP / MTs Asal" required />
                <input
                  type="text"
                  value={asalSekolah}
                  onChange={(e) => setAsalSekolah(e.target.value)}
                  placeholder="Contoh: SMP Negeri 1 Cimanggu"
                  className={inputCls}
                />
              </div>
              <div>
                <FieldLabel text="Tahun Lulus" required />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={tahunLulus}
                  onChange={(e) => setTahunLulus(e.target.value.replace(/\D/g, ''))}
                  placeholder="2027"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </section>

          {/* 5. Data Orang Tua */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">5. Data Orang Tua</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel text="Nama Ayah" required />
                <input type="text" value={namaAyah} onChange={(e) => setNamaAyah(e.target.value)} className={inputCls} />
              </div>
              <div>
                <FieldLabel text="Nama Ibu" required />
                <input type="text" value={namaIbu} onChange={(e) => setNamaIbu(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2 sm:max-w-xs">
                <FieldLabel text="Nomor WhatsApp Orang Tua" required />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={noHpOrtu}
                  onChange={(e) => setNoHpOrtu(e.target.value.replace(/\D/g, ''))}
                  placeholder="081234567890"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameAddress}
                    onChange={(e) => setSameAddress(e.target.checked)}
                    className="rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7]"
                  />
                  <span>Alamat orang tua sama dengan alamat siswa</span>
                </label>
              </div>
              {!sameAddress && (
                <div className="sm:col-span-2">
                  <FieldLabel text="Alamat Orang Tua" required />
                  <textarea
                    rows={2}
                    value={alamatOrtu}
                    onChange={(e) => setAlamatOrtu(e.target.value)}
                    className={inputCls}
                  />
                </div>
              )}
            </div>
          </section>

          {/* 6. Pilihan Jurusan */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">6. Pilihan Jurusan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {jurusan.map((j) => {
                const active = selectedJurusan === j.kode_jurusan;
                return (
                  <button
                    key={j.id_jurusan}
                    type="button"
                    onClick={() => setSelectedJurusan(j.kode_jurusan)}
                    className={`text-left p-4 rounded-xl border transition-colors ${
                      active
                        ? 'border-[#0284C7] bg-sky-50/70 ring-1 ring-[#0284C7]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs font-semibold text-[#0284C7]">{j.kode_jurusan}</p>
                        <p className="mt-0.5 text-sm font-bold text-[#0B1F3A]">{j.nama_jurusan}</p>
                      </div>
                      <div
                        className={`w-4.5 h-4.5 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                          active ? 'border-[#0284C7]' : 'border-slate-300'
                        }`}
                      >
                        {active && <div className="w-2 h-2 rounded-full bg-[#0284C7]" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 7. Upload Dokumen */}
          <section className="p-6 sm:p-7">
            <h2 className="text-base font-bold text-[#0B1F3A] mb-4">7. Upload Dokumen</h2>
            <div className="space-y-3">
              <UploadBox
                label="Kartu Keluarga (KK)"
                required
                file={docKK}
                onSelect={(f) => handleFilePick('KK', f)}
                onClear={() => setDocKK(null)}
              />
              <UploadBox
                label="Akta Kelahiran"
                required
                file={docAkta}
                onSelect={(f) => handleFilePick('AKTA', f)}
                onClear={() => setDocAkta(null)}
              />
              <UploadBox
                label="Dokumen Tambahan (SKL / Rapor / Sertifikat)"
                required={false}
                file={docLainnya}
                onSelect={(f) => handleFilePick('LAINNYA', f)}
                onClear={() => setDocLainnya(null)}
              />
            </div>
          </section>

          {/* 8. Persetujuan & Kirim */}
          <section className="p-6 sm:p-7 bg-slate-50/70 space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={persetujuan}
                onChange={(e) => {
                  setPersetujuan(e.target.checked);
                  setFormError('');
                }}
                className="mt-1 rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7]"
              />
              <span className="text-sm text-slate-800 leading-relaxed">
                Saya menyatakan bahwa data dan dokumen yang diisi sudah benar.
              </span>
            </label>

            {formError && (
              <div
                ref={errorBoxRef}
                className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Batal</span>
              </button>
              <button
                type="submit"
                disabled={submitting || pengaturan.status_ppdb !== 'Dibuka'}
                className="inline-flex items-center gap-2 px-7 py-2.5 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#112D52] rounded-lg transition-colors disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{submitting ? 'Mengirim...' : 'Kirim Pendaftaran'}</span>
              </button>
            </div>
          </section>
        </form>
      </main>
    </div>
  );
}

const inputCls =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/40 focus:border-[#0284C7]';

function FieldLabel({ text, required }: { text: string; required?: boolean }) {
  return (
    <label className="block text-sm font-medium text-slate-700 mb-1.5">
      {text} {required && <span className="text-rose-600">*</span>}
    </label>
  );
}

function SummaryRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-slate-900 font-medium break-words ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value || '-'}
      </p>
    </div>
  );
}

function UploadBox({
  label,
  required,
  file,
  onSelect,
  onClear,
}: {
  label: string;
  required: boolean;
  file: LocalDocFile | null;
  onSelect: (file: File | undefined) => void;
  onClear: () => void;
}) {
  return (
    <div className="px-4 py-3.5 rounded-lg border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#0B1F3A]">
          {label}{' '}
          {required ? (
            <span className="text-rose-600">*</span>
          ) : (
            <span className="text-xs font-normal text-slate-500">(Opsional)</span>
          )}
        </p>
        {file ? (
          <p className="mt-0.5 text-xs text-emerald-700 truncate">
            {file.nama_file} · {formatBytes(file.ukuran_bytes)}
          </p>
        ) : (
          <p className="mt-0.5 text-xs text-slate-500">PDF/JPG/PNG/WEBP, maks. 5 MB</p>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {file && (
          <button
            type="button"
            onClick={onClear}
            className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
            aria-label={`Hapus ${label}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0">
          <FileUp className="w-4 h-4" />
          <span>{file ? 'Ganti' : 'Pilih File'}</span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={(e) => {
              onSelect(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>
      </div>
    </div>
  );
}
