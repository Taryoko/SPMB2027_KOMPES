import type { RegistrationStatus } from '../types/ppdb';

export const SCHOOL_ASSETS = {
  logo: '/assets/aistudio/WhatsApp_Image_2026-04-20_at_08.45.19-removebg-preview_8a3fb2a6.png',
  kopSurat: '/assets/aistudio/KOP_SURAT_fc3ab6db.png',
  heroCampus: '/assets/aistudio/WhatsApp_Image_2026-11-10_at_09.52.21_43229272.jpeg',
  labTjkt: '/src/assets/images/lab_tjkt_networking_1797675073148.jpg',
  labDigital: '/src/assets/images/smk_digital_campus_1797675073281.jpg',
};

export const REGISTRATION_STATUSES: RegistrationStatus[] = [
  'Menunggu Verifikasi',
  'Sedang Diverifikasi',
  'Diterima',
  'Ditolak',
  'Perlu Perbaikan',
];

export const AGAMA_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];

export function getStatusColorClass(status: RegistrationStatus): string {
  switch (status) {
    case 'Diterima':
      return 'text-emerald-700';
    case 'Sedang Diverifikasi':
      return 'text-sky-700';
    case 'Perlu Perbaikan':
      return 'text-amber-700';
    case 'Ditolak':
      return 'text-rose-700';
    default:
      return 'text-slate-600';
  }
}

export function getDocStatusColorClass(status: string): string {
  if (status === 'Valid') return 'text-emerald-700';
  if (status === 'Perlu Perbaikan') return 'text-amber-700';
  return 'text-slate-600';
}

export function formatDateId(iso: string | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeId(iso: string | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PERSYARATAN_LIST = [
  'Lulusan / kelas IX SMP/MTs sederajat.',
  'Token pendaftaran dari guru SMK Komputama Pesahangan.',
  'Scan/foto Kartu Keluarga (KK) — maks. 5 MB.',
  'Scan/foto Akta Kelahiran — maks. 5 MB.',
  'NISN (10 digit), NIK (16 digit), dan nomor WhatsApp aktif.',
];

export const ALUR_PENDAFTARAN = [
  {
    step: '01',
    title: 'Minta Token Guru',
    desc: 'Hubungi guru untuk mendapatkan kode token.',
  },
  {
    step: '02',
    title: 'Isi Formulir',
    desc: 'Masukkan token dan lengkapi biodata diri.',
  },
  {
    step: '03',
    title: 'Upload Dokumen',
    desc: 'Unggah KK dan Akta Kelahiran.',
  },
  {
    step: '04',
    title: 'Cetak Bukti PDF',
    desc: 'Simpan nomor registrasi otomatis Anda.',
  },
  {
    step: '05',
    title: 'Verifikasi Panitia',
    desc: 'Tunggu pemeriksaan berkas oleh sekolah.',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Perlu buat akun untuk mendaftar?',
    a: 'Tidak perlu. Langsung klik Daftar Sekarang dan masukkan token guru.',
  },
  {
    q: 'Format dokumen apa yang diterima?',
    a: 'PDF, JPG, PNG, atau WEBP dengan ukuran maksimal 5 MB per file.',
  },
  {
    q: 'Bagaimana jika token tidak valid atau nonaktif?',
    a: 'Cek ulang penulisan token atau hubungi guru pemilik token.',
  },
  {
    q: 'Bisa memperbaiki data setelah terkirim?',
    a: 'Hubungi panitia PPDB atau guru pembimbing agar dibantu admin.',
  },
];
