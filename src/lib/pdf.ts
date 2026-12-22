import { jsPDF } from 'jspdf';
import type { PendaftaranRecord } from '../types/ppdb';
import { SCHOOL_ASSETS, formatDateId, formatDateTimeId } from './constants';

async function loadImageAsDataUrl(src: string): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca gambar kop surat'));
      reader.readAsDataURL(blob);
    });
    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 925, height: img.naturalHeight || 225 });
      img.onerror = () => resolve({ width: 925, height: 225 });
      img.src = dataUrl;
    });
    return { dataUrl, ...dims };
  } catch {
    return null;
  }
}

function safe(val: string | undefined | null): string {
  const s = String(val ?? '').trim();
  return s || '-';
}

export async function downloadRegistrationProofPdf(
  student: PendaftaranRecord & { nama_jurusan?: string },
  tahunAjaran = '2027/2028',
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 10;

  // 1. Official Letterhead (KOP SURAT)
  const kop = await loadImageAsDataUrl(SCHOOL_ASSETS.kopSurat);
  if (kop) {
    const ratio = kop.height / kop.width;
    const kopHeight = contentWidth * ratio;
    doc.addImage(kop.dataUrl, 'PNG', marginX, y, contentWidth, kopHeight, undefined, 'FAST');
    y += kopHeight + 6;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(11, 31, 58);
    doc.text('SMK KOMPUTAMA PESAHANGAN', pageWidth / 2, y + 6, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text("Jl. Masjid Jami' Al-Hikmah RT 01 RW 02 Ds. Pesahangan Cimanggu, Cilacap 53256", pageWidth / 2, y + 12, {
      align: 'center',
    });
    doc.setDrawColor(11, 31, 58);
    doc.setLineWidth(0.7);
    doc.line(marginX, y + 15, pageWidth - marginX, y + 15);
    y += 22;
  }

  // 2. Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(11, 31, 58);
  doc.text('BUKTI PENDAFTARAN PESERTA DIDIK BARU', pageWidth / 2, y, { align: 'center' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`TAHUN AJARAN ${tahunAjaran}`, pageWidth / 2, y, { align: 'center' });
  y += 7;

  // 3. Registration Number Highlight Box
  const boxHeight = 19;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, boxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('NOMOR REGISTRASI', marginX + 5, y + 6);
  doc.setFont('courier', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(11, 31, 58);
  doc.text(safe(student.nomor_registrasi), marginX + 5, y + 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('STATUS PENDAFTARAN', pageWidth - marginX - 5, y + 6, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(180, 83, 9);
  doc.text(safe(student.status_pendaftaran), pageWidth - marginX - 5, y + 11.2, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Daftar: ${formatDateTimeId(student.tanggal_daftar)}`, pageWidth - marginX - 5, y + 15.6, {
    align: 'right',
  });
  y += boxHeight + 7;

  // Helpers for sections and key-value rows
  const drawSectionHeader = (title: string) => {
    doc.setFillColor(11, 31, 58);
    doc.rect(marginX, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(title, marginX + 3, y + 4.4);
    y += 9;
  };

  const labelWidth = 46;
  const valueWidth = contentWidth - labelWidth - 6;

  const drawRow = (label: string, value: string, mono = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const wrapped = doc.splitTextToSize(safe(value), valueWidth);
    const lineHeight = 4.6;
    const rowHeight = Math.max(lineHeight, wrapped.length * lineHeight);

    doc.setTextColor(71, 85, 105);
    doc.text(label, marginX + 2, y);
    doc.text(':', marginX + labelWidth - 1, y);

    doc.setFont(mono ? 'courier' : 'helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(wrapped, marginX + labelWidth + 2, y);

    y += rowHeight + 1.1;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, y - 0.9, pageWidth - marginX, y - 0.9);
    y += 2.2;
  };

  // A. Data Diri
  drawSectionHeader('A. DATA DIRI CALON SISWA');
  drawRow('Nama Lengkap', student.nama_lengkap);
  drawRow('Jenis Kelamin', student.jenis_kelamin);
  drawRow('NISN / NIK', `${safe(student.nisn)}  /  ${safe(student.nik)}`, true);
  drawRow('Tempat, Tanggal Lahir', `${safe(student.tempat_lahir)}, ${formatDateId(student.tanggal_lahir)}`);
  drawRow('Agama', student.agama);
  drawRow('No. WhatsApp Siswa', student.no_hp_siswa, true);
  drawRow('Asal Sekolah', `${safe(student.asal_sekolah)} (Lulus ${safe(student.tahun_lulus)})`);
  drawRow(
    'Alamat Lengkap',
    `${safe(student.alamat)}, Desa ${safe(student.desa)}, Kec. ${safe(student.kecamatan)}, Kab. ${safe(student.kabupaten)}`,
  );
  y += 2.5;

  // B. Data Orang Tua
  drawSectionHeader('B. DATA ORANG TUA / WALI');
  drawRow('Nama Ayah', student.nama_ayah);
  drawRow('Nama Ibu', student.nama_ibu);
  drawRow('No. WhatsApp Orang Tua', student.no_hp_orang_tua, true);
  drawRow('Alamat Orang Tua', student.alamat_orang_tua || student.alamat);
  y += 2.5;

  // C. Data Pendaftaran & Berkas
  drawSectionHeader('C. PILIHAN JURUSAN & DOKUMEN');
  drawRow(
    'Jurusan Pilihan',
    student.nama_jurusan ? `${student.jurusan} — ${student.nama_jurusan}` : student.jurusan,
  );
  drawRow('Guru Pembimbing', `${safe(student.nama_guru)} (Token: ${safe(student.token_guru)})`);
  const docSummary =
    student.dokumen && student.dokumen.length > 0
      ? student.dokumen.map((d) => `${d.jenis_dokumen}: ${d.nama_file}`).join('\n')
      : 'Tidak ada daftar berkas terlampir';
  drawRow('Dokumen Terunggah', docSummary);
  y += 5;

  // Ensure signature fits comfortably on page 1
  if (y > 238) {
    doc.addPage();
    y = 20;
  }

  // 4. Signature Block
  const sigTop = y + 3;
  const leftCenter = marginX + 42;
  const rightCenter = pageWidth - marginX - 42;
  const todayLabel = formatDateId(new Date().toISOString());

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', leftCenter, sigTop + 4, { align: 'center' });
  doc.text('Calon Peserta Didik', leftCenter, sigTop + 9, { align: 'center' });

  doc.text(`Pesahangan, ${todayLabel}`, rightCenter, sigTop + 4, { align: 'center' });
  doc.text('Panitia PPDB', rightCenter, sigTop + 9, { align: 'center' });

  const lineY = sigTop + 29;
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.line(leftCenter - 30, lineY, leftCenter + 30, lineY);
  doc.line(rightCenter - 30, lineY, rightCenter + 30, lineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(safe(student.nama_lengkap), leftCenter, lineY + 4.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Petugas Verifikasi', rightCenter, lineY + 4.5, { align: 'center' });

  // 5. Footer Note
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Simpan bukti pendaftaran ini dan tunjukkan saat verifikasi berkas / daftar ulang di SMK Komputama Pesahangan.',
    pageWidth / 2,
    287,
    { align: 'center' },
  );

  const safeReg = safe(student.nomor_registrasi).replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`bukti_pendaftaran_${safeReg}.pdf`);
}
