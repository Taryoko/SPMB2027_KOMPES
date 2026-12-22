export type UserRole = 'ADMIN' | 'GURU';

export type RegistrationStatus =
  | 'Menunggu Verifikasi'
  | 'Sedang Diverifikasi'
  | 'Diterima'
  | 'Ditolak'
  | 'Perlu Perbaikan';

export type RecordStatus = 'Aktif' | 'Nonaktif';

export type DocumentKind = 'KK' | 'AKTA' | 'LAINNYA';

export interface GuruRecord {
  id_guru: string;
  nama_guru: string;
  email: string;
  token: string;
  token_history?: string[];
  status: RecordStatus;
  tanggal_dibuat: string;
  total_pendaftar?: number;
}

export interface DokumenRecord {
  id_dokumen: string;
  id_pendaftaran: string;
  jenis_dokumen: DocumentKind;
  file_id: string;
  nama_file: string;
  mime_type: string;
  ukuran_bytes: number;
  status: 'Menunggu' | 'Valid' | 'Perlu Perbaikan';
  tanggal_upload: string;
}

export interface PendaftaranRecord {
  id_pendaftaran: string;
  nomor_registrasi: string;
  tanggal_daftar: string;
  nama_lengkap: string;
  jenis_kelamin: 'Laki-laki' | 'Perempuan';
  nisn: string;
  nik: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  agama: string;
  alamat: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  asal_sekolah: string;
  tahun_lulus: string;
  nama_ayah: string;
  nama_ibu: string;
  no_hp_siswa: string;
  no_hp_orang_tua: string;
  alamat_orang_tua: string;
  jurusan: string;
  id_guru: string;
  nama_guru?: string;
  token_guru: string;
  status_pendaftaran: RegistrationStatus;
  status_verifikasi: string;
  catatan_admin: string;
  riwayat_status?: Array<{
    tanggal: string;
    status: RegistrationStatus;
    catatan: string;
    oleh: string;
  }>;
  dokumen?: DokumenRecord[];
}

export interface AkunRecord {
  id_akun: string;
  id_pengguna: string;
  nama: string;
  email: string;
  role: UserRole;
  status: RecordStatus;
}

export interface JurusanRecord {
  id_jurusan: string;
  kode_jurusan: string;
  nama_jurusan: string;
  deskripsi: string;
  status: RecordStatus;
}

export interface PengaturanRecord {
  nama_sekolah: string;
  tahun_ajaran: string;
  status_ppdb: 'Dibuka' | 'Ditutup';
  token_wajib: boolean;
  batas_pendaftaran: string;
  alamat_sekolah: string;
  telepon_sekolah: string;
  email_sekolah: string;
  whatsapp_panitia: string;
}

export interface LogAktivitasRecord {
  id_log: string;
  tanggal: string;
  id_pengguna: string;
  nama_pengguna: string;
  role: UserRole | 'SISWA' | 'SYSTEM';
  aktivitas: string;
  keterangan: string;
}

export interface PublicInfoResponse {
  pengaturan: PengaturanRecord;
  jurusan: JurusanRecord[];
  status: {
    needsAdminSetup: boolean;
    backendMode: 'gas' | 'local';
  };
}

export interface AuthSession {
  token: string;
  user: AkunRecord & {
    token_guru?: string;
  };
}

export interface DashboardAdminResponse {
  stats: {
    total_pendaftar: number;
    pendaftar_hari_ini: number;
    total_guru: number;
    pendaftar_tjkt: number;
    pendaftar_lainnya: number;
    menunggu_verifikasi: number;
    sedang_diverifikasi: number;
    diterima: number;
    ditolak: number;
    perlu_perbaikan: number;
  };
  charts: {
    by_date: Array<{ tanggal: string; jumlah: number }>;
    by_major: Array<{ jurusan: string; jumlah: number }>;
    by_teacher: Array<{ guru: string; jumlah: number }>;
  };
  recent_students: PendaftaranRecord[];
}

export interface DashboardGuruResponse {
  guru: GuruRecord;
  stats: {
    total_pendaftar: number;
    pendaftar_hari_ini: number;
    by_major: Array<{ jurusan: string; jumlah: number }>;
    menunggu_verifikasi: number;
    diterima: number;
  };
  students: PendaftaranRecord[];
}

export interface UploadedDocumentInput {
  jenis_dokumen: DocumentKind;
  nama_file: string;
  mime_type: string;
  data_base64: string;
}
