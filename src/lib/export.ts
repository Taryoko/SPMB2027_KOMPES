import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import type { PendaftaranRecord } from '../types/ppdb';
import { formatDateId } from './constants';

export async function exportStudentsToExcel(students: PendaftaranRecord[], filename: string) {
  const headerRow: Row = [
    'No',
    'Nomor Registrasi',
    'Tanggal Daftar',
    'Nama Lengkap',
    'Jenis Kelamin',
    'NISN',
    'NIK',
    'Tempat Lahir',
    'Tanggal Lahir',
    'Agama',
    'Alamat',
    'Desa',
    'Kecamatan',
    'Kabupaten',
    'Asal Sekolah',
    'Tahun Lulus',
    'Nama Ayah',
    'Nama Ibu',
    'No WA Siswa',
    'No WA Orang Tua',
    'Jurusan',
    'Token Guru',
    'Guru Pembimbing',
    'Status Pendaftaran',
    'Catatan Admin',
  ].map((label) => ({ value: label, fontWeight: 'bold' as const }));

  const dataRows: Row[] = students.map((p, index) => [
    { value: index + 1 },
    { value: p.nomor_registrasi },
    { value: formatDateId(p.tanggal_daftar) },
    { value: p.nama_lengkap },
    { value: p.jenis_kelamin },
    { value: p.nisn },
    { value: p.nik },
    { value: p.tempat_lahir },
    { value: p.tanggal_lahir },
    { value: p.agama },
    { value: p.alamat },
    { value: p.desa },
    { value: p.kecamatan },
    { value: p.kabupaten },
    { value: p.asal_sekolah },
    { value: p.tahun_lulus },
    { value: p.nama_ayah },
    { value: p.nama_ibu },
    { value: p.no_hp_siswa },
    { value: p.no_hp_orang_tua },
    { value: p.jurusan },
    { value: p.token_guru },
    { value: p.nama_guru || '-' },
    { value: p.status_pendaftaran },
    { value: p.catatan_admin || '-' },
  ]);

  await writeXlsxFile([headerRow, ...dataRows], {
    sheet: 'Data Pendaftaran',
  }).toFile(`${filename}.xlsx`);
}

export async function downloadServerCsv(token: string, filename: string): Promise<string | null> {
  try {
    const res = await fetch('/api/export/students', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 'Gagal mengunduh laporan CSV.';
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return null;
  } catch {
    return 'Koneksi gagal saat mengunduh CSV.';
  }
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
