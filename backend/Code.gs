/**
 * =====================================================================
 * BACKEND GOOGLE APPS SCRIPT — PPDB ONLINE SMK KOMPUTAMA PESAHANGAN
 * Tahun Ajaran 2027/2028
 * =====================================================================
 * Database  : Google Spreadsheet (DATABASE_PPDB_SMK_KOMPUTAMA_2027_2028)
 * Dokumen   : Google Drive (Folder Privat berdasarkan Nomor Registrasi)
 * Endpoint  : Web App (Execute as: Me | Who has access: Anyone)
 *
 * Langkah Setup:
 * 1. Buat Spreadsheet baru bernama: DATABASE_PPDB_SMK_KOMPUTAMA_2027_2028
 * 2. Buka Ekstensi > Apps Script, tempel seluruh kode ini ke Code.gs.
 * 3. Di Project Settings > Script Properties, tambahkan:
 *    - SPREADSHEET_ID       : ID dari URL Spreadsheet (jika bukan bound script)
 *    - DRIVE_ROOT_FOLDER_ID : ID folder Google Drive privat untuk upload dokumen
 *    - API_SECRET           : Sama persis dengan GAS_API_SECRET di Secrets website
 * 4. Jalankan fungsi `initializeDatabase()` sekali dari editor Apps Script.
 * 5. (Opsional) Jalankan `createInitialAdmin('Nama Admin', 'email@domain.com', 'PasswordMin8')`
 *    agar admin juga bisa login langsung dari sheet AKUN.
 * 6. Klik Deploy > Manage deployments > Edit (ikon pensil) > Version: New version > Deploy.
 *    (Jika belum pernah deploy: Deploy > New deployment > Web app >
 *     Execute as: Me | Who has access: Anyone > Copy URL ke GAS_WEBAPP_URL).
 */

const GAS_VERSION = '2.0.0';

const SHEETS = {
  GURU: [
    'id_guru', 'nama_guru', 'email', 'token', 'status', 'tanggal_dibuat', 'token_history'
  ],
  PENDAFTARAN: [
    'id_pendaftaran', 'nomor_registrasi', 'tanggal_daftar', 'nama_lengkap',
    'jenis_kelamin', 'nisn', 'nik', 'tempat_lahir', 'tanggal_lahir', 'agama',
    'alamat', 'desa', 'kecamatan', 'kabupaten', 'asal_sekolah', 'tahun_lulus',
    'nama_ayah', 'nama_ibu', 'no_hp_siswa', 'no_hp_orang_tua', 'jurusan',
    'id_guru', 'token_guru', 'status_pendaftaran', 'status_verifikasi', 'catatan_admin',
    'alamat_orang_tua'
  ],
  DOKUMEN: [
    'id_dokumen', 'id_pendaftaran', 'jenis_dokumen', 'file_id',
    'nama_file', 'status', 'tanggal_upload', 'mime_type', 'ukuran_bytes'
  ],
  AKUN: [
    'id_akun', 'id_pengguna', 'nama', 'email', 'password_hash', 'role', 'status'
  ],
  JURUSAN: [
    'id_jurusan', 'nama_jurusan', 'deskripsi', 'status', 'kode_jurusan'
  ],
  PENGATURAN: [
    'nama_sekolah', 'tahun_ajaran', 'status_ppdb', 'token_wajib', 'batas_pendaftaran',
    'alamat_sekolah', 'telepon_sekolah', 'email_sekolah', 'whatsapp_panitia'
  ],
  LOG_AKTIVITAS: [
    'id_log', 'tanggal', 'id_pengguna', 'role', 'aktivitas', 'keterangan', 'nama_pengguna'
  ]
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = (props.getProperty('SPREADSHEET_ID') || '').trim();
  if (id) return SpreadsheetApp.openById(id);
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('SPREADSHEET_ID belum diatur di Script Properties Apps Script.');
}

function ensureSheet_(ss, name) {
  const expectedHeaders = SHEETS[name];
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(expectedHeaders);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(expectedHeaders);
    sheet.setFrozenRows(1);
    return sheet;
  }
  // Auto-append any new optional headers without shifting existing columns
  const lastCol = Math.max(1, sheet.getLastColumn());
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h || '').trim());
  let added = false;
  expectedHeaders.forEach((h) => {
    if (currentHeaders.indexOf(h) === -1) {
      currentHeaders.push(h);
      sheet.getRange(1, currentHeaders.length).setValue(h);
      added = true;
    }
  });
  if (added) sheet.setFrozenRows(1);
  return sheet;
}

function initializeDatabase() {
  const ss = getSpreadsheet_();
  Object.keys(SHEETS).forEach((name) => {
    ensureSheet_(ss, name);
  });

  // Seed Jurusan utama TJKT dan TO jika kosong
  const jurSheet = ss.getSheetByName('JURUSAN');
  if (jurSheet.getLastRow() === 1) {
    appendRowByHeaders_(jurSheet, {
      id_jurusan: 'JUR-001',
      kode_jurusan: 'TJKT',
      nama_jurusan: 'Teknik Jaringan Komputer dan Telekomunikasi',
      deskripsi: 'Instalasi jaringan LAN/WAN, administrasi server, fiber optik, dan keamanan jaringan.',
      status: 'Aktif'
    });
    appendRowByHeaders_(jurSheet, {
      id_jurusan: 'JUR-002',
      kode_jurusan: 'TO',
      nama_jurusan: 'Teknik Otomotif',
      deskripsi: 'Perawatan, perbaikan, diagnosa mesin, kelistrikan, dan sasis kendaraan bermotor.',
      status: 'Aktif'
    });
  }

  // Seed Pengaturan default jika kosong
  const setSheet = ss.getSheetByName('PENGATURAN');
  if (setSheet.getLastRow() === 1) {
    appendRowByHeaders_(setSheet, {
      nama_sekolah: 'SMK Komputama Pesahangan',
      tahun_ajaran: '2027/2028',
      status_ppdb: 'Dibuka',
      token_wajib: true,
      batas_pendaftaran: '2027-07-15',
      alamat_sekolah: 'Jl. Raya Pesahangan, Kec. Cimanggu, Kab. Cilacap, Jawa Tengah',
      telepon_sekolah: '(0280) 621-2027',
      email_sekolah: 'ppdb@smkkomputamapesahangan.sch.id',
      whatsapp_panitia: '6281200002027'
    });
  }

  return 'Database PPDB SMK Komputama Pesahangan berhasil diinisialisasi di: ' + ss.getName();
}

function getHeaders_(sheet) {
  const lastCol = Math.max(1, sheet.getLastColumn());
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map((h) => String(h || '').trim());
}

function appendRowByHeaders_(sheet, data) {
  const headers = getHeaders_(sheet);
  const row = headers.map((h) => (data[h] !== undefined && data[h] !== null ? data[h] : ''));
  sheet.appendRow(row);
}

function updateRowByHeaders_(sheet, rowIndex, patch) {
  const headers = getHeaders_(sheet);
  const range = sheet.getRange(rowIndex, 1, 1, headers.length);
  const current = range.getValues()[0];
  headers.forEach((h, i) => {
    if (patch[h] !== undefined) {
      current[i] = patch[h];
    }
  });
  range.setValues([current]);
}

function getRows_(sheet) {
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map((h) => String(h || '').trim());
  return values.slice(1).map((row, idx) => {
    const obj = { _rowIndex: idx + 2 };
    headers.forEach((h, i) => {
      if (h) obj[h] = row[i];
    });
    return obj;
  });
}

function toIso_(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val).trim();
}

function parseTokenHistory_(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String);
  const s = String(val).trim();
  if (!s) return [];
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch (e) {
    // Fallback comma-separated
  }
  return s.split(',').map((x) => x.trim()).filter(Boolean);
}

function toBool_(val, fallback) {
  if (typeof val === 'boolean') return val;
  const s = String(val || '').trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'ya' || s === 'yes') return true;
  if (s === 'false' || s === '0' || s === 'tidak' || s === 'no') return false;
  return fallback;
}

function hashPassword_(password, salt) {
  const useSalt = salt || Utilities.getUuid().replace(/-/g, '');
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    useSalt + ':' + password,
    Utilities.Charset.UTF_8
  );
  const hex = bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
  return useSalt + ':' + hex;
}

function verifyPassword_(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  return hashPassword_(password, parts[0]) === storedHash;
}

function createInitialAdmin(nama, email, password) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheet_(ss, 'AKUN');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rows = getRows_(sheet);
    if (rows.some((r) => String(r.email || '').trim().toLowerCase() === cleanEmail)) {
      throw new Error('Email admin sudah terdaftar.');
    }
    appendRowByHeaders_(sheet, {
      id_akun: 'AKUN-ADM-' + Utilities.getUuid().slice(0, 4).toUpperCase(),
      id_pengguna: 'ADM-' + Utilities.getUuid().slice(0, 4).toUpperCase(),
      nama: String(nama || 'Administrator PPDB').trim(),
      email: cleanEmail,
      password_hash: hashPassword_(password),
      role: 'ADMIN',
      status: 'Aktif'
    });
    logActivity_('ADM-001', 'ADMIN', 'Inisialisasi Admin', 'Akun admin dibuat: ' + cleanEmail, String(nama || 'Administrator'));
    return 'Admin berhasil dibuat untuk ' + cleanEmail;
  } finally {
    lock.releaseLock();
  }
}

function logActivity_(idPengguna, role, aktivitas, keterangan, namaPengguna) {
  try {
    const ss = getSpreadsheet_();
    const sheet = ensureSheet_(ss, 'LOG_AKTIVITAS');
    appendRowByHeaders_(sheet, {
      id_log: 'LOG-' + Utilities.getUuid().slice(0, 8).toUpperCase(),
      tanggal: new Date().toISOString(),
      id_pengguna: idPengguna || 'SYSTEM',
      role: role || 'SYSTEM',
      aktivitas: String(aktivitas || '').slice(0, 120),
      keterangan: String(keterangan || '').slice(0, 300),
      nama_pengguna: String(namaPengguna || idPengguna || 'Sistem').slice(0, 120)
    });
  } catch (e) {
    // Non-fatal logging failure
  }
}

function createSession_(akun) {
  const token = Utilities.getUuid() + '-' + Utilities.getUuid();
  CacheService.getScriptCache().put(
    'SES_' + token,
    JSON.stringify({
      id_akun: akun.id_akun,
      id_pengguna: akun.id_pengguna,
      nama: akun.nama,
      email: akun.email,
      role: akun.role
    }),
    21600
  );
  return token;
}

function getSession_(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('SES_' + token);
  return raw ? JSON.parse(raw) : null;
}

function resolveSession_(p, isSecretVerified) {
  const fromToken = getSession_(p.sessionToken);
  if (fromToken) return fromToken;
  if (isSecretVerified && p.actingUser && p.actingUser.role) {
    const role = String(p.actingUser.role).toUpperCase();
    if (role === 'ADMIN' || role === 'GURU') {
      return {
        id_akun: String(p.actingUser.id_akun || 'SERVER'),
        id_pengguna: String(p.actingUser.id_pengguna || 'SERVER'),
        nama: String(p.actingUser.nama || role),
        email: String(p.actingUser.email || ''),
        role
      };
    }
  }
  return null;
}

function generateUniqueToken_(guruRows) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existing = {};
  guruRows.forEach((g) => {
    existing[String(g.token || '').trim().toUpperCase()] = true;
    parseTokenHistory_(g.token_history).forEach((old) => {
      existing[String(old).trim().toUpperCase()] = true;
    });
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    let t = 'KMP-';
    for (let i = 0; i < 6; i++) {
      t += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    if (!existing[t]) return t;
  }
  return 'KMP-' + Utilities.getUuid().slice(0, 6).toUpperCase();
}

function normalizeMajor_(r) {
  const id = String(r.id_jurusan || '').trim();
  const kode = String(r.kode_jurusan || id).trim().toUpperCase();
  return {
    id_jurusan: id || kode,
    kode_jurusan: kode,
    nama_jurusan: String(r.nama_jurusan || '').trim(),
    deskripsi: String(r.deskripsi || '').trim(),
    status: String(r.status || 'Aktif').trim() === 'Nonaktif' ? 'Nonaktif' : 'Aktif'
  };
}

function normalizeSettings_(r) {
  return {
    nama_sekolah: String((r && r.nama_sekolah) || 'SMK Komputama Pesahangan').trim(),
    tahun_ajaran: String((r && r.tahun_ajaran) || '2027/2028').trim(),
    status_ppdb: String((r && r.status_ppdb) || 'Dibuka').trim() === 'Ditutup' ? 'Ditutup' : 'Dibuka',
    token_wajib: toBool_(r && r.token_wajib, true),
    batas_pendaftaran: r && r.batas_pendaftaran ? toIso_(r.batas_pendaftaran).slice(0, 10) : '2027-07-15',
    alamat_sekolah: String((r && r.alamat_sekolah) || 'Jl. Raya Pesahangan, Kec. Cimanggu, Kab. Cilacap, Jawa Tengah').trim(),
    telepon_sekolah: String((r && r.telepon_sekolah) || '(0280) 621-2027').trim(),
    email_sekolah: String((r && r.email_sekolah) || 'ppdb@smkkomputamapesahangan.sch.id').trim(),
    whatsapp_panitia: String((r && r.whatsapp_panitia) || '6281200002027').replace(/^'/, '').trim()
  };
}

function normalizeTeacher_(g, pendaftaranRows) {
  const idGuru = String(g.id_guru || '').trim();
  const total = pendaftaranRows
    ? pendaftaranRows.filter((p) => String(p.id_guru || '').trim() === idGuru).length
    : 0;
  return {
    id_guru: idGuru,
    nama_guru: String(g.nama_guru || '').trim(),
    email: String(g.email || '').trim().toLowerCase(),
    token: String(g.token || '').trim().toUpperCase(),
    token_history: parseTokenHistory_(g.token_history),
    status: String(g.status || 'Aktif').trim() === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
    tanggal_dibuat: toIso_(g.tanggal_dibuat),
    total_pendaftar: total
  };
}

function normalizeDoc_(d) {
  return {
    id_dokumen: String(d.id_dokumen || '').trim(),
    id_pendaftaran: String(d.id_pendaftaran || '').trim(),
    jenis_dokumen: String(d.jenis_dokumen || 'LAINNYA').trim(),
    file_id: String(d.file_id || '').trim(),
    nama_file: String(d.nama_file || 'dokumen').trim(),
    mime_type: String(d.mime_type || 'application/octet-stream').trim(),
    ukuran_bytes: Number(d.ukuran_bytes || 0),
    status: String(d.status || 'Menunggu').trim(),
    tanggal_upload: toIso_(d.tanggal_upload)
  };
}

function normalizeStudent_(r, guruMap, docsByReg) {
  const idPendaftaran = String(r.id_pendaftaran || '').trim();
  const idGuru = String(r.id_guru || '').trim();
  const status = String(r.status_pendaftaran || 'Menunggu Verifikasi').trim();
  return {
    id_pendaftaran: idPendaftaran,
    nomor_registrasi: String(r.nomor_registrasi || '').trim(),
    tanggal_daftar: toIso_(r.tanggal_daftar),
    nama_lengkap: String(r.nama_lengkap || '').trim(),
    jenis_kelamin: String(r.jenis_kelamin || 'Laki-laki').trim(),
    nisn: String(r.nisn || '').replace(/^'/, '').trim(),
    nik: String(r.nik || '').replace(/^'/, '').trim(),
    tempat_lahir: String(r.tempat_lahir || '').trim(),
    tanggal_lahir: r.tanggal_lahir ? toIso_(r.tanggal_lahir).slice(0, 10) : '',
    agama: String(r.agama || '').trim(),
    alamat: String(r.alamat || '').trim(),
    desa: String(r.desa || '').trim(),
    kecamatan: String(r.kecamatan || '').trim(),
    kabupaten: String(r.kabupaten || '').trim(),
    asal_sekolah: String(r.asal_sekolah || '').trim(),
    tahun_lulus: String(r.tahun_lulus || '').replace(/^'/, '').trim(),
    nama_ayah: String(r.nama_ayah || '').trim(),
    nama_ibu: String(r.nama_ibu || '').trim(),
    no_hp_siswa: String(r.no_hp_siswa || '').replace(/^'/, '').trim(),
    no_hp_orang_tua: String(r.no_hp_orang_tua || '').replace(/^'/, '').trim(),
    alamat_orang_tua: String(r.alamat_orang_tua || r.alamat || '').trim(),
    jurusan: String(r.jurusan || '').trim(),
    id_guru: idGuru,
    nama_guru: (guruMap && guruMap[idGuru]) || 'Tidak diketahui',
    token_guru: String(r.token_guru || '').trim().toUpperCase(),
    status_pendaftaran: status,
    status_verifikasi: String(r.status_verifikasi || 'Belum Diverifikasi').trim(),
    catatan_admin: String(r.catatan_admin || '').trim(),
    riwayat_status: [
      {
        tanggal: toIso_(r.tanggal_daftar),
        status,
        catatan: String(r.catatan_admin || 'Tercatat di Google Spreadsheet'),
        oleh: 'Sistem PPDB'
      }
    ],
    dokumen: (docsByReg && docsByReg[idPendaftaran]) || []
  };
}

function buildLookupMaps_(ss) {
  const guruRows = getRows_(ensureSheet_(ss, 'GURU'));
  const guruMap = {};
  guruRows.forEach((g) => {
    guruMap[String(g.id_guru || '').trim()] = String(g.nama_guru || '').trim();
  });
  const docRows = getRows_(ensureSheet_(ss, 'DOKUMEN'));
  const docsByReg = {};
  docRows.forEach((d) => {
    const idReg = String(d.id_pendaftaran || '').trim();
    if (!docsByReg[idReg]) docsByReg[idReg] = [];
    docsByReg[idReg].push(normalizeDoc_(d));
  });
  return { guruRows, guruMap, docRows, docsByReg };
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'ping') {
    return jsonOut_({
      ok: true,
      version: GAS_VERSION,
      message: 'API PPDB SMK Komputama Pesahangan 2027/2028 aktif.'
    });
  }
  return handleAction_(action, e.parameter || {}, false);
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const props = PropertiesService.getScriptProperties();
    const expectedSecret = (props.getProperty('API_SECRET') || '').trim();
    let isSecretVerified = false;
    if (expectedSecret) {
      if (body.secret !== expectedSecret) {
        return jsonOut_({ ok: false, message: 'API_SECRET tidak cocok dengan GAS_API_SECRET di server.' });
      }
      isSecretVerified = true;
    }
    return handleAction_(body.action, body, isSecretVerified);
  } catch (err) {
    return jsonOut_({ ok: false, message: err.message || 'Invalid request payload.' });
  }
}

function handleAction_(action, p, isSecretVerified) {
  const ss = getSpreadsheet_();
  const session = resolveSession_(p, isSecretVerified);
  const props = PropertiesService.getScriptProperties();
  const secretConfigured = Boolean((props.getProperty('API_SECRET') || '').trim());

  const requireAuthErr_ = () => {
    if (!secretConfigured && !p.sessionToken) {
      return jsonOut_({
        ok: false,
        message: 'API_SECRET belum diisi di Script Properties Apps Script (harus sama dengan GAS_API_SECRET).'
      });
    }
    return jsonOut_({ ok: false, message: 'Akses ditolak. Sesi atau otorisasi tidak valid.' });
  };

  switch (action) {
    case 'ping':
    case 'healthCheck': {
      const sheetCounts = {};
      Object.keys(SHEETS).forEach((name) => {
        const sh = ss.getSheetByName(name);
        sheetCounts[name] = sh ? Math.max(0, sh.getLastRow() - 1) : -1;
      });
      return jsonOut_({
        ok: true,
        data: {
          version: GAS_VERSION,
          supports_full_sync: true,
          spreadsheet_name: ss.getName(),
          secret_configured: secretConfigured,
          drive_configured: Boolean((props.getProperty('DRIVE_ROOT_FOLDER_ID') || '').trim()),
          sheets: sheetCounts
        }
      });
    }

    case 'getPublicInfo': {
      const setRows = getRows_(ensureSheet_(ss, 'PENGATURAN'));
      const jurRows = getRows_(ensureSheet_(ss, 'JURUSAN')).map(normalizeMajor_);
      return jsonOut_({
        ok: true,
        data: {
          pengaturan: normalizeSettings_(setRows[0]),
          jurusan: jurRows.filter((j) => j.status === 'Aktif')
        }
      });
    }

    case 'login': {
      const email = String(p.email || '').trim().toLowerCase();
      const password = String(p.password || '');
      const akunRows = getRows_(ensureSheet_(ss, 'AKUN'));
      if (akunRows.length === 0) {
        return jsonOut_({
          ok: false,
          message: 'Belum ada akun di sheet AKUN. Jalankan fungsi createInitialAdmin() di Apps Script terlebih dahulu.'
        });
      }
      const akun = akunRows.find((a) => String(a.email || '').trim().toLowerCase() === email);
      if (!akun || !verifyPassword_(password, String(akun.password_hash || '').trim())) {
        return jsonOut_({ ok: false, message: 'Email atau password tidak sesuai.' });
      }
      if (String(akun.status || '').trim() !== 'Aktif') {
        return jsonOut_({ ok: false, message: 'Akun sedang dinonaktifkan.' });
      }
      const role = String(akun.role || '').trim().toUpperCase();
      if (p.role && role !== String(p.role).trim().toUpperCase()) {
        return jsonOut_({
          ok: false,
          message: role === 'ADMIN'
            ? 'Akun ini adalah akun Admin. Silakan gunakan tab Login Admin.'
            : 'Akun ini adalah akun Guru. Silakan gunakan tab Login Guru.'
        });
      }
      let tokenGuru = '';
      if (role === 'GURU') {
        const guru = getRows_(ensureSheet_(ss, 'GURU')).find(
          (g) => String(g.id_guru || '').trim() === String(akun.id_pengguna || '').trim()
        );
        tokenGuru = guru ? String(guru.token || '').trim().toUpperCase() : '';
      }
      const token = createSession_({ ...akun, role });
      logActivity_(akun.id_pengguna, role, 'Login', 'Login berhasil.', akun.nama);
      return jsonOut_({
        ok: true,
        data: {
          token,
          user: {
            id_akun: String(akun.id_akun || '').trim(),
            id_pengguna: String(akun.id_pengguna || '').trim(),
            nama: String(akun.nama || '').trim(),
            email: String(akun.email || '').trim().toLowerCase(),
            role,
            status: String(akun.status || '').trim(),
            token_guru: tokenGuru || undefined
          }
        }
      });
    }

    case 'validateToken': {
      const setRows = getRows_(ensureSheet_(ss, 'PENGATURAN'));
      const settings = normalizeSettings_(setRows[0]);
      if (settings.status_ppdb !== 'Dibuka') {
        return jsonOut_({ ok: false, message: 'Mohon maaf, pendaftaran PPDB saat ini sedang ditutup.' });
      }
      const tokenInput = String(p.token || '').trim().toUpperCase();
      const guruRows = getRows_(ensureSheet_(ss, 'GURU'));
      const guru = guruRows.find((g) => String(g.token || '').trim().toUpperCase() === tokenInput);
      if (!guru) return jsonOut_({ ok: false, message: 'Token tidak ditemukan.' });
      if (String(guru.status || '').trim() !== 'Aktif') {
        return jsonOut_({ ok: false, message: 'Token guru sedang nonaktif.' });
      }
      return jsonOut_({
        ok: true,
        data: {
          valid: true,
          token: String(guru.token || '').trim().toUpperCase(),
          nama_guru: String(guru.nama_guru || '').trim()
        }
      });
    }

    case 'registerStudent': {
      const lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        const setRows = getRows_(ensureSheet_(ss, 'PENGATURAN'));
        const settings = normalizeSettings_(setRows[0]);
        if (settings.status_ppdb !== 'Dibuka') {
          return jsonOut_({ ok: false, message: 'Pendaftaran PPDB saat ini sedang ditutup.' });
        }

        const guruRows = getRows_(ensureSheet_(ss, 'GURU'));
        const tokenInput = String(p.token_guru || '').trim().toUpperCase();
        const guru = guruRows.find(
          (g) => String(g.token || '').trim().toUpperCase() === tokenInput && String(g.status || '').trim() === 'Aktif'
        );
        if (settings.token_wajib && !guru) {
          return jsonOut_({ ok: false, message: 'Token guru tidak valid atau nonaktif.' });
        }

        const jurRows = getRows_(ensureSheet_(ss, 'JURUSAN')).map(normalizeMajor_);
        const jurInput = String(p.jurusan || '').trim();
        const activeMajor = jurRows.find(
          (j) =>
            j.status === 'Aktif' &&
            (j.kode_jurusan === jurInput.toUpperCase() ||
              j.id_jurusan === jurInput ||
              j.nama_jurusan === jurInput)
        );
        if (!activeMajor) {
          return jsonOut_({ ok: false, message: 'Pilihan jurusan tidak tersedia atau sedang nonaktif.' });
        }

        const pendSheet = ensureSheet_(ss, 'PENDAFTARAN');
        const existing = getRows_(pendSheet);
        const nisn = String(p.nisn || '').replace(/\D/g, '').slice(0, 10);
        const nik = String(p.nik || '').replace(/\D/g, '').slice(0, 16);
        const dup = existing.find(
          (r) =>
            String(r.nisn || '').replace(/^'/, '').trim() === nisn ||
            String(r.nik || '').replace(/^'/, '').trim() === nik
        );
        if (dup) {
          return jsonOut_({
            ok: false,
            message: 'NISN atau NIK sudah terdaftar dengan nomor ' + String(dup.nomor_registrasi || '') + '.'
          });
        }

        let maxSeq = existing.length;
        existing.forEach((r) => {
          const m = String(r.nomor_registrasi || '').match(/(\d+)$/);
          if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
        });
        const seq = String(maxSeq + 1).padStart(4, '0');
        const nomorRegistrasi = 'PPDB-2027-' + seq;
        const idPendaftaran = 'REG-' + Utilities.getUuid().slice(0, 8).toUpperCase();
        const now = new Date().toISOString();

        appendRowByHeaders_(pendSheet, {
          id_pendaftaran: idPendaftaran,
          nomor_registrasi: nomorRegistrasi,
          tanggal_daftar: now,
          nama_lengkap: String(p.nama_lengkap || '').trim(),
          jenis_kelamin: String(p.jenis_kelamin || '').trim(),
          nisn: "'" + nisn,
          nik: "'" + nik,
          tempat_lahir: String(p.tempat_lahir || '').trim(),
          tanggal_lahir: String(p.tanggal_lahir || '').trim(),
          agama: String(p.agama || '').trim(),
          alamat: String(p.alamat || '').trim(),
          desa: String(p.desa || '').trim(),
          kecamatan: String(p.kecamatan || '').trim(),
          kabupaten: String(p.kabupaten || '').trim(),
          asal_sekolah: String(p.asal_sekolah || '').trim(),
          tahun_lulus: "'" + String(p.tahun_lulus || '').replace(/\D/g, '').slice(0, 4),
          nama_ayah: String(p.nama_ayah || '').trim(),
          nama_ibu: String(p.nama_ibu || '').trim(),
          no_hp_siswa: "'" + String(p.no_hp_siswa || '').replace(/\D/g, '').slice(0, 16),
          no_hp_orang_tua: "'" + String(p.no_hp_orang_tua || '').replace(/\D/g, '').slice(0, 16),
          alamat_orang_tua: String(p.alamat_orang_tua || p.alamat || '').trim(),
          jurusan: activeMajor.kode_jurusan,
          id_guru: guru ? String(guru.id_guru).trim() : 'UMUM',
          token_guru: guru ? String(guru.token).trim().toUpperCase() : '-',
          status_pendaftaran: 'Menunggu Verifikasi',
          status_verifikasi: 'Belum Diverifikasi',
          catatan_admin: ''
        });

        const savedDocs = [];
        const docs = Array.isArray(p.dokumen) ? p.dokumen : [];
        if (docs.length > 0) {
          const rootId = (props.getProperty('DRIVE_ROOT_FOLDER_ID') || '').trim();
          const rootFolder = rootId ? DriveApp.getFolderById(rootId) : DriveApp.getRootFolder();
          const studentFolder = rootFolder.createFolder(nomorRegistrasi);
          const docSheet = ensureSheet_(ss, 'DOKUMEN');
          docs.forEach((d) => {
            if (ALLOWED_MIME.indexOf(d.mime_type) === -1) return;
            const raw = String(d.data_base64 || '').split(',').pop();
            const bytes = Utilities.base64Decode(raw);
            if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) return;
            const safeName = String(d.nama_file || 'dokumen').replace(/[^a-zA-Z0-9._-]/g, '_');
            const blob = Utilities.newBlob(bytes, d.mime_type, d.jenis_dokumen + '_' + safeName);
            const file = studentFolder.createFile(blob);
            file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
            const docObj = {
              id_dokumen: 'DOC-' + Utilities.getUuid().slice(0, 8).toUpperCase(),
              id_pendaftaran: idPendaftaran,
              jenis_dokumen: String(d.jenis_dokumen || 'LAINNYA'),
              file_id: file.getId(),
              nama_file: safeName,
              mime_type: d.mime_type,
              ukuran_bytes: bytes.length,
              status: 'Menunggu',
              tanggal_upload: now
            };
            appendRowByHeaders_(docSheet, docObj);
            savedDocs.push(docObj);
          });
        }

        const namaGuru = guru ? String(guru.nama_guru).trim() : 'Umum';
        logActivity_(idPendaftaran, 'SISWA', 'Pendaftaran Baru', nomorRegistrasi + ' jurusan ' + activeMajor.kode_jurusan + ' via token ' + (guru ? guru.token : '-'), String(p.nama_lengkap || 'Siswa'));

        return jsonOut_({
          ok: true,
          message: 'Pendaftaran berhasil dikirim!',
          data: {
            id_pendaftaran: idPendaftaran,
            nomor_registrasi: nomorRegistrasi,
            tanggal_daftar: now,
            nama_lengkap: String(p.nama_lengkap || '').trim(),
            jenis_kelamin: String(p.jenis_kelamin || '').trim(),
            nisn,
            nik,
            tempat_lahir: String(p.tempat_lahir || '').trim(),
            tanggal_lahir: String(p.tanggal_lahir || '').trim(),
            agama: String(p.agama || '').trim(),
            alamat: String(p.alamat || '').trim(),
            desa: String(p.desa || '').trim(),
            kecamatan: String(p.kecamatan || '').trim(),
            kabupaten: String(p.kabupaten || '').trim(),
            asal_sekolah: String(p.asal_sekolah || '').trim(),
            tahun_lulus: String(p.tahun_lulus || '').replace(/\D/g, '').slice(0, 4),
            nama_ayah: String(p.nama_ayah || '').trim(),
            nama_ibu: String(p.nama_ibu || '').trim(),
            no_hp_siswa: String(p.no_hp_siswa || '').replace(/\D/g, '').slice(0, 16),
            no_hp_orang_tua: String(p.no_hp_orang_tua || '').replace(/\D/g, '').slice(0, 16),
            alamat_orang_tua: String(p.alamat_orang_tua || p.alamat || '').trim(),
            jurusan: activeMajor.kode_jurusan,
            nama_jurusan: activeMajor.nama_jurusan,
            id_guru: guru ? String(guru.id_guru).trim() : 'UMUM',
            token_guru: guru ? String(guru.token).trim().toUpperCase() : '-',
            nama_guru: namaGuru,
            status_pendaftaran: 'Menunggu Verifikasi',
            status_verifikasi: 'Belum Diverifikasi',
            catatan_admin: '',
            dokumen: savedDocs
          }
        });
      } finally {
        lock.releaseLock();
      }
    }

    case 'getDashboardAdmin': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const { guruRows, guruMap, docsByReg } = buildLookupMaps_(ss);
      const jurRows = getRows_(ensureSheet_(ss, 'JURUSAN')).map(normalizeMajor_);
      const students = getRows_(ensureSheet_(ss, 'PENDAFTARAN'))
        .map((r) => normalizeStudent_(r, guruMap, docsByReg))
        .sort((a, b) => b.tanggal_daftar.localeCompare(a.tanggal_daftar));

      const today = new Date().toISOString().slice(0, 10);
      const byDateMap = {};
      const byMajorMap = {};
      const byTeacherMap = {};
      let pendaftarHariIni = 0;
      let pendaftarTjkt = 0;
      let pendaftarLainnya = 0;
      let menunggu = 0;
      let sedang = 0;
      let diterima = 0;
      let ditolak = 0;
      let perbaikan = 0;

      students.forEach((s) => {
        const d = s.tanggal_daftar.slice(0, 10);
        if (d) byDateMap[d] = (byDateMap[d] || 0) + 1;
        if (s.jurusan) byMajorMap[s.jurusan] = (byMajorMap[s.jurusan] || 0) + 1;
        const tName = s.nama_guru || 'Tanpa Guru';
        byTeacherMap[tName] = (byTeacherMap[tName] || 0) + 1;

        if (d === today) pendaftarHariIni++;
        if (s.jurusan === 'TJKT') pendaftarTjkt++;
        else pendaftarLainnya++;

        if (s.status_pendaftaran === 'Menunggu Verifikasi') menunggu++;
        else if (s.status_pendaftaran === 'Sedang Diverifikasi') sedang++;
        else if (s.status_pendaftaran === 'Diterima') diterima++;
        else if (s.status_pendaftaran === 'Ditolak') ditolak++;
        else if (s.status_pendaftaran === 'Perlu Perbaikan') perbaikan++;
      });

      const by_date = Object.keys(byDateMap)
        .sort()
        .slice(-14)
        .map((tanggal) => ({ tanggal, jumlah: byDateMap[tanggal] }));

      const by_major = jurRows
        .filter((j) => j.status === 'Aktif' || byMajorMap[j.kode_jurusan])
        .map((j) => ({ jurusan: j.kode_jurusan, jumlah: byMajorMap[j.kode_jurusan] || 0 }));

      const by_teacher = Object.keys(byTeacherMap)
        .map((guru) => ({ guru, jumlah: byTeacherMap[guru] }))
        .sort((a, b) => b.jumlah - a.jumlah)
        .slice(0, 10);

      return jsonOut_({
        ok: true,
        data: {
          stats: {
            total_pendaftar: students.length,
            pendaftar_hari_ini: pendaftarHariIni,
            total_guru: guruRows.length,
            pendaftar_tjkt: pendaftarTjkt,
            pendaftar_lainnya: pendaftarLainnya,
            menunggu_verifikasi: menunggu,
            sedang_diverifikasi: sedang,
            diterima,
            ditolak,
            perlu_perbaikan: perbaikan
          },
          charts: { by_date, by_major, by_teacher },
          recent_students: students.slice(0, 6)
        }
      });
    }

    case 'getDashboardGuru': {
      if (!session || session.role !== 'GURU') return requireAuthErr_();
      const { guruRows, guruMap, docsByReg } = buildLookupMaps_(ss);
      const rawGuru = guruRows.find((g) => String(g.id_guru || '').trim() === session.id_pengguna);
      if (!rawGuru) return jsonOut_({ ok: false, message: 'Data guru tidak ditemukan di sheet GURU.' });
      const rawStudents = getRows_(ensureSheet_(ss, 'PENDAFTARAN'));
      const students = rawStudents
        .filter((r) => String(r.id_guru || '').trim() === session.id_pengguna)
        .map((r) => normalizeStudent_(r, guruMap, docsByReg))
        .sort((a, b) => b.tanggal_daftar.localeCompare(a.tanggal_daftar));

      const today = new Date().toISOString().slice(0, 10);
      const byMajorMap = {};
      let todayCount = 0;
      let menunggu = 0;
      let diterima = 0;
      students.forEach((s) => {
        if (s.tanggal_daftar.slice(0, 10) === today) todayCount++;
        if (s.status_pendaftaran === 'Menunggu Verifikasi') menunggu++;
        if (s.status_pendaftaran === 'Diterima') diterima++;
        byMajorMap[s.jurusan] = (byMajorMap[s.jurusan] || 0) + 1;
      });

      return jsonOut_({
        ok: true,
        data: {
          guru: normalizeTeacher_(rawGuru, rawStudents),
          stats: {
            total_pendaftar: students.length,
            pendaftar_hari_ini: todayCount,
            by_major: Object.keys(byMajorMap).map((jurusan) => ({ jurusan, jumlah: byMajorMap[jurusan] })),
            menunggu_verifikasi: menunggu,
            diterima
          },
          students
        }
      });
    }

    case 'getStudents': {
      if (!session) return requireAuthErr_();
      const { guruMap, docsByReg } = buildLookupMaps_(ss);
      let list = getRows_(ensureSheet_(ss, 'PENDAFTARAN')).map((r) => normalizeStudent_(r, guruMap, docsByReg));

      if (session.role === 'GURU') {
        list = list.filter((r) => r.id_guru === session.id_pengguna);
      } else if (p.id_guru) {
        list = list.filter((r) => r.id_guru === String(p.id_guru).trim());
      }

      if (p.status) list = list.filter((r) => r.status_pendaftaran === String(p.status).trim());
      if (p.jurusan) list = list.filter((r) => r.jurusan === String(p.jurusan).trim());
      if (p.search) {
        const q = String(p.search).trim().toLowerCase();
        list = list.filter(
          (r) =>
            r.nama_lengkap.toLowerCase().indexOf(q) !== -1 ||
            r.nomor_registrasi.toLowerCase().indexOf(q) !== -1 ||
            r.nisn.indexOf(q) !== -1 ||
            r.nik.indexOf(q) !== -1 ||
            r.asal_sekolah.toLowerCase().indexOf(q) !== -1
        );
      }

      const sortBy = String(p.sortBy || 'tanggal_daftar');
      const sortDir = p.sortDir === 'asc' ? 1 : -1;
      list.sort((a, b) => String(a[sortBy] || '').localeCompare(String(b[sortBy] || '')) * sortDir);

      const page = Math.max(1, Number(p.page || 1));
      const limit = Math.min(200, Math.max(1, Number(p.limit || 20)));
      const start = (page - 1) * limit;
      return jsonOut_({
        ok: true,
        data: {
          items: list.slice(start, start + limit),
          pagination: {
            page,
            limit,
            total: list.length,
            totalPages: Math.max(1, Math.ceil(list.length / limit))
          }
        }
      });
    }

    case 'getStudentDetail': {
      if (!session) return requireAuthErr_();
      const { guruMap, docsByReg } = buildLookupMaps_(ss);
      const raw = getRows_(ensureSheet_(ss, 'PENDAFTARAN')).find(
        (r) => String(r.id_pendaftaran || '').trim() === String(p.id_pendaftaran || '').trim()
      );
      if (!raw) return jsonOut_({ ok: false, message: 'Data pendaftar tidak ditemukan.' });
      const student = normalizeStudent_(raw, guruMap, docsByReg);
      if (session.role === 'GURU' && student.id_guru !== session.id_pengguna) {
        return jsonOut_({ ok: false, message: 'Akses ditolak.' });
      }
      return jsonOut_({ ok: true, data: student });
    }

    case 'verifyRegistration': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const pendSheet = ensureSheet_(ss, 'PENDAFTARAN');
      const target = getRows_(pendSheet).find(
        (r) => String(r.id_pendaftaran || '').trim() === String(p.id_pendaftaran || '').trim()
      );
      if (!target) return jsonOut_({ ok: false, message: 'Data pendaftar tidak ditemukan.' });
      const status = String(p.status_pendaftaran || '').trim();
      updateRowByHeaders_(pendSheet, target._rowIndex, {
        status_pendaftaran: status,
        status_verifikasi: status === 'Menunggu Verifikasi' ? 'Belum Diverifikasi' : 'Diverifikasi Admin',
        catatan_admin: String(p.catatan_admin || '').trim()
      });

      if (Array.isArray(p.dokumen_status) && p.dokumen_status.length > 0) {
        const docSheet = ensureSheet_(ss, 'DOKUMEN');
        const docRows = getRows_(docSheet);
        p.dokumen_status.forEach((ds) => {
          const doc = docRows.find(
            (d) =>
              String(d.id_dokumen || '').trim() === String((ds && ds.id_dokumen) || '').trim() &&
              String(d.id_pendaftaran || '').trim() === String(target.id_pendaftaran || '').trim()
          );
          if (doc && ['Menunggu', 'Valid', 'Perlu Perbaikan'].indexOf(ds.status) !== -1) {
            updateRowByHeaders_(docSheet, doc._rowIndex, { status: ds.status });
          }
        });
      }

      logActivity_(session.id_pengguna, 'ADMIN', 'Verifikasi Pendaftaran', String(target.nomor_registrasi) + ' -> ' + status, session.nama);
      const { guruMap, docsByReg } = buildLookupMaps_(ss);
      const refreshed = getRows_(pendSheet).find(
        (r) => String(r.id_pendaftaran || '').trim() === String(target.id_pendaftaran || '').trim()
      );
      return jsonOut_({
        ok: true,
        message: 'Status verifikasi diperbarui.',
        data: normalizeStudent_(refreshed, guruMap, docsByReg)
      });
    }

    case 'updateStudent': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const pendSheet = ensureSheet_(ss, 'PENDAFTARAN');
      const all = getRows_(pendSheet);
      const target = all.find((r) => String(r.id_pendaftaran || '').trim() === String(p.id_pendaftaran || '').trim());
      if (!target) return jsonOut_({ ok: false, message: 'Data pendaftar tidak ditemukan.' });

      const newNisn = p.nisn !== undefined ? String(p.nisn).replace(/\D/g, '').slice(0, 10) : String(target.nisn || '').replace(/^'/, '');
      const newNik = p.nik !== undefined ? String(p.nik).replace(/\D/g, '').slice(0, 16) : String(target.nik || '').replace(/^'/, '');
      const dup = all.find(
        (r) =>
          String(r.id_pendaftaran || '').trim() !== String(target.id_pendaftaran || '').trim() &&
          (String(r.nisn || '').replace(/^'/, '') === newNisn || String(r.nik || '').replace(/^'/, '') === newNik)
      );
      if (dup) {
        return jsonOut_({ ok: false, message: 'NISN atau NIK sudah digunakan pendaftar lain.' });
      }

      const patch = {};
      if (p.nama_lengkap) patch.nama_lengkap = String(p.nama_lengkap).trim();
      if (p.jenis_kelamin === 'Laki-laki' || p.jenis_kelamin === 'Perempuan') patch.jenis_kelamin = p.jenis_kelamin;
      patch.nisn = "'" + newNisn;
      patch.nik = "'" + newNik;
      if (p.tempat_lahir !== undefined) patch.tempat_lahir = String(p.tempat_lahir).trim();
      if (p.tanggal_lahir !== undefined) patch.tanggal_lahir = String(p.tanggal_lahir).trim();
      if (p.agama !== undefined) patch.agama = String(p.agama).trim();
      if (p.alamat !== undefined) patch.alamat = String(p.alamat).trim();
      if (p.desa !== undefined) patch.desa = String(p.desa).trim();
      if (p.kecamatan !== undefined) patch.kecamatan = String(p.kecamatan).trim();
      if (p.kabupaten !== undefined) patch.kabupaten = String(p.kabupaten).trim();
      if (p.asal_sekolah !== undefined) patch.asal_sekolah = String(p.asal_sekolah).trim();
      if (p.tahun_lulus !== undefined) patch.tahun_lulus = "'" + String(p.tahun_lulus).replace(/\D/g, '').slice(0, 4);
      if (p.nama_ayah !== undefined) patch.nama_ayah = String(p.nama_ayah).trim();
      if (p.nama_ibu !== undefined) patch.nama_ibu = String(p.nama_ibu).trim();
      if (p.no_hp_siswa !== undefined) patch.no_hp_siswa = "'" + String(p.no_hp_siswa).replace(/\D/g, '').slice(0, 16);
      if (p.no_hp_orang_tua !== undefined) patch.no_hp_orang_tua = "'" + String(p.no_hp_orang_tua).replace(/\D/g, '').slice(0, 16);
      if (p.jurusan) patch.jurusan = String(p.jurusan).trim();

      updateRowByHeaders_(pendSheet, target._rowIndex, patch);
      logActivity_(session.id_pengguna, 'ADMIN', 'Edit Data Pendaftar', String(target.nomor_registrasi), session.nama);
      const { guruMap, docsByReg } = buildLookupMaps_(ss);
      const refreshed = getRows_(pendSheet).find(
        (r) => String(r.id_pendaftaran || '').trim() === String(target.id_pendaftaran || '').trim()
      );
      return jsonOut_({
        ok: true,
        message: 'Data pendaftar diperbarui.',
        data: normalizeStudent_(refreshed, guruMap, docsByReg)
      });
    }

    case 'deleteStudent': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const pendSheet = ensureSheet_(ss, 'PENDAFTARAN');
      const target = getRows_(pendSheet).find(
        (r) => String(r.id_pendaftaran || '').trim() === String(p.id_pendaftaran || '').trim()
      );
      if (!target) return jsonOut_({ ok: false, message: 'Data pendaftar tidak ditemukan.' });
      pendSheet.deleteRow(target._rowIndex);

      const docSheet = ensureSheet_(ss, 'DOKUMEN');
      const docs = getRows_(docSheet).filter(
        (d) => String(d.id_pendaftaran || '').trim() === String(target.id_pendaftaran || '').trim()
      );
      docs.sort((a, b) => b._rowIndex - a._rowIndex).forEach((d) => {
        try {
          if (d.file_id) DriveApp.getFileById(String(d.file_id)).setTrashed(true);
        } catch (e) {
          // ignore Drive trash failure
        }
        docSheet.deleteRow(d._rowIndex);
      });

      logActivity_(session.id_pengguna, 'ADMIN', 'Hapus Pendaftar', String(target.nomor_registrasi) + ' (' + String(target.nama_lengkap) + ')', session.nama);
      return jsonOut_({ ok: true, message: 'Data pendaftar berhasil dihapus dari Spreadsheet.' });
    }

    case 'downloadDocument': {
      if (!session) return requireAuthErr_();
      const docRows = getRows_(ensureSheet_(ss, 'DOKUMEN'));
      const doc = docRows.find((d) => String(d.id_dokumen || '').trim() === String(p.id_dokumen || '').trim());
      if (!doc) return jsonOut_({ ok: false, message: 'Dokumen tidak ditemukan.' });
      const student = getRows_(ensureSheet_(ss, 'PENDAFTARAN')).find(
        (r) => String(r.id_pendaftaran || '').trim() === String(doc.id_pendaftaran || '').trim()
      );
      if (!student) return jsonOut_({ ok: false, message: 'Data pendaftaran terkait tidak ditemukan.' });
      if (session.role === 'GURU' && String(student.id_guru || '').trim() !== session.id_pengguna) {
        return jsonOut_({ ok: false, message: 'Akses ditolak.' });
      }
      const file = DriveApp.getFileById(String(doc.file_id));
      const blob = file.getBlob();
      return jsonOut_({
        ok: true,
        data: {
          nama_file: String(doc.nama_file || blob.getName()),
          mime_type: String(doc.mime_type || blob.getContentType() || 'application/octet-stream'),
          data_base64: Utilities.base64Encode(blob.getBytes())
        }
      });
    }

    case 'getTeachers': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const guruRows = getRows_(ensureSheet_(ss, 'GURU'));
      const pendRows = getRows_(ensureSheet_(ss, 'PENDAFTARAN'));
      const items = guruRows.map((g) => normalizeTeacher_(g, pendRows)).reverse();
      return jsonOut_({ ok: true, data: items });
    }

    case 'createTeacher': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try {
        const guruSheet = ensureSheet_(ss, 'GURU');
        const akunSheet = ensureSheet_(ss, 'AKUN');
        const existingGuru = getRows_(guruSheet);
        const existingAkun = getRows_(akunSheet);
        const nama = String(p.nama_guru || '').trim();
        const email = String(p.email || '').trim().toLowerCase();
        const password = String(p.password || '');

        if (!nama || nama.length < 3) return jsonOut_({ ok: false, message: 'Nama guru minimal 3 karakter.' });
        if (!email || email.indexOf('@') === -1) return jsonOut_({ ok: false, message: 'Format email tidak valid.' });
        if (password.length < 8) return jsonOut_({ ok: false, message: 'Password minimal 8 karakter.' });

        if (
          existingGuru.some((g) => String(g.email || '').trim().toLowerCase() === email) ||
          existingAkun.some((a) => String(a.email || '').trim().toLowerCase() === email)
        ) {
          return jsonOut_({ ok: false, message: 'Email tersebut sudah terdaftar di Spreadsheet.' });
        }

        const token = generateUniqueToken_(existingGuru);
        const idGuru = 'GRU-' + Utilities.getUuid().slice(0, 6).toUpperCase();
        const now = new Date().toISOString();

        appendRowByHeaders_(guruSheet, {
          id_guru: idGuru,
          nama_guru: nama,
          email,
          token,
          status: 'Aktif',
          tanggal_dibuat: now,
          token_history: '[]'
        });
        appendRowByHeaders_(akunSheet, {
          id_akun: 'AKUN-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
          id_pengguna: idGuru,
          nama,
          email,
          password_hash: hashPassword_(password),
          role: 'GURU',
          status: 'Aktif'
        });

        logActivity_(session.id_pengguna, 'ADMIN', 'Tambah Guru', nama + ' (' + email + ') token ' + token, session.nama);
        return jsonOut_({
          ok: true,
          message: 'Akun guru dan token berhasil disimpan ke Google Spreadsheet.',
          data: {
            id_guru: idGuru,
            nama_guru: nama,
            email,
            token,
            token_history: [],
            status: 'Aktif',
            tanggal_dibuat: now,
            total_pendaftar: 0
          }
        });
      } finally {
        lock.releaseLock();
      }
    }

    case 'updateTeacher': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const guruSheet = ensureSheet_(ss, 'GURU');
      const akunSheet = ensureSheet_(ss, 'AKUN');
      const guruRows = getRows_(guruSheet);
      const akunRows = getRows_(akunSheet);
      const target = guruRows.find((g) => String(g.id_guru || '').trim() === String(p.id_guru || '').trim());
      if (!target) return jsonOut_({ ok: false, message: 'Guru tidak ditemukan.' });

      const akun = akunRows.find((a) => String(a.id_pengguna || '').trim() === String(target.id_guru || '').trim());
      const nama = p.nama_guru ? String(p.nama_guru).trim() : String(target.nama_guru).trim();
      const email = p.email ? String(p.email).trim().toLowerCase() : String(target.email).trim().toLowerCase();
      const status = p.status === 'Nonaktif' ? 'Nonaktif' : p.status === 'Aktif' ? 'Aktif' : String(target.status).trim();
      const newPassword = p.password ? String(p.password) : '';

      if (email !== String(target.email || '').trim().toLowerCase()) {
        const dup = akunRows.some(
          (a) =>
            String(a.email || '').trim().toLowerCase() === email &&
            String(a.id_pengguna || '').trim() !== String(target.id_guru || '').trim()
        );
        if (dup) return jsonOut_({ ok: false, message: 'Email sudah digunakan akun lain.' });
      }

      updateRowByHeaders_(guruSheet, target._rowIndex, { nama_guru: nama, email, status });
      if (akun) {
        const akunPatch = { nama, email, status };
        if (newPassword) {
          if (newPassword.length < 8) return jsonOut_({ ok: false, message: 'Password baru minimal 8 karakter.' });
          akunPatch.password_hash = hashPassword_(newPassword);
        }
        updateRowByHeaders_(akunSheet, akun._rowIndex, akunPatch);
      }

      logActivity_(session.id_pengguna, 'ADMIN', 'Update Guru', nama + ' (status: ' + status + ')', session.nama);
      const pendRows = getRows_(ensureSheet_(ss, 'PENDAFTARAN'));
      const refreshed = getRows_(guruSheet).find((g) => String(g.id_guru || '').trim() === String(target.id_guru || '').trim());
      return jsonOut_({ ok: true, message: 'Data guru diperbarui.', data: normalizeTeacher_(refreshed, pendRows) });
    }

    case 'deleteTeacher': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const guruSheet = ensureSheet_(ss, 'GURU');
      const akunSheet = ensureSheet_(ss, 'AKUN');
      const target = getRows_(guruSheet).find((g) => String(g.id_guru || '').trim() === String(p.id_guru || '').trim());
      if (!target) return jsonOut_({ ok: false, message: 'Guru tidak ditemukan.' });
      guruSheet.deleteRow(target._rowIndex);

      const akuns = getRows_(akunSheet).filter(
        (a) => String(a.id_pengguna || '').trim() === String(target.id_guru || '').trim()
      );
      akuns.sort((a, b) => b._rowIndex - a._rowIndex).forEach((a) => akunSheet.deleteRow(a._rowIndex));

      logActivity_(session.id_pengguna, 'ADMIN', 'Hapus Guru', String(target.nama_guru) + ' (' + String(target.email) + ')', session.nama);
      return jsonOut_({ ok: true, message: 'Akun guru berhasil dihapus dari Spreadsheet.' });
    }

    case 'generateTeacherToken': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const sheet = ensureSheet_(ss, 'GURU');
      const rows = getRows_(sheet);
      const target = rows.find((g) => String(g.id_guru || '').trim() === String(p.id_guru || '').trim());
      if (!target) return jsonOut_({ ok: false, message: 'Guru tidak ditemukan.' });

      const oldToken = String(target.token || '').trim().toUpperCase();
      const history = [oldToken].concat(parseTokenHistory_(target.token_history)).slice(0, 10);
      const newToken = generateUniqueToken_(rows);

      updateRowByHeaders_(sheet, target._rowIndex, {
        token: newToken,
        status: 'Aktif',
        token_history: JSON.stringify(history)
      });

      logActivity_(session.id_pengguna, 'ADMIN', 'Regenerasi Token', String(target.nama_guru) + ' -> ' + newToken, session.nama);
      const pendRows = getRows_(ensureSheet_(ss, 'PENDAFTARAN'));
      const refreshed = getRows_(sheet).find((g) => String(g.id_guru || '').trim() === String(target.id_guru || '').trim());
      return jsonOut_({ ok: true, message: 'Token baru ' + newToken + ' berhasil dibuat.', data: normalizeTeacher_(refreshed, pendRows) });
    }

    case 'updateTokenStatus': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const sheet = ensureSheet_(ss, 'GURU');
      const target = getRows_(sheet).find((g) => String(g.id_guru || '').trim() === String(p.id_guru || '').trim());
      if (!target) return jsonOut_({ ok: false, message: 'Guru tidak ditemukan.' });
      const nextStatus = p.status === 'Aktif' ? 'Aktif' : 'Nonaktif';
      updateRowByHeaders_(sheet, target._rowIndex, { status: nextStatus });

      const akunSheet = ensureSheet_(ss, 'AKUN');
      const akun = getRows_(akunSheet).find((a) => String(a.id_pengguna || '').trim() === String(target.id_guru || '').trim());
      if (akun) updateRowByHeaders_(akunSheet, akun._rowIndex, { status: nextStatus });

      logActivity_(session.id_pengguna, 'ADMIN', 'Ubah Status Token', String(target.token) + ' -> ' + nextStatus, session.nama);
      const pendRows = getRows_(ensureSheet_(ss, 'PENDAFTARAN'));
      const refreshed = getRows_(sheet).find((g) => String(g.id_guru || '').trim() === String(target.id_guru || '').trim());
      return jsonOut_({ ok: true, message: 'Status token diubah menjadi ' + nextStatus + '.', data: normalizeTeacher_(refreshed, pendRows) });
    }

    case 'getMajors': {
      const rows = getRows_(ensureSheet_(ss, 'JURUSAN')).map(normalizeMajor_);
      return jsonOut_({
        ok: true,
        data: session && session.role === 'ADMIN' ? rows : rows.filter((r) => r.status === 'Aktif')
      });
    }

    case 'createMajor': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const sheet = ensureSheet_(ss, 'JURUSAN');
      const rows = getRows_(sheet).map(normalizeMajor_);
      const kode = String(p.kode_jurusan || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const nama = String(p.nama_jurusan || '').trim();
      const deskripsi = String(p.deskripsi || '').trim();
      const status = p.status === 'Aktif' ? 'Aktif' : 'Nonaktif';
      if (!kode || !nama) return jsonOut_({ ok: false, message: 'Kode dan nama jurusan wajib diisi.' });
      if (rows.some((r) => r.kode_jurusan === kode)) {
        return jsonOut_({ ok: false, message: 'Kode jurusan ' + kode + ' sudah ada.' });
      }
      const newObj = {
        id_jurusan: 'JUR-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
        kode_jurusan: kode,
        nama_jurusan: nama,
        deskripsi,
        status
      };
      appendRowByHeaders_(sheet, newObj);
      logActivity_(session.id_pengguna, 'ADMIN', 'Tambah Jurusan', kode + ' - ' + nama, session.nama);
      return jsonOut_({ ok: true, message: 'Jurusan berhasil ditambahkan.', data: newObj });
    }

    case 'updateMajor': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const sheet = ensureSheet_(ss, 'JURUSAN');
      const id = String(p.id_jurusan || '').trim();
      const target = getRows_(sheet).find(
        (r) => String(r.id_jurusan || '').trim() === id || String(r.kode_jurusan || '').trim() === id
      );
      if (!target) return jsonOut_({ ok: false, message: 'Jurusan tidak ditemukan.' });
      const patch = {};
      if (p.nama_jurusan) patch.nama_jurusan = String(p.nama_jurusan).trim();
      if (p.deskripsi !== undefined) patch.deskripsi = String(p.deskripsi).trim();
      if (p.status === 'Aktif' || p.status === 'Nonaktif') patch.status = p.status;
      updateRowByHeaders_(sheet, target._rowIndex, patch);
      const refreshed = getRows_(sheet).find((r) => r._rowIndex === target._rowIndex);
      logActivity_(session.id_pengguna, 'ADMIN', 'Update Jurusan', String(refreshed.kode_jurusan || refreshed.id_jurusan), session.nama);
      return jsonOut_({ ok: true, message: 'Jurusan diperbarui.', data: normalizeMajor_(refreshed) });
    }

    case 'deleteMajor': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const sheet = ensureSheet_(ss, 'JURUSAN');
      const id = String(p.id_jurusan || '').trim();
      const target = getRows_(sheet).find(
        (r) => String(r.id_jurusan || '').trim() === id || String(r.kode_jurusan || '').trim() === id
      );
      if (!target) return jsonOut_({ ok: false, message: 'Jurusan tidak ditemukan.' });
      if (String(target.kode_jurusan || target.id_jurusan).trim().toUpperCase() === 'TJKT') {
        return jsonOut_({ ok: false, message: 'Jurusan utama TJKT tidak dapat dihapus.' });
      }
      sheet.deleteRow(target._rowIndex);
      logActivity_(session.id_pengguna, 'ADMIN', 'Hapus Jurusan', String(target.kode_jurusan || target.id_jurusan), session.nama);
      return jsonOut_({ ok: true, message: 'Jurusan berhasil dihapus.' });
    }

    case 'getSettings': {
      const rows = getRows_(ensureSheet_(ss, 'PENGATURAN'));
      return jsonOut_({ ok: true, data: normalizeSettings_(rows[0]) });
    }

    case 'updateSettings': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const sheet = ensureSheet_(ss, 'PENGATURAN');
      const rows = getRows_(sheet);
      const next = normalizeSettings_(Object.assign({}, rows[0] || {}, p));
      if (rows.length === 0) {
        appendRowByHeaders_(sheet, next);
      } else {
        updateRowByHeaders_(sheet, 2, next);
      }
      logActivity_(session.id_pengguna, 'ADMIN', 'Update Pengaturan', 'Status PPDB: ' + next.status_ppdb, session.nama);
      return jsonOut_({ ok: true, message: 'Pengaturan disimpan ke Spreadsheet.', data: next });
    }

    case 'uploadDocument': {
      return jsonOut_({ ok: true, message: 'Dokumen dikelola otomatis saat submit pendaftaran.' });
    }

    case 'getActivityLogs': {
      if (!session || session.role !== 'ADMIN') return requireAuthErr_();
      const page = Math.max(1, Number(p.page || 1));
      const limit = Math.min(100, Math.max(1, Number(p.limit || 30)));
      const rows = getRows_(ensureSheet_(ss, 'LOG_AKTIVITAS'))
        .reverse()
        .map((l) => ({
          id_log: String(l.id_log || '').trim(),
          tanggal: toIso_(l.tanggal),
          id_pengguna: String(l.id_pengguna || '').trim(),
          nama_pengguna: String(l.nama_pengguna || l.id_pengguna || '').trim(),
          role: String(l.role || 'SYSTEM').trim(),
          aktivitas: String(l.aktivitas || '').trim(),
          keterangan: String(l.keterangan || '').trim()
        }));
      const start = (page - 1) * limit;
      return jsonOut_({
        ok: true,
        data: {
          items: rows.slice(start, start + limit),
          pagination: {
            page,
            limit,
            total: rows.length,
            totalPages: Math.max(1, Math.ceil(rows.length / limit))
          }
        }
      });
    }

    case 'exportReport': {
      if (!session) return requireAuthErr_();
      const { guruMap, docsByReg } = buildLookupMaps_(ss);
      let rows = getRows_(ensureSheet_(ss, 'PENDAFTARAN')).map((r) => normalizeStudent_(r, guruMap, docsByReg));
      if (session.role === 'GURU') rows = rows.filter((r) => r.id_guru === session.id_pengguna);
      return jsonOut_({ ok: true, data: rows });
    }

    default:
      return jsonOut_({ ok: false, message: 'Action API tidak dikenali: ' + action + '. Pastikan Anda sudah memperbarui Code.gs ke versi ' + GAS_VERSION + ' dan Deploy New version.' });
  }
}
