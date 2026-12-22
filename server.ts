import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'ppdb_database.json');
const CODE_GS_FILE = path.resolve(process.cwd(), 'backend', 'Code.gs');
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const GAS_WEBAPP_URL = (process.env.GAS_WEBAPP_URL || '').trim();
const GAS_API_SECRET = (process.env.GAS_API_SECRET || '').trim();

const VALID_STATUSES = [
  'Menunggu Verifikasi',
  'Sedang Diverifikasi',
  'Diterima',
  'Ditolak',
  'Perlu Perbaikan',
] as const;

type UserRole = 'ADMIN' | 'GURU';
type RecordStatus = 'Aktif' | 'Nonaktif';
type RegistrationStatus = (typeof VALID_STATUSES)[number];
type DocumentKind = 'KK' | 'AKTA' | 'LAINNYA';

interface GuruRow {
  id_guru: string;
  nama_guru: string;
  email: string;
  token: string;
  token_history: string[];
  status: RecordStatus;
  tanggal_dibuat: string;
}

interface DokumenRow {
  id_dokumen: string;
  id_pendaftaran: string;
  jenis_dokumen: DocumentKind;
  file_id: string;
  nama_file: string;
  mime_type: string;
  ukuran_bytes: number;
  storage_rel_path: string;
  status: 'Menunggu' | 'Valid' | 'Perlu Perbaikan';
  tanggal_upload: string;
}

interface PendaftaranRow {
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
  token_guru: string;
  status_pendaftaran: RegistrationStatus;
  status_verifikasi: string;
  catatan_admin: string;
  riwayat_status: Array<{
    tanggal: string;
    status: RegistrationStatus;
    catatan: string;
    oleh: string;
  }>;
}

interface AkunRow {
  id_akun: string;
  id_pengguna: string;
  nama: string;
  email: string;
  password_hash: string;
  role: UserRole;
  status: RecordStatus;
}

interface JurusanRow {
  id_jurusan: string;
  kode_jurusan: string;
  nama_jurusan: string;
  deskripsi: string;
  status: RecordStatus;
}

interface PengaturanRow {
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

interface LogRow {
  id_log: string;
  tanggal: string;
  id_pengguna: string;
  nama_pengguna: string;
  role: UserRole | 'SISWA' | 'SYSTEM';
  aktivitas: string;
  keterangan: string;
}

interface DatabaseSchema {
  sequence: number;
  guru: GuruRow[];
  pendaftaran: PendaftaranRow[];
  dokumen: DokumenRow[];
  akun: AkunRow[];
  jurusan: JurusanRow[];
  pengaturan: PengaturanRow;
  log_aktivitas: LogRow[];
}

interface SessionPayload {
  id_akun: string;
  id_pengguna: string;
  nama: string;
  email: string;
  role: UserRole;
  source?: 'local' | 'env' | 'gas';
  gasToken?: string;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      session?: SessionPayload;
    }
  }
}

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function createInitialDatabase(): DatabaseSchema {
  return {
    sequence: 0,
    guru: [],
    pendaftaran: [],
    dokumen: [],
    akun: [],
    jurusan: [
      {
        id_jurusan: 'JUR-001',
        kode_jurusan: 'TJKT',
        nama_jurusan: 'Teknik Jaringan Komputer dan Telekomunikasi',
        deskripsi:
          'Instalasi jaringan LAN/WAN, administrasi server, fiber optik, dan keamanan jaringan.',
        status: 'Aktif',
      },
      {
        id_jurusan: 'JUR-002',
        kode_jurusan: 'TO',
        nama_jurusan: 'Teknik Otomotif',
        deskripsi:
          'Perawatan, perbaikan, diagnosa mesin, kelistrikan, dan sasis kendaraan bermotor.',
        status: 'Aktif',
      },
    ],
    pengaturan: {
      nama_sekolah: 'SMK Komputama Pesahangan',
      tahun_ajaran: '2027/2028',
      status_ppdb: 'Dibuka',
      token_wajib: true,
      batas_pendaftaran: '2027-07-15',
      alamat_sekolah: 'Jl. Raya Pesahangan, Kec. Cimanggu, Kab. Cilacap, Jawa Tengah',
      telepon_sekolah: '(0280) 621-2027',
      email_sekolah: 'ppdb@smkkomputamapesahangan.sch.id',
      whatsapp_panitia: '6281200002027',
    },
    log_aktivitas: [],
  };
}

let writeQueue: Promise<void> = Promise.resolve();

function loadDatabase(): DatabaseSchema {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const fallback = createInitialDatabase();
    return {
      sequence: typeof parsed.sequence === 'number' ? parsed.sequence : 0,
      guru: Array.isArray(parsed.guru) ? parsed.guru : [],
      pendaftaran: Array.isArray(parsed.pendaftaran) ? parsed.pendaftaran : [],
      dokumen: Array.isArray(parsed.dokumen) ? parsed.dokumen : [],
      akun: Array.isArray(parsed.akun) ? parsed.akun : [],
      jurusan: Array.isArray(parsed.jurusan) && parsed.jurusan.length > 0 ? parsed.jurusan : fallback.jurusan,
      pengaturan: parsed.pengaturan ? { ...fallback.pengaturan, ...parsed.pengaturan } : fallback.pengaturan,
      log_aktivitas: Array.isArray(parsed.log_aktivitas) ? parsed.log_aktivitas : [],
    };
  } catch {
    const backup = `${DB_FILE}.corrupt.${Date.now()}`;
    try {
      fs.renameSync(DB_FILE, backup);
    } catch {
      // ignore rename error
    }
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

function saveDatabase(db: DatabaseSchema): void {
  ensureDirectories();
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
}

function withWriteLock<T>(fn: (db: DatabaseSchema) => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    writeQueue = writeQueue.then(async () => {
      try {
        const db = loadDatabase();
        const result = fn(db);
        saveDatabase(db);
        resolve(result);
      } catch (err) {
        reject(err);
      }
    });
  });
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function signSession(payload: Omit<SessionPayload, 'exp'>): string {
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 hours
  const full: SessionPayload = { ...payload, exp };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySession(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function generateUniqueToken(existing: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = 'KMP-';
    for (let i = 0; i < 6; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `KMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function dateOnly(iso: string): string {
  return iso.slice(0, 10);
}

function sanitizeText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeEmail(value: unknown): string {
  return sanitizeText(value, 150).toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeDigits(value: unknown, maxLen = 25): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(/\D/g, '').slice(0, maxLen);
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name || 'dokumen').replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 80) || 'dokumen';
}

function hasValidMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46; // %PDF
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function addActivityLog(
  db: DatabaseSchema,
  entry: {
    id_pengguna: string;
    nama_pengguna: string;
    role: UserRole | 'SISWA' | 'SYSTEM';
    aktivitas: string;
    keterangan: string;
  },
) {
  db.log_aktivitas.unshift({
    id_log: `LOG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    tanggal: nowIso(),
    id_pengguna: entry.id_pengguna,
    nama_pengguna: entry.nama_pengguna,
    role: entry.role,
    aktivitas: entry.aktivitas,
    keterangan: entry.keterangan.slice(0, 300),
  });
  if (db.log_aktivitas.length > 500) {
    db.log_aktivitas = db.log_aktivitas.slice(0, 500);
  }
}

function hasEnvAdmin(): boolean {
  return Boolean(process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.length >= 8);
}

function needsAdminSetup(db: DatabaseSchema): boolean {
  if (hasEnvAdmin()) return false;
  return !db.akun.some((a) => a.role === 'ADMIN' && a.status === 'Aktif');
}

function isGasConfigured(): boolean {
  if (!GAS_WEBAPP_URL) return false;
  try {
    const parsed = new URL(GAS_WEBAPP_URL);
    return parsed.protocol === 'https:' && parsed.hostname === 'script.google.com';
  } catch {
    return false;
  }
}

interface GasResponse<T = unknown> {
  ok?: boolean;
  message?: string;
  data?: T;
  version?: string;
}

async function callGasAction<T = unknown>(
  action: string,
  payload: Record<string, unknown>,
  session?: SessionPayload,
): Promise<GasResponse<T>> {
  if (!isGasConfigured()) {
    throw new Error('GAS_WEBAPP_URL belum dikonfigurasi dengan benar.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(GAS_WEBAPP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        action,
        secret: GAS_API_SECRET || undefined,
        sessionToken: session?.gasToken || undefined,
        actingUser: session
          ? {
              id_akun: session.id_akun,
              id_pengguna: session.id_pengguna,
              nama: session.nama,
              email: session.email,
              role: session.role,
            }
          : undefined,
        ...payload,
      }),
    });
    const rawText = await res.text();
    if (!res.ok) {
      throw new Error(`Google Apps Script mengembalikan status HTTP ${res.status}.`);
    }
    try {
      return JSON.parse(rawText) as GasResponse<T>;
    } catch {
      throw new Error(
        'Respons Google Apps Script bukan JSON valid. Pastikan Deployment Web App diset ke "Execute as: Me" dan "Who has access: Anyone", lalu deploy ulang.',
      );
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Koneksi ke Google Apps Script melebihi batas waktu (timeout).');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function sendGasFailure(res: Response, err: unknown, fallbackMessage: string) {
  const detail = err instanceof Error ? err.message : fallbackMessage;
  res.status(502).json({ ok: false, message: detail || fallbackMessage });
}

function formatGasActionError(msg: string | undefined, fallback: string): string {
  if (!msg) return fallback;
  if (/Action API tidak dikenali/i.test(msg)) {
    return `${msg} — Salin Code.gs terbaru dari menu Pengaturan ke editor Apps Script, lalu Deploy > Manage deployments > Edit > New version.`;
  }
  return msg;
}

// Sliding window rate limiter
const rateBuckets = new Map<string, number[]>();
function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const list = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxRequests) {
      res.status(429).json({
        ok: false,
        message: 'Terlalu banyak permintaan. Mohon tunggu sebentar lalu coba lagi.',
      });
      return;
    }
    list.push(now);
    rateBuckets.set(key, list);
    next();
  };
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, message: 'Sesi tidak ditemukan. Silakan login kembali.' });
    return;
  }
  const token = header.slice(7).trim();
  const session = verifySession(token);
  if (!session) {
    res.status(401).json({ ok: false, message: 'Sesi telah berakhir atau tidak valid.' });
    return;
  }
  if (session.source !== 'gas' && session.source !== 'env') {
    const db = loadDatabase();
    const account = db.akun.find((a) => a.id_akun === session.id_akun);
    if (!account) {
      res.status(401).json({ ok: false, message: 'Akun tidak ditemukan.' });
      return;
    }
    if (account.status !== 'Aktif') {
      res.status(403).json({ ok: false, message: 'Akun Anda sedang dinonaktifkan.' });
      return;
    }
  }
  req.session = session;
  next();
}

function requireRole(role: UserRole) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.session || req.session.role !== role) {
      res.status(403).json({ ok: false, message: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

function enrichStudent(db: DatabaseSchema, student: PendaftaranRow) {
  const guru = db.guru.find((g) => g.id_guru === student.id_guru);
  const dokumen = db.dokumen
    .filter((d) => d.id_pendaftaran === student.id_pendaftaran)
    .map(({ storage_rel_path: _omit, ...safe }) => safe);
  return {
    ...student,
    nama_guru: guru?.nama_guru || 'Tidak diketahui',
    dokumen,
  };
}

function csvSafeCell(val: unknown): string {
  const s = String(val ?? '');
  const trimmed = s.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

async function startServer() {
  ensureDirectories();
  loadDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  const loginLimiter = createRateLimiter(20, 60_000);
  const tokenLimiter = createRateLimiter(40, 60_000);
  const registerLimiter = createRateLimiter(15, 60_000);

  // Public Info
  app.get('/api/public/info', async (_req, res) => {
    const db = loadDatabase();
    let pengaturan = db.pengaturan;
    let jurusan = db.jurusan.filter((j) => j.status === 'Aktif');

    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<{ pengaturan?: PengaturanRow; jurusan?: JurusanRow[] }>(
          'getPublicInfo',
          {},
        );
        if (gasRes?.ok && gasRes.data) {
          if (gasRes.data.pengaturan) {
            pengaturan = { ...pengaturan, ...gasRes.data.pengaturan };
          }
          if (Array.isArray(gasRes.data.jurusan) && gasRes.data.jurusan.length > 0) {
            jurusan = gasRes.data.jurusan.filter((j) => j.status === 'Aktif');
          }
        }
      } catch {
        // Fallback softly to default school info so landing page always renders
      }
    }

    res.json({
      ok: true,
      data: {
        pengaturan,
        jurusan,
        status: {
          needsAdminSetup: needsAdminSetup(db),
          backendMode: isGasConfigured() ? 'gas' : 'local',
        },
      },
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    const db = loadDatabase();
    res.json({
      ok: true,
      data: {
        needsAdminSetup: needsAdminSetup(db),
        backendMode: isGasConfigured() ? 'gas' : 'local',
      },
    });
  });

  // Admin-only live Google Spreadsheet connectivity diagnostic (never exposes URL or secret)
  app.get('/api/admin/gas-status', requireAuth, requireRole('ADMIN'), async (_req, res) => {
    if (!isGasConfigured()) {
      res.json({
        ok: true,
        data: {
          configured: false,
          connected: false,
          supports_full_sync: false,
          message: 'GAS_WEBAPP_URL belum diatur di environment server.',
        },
      });
      return;
    }
    try {
      const health = await callGasAction<{
        version?: string;
        supports_full_sync?: boolean;
        spreadsheet_name?: string;
        secret_configured?: boolean;
        drive_configured?: boolean;
        sheets?: Record<string, number>;
      }>('healthCheck', {});
      if (health?.ok && health.data?.supports_full_sync) {
        res.json({
          ok: true,
          data: {
            configured: true,
            connected: true,
            supports_full_sync: true,
            api_secret_env_set: Boolean(GAS_API_SECRET),
            ...health.data,
          },
        });
        return;
      }

      // Check if old Code.gs is deployed (recognizes ping but not healthCheck)
      if (health?.message && /Action API tidak dikenali/i.test(health.message)) {
        res.json({
          ok: true,
          data: {
            configured: true,
            connected: true,
            supports_full_sync: false,
            api_secret_env_set: Boolean(GAS_API_SECRET),
            message:
              'Apps Script terhubung, tetapi masih memakai Code.gs versi lama. Salin Code.gs terbaru lalu Deploy > Manage deployments > Edit > New version.',
          },
        });
        return;
      }

      res.json({
        ok: true,
        data: {
          configured: true,
          connected: false,
          supports_full_sync: false,
          api_secret_env_set: Boolean(GAS_API_SECRET),
          message: health?.message || 'Gagal memverifikasi status Google Apps Script.',
        },
      });
    } catch (err) {
      res.json({
        ok: true,
        data: {
          configured: true,
          connected: false,
          supports_full_sync: false,
          api_secret_env_set: Boolean(GAS_API_SECRET),
          message: err instanceof Error ? err.message : 'Tidak dapat menghubungi Google Apps Script.',
        },
      });
    }
  });

  // First-run Admin Setup (only when no admin exists & ADMIN_INITIAL_PASSWORD env is empty)
  app.post('/api/auth/setup-admin', loginLimiter, async (req, res) => {
    try {
      const nama = sanitizeText(req.body?.nama, 120);
      const email = sanitizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!nama || nama.length < 3) {
        res.status(400).json({ ok: false, message: 'Nama lengkap admin minimal 3 karakter.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ ok: false, message: 'Format email tidak valid.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ ok: false, message: 'Password minimal 8 karakter.' });
        return;
      }

      const result = await withWriteLock((db) => {
        if (!needsAdminSetup(db)) {
          return { conflict: true as const };
        }
        const idAkun = `AKUN-ADM-001`;
        const idPengguna = `ADM-001`;
        const akun: AkunRow = {
          id_akun: idAkun,
          id_pengguna: idPengguna,
          nama,
          email,
          password_hash: hashPassword(password),
          role: 'ADMIN',
          status: 'Aktif',
        };
        db.akun.push(akun);
        addActivityLog(db, {
          id_pengguna: idPengguna,
          nama_pengguna: nama,
          role: 'ADMIN',
          aktivitas: 'Inisialisasi Admin Pertama',
          keterangan: `Akun administrator utama (${email}) berhasil diaktifkan.`,
        });
        const token = signSession({
          id_akun: akun.id_akun,
          id_pengguna: akun.id_pengguna,
          nama: akun.nama,
          email: akun.email,
          role: akun.role,
        });
        return {
          conflict: false as const,
          token,
          user: {
            id_akun: akun.id_akun,
            id_pengguna: akun.id_pengguna,
            nama: akun.nama,
            email: akun.email,
            role: akun.role,
            status: akun.status,
          },
        };
      });

      if (result.conflict) {
        res.status(409).json({
          ok: false,
          message: 'Akun admin utama sudah aktif. Silakan login menggunakan akun tersebut.',
        });
        return;
      }

      res.status(201).json({
        ok: true,
        message: 'Akun Admin utama berhasil dibuat.',
        data: { token: result.token, user: result.user },
      });
    } catch {
      res.status(500).json({ ok: false, message: 'Gagal membuat akun admin.' });
    }
  });

  // Login (Admin & Guru)
  app.post('/api/auth/login', loginLimiter, async (req, res) => {
    try {
      const email = sanitizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const expectedRole = req.body?.role === 'ADMIN' || req.body?.role === 'GURU' ? req.body.role : undefined;

      if (!isValidEmail(email) || !password) {
        res.status(400).json({ ok: false, message: 'Email dan password wajib diisi.' });
        return;
      }

      // 1. Check server-side ADMIN_INITIAL_PASSWORD env override first (works in both local and GAS mode)
      const envAdminPass = process.env.ADMIN_INITIAL_PASSWORD || '';
      const envAdminEmail = (process.env.ADMIN_EMAIL || 'admin@smkkomputamapesahangan.sch.id').trim().toLowerCase();
      if (hasEnvAdmin() && email === envAdminEmail) {
        const a = Buffer.from(password);
        const b = Buffer.from(envAdminPass);
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          if (expectedRole && expectedRole !== 'ADMIN') {
            res.status(403).json({ ok: false, message: 'Akun ini adalah akun Admin. Silakan masuk melalui Login Admin.' });
            return;
          }
          const token = signSession({
            id_akun: 'AKUN-ENV-ADMIN',
            id_pengguna: 'ADM-ENV',
            nama: 'Administrator PPDB',
            email: envAdminEmail,
            role: 'ADMIN',
            source: 'env',
          });
          res.json({
            ok: true,
            data: {
              token,
              user: {
                id_akun: 'AKUN-ENV-ADMIN',
                id_pengguna: 'ADM-ENV',
                nama: 'Administrator PPDB',
                email: envAdminEmail,
                role: 'ADMIN',
                status: 'Aktif',
              },
            },
          });
          return;
        }
      }

      // 2. If Google Apps Script backend is configured, authenticate against Spreadsheet AKUN sheet first
      let gasErrorMessage = '';
      if (isGasConfigured()) {
        try {
          const gasRes = (await callGasAction('login', { email, password, role: expectedRole })) as {
            ok?: boolean;
            message?: string;
            data?: {
              token?: string;
              user?: {
                id_akun: string;
                id_pengguna: string;
                nama: string;
                email: string;
                role: UserRole;
                status: RecordStatus;
                token_guru?: string;
              };
            };
          };

          if (gasRes?.ok && gasRes.data?.user && gasRes.data?.token) {
            const gasUser = gasRes.data.user;
            if (expectedRole && gasUser.role !== expectedRole) {
              res.status(403).json({
                ok: false,
                message:
                  gasUser.role === 'ADMIN'
                    ? 'Akun ini adalah akun Admin. Silakan gunakan tab Login Admin.'
                    : 'Akun ini adalah akun Guru. Silakan gunakan tab Login Guru.',
              });
              return;
            }

            const signedToken = signSession({
              id_akun: gasUser.id_akun,
              id_pengguna: gasUser.id_pengguna,
              nama: gasUser.nama,
              email: gasUser.email,
              role: gasUser.role,
              source: 'gas',
              gasToken: gasRes.data.token,
            });

            res.json({
              ok: true,
              data: {
                token: signedToken,
                user: gasUser,
              },
            });
            return;
          }
          gasErrorMessage = gasRes?.message || '';
        } catch {
          gasErrorMessage = '';
        }
      }

      // 3. Local database authentication
      const db = loadDatabase();
      if (db.akun.length === 0 && needsAdminSetup(db)) {
        res.status(401).json({
          ok: false,
          message: gasErrorMessage || 'Belum ada akun aktif. Buka tab Login Admin untuk membuat akun admin pertama.',
        });
        return;
      }

      const akun = db.akun.find((a) => a.email.trim().toLowerCase() === email);
      if (!akun || !verifyPassword(password, akun.password_hash)) {
        res.status(401).json({ ok: false, message: gasErrorMessage || 'Email atau password tidak sesuai.' });
        return;
      }
      if (akun.status !== 'Aktif') {
        res.status(403).json({ ok: false, message: 'Akun Anda berstatus nonaktif. Hubungi admin.' });
        return;
      }
      if (expectedRole && akun.role !== expectedRole) {
        res.status(403).json({
          ok: false,
          message:
            akun.role === 'ADMIN'
              ? 'Akun ini adalah akun Admin. Silakan gunakan tombol Login Admin.'
              : 'Akun ini adalah akun Guru. Silakan gunakan tombol Login Guru.',
        });
        return;
      }

      const token = signSession({
        id_akun: akun.id_akun,
        id_pengguna: akun.id_pengguna,
        nama: akun.nama,
        email: akun.email,
        role: akun.role,
        source: 'local',
      });

      let guruToken: string | undefined;
      if (akun.role === 'GURU') {
        const guru = db.guru.find((g) => g.id_guru === akun.id_pengguna);
        guruToken = guru?.token;
      }

      await withWriteLock((d) => {
        addActivityLog(d, {
          id_pengguna: akun.id_pengguna,
          nama_pengguna: akun.nama,
          role: akun.role,
          aktivitas: 'Login',
          keterangan: `Login berhasil sebagai ${akun.role}.`,
        });
      });

      res.json({
        ok: true,
        data: {
          token,
          user: {
            id_akun: akun.id_akun,
            id_pengguna: akun.id_pengguna,
            nama: akun.nama,
            email: akun.email,
            role: akun.role,
            status: akun.status,
            token_guru: guruToken,
          },
        },
      });
    } catch {
      res.status(500).json({ ok: false, message: 'Terjadi kesalahan saat memproses login.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const db = loadDatabase();
    const s = req.session!;
    const guru = s.role === 'GURU' ? db.guru.find((g) => g.id_guru === s.id_pengguna) : undefined;
    res.json({
      ok: true,
      data: {
        id_akun: s.id_akun,
        id_pengguna: s.id_pengguna,
        nama: s.nama,
        email: s.email,
        role: s.role,
        status: 'Aktif',
        token_guru: guru?.token,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, async (req, res) => {
    const s = req.session!;
    await withWriteLock((db) => {
      addActivityLog(db, {
        id_pengguna: s.id_pengguna,
        nama_pengguna: s.nama,
        role: s.role,
        aktivitas: 'Logout',
        keterangan: `Keluar dari sesi ${s.role}.`,
      });
    });
    res.json({ ok: true, message: 'Logout berhasil.' });
  });

  // Public Token Validation (never trusts frontend id_guru)
  app.post('/api/validate-token', tokenLimiter, async (req, res) => {
    try {
      const tokenInput = sanitizeText(req.body?.token, 32).toUpperCase();
      if (!tokenInput || tokenInput.length < 4) {
        res.status(400).json({ ok: false, message: 'Masukkan kode token guru yang valid.' });
        return;
      }

      if (isGasConfigured()) {
        try {
          const gasRes = await callGasAction('validateToken', { token: tokenInput });
          if (!gasRes?.ok) {
            res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Token guru tidak valid.') });
            return;
          }
          res.json(gasRes);
          return;
        } catch (err) {
          sendGasFailure(res, err, 'Gagal memverifikasi token guru dari Google Spreadsheet.');
          return;
        }
      }

      const db = loadDatabase();
      if (db.pengaturan.status_ppdb !== 'Dibuka') {
        res.status(400).json({ ok: false, message: 'Mohon maaf, pendaftaran PPDB saat ini sedang ditutup.' });
        return;
      }

      const guru = db.guru.find((g) => g.token.toUpperCase() === tokenInput);
      if (!guru) {
        res.status(404).json({ ok: false, message: 'Token guru tidak ditemukan. Periksa kembali kode Anda.' });
        return;
      }
      if (guru.status !== 'Aktif') {
        res.status(403).json({
          ok: false,
          message: 'Token guru sedang nonaktif dan tidak dapat digunakan untuk pendaftaran.',
        });
        return;
      }

      res.json({
        ok: true,
        data: {
          valid: true,
          token: guru.token,
          nama_guru: guru.nama_guru,
        },
      });
    } catch {
      res.status(500).json({ ok: false, message: 'Gagal memverifikasi token guru.' });
    }
  });

  // Public Student Registration (single-page form submission with atomic numbering & file validation)
  app.post('/api/register', registerLimiter, async (req, res) => {
    try {
      const body = req.body || {};
      const tokenGuru = sanitizeText(body.token_guru, 32).toUpperCase();
      const namaLengkap = sanitizeText(body.nama_lengkap, 120);
      const jenisKelamin = body.jenis_kelamin === 'Perempuan' ? 'Perempuan' : body.jenis_kelamin === 'Laki-laki' ? 'Laki-laki' : null;
      const nisn = sanitizeDigits(body.nisn, 10);
      const nik = sanitizeDigits(body.nik, 16);
      const tempatLahir = sanitizeText(body.tempat_lahir, 80);
      const tanggalLahir = sanitizeText(body.tanggal_lahir, 20);
      const agama = sanitizeText(body.agama, 40);
      const alamat = sanitizeText(body.alamat, 250);
      const desa = sanitizeText(body.desa, 80);
      const kecamatan = sanitizeText(body.kecamatan, 80);
      const kabupaten = sanitizeText(body.kabupaten, 80);
      const noHpSiswa = sanitizeDigits(body.no_hp_siswa, 16);
      const asalSekolah = sanitizeText(body.asal_sekolah, 120);
      const tahunLulus = sanitizeDigits(body.tahun_lulus, 4);
      const namaAyah = sanitizeText(body.nama_ayah, 120);
      const namaIbu = sanitizeText(body.nama_ibu, 120);
      const noHpOrtu = sanitizeDigits(body.no_hp_orang_tua, 16);
      const alamatOrtu = sanitizeText(body.alamat_orang_tua, 250) || alamat;
      const jurusanInput = sanitizeText(body.jurusan, 100);
      const persetujuan = body.persetujuan === true;
      const dokumenInputs = Array.isArray(body.dokumen) ? body.dokumen : [];

      if (!persetujuan) {
        res.status(400).json({ ok: false, message: 'Anda wajib menyetujui pernyataan kebenaran data.' });
        return;
      }
      if (!namaLengkap || !jenisKelamin || nisn.length !== 10 || nik.length !== 16 || !tempatLahir || !tanggalLahir || !agama) {
        res.status(400).json({ ok: false, message: 'Data diri belum lengkap. Pastikan NISN 10 digit dan NIK 16 digit.' });
        return;
      }
      if (!alamat || !desa || !kecamatan || !kabupaten || noHpSiswa.length < 9) {
        res.status(400).json({ ok: false, message: 'Data alamat atau nomor WhatsApp siswa belum valid.' });
        return;
      }
      if (!asalSekolah || tahunLulus.length !== 4) {
        res.status(400).json({ ok: false, message: 'Data sekolah asal dan tahun lulus wajib diisi.' });
        return;
      }
      if (!namaAyah || !namaIbu || noHpOrtu.length < 9) {
        res.status(400).json({ ok: false, message: 'Data orang tua dan nomor WhatsApp orang tua wajib diisi.' });
        return;
      }

      // Validate uploaded documents before taking lock or forwarding to GAS
      const requiredKinds: DocumentKind[] = ['KK', 'AKTA'];
      const uploadedKinds = new Set<string>();
      const preparedFiles: Array<{
        jenis_dokumen: DocumentKind;
        nama_file: string;
        mime_type: string;
        buffer: Buffer;
        data_base64: string;
      }> = [];

      for (const item of dokumenInputs) {
        const kind = item?.jenis_dokumen as DocumentKind;
        if (!['KK', 'AKTA', 'LAINNYA'].includes(kind)) {
          res.status(400).json({ ok: false, message: 'Jenis dokumen tidak dikenal.' });
          return;
        }
        const rawName = sanitizeFilename(String(item?.nama_file || 'file'));
        const ext = path.extname(rawName).toLowerCase();
        const mimeType = sanitizeText(item?.mime_type, 80).toLowerCase();
        const base64 = typeof item?.data_base64 === 'string' ? item.data_base64 : '';

        if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            ok: false,
            message: `Format file ${rawName} tidak didukung. Gunakan PDF, JPG, PNG, atau WEBP.`,
          });
          return;
        }
        const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
        const buffer = Buffer.from(cleanBase64, 'base64');
        if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
          res.status(400).json({
            ok: false,
            message: `Ukuran file ${rawName} harus di antara 1 byte hingga 5 MB.`,
          });
          return;
        }
        if (!hasValidMagicBytes(buffer, mimeType)) {
          res.status(400).json({
            ok: false,
            message: `Isi file ${rawName} tidak sesuai dengan ekstensi/tipe ${mimeType}.`,
          });
          return;
        }
        uploadedKinds.add(kind);
        preparedFiles.push({
          jenis_dokumen: kind,
          nama_file: rawName,
          mime_type: mimeType,
          buffer,
          data_base64: cleanBase64,
        });
      }

      for (const reqKind of requiredKinds) {
        if (!uploadedKinds.has(reqKind)) {
          res.status(400).json({
            ok: false,
            message: `Dokumen wajib (${reqKind === 'KK' ? 'Kartu Keluarga' : 'Akta Kelahiran'}) belum diunggah.`,
          });
          return;
        }
      }

      if (isGasConfigured()) {
        try {
          const gasRes = await callGasAction('registerStudent', {
            token_guru: tokenGuru,
            nama_lengkap: namaLengkap,
            jenis_kelamin: jenisKelamin,
            nisn,
            nik,
            tempat_lahir: tempatLahir,
            tanggal_lahir: tanggalLahir,
            agama,
            alamat,
            desa,
            kecamatan,
            kabupaten,
            asal_sekolah: asalSekolah,
            tahun_lulus: tahunLulus,
            nama_ayah: namaAyah,
            nama_ibu: namaIbu,
            no_hp_siswa: noHpSiswa,
            no_hp_orang_tua: noHpOrtu,
            alamat_orang_tua: alamatOrtu,
            jurusan: jurusanInput,
            dokumen: preparedFiles.map((f) => ({
              jenis_dokumen: f.jenis_dokumen,
              nama_file: f.nama_file,
              mime_type: f.mime_type,
              data_base64: f.data_base64,
            })),
          });
          if (!gasRes?.ok) {
            res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal menyimpan pendaftaran ke Spreadsheet.') });
            return;
          }
          res.status(201).json({
            ok: true,
            message: gasRes.message || 'Pendaftaran berhasil dikirim!',
            data: gasRes.data,
          });
          return;
        } catch (err) {
          sendGasFailure(res, err, 'Gagal menyimpan pendaftaran ke Google Spreadsheet.');
          return;
        }
      }

      const result = await withWriteLock((db) => {
        if (db.pengaturan.status_ppdb !== 'Dibuka') {
          return { error: 400, message: 'Pendaftaran PPDB saat ini sedang ditutup.' };
        }

        // CRITICAL: Never trust id_guru from frontend; always resolve strictly from token
        const guru = db.guru.find((g) => g.token.toUpperCase() === tokenGuru);
        if (db.pengaturan.token_wajib) {
          if (!guru) {
            return { error: 404, message: 'Token guru tidak ditemukan.' };
          }
          if (guru.status !== 'Aktif') {
            return { error: 403, message: 'Token guru sedang nonaktif.' };
          }
        }

        const activeMajor = db.jurusan.find(
          (j) =>
            j.status === 'Aktif' &&
            (j.kode_jurusan === jurusanInput || j.nama_jurusan === jurusanInput || j.id_jurusan === jurusanInput),
        );
        if (!activeMajor) {
          return { error: 400, message: 'Pilihan jurusan tidak tersedia atau belum diaktifkan oleh admin.' };
        }

        // Prevent duplicate registration by NISN or NIK
        const duplicate = db.pendaftaran.find((p) => p.nisn === nisn || p.nik === nik);
        if (duplicate) {
          return {
            error: 409,
            message:
              duplicate.nisn === nisn
                ? `NISN ${nisn} sudah terdaftar dengan nomor ${duplicate.nomor_registrasi}.`
                : `NIK ${nik} sudah terdaftar dengan nomor ${duplicate.nomor_registrasi}.`,
          };
        }

        db.sequence += 1;
        const seqStr = String(db.sequence).padStart(4, '0');
        const nomorRegistrasi = `PPDB-2027-${seqStr}`;
        const idPendaftaran = `REG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const timestamp = nowIso();

        const regFolder = path.resolve(UPLOAD_DIR, nomorRegistrasi);
        if (!regFolder.startsWith(UPLOAD_DIR + path.sep)) {
          return { error: 400, message: 'Nomor registrasi tidak valid.' };
        }
        fs.mkdirSync(regFolder, { recursive: true });

        const savedDocs: DokumenRow[] = [];
        for (const f of preparedFiles) {
          const docId = `DOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
          const storedName = `${f.jenis_dokumen}_${docId}_${f.nama_file}`;
          const absPath = path.resolve(regFolder, storedName);
          if (!absPath.startsWith(regFolder + path.sep)) {
            continue;
          }
          fs.writeFileSync(absPath, f.buffer);
          const relPath = path.join(nomorRegistrasi, storedName);
          const docRow: DokumenRow = {
            id_dokumen: docId,
            id_pendaftaran: idPendaftaran,
            jenis_dokumen: f.jenis_dokumen,
            file_id: docId,
            nama_file: f.nama_file,
            mime_type: f.mime_type,
            ukuran_bytes: f.buffer.length,
            storage_rel_path: relPath,
            status: 'Menunggu',
            tanggal_upload: timestamp,
          };
          db.dokumen.push(docRow);
          savedDocs.push(docRow);
        }

        const record: PendaftaranRow = {
          id_pendaftaran: idPendaftaran,
          nomor_registrasi: nomorRegistrasi,
          tanggal_daftar: timestamp,
          nama_lengkap: namaLengkap,
          jenis_kelamin: jenisKelamin,
          nisn,
          nik,
          tempat_lahir: tempatLahir,
          tanggal_lahir: tanggalLahir,
          agama,
          alamat,
          desa,
          kecamatan,
          kabupaten,
          asal_sekolah: asalSekolah,
          tahun_lulus: tahunLulus,
          nama_ayah: namaAyah,
          nama_ibu: namaIbu,
          no_hp_siswa: noHpSiswa,
          no_hp_orang_tua: noHpOrtu,
          alamat_orang_tua: alamatOrtu,
          jurusan: activeMajor.kode_jurusan,
          id_guru: guru?.id_guru || 'UMUM',
          token_guru: guru?.token || '-',
          status_pendaftaran: 'Menunggu Verifikasi',
          status_verifikasi: 'Belum Diverifikasi',
          catatan_admin: '',
          riwayat_status: [
            {
              tanggal: timestamp,
              status: 'Menunggu Verifikasi',
              catatan: 'Pendaftaran berhasil dikirim oleh calon siswa.',
              oleh: 'Sistem PPDB',
            },
          ],
        };

        db.pendaftaran.unshift(record);
        addActivityLog(db, {
          id_pengguna: idPendaftaran,
          nama_pengguna: namaLengkap,
          role: 'SISWA',
          aktivitas: 'Pendaftaran Siswa Baru',
          keterangan: `${namaLengkap} (${nomorRegistrasi}) mendaftar jurusan ${activeMajor.kode_jurusan} menggunakan token ${record.token_guru} (${guru?.nama_guru || 'Umum'}).`,
        });

        return {
          student: {
            ...record,
            nama_guru: guru?.nama_guru || 'Umum',
            nama_jurusan: activeMajor.nama_jurusan,
            dokumen: savedDocs.map(({ storage_rel_path: _omit, ...safe }) => safe),
          },
        };
      });

      if ('error' in result) {
        res.status(result.error!).json({ ok: false, message: result.message });
        return;
      }

      res.status(201).json({
        ok: true,
        message: 'Pendaftaran berhasil dikirim!',
        data: result.student,
      });
    } catch {
      res.status(500).json({ ok: false, message: 'Gagal menyimpan pendaftaran. Silakan coba kembali.' });
    }
  });

  // Admin Dashboard Analytics
  app.get('/api/admin/dashboard', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<Record<string, unknown>>('getDashboardAdmin', {}, req.session);
        if (gasRes?.ok && gasRes.data) {
          const d = gasRes.data;
          if ('stats' in d && 'charts' in d) {
            res.json(gasRes);
            return;
          }
          res.json({
            ok: true,
            data: {
              stats: {
                total_pendaftar: Number(d.total_pendaftar || 0),
                pendaftar_hari_ini: Number(d.pendaftar_hari_ini || 0),
                total_guru: Number(d.total_guru || 0),
                pendaftar_tjkt: Number(d.pendaftar_tjkt || 0),
                pendaftar_lainnya: Number(d.pendaftar_lainnya || 0),
                menunggu_verifikasi: Number(d.menunggu_verifikasi || 0),
                sedang_diverifikasi: Number(d.sedang_diverifikasi || 0),
                diterima: Number(d.diterima || 0),
                ditolak: Number(d.ditolak || 0),
                perlu_perbaikan: Number(d.perlu_perbaikan || 0),
              },
              charts: { by_date: [], by_major: [], by_teacher: [] },
              recent_students: [],
            },
          });
          return;
        }
        res.status(502).json({
          ok: false,
          message: formatGasActionError(gasRes?.message, 'Gagal memuat dashboard dari Google Spreadsheet.'),
        });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat dashboard dari Google Spreadsheet.');
        return;
      }
    }

    const db = loadDatabase();
    const today = dateOnly(nowIso());

    const byDateMap = new Map<string, number>();
    const byMajorMap = new Map<string, number>();
    const byTeacherMap = new Map<string, number>();

    let pendaftarHariIni = 0;
    let pendaftarTjkt = 0;
    let pendaftarLainnya = 0;
    let menunggu = 0;
    let sedang = 0;
    let diterima = 0;
    let ditolak = 0;
    let perbaikan = 0;

    for (const p of db.pendaftaran) {
      const d = dateOnly(p.tanggal_daftar);
      byDateMap.set(d, (byDateMap.get(d) || 0) + 1);
      byMajorMap.set(p.jurusan, (byMajorMap.get(p.jurusan) || 0) + 1);
      const gName = db.guru.find((g) => g.id_guru === p.id_guru)?.nama_guru || 'Tanpa Guru';
      byTeacherMap.set(gName, (byTeacherMap.get(gName) || 0) + 1);

      if (d === today) pendaftarHariIni++;
      if (p.jurusan === 'TJKT') pendaftarTjkt++;
      else pendaftarLainnya++;

      if (p.status_pendaftaran === 'Menunggu Verifikasi') menunggu++;
      else if (p.status_pendaftaran === 'Sedang Diverifikasi') sedang++;
      else if (p.status_pendaftaran === 'Diterima') diterima++;
      else if (p.status_pendaftaran === 'Ditolak') ditolak++;
      else if (p.status_pendaftaran === 'Perlu Perbaikan') perbaikan++;
    }

    const by_date = Array.from(byDateMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([tanggal, jumlah]) => ({ tanggal, jumlah }));

    const by_major = db.jurusan
      .filter((j) => j.status === 'Aktif' || byMajorMap.has(j.kode_jurusan))
      .map((j) => ({ jurusan: j.kode_jurusan, jumlah: byMajorMap.get(j.kode_jurusan) || 0 }));

    const by_teacher = Array.from(byTeacherMap.entries())
      .map(([guru, jumlah]) => ({ guru, jumlah }))
      .sort((a, b) => b.jumlah - a.jumlah)
      .slice(0, 10);

    res.json({
      ok: true,
      data: {
        stats: {
          total_pendaftar: db.pendaftaran.length,
          pendaftar_hari_ini: pendaftarHariIni,
          total_guru: db.guru.length,
          pendaftar_tjkt: pendaftarTjkt,
          pendaftar_lainnya: pendaftarLainnya,
          menunggu_verifikasi: menunggu,
          sedang_diverifikasi: sedang,
          diterima,
          ditolak,
          perlu_perbaikan: perbaikan,
        },
        charts: { by_date, by_major, by_teacher },
        recent_students: db.pendaftaran.slice(0, 6).map((p) => enrichStudent(db, p)),
      },
    });
  });

  // Guru Dashboard (strictly isolated to own id_guru)
  app.get('/api/guru/dashboard', requireAuth, requireRole('GURU'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<{
          guru?: GuruRow;
          stats?: Record<string, unknown>;
          students?: PendaftaranRow[];
        }>('getDashboardGuru', {}, req.session);
        if (gasRes?.ok && gasRes.data?.guru) {
          if (gasRes.data.stats) {
            res.json(gasRes);
            return;
          }
          const ownStudents = Array.isArray(gasRes.data.students) ? gasRes.data.students : [];
          const today = dateOnly(nowIso());
          const byMajorMap = new Map<string, number>();
          let todayCount = 0;
          let menunggu = 0;
          let diterima = 0;
          for (const p of ownStudents) {
            if (dateOnly(String(p.tanggal_daftar || '')) === today) todayCount++;
            if (p.status_pendaftaran === 'Menunggu Verifikasi') menunggu++;
            if (p.status_pendaftaran === 'Diterima') diterima++;
            byMajorMap.set(p.jurusan, (byMajorMap.get(p.jurusan) || 0) + 1);
          }
          res.json({
            ok: true,
            data: {
              guru: gasRes.data.guru,
              stats: {
                total_pendaftar: ownStudents.length,
                pendaftar_hari_ini: todayCount,
                by_major: Array.from(byMajorMap.entries()).map(([jurusan, jumlah]) => ({ jurusan, jumlah })),
                menunggu_verifikasi: menunggu,
                diterima,
              },
              students: ownStudents,
            },
          });
          return;
        }
        res.status(502).json({
          ok: false,
          message: formatGasActionError(gasRes?.message, 'Gagal memuat dashboard guru dari Google Spreadsheet.'),
        });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat dashboard guru dari Google Spreadsheet.');
        return;
      }
    }

    const db = loadDatabase();
    const guruId = req.session!.id_pengguna;
    const guru = db.guru.find((g) => g.id_guru === guruId);
    if (!guru) {
      res.status(404).json({ ok: false, message: 'Data guru tidak ditemukan.' });
      return;
    }

    const ownStudents = db.pendaftaran.filter((p) => p.id_guru === guruId);
    const today = dateOnly(nowIso());
    const byMajorMap = new Map<string, number>();

    let todayCount = 0;
    let menunggu = 0;
    let diterima = 0;
    for (const p of ownStudents) {
      if (dateOnly(p.tanggal_daftar) === today) todayCount++;
      if (p.status_pendaftaran === 'Menunggu Verifikasi') menunggu++;
      if (p.status_pendaftaran === 'Diterima') diterima++;
      byMajorMap.set(p.jurusan, (byMajorMap.get(p.jurusan) || 0) + 1);
    }

    const by_major = Array.from(byMajorMap.entries()).map(([jurusan, jumlah]) => ({ jurusan, jumlah }));

    res.json({
      ok: true,
      data: {
        guru,
        stats: {
          total_pendaftar: ownStudents.length,
          pendaftar_hari_ini: todayCount,
          by_major,
          menunggu_verifikasi: menunggu,
          diterima,
        },
        students: ownStudents.map((p) => enrichStudent(db, p)),
      },
    });
  });

  // List Students (RBAC + strict cross-teacher isolation)
  app.get('/api/students', requireAuth, async (req, res) => {
    const s = req.session!;
    const search = sanitizeText(req.query.search, 100).toLowerCase();
    const statusFilter = sanitizeText(req.query.status, 40);
    const majorFilter = sanitizeText(req.query.jurusan, 40);
    const guruFilter = sanitizeText(req.query.id_guru, 40);
    const sortBy = sanitizeText(req.query.sortBy, 30) || 'tanggal_daftar';
    const sortDir = req.query.sortDir === 'asc' ? 1 : -1;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(5, Number(req.query.limit || 20)));

    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<{
          items?: PendaftaranRow[];
          total?: number;
          page?: number;
          limit?: number;
          pagination?: { page: number; limit: number; total: number; totalPages: number };
        }>(
          'getStudents',
          {
            search,
            status: statusFilter,
            jurusan: majorFilter,
            id_guru: s.role === 'GURU' ? s.id_pengguna : guruFilter,
            sortBy,
            sortDir: sortDir === 1 ? 'asc' : 'desc',
            page,
            limit,
          },
          s,
        );
        if (!gasRes?.ok || !gasRes.data) {
          res.status(502).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal memuat data siswa dari Spreadsheet.'),
          });
          return;
        }
        const items = Array.isArray(gasRes.data.items) ? gasRes.data.items : [];
        const total = Number(gasRes.data.pagination?.total ?? gasRes.data.total ?? items.length);
        res.json({
          ok: true,
          data: {
            items,
            pagination: gasRes.data.pagination || {
              page,
              limit,
              total,
              totalPages: Math.max(1, Math.ceil(total / limit)),
            },
          },
        });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat data siswa dari Google Spreadsheet.');
        return;
      }
    }

    const db = loadDatabase();
    let list = db.pendaftaran.slice();

    // CRITICAL: Force Guru to see ONLY their own students regardless of URL parameters
    if (s.role === 'GURU') {
      list = list.filter((p) => p.id_guru === s.id_pengguna);
    } else if (guruFilter) {
      list = list.filter((p) => p.id_guru === guruFilter);
    }

    if (statusFilter) list = list.filter((p) => p.status_pendaftaran === statusFilter);
    if (majorFilter) list = list.filter((p) => p.jurusan === majorFilter);
    if (search) {
      list = list.filter(
        (p) =>
          p.nama_lengkap.toLowerCase().includes(search) ||
          p.nomor_registrasi.toLowerCase().includes(search) ||
          p.nisn.includes(search) ||
          p.nik.includes(search) ||
          p.asal_sekolah.toLowerCase().includes(search),
      );
    }

    list.sort((a, b) => {
      const av = String((a as unknown as Record<string, unknown>)[sortBy] ?? '');
      const bv = String((b as unknown as Record<string, unknown>)[sortBy] ?? '');
      return av.localeCompare(bv) * sortDir;
    });

    const total = list.length;
    const start = (page - 1) * limit;
    const items = list.slice(start, start + limit).map((p) => enrichStudent(db, p));

    res.json({
      ok: true,
      data: {
        items,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      },
    });
  });

  // Student Detail (cross-teacher protection)
  app.get('/api/students/:id', requireAuth, async (req, res) => {
    const s = req.session!;
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction('getStudentDetail', { id_pendaftaran: req.params.id }, s);
        if (!gasRes?.ok) {
          res.status(404).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Data tidak ditemukan.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat detail siswa dari Spreadsheet.');
        return;
      }
    }
    const db = loadDatabase();
    const student = db.pendaftaran.find((p) => p.id_pendaftaran === req.params.id);
    if (!student) {
      res.status(404).json({ ok: false, message: 'Data pendaftar tidak ditemukan.' });
      return;
    }
    if (s.role === 'GURU' && student.id_guru !== s.id_pengguna) {
      res.status(403).json({ ok: false, message: 'Akses ditolak. Data ini bukan milik token Anda.' });
      return;
    }
    res.json({ ok: true, data: enrichStudent(db, student) });
  });

  // Verify Registration (Admin only)
  app.patch('/api/students/:id/verify', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const status = sanitizeText(req.body?.status_pendaftaran, 40) as RegistrationStatus;
    const catatan = sanitizeText(req.body?.catatan_admin, 400);
    const docStatuses = Array.isArray(req.body?.dokumen_status) ? req.body.dokumen_status : [];

    if (!VALID_STATUSES.includes(status)) {
      res.status(400).json({ ok: false, message: 'Status pendaftaran tidak valid.' });
      return;
    }

    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'verifyRegistration',
          {
            id_pendaftaran: req.params.id,
            status_pendaftaran: status,
            catatan_admin: catatan,
            dokumen_status: docStatuses,
          },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal memverifikasi pendaftaran.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menyimpan verifikasi ke Google Spreadsheet.');
        return;
      }
    }

    const result = await withWriteLock((db) => {
      const student = db.pendaftaran.find((p) => p.id_pendaftaran === req.params.id);
      if (!student) return null;
      const now = nowIso();
      student.status_pendaftaran = status;
      student.status_verifikasi = status === 'Menunggu Verifikasi' ? 'Belum Diverifikasi' : 'Diverifikasi Admin';
      student.catatan_admin = catatan;
      student.riwayat_status = Array.isArray(student.riwayat_status) ? student.riwayat_status : [];
      student.riwayat_status.unshift({
        tanggal: now,
        status,
        catatan: catatan || `Status diubah menjadi ${status}`,
        oleh: req.session!.nama,
      });

      for (const ds of docStatuses) {
        const doc = db.dokumen.find(
          (d) => d.id_dokumen === ds?.id_dokumen && d.id_pendaftaran === student.id_pendaftaran,
        );
        if (doc && ['Menunggu', 'Valid', 'Perlu Perbaikan'].includes(ds?.status)) {
          doc.status = ds.status;
        }
      }

      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Verifikasi Pendaftaran',
        keterangan: `Status ${student.nomor_registrasi} (${student.nama_lengkap}) diubah menjadi ${status}.`,
      });
      return enrichStudent(db, student);
    });

    if (!result) {
      res.status(404).json({ ok: false, message: 'Data pendaftar tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, message: 'Status verifikasi berhasil diperbarui.', data: result });
  });

  // Edit Student (Admin only)
  app.put('/api/students/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const body = req.body || {};
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'updateStudent',
          {
            id_pendaftaran: req.params.id,
            nama_lengkap: sanitizeText(body.nama_lengkap, 120),
            jenis_kelamin: body.jenis_kelamin,
            nisn: body.nisn !== undefined ? sanitizeDigits(body.nisn, 10) : undefined,
            nik: body.nik !== undefined ? sanitizeDigits(body.nik, 16) : undefined,
            tempat_lahir: body.tempat_lahir !== undefined ? sanitizeText(body.tempat_lahir, 80) : undefined,
            tanggal_lahir: body.tanggal_lahir !== undefined ? sanitizeText(body.tanggal_lahir, 20) : undefined,
            agama: body.agama !== undefined ? sanitizeText(body.agama, 40) : undefined,
            alamat: body.alamat !== undefined ? sanitizeText(body.alamat, 250) : undefined,
            desa: body.desa !== undefined ? sanitizeText(body.desa, 80) : undefined,
            kecamatan: body.kecamatan !== undefined ? sanitizeText(body.kecamatan, 80) : undefined,
            kabupaten: body.kabupaten !== undefined ? sanitizeText(body.kabupaten, 80) : undefined,
            asal_sekolah: body.asal_sekolah !== undefined ? sanitizeText(body.asal_sekolah, 120) : undefined,
            tahun_lulus: body.tahun_lulus !== undefined ? sanitizeDigits(body.tahun_lulus, 4) : undefined,
            nama_ayah: body.nama_ayah !== undefined ? sanitizeText(body.nama_ayah, 120) : undefined,
            nama_ibu: body.nama_ibu !== undefined ? sanitizeText(body.nama_ibu, 120) : undefined,
            no_hp_siswa: body.no_hp_siswa !== undefined ? sanitizeDigits(body.no_hp_siswa, 16) : undefined,
            no_hp_orang_tua: body.no_hp_orang_tua !== undefined ? sanitizeDigits(body.no_hp_orang_tua, 16) : undefined,
            jurusan: body.jurusan ? sanitizeText(body.jurusan, 40) : undefined,
          },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal memperbarui data siswa.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memperbarui data siswa di Spreadsheet.');
        return;
      }
    }
    const result = await withWriteLock((db) => {
      const student = db.pendaftaran.find((p) => p.id_pendaftaran === req.params.id);
      if (!student) return { error: 404, message: 'Data pendaftar tidak ditemukan.' };

      const newNisn = body.nisn !== undefined ? sanitizeDigits(body.nisn, 10) : student.nisn;
      const newNik = body.nik !== undefined ? sanitizeDigits(body.nik, 16) : student.nik;
      if (newNisn.length !== 10 || newNik.length !== 16) {
        return { error: 400, message: 'NISN harus 10 digit dan NIK harus 16 digit.' };
      }
      const dup = db.pendaftaran.find(
        (p) => p.id_pendaftaran !== student.id_pendaftaran && (p.nisn === newNisn || p.nik === newNik),
      );
      if (dup) {
        return { error: 409, message: `NISN/NIK sudah terdaftar pada nomor ${dup.nomor_registrasi}.` };
      }

      student.nama_lengkap = sanitizeText(body.nama_lengkap, 120) || student.nama_lengkap;
      student.jenis_kelamin =
        body.jenis_kelamin === 'Perempuan' || body.jenis_kelamin === 'Laki-laki'
          ? body.jenis_kelamin
          : student.jenis_kelamin;
      student.nisn = newNisn;
      student.nik = newNik;
      student.tempat_lahir = sanitizeText(body.tempat_lahir, 80) || student.tempat_lahir;
      student.tanggal_lahir = sanitizeText(body.tanggal_lahir, 20) || student.tanggal_lahir;
      student.agama = sanitizeText(body.agama, 40) || student.agama;
      student.alamat = sanitizeText(body.alamat, 250) || student.alamat;
      student.desa = sanitizeText(body.desa, 80) || student.desa;
      student.kecamatan = sanitizeText(body.kecamatan, 80) || student.kecamatan;
      student.kabupaten = sanitizeText(body.kabupaten, 80) || student.kabupaten;
      student.asal_sekolah = sanitizeText(body.asal_sekolah, 120) || student.asal_sekolah;
      student.tahun_lulus = sanitizeDigits(body.tahun_lulus, 4) || student.tahun_lulus;
      student.nama_ayah = sanitizeText(body.nama_ayah, 120) || student.nama_ayah;
      student.nama_ibu = sanitizeText(body.nama_ibu, 120) || student.nama_ibu;
      student.no_hp_siswa = sanitizeDigits(body.no_hp_siswa, 16) || student.no_hp_siswa;
      student.no_hp_orang_tua = sanitizeDigits(body.no_hp_orang_tua, 16) || student.no_hp_orang_tua;
      if (body.jurusan) student.jurusan = sanitizeText(body.jurusan, 40);

      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Edit Data Pendaftar',
        keterangan: `Memperbarui biodata ${student.nomor_registrasi} (${student.nama_lengkap}).`,
      });
      return { data: enrichStudent(db, student) };
    });

    if ('error' in result) {
      res.status(result.error!).json({ ok: false, message: result.message });
      return;
    }
    res.json({ ok: true, message: 'Data pendaftar diperbarui.', data: result.data });
  });

  app.delete('/api/students/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction('deleteStudent', { id_pendaftaran: req.params.id }, req.session);
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal menghapus data siswa.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menghapus data siswa di Spreadsheet.');
        return;
      }
    }
    const deleted = await withWriteLock((db) => {
      const idx = db.pendaftaran.findIndex((p) => p.id_pendaftaran === req.params.id);
      if (idx === -1) return null;
      const [removed] = db.pendaftaran.splice(idx, 1);
      const removedDocs = db.dokumen.filter((d) => d.id_pendaftaran === removed.id_pendaftaran);
      db.dokumen = db.dokumen.filter((d) => d.id_pendaftaran !== removed.id_pendaftaran);
      for (const doc of removedDocs) {
        const abs = path.resolve(UPLOAD_DIR, doc.storage_rel_path);
        if (abs.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(abs)) {
          try {
            fs.unlinkSync(abs);
          } catch {
            // ignore unlink error
          }
        }
      }
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Hapus Pendaftar',
        keterangan: `Menghapus data ${removed.nomor_registrasi} (${removed.nama_lengkap}).`,
      });
      return removed;
    });
    if (!deleted) {
      res.status(404).json({ ok: false, message: 'Data pendaftar tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, message: 'Data pendaftar berhasil dihapus.' });
  });

  // Protected Document Download (Admin OR owning Guru ONLY)
  app.get('/api/documents/:docId/download', requireAuth, async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<{ nama_file: string; mime_type: string; data_base64: string }>(
          'downloadDocument',
          { id_dokumen: req.params.docId },
          req.session,
        );
        if (!gasRes?.ok || !gasRes.data?.data_base64) {
          res.status(404).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Dokumen tidak ditemukan.') });
          return;
        }
        const buf = Buffer.from(gasRes.data.data_base64, 'base64');
        res.setHeader('Content-Type', gasRes.data.mime_type || 'application/octet-stream');
        res.setHeader('Content-Disposition', `inline; filename="${sanitizeFilename(gasRes.data.nama_file)}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buf);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal mengunduh dokumen dari Google Drive.');
        return;
      }
    }
    const db = loadDatabase();
    const doc = db.dokumen.find((d) => d.id_dokumen === req.params.docId);
    if (!doc) {
      res.status(404).json({ ok: false, message: 'Dokumen tidak ditemukan.' });
      return;
    }
    const student = db.pendaftaran.find((p) => p.id_pendaftaran === doc.id_pendaftaran);
    if (!student) {
      res.status(404).json({ ok: false, message: 'Data pendaftaran terkait tidak ditemukan.' });
      return;
    }
    if (req.session!.role === 'GURU' && student.id_guru !== req.session!.id_pengguna) {
      res.status(403).json({ ok: false, message: 'Akses ditolak. Dokumen ini bukan milik siswa Anda.' });
      return;
    }

    const absPath = path.resolve(UPLOAD_DIR, doc.storage_rel_path);
    if (!absPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(absPath)) {
      res.status(404).json({ ok: false, message: 'Berkas fisik tidak ditemukan di penyimpanan server.' });
      return;
    }

    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${sanitizeFilename(doc.nama_file)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(absPath);
  });

  // Teachers CRUD & Token Management (Admin only)
  app.get('/api/teachers', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<GuruRow[]>('getTeachers', {}, req.session);
        if (!gasRes?.ok) {
          res.status(502).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal memuat data guru dari Spreadsheet.'),
          });
          return;
        }
        res.json({ ok: true, data: Array.isArray(gasRes.data) ? gasRes.data : [] });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat data guru dari Google Spreadsheet.');
        return;
      }
    }
    const db = loadDatabase();
    const items = db.guru.map((g) => ({
      ...g,
      total_pendaftar: db.pendaftaran.filter((p) => p.id_guru === g.id_guru).length,
    }));
    res.json({ ok: true, data: items });
  });

  app.post('/api/teachers', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const nama = sanitizeText(req.body?.nama_guru, 120);
    const email = sanitizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!nama || nama.length < 3) {
      res.status(400).json({ ok: false, message: 'Nama guru minimal 3 karakter.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ ok: false, message: 'Format email guru tidak valid.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ ok: false, message: 'Password akun guru minimal 8 karakter.' });
      return;
    }

    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'createTeacher',
          { nama_guru: nama, email, password },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal menyimpan akun guru ke Google Spreadsheet.'),
          });
          return;
        }
        res.status(201).json({
          ok: true,
          message: gasRes.message || 'Akun guru dan token berhasil disimpan ke Google Spreadsheet.',
          data: gasRes.data,
        });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menyimpan akun guru ke Google Spreadsheet.');
        return;
      }
    }

    const result = await withWriteLock((db) => {
      if (db.guru.some((g) => g.email === email) || db.akun.some((a) => a.email === email)) {
        return { error: 409, message: 'Email tersebut sudah terdaftar di sistem.' };
      }

      const existingTokens = new Set<string>();
      for (const g of db.guru) {
        existingTokens.add(g.token);
        for (const h of g.token_history || []) existingTokens.add(h);
      }

      const idGuru = `GRU-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const token = generateUniqueToken(existingTokens);
      const now = nowIso();

      const guru: GuruRow = {
        id_guru: idGuru,
        nama_guru: nama,
        email,
        token,
        token_history: [],
        status: 'Aktif',
        tanggal_dibuat: now,
      };
      const akun: AkunRow = {
        id_akun: `AKUN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        id_pengguna: idGuru,
        nama,
        email,
        password_hash: hashPassword(password),
        role: 'GURU',
        status: 'Aktif',
      };

      db.guru.unshift(guru);
      db.akun.push(akun);
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Tambah Guru',
        keterangan: `Menambahkan akun guru ${nama} (${email}) dengan token ${token}.`,
      });
      return { data: { ...guru, total_pendaftar: 0 } };
    });

    if ('error' in result) {
      res.status(result.error!).json({ ok: false, message: result.message });
      return;
    }
    res.status(201).json({ ok: true, message: 'Akun guru dan token berhasil dibuat.', data: result.data });
  });

  app.put('/api/teachers/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'updateTeacher',
          {
            id_guru: req.params.id,
            nama_guru: req.body?.nama_guru ? sanitizeText(req.body.nama_guru, 120) : undefined,
            email: req.body?.email ? sanitizeEmail(req.body.email) : undefined,
            status: req.body?.status === 'Nonaktif' ? 'Nonaktif' : req.body?.status === 'Aktif' ? 'Aktif' : undefined,
            password: typeof req.body?.password === 'string' && req.body.password ? req.body.password : undefined,
          },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal memperbarui akun guru.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memperbarui akun guru di Spreadsheet.');
        return;
      }
    }
    const result = await withWriteLock((db) => {
      const guru = db.guru.find((g) => g.id_guru === req.params.id);
      if (!guru) return { error: 404, message: 'Guru tidak ditemukan.' };
      const akun = db.akun.find((a) => a.id_pengguna === guru.id_guru);

      const nama = sanitizeText(req.body?.nama_guru, 120);
      const email = sanitizeEmail(req.body?.email);
      const status = req.body?.status === 'Nonaktif' ? 'Nonaktif' : req.body?.status === 'Aktif' ? 'Aktif' : guru.status;
      const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

      if (email && email !== guru.email) {
        if (!isValidEmail(email)) return { error: 400, message: 'Format email tidak valid.' };
        if (db.akun.some((a) => a.email === email && a.id_pengguna !== guru.id_guru)) {
          return { error: 409, message: 'Email sudah digunakan akun lain.' };
        }
        guru.email = email;
        if (akun) akun.email = email;
      }
      if (nama) {
        guru.nama_guru = nama;
        if (akun) akun.nama = nama;
      }
      guru.status = status;
      if (akun) {
        akun.status = status;
        if (newPassword) {
          if (newPassword.length < 8) return { error: 400, message: 'Password baru minimal 8 karakter.' };
          akun.password_hash = hashPassword(newPassword);
        }
      }
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Update Guru',
        keterangan: `Memperbarui akun guru ${guru.nama_guru} (status: ${guru.status}).`,
      });
      return {
        data: {
          ...guru,
          total_pendaftar: db.pendaftaran.filter((p) => p.id_guru === guru.id_guru).length,
        },
      };
    });
    if ('error' in result) {
      res.status(result.error!).json({ ok: false, message: result.message });
      return;
    }
    res.json({ ok: true, message: 'Data guru diperbarui.', data: result.data });
  });

  app.delete('/api/teachers/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction('deleteTeacher', { id_guru: req.params.id }, req.session);
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal menghapus guru.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menghapus akun guru di Spreadsheet.');
        return;
      }
    }
    const deleted = await withWriteLock((db) => {
      const idx = db.guru.findIndex((g) => g.id_guru === req.params.id);
      if (idx === -1) return null;
      const [removed] = db.guru.splice(idx, 1);
      db.akun = db.akun.filter((a) => a.id_pengguna !== removed.id_guru);
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Hapus Guru',
        keterangan: `Menghapus akun guru ${removed.nama_guru} (${removed.email}).`,
      });
      return removed;
    });
    if (!deleted) {
      res.status(404).json({ ok: false, message: 'Guru tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, message: 'Akun guru berhasil dihapus.' });
  });

  app.post('/api/teachers/:id/token', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction('generateTeacherToken', { id_guru: req.params.id }, req.session);
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal membuat token baru.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memperbarui token di Spreadsheet.');
        return;
      }
    }
    const result = await withWriteLock((db) => {
      const guru = db.guru.find((g) => g.id_guru === req.params.id);
      if (!guru) return null;
      const existing = new Set<string>();
      for (const g of db.guru) {
        existing.add(g.token);
        for (const h of g.token_history || []) existing.add(h);
      }
      const oldToken = guru.token;
      guru.token_history = [oldToken, ...(guru.token_history || [])].slice(0, 10);
      guru.token = generateUniqueToken(existing);
      guru.status = 'Aktif';
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Regenerasi Token Guru',
        keterangan: `Token ${guru.nama_guru} diganti dari ${oldToken} menjadi ${guru.token}.`,
      });
      return guru;
    });
    if (!result) {
      res.status(404).json({ ok: false, message: 'Guru tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, message: `Token baru ${result.token} berhasil dibuat.`, data: result });
  });

  app.patch('/api/teachers/:id/token-status', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const status = req.body?.status === 'Aktif' ? 'Aktif' : req.body?.status === 'Nonaktif' ? 'Nonaktif' : null;
    if (!status) {
      res.status(400).json({ ok: false, message: 'Status token harus Aktif atau Nonaktif.' });
      return;
    }
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction('updateTokenStatus', { id_guru: req.params.id, status }, req.session);
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal mengubah status token.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal mengubah status token di Spreadsheet.');
        return;
      }
    }
    const updated = await withWriteLock((db) => {
      const guru = db.guru.find((g) => g.id_guru === req.params.id);
      if (!guru) return null;
      guru.status = status;
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Ubah Status Token',
        keterangan: `Status token ${guru.token} (${guru.nama_guru}) diubah menjadi ${status}.`,
      });
      return guru;
    });
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Guru tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, message: `Status token diubah menjadi ${status}.`, data: updated });
  });

  // Majors CRUD
  app.get('/api/majors', async (req, res) => {
    const header = req.headers.authorization || '';
    const session = header.startsWith('Bearer ') ? verifySession(header.slice(7).trim()) : null;
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<JurusanRow[]>('getMajors', {}, session || undefined);
        if (!gasRes?.ok) {
          res.status(502).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal memuat jurusan dari Spreadsheet.'),
          });
          return;
        }
        const rows = (Array.isArray(gasRes.data) ? gasRes.data : []).map((j) => ({
          ...j,
          kode_jurusan: j.kode_jurusan || j.id_jurusan,
        }));
        res.json({ ok: true, data: rows });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat jurusan dari Google Spreadsheet.');
        return;
      }
    }
    const db = loadDatabase();
    const isAdmin = session?.role === 'ADMIN';
    res.json({ ok: true, data: isAdmin ? db.jurusan : db.jurusan.filter((j) => j.status === 'Aktif') });
  });

  app.post('/api/majors', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const kode = sanitizeText(req.body?.kode_jurusan, 16).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const nama = sanitizeText(req.body?.nama_jurusan, 120);
    const deskripsi = sanitizeText(req.body?.deskripsi, 400);
    const status = req.body?.status === 'Aktif' ? 'Aktif' : 'Nonaktif';

    if (!kode || !nama) {
      res.status(400).json({ ok: false, message: 'Kode dan nama jurusan wajib diisi.' });
      return;
    }

    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'createMajor',
          { kode_jurusan: kode, nama_jurusan: nama, deskripsi, status },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal menambah jurusan.') });
          return;
        }
        res.status(201).json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menambah jurusan ke Spreadsheet.');
        return;
      }
    }

    const result = await withWriteLock((db) => {
      if (db.jurusan.some((j) => j.kode_jurusan === kode)) {
        return { error: 409, message: `Kode jurusan ${kode} sudah ada.` };
      }
      const row: JurusanRow = {
        id_jurusan: `JUR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        kode_jurusan: kode,
        nama_jurusan: nama,
        deskripsi,
        status,
      };
      db.jurusan.push(row);
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Tambah Jurusan',
        keterangan: `Menambahkan jurusan ${kode} - ${nama} (${status}).`,
      });
      return { data: row };
    });

    if ('error' in result) {
      res.status(result.error!).json({ ok: false, message: result.message });
      return;
    }
    res.status(201).json({ ok: true, message: 'Jurusan berhasil ditambahkan.', data: result.data });
  });

  app.put('/api/majors/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'updateMajor',
          {
            id_jurusan: req.params.id,
            nama_jurusan: req.body?.nama_jurusan ? sanitizeText(req.body.nama_jurusan, 120) : undefined,
            deskripsi: typeof req.body?.deskripsi === 'string' ? sanitizeText(req.body.deskripsi, 400) : undefined,
            status: req.body?.status === 'Aktif' || req.body?.status === 'Nonaktif' ? req.body.status : undefined,
          },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal memperbarui jurusan.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memperbarui jurusan di Spreadsheet.');
        return;
      }
    }
    const updated = await withWriteLock((db) => {
      const row = db.jurusan.find((j) => j.id_jurusan === req.params.id);
      if (!row) return null;
      if (req.body?.nama_jurusan) row.nama_jurusan = sanitizeText(req.body.nama_jurusan, 120);
      if (typeof req.body?.deskripsi === 'string') row.deskripsi = sanitizeText(req.body.deskripsi, 400);
      if (req.body?.status === 'Aktif' || req.body?.status === 'Nonaktif') row.status = req.body.status;
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Update Jurusan',
        keterangan: `Jurusan ${row.kode_jurusan} diperbarui (status: ${row.status}).`,
      });
      return row;
    });
    if (!updated) {
      res.status(404).json({ ok: false, message: 'Jurusan tidak ditemukan.' });
      return;
    }
    res.json({ ok: true, message: 'Jurusan berhasil diperbarui.', data: updated });
  });

  app.delete('/api/majors/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction('deleteMajor', { id_jurusan: req.params.id }, req.session);
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal menghapus jurusan.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menghapus jurusan di Spreadsheet.');
        return;
      }
    }
    const result = await withWriteLock((db) => {
      const idx = db.jurusan.findIndex((j) => j.id_jurusan === req.params.id);
      if (idx === -1) return { error: 404, message: 'Jurusan tidak ditemukan.' };
      if (db.jurusan[idx].kode_jurusan === 'TJKT') {
        return { error: 400, message: 'Jurusan utama TJKT tidak dapat dihapus.' };
      }
      const [removed] = db.jurusan.splice(idx, 1);
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Hapus Jurusan',
        keterangan: `Menghapus jurusan ${removed.kode_jurusan}.`,
      });
      return { data: removed };
    });
    if ('error' in result) {
      res.status(result.error!).json({ ok: false, message: result.message });
      return;
    }
    res.json({ ok: true, message: 'Jurusan berhasil dihapus.' });
  });

  // Settings
  app.get('/api/settings', requireAuth, requireRole('ADMIN'), async (req, res) => {
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<PengaturanRow>('getSettings', {}, req.session);
        if (!gasRes?.ok || !gasRes.data) {
          res.status(502).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal memuat pengaturan dari Spreadsheet.'),
          });
          return;
        }
        res.json({ ok: true, data: gasRes.data });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat pengaturan dari Google Spreadsheet.');
        return;
      }
    }
    const db = loadDatabase();
    res.json({ ok: true, data: db.pengaturan });
  });

  app.put('/api/settings', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const body = req.body || {};
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction(
          'updateSettings',
          {
            nama_sekolah: sanitizeText(body.nama_sekolah, 120),
            tahun_ajaran: sanitizeText(body.tahun_ajaran, 30),
            status_ppdb: body.status_ppdb === 'Ditutup' ? 'Ditutup' : 'Dibuka',
            token_wajib: typeof body.token_wajib === 'boolean' ? body.token_wajib : true,
            batas_pendaftaran: sanitizeText(body.batas_pendaftaran, 20),
            alamat_sekolah: sanitizeText(body.alamat_sekolah, 250),
            telepon_sekolah: sanitizeText(body.telepon_sekolah, 40),
            email_sekolah: sanitizeEmail(body.email_sekolah),
            whatsapp_panitia: sanitizeDigits(body.whatsapp_panitia, 18),
          },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(400).json({ ok: false, message: formatGasActionError(gasRes?.message, 'Gagal menyimpan pengaturan.') });
          return;
        }
        res.json(gasRes);
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal menyimpan pengaturan ke Spreadsheet.');
        return;
      }
    }
    const updated = await withWriteLock((db) => {
      db.pengaturan = {
        nama_sekolah: sanitizeText(body.nama_sekolah, 120) || db.pengaturan.nama_sekolah,
        tahun_ajaran: sanitizeText(body.tahun_ajaran, 30) || db.pengaturan.tahun_ajaran,
        status_ppdb: body.status_ppdb === 'Ditutup' ? 'Ditutup' : 'Dibuka',
        token_wajib: typeof body.token_wajib === 'boolean' ? body.token_wajib : db.pengaturan.token_wajib,
        batas_pendaftaran: sanitizeText(body.batas_pendaftaran, 20) || db.pengaturan.batas_pendaftaran,
        alamat_sekolah: sanitizeText(body.alamat_sekolah, 250) || db.pengaturan.alamat_sekolah,
        telepon_sekolah: sanitizeText(body.telepon_sekolah, 40) || db.pengaturan.telepon_sekolah,
        email_sekolah: sanitizeEmail(body.email_sekolah) || db.pengaturan.email_sekolah,
        whatsapp_panitia: sanitizeDigits(body.whatsapp_panitia, 18) || db.pengaturan.whatsapp_panitia,
      };
      addActivityLog(db, {
        id_pengguna: req.session!.id_pengguna,
        nama_pengguna: req.session!.nama,
        role: 'ADMIN',
        aktivitas: 'Update Pengaturan',
        keterangan: `Status PPDB: ${db.pengaturan.status_ppdb}, Tahun Ajaran: ${db.pengaturan.tahun_ajaran}.`,
      });
      return db.pengaturan;
    });
    res.json({ ok: true, message: 'Pengaturan PPDB berhasil disimpan.', data: updated });
  });

  // Activity Logs (Admin only)
  app.get('/api/logs', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 30)));
    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<{ items?: LogRow[]; pagination?: Record<string, number> }>(
          'getActivityLogs',
          { page, limit },
          req.session,
        );
        if (!gasRes?.ok) {
          res.status(502).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal memuat log aktivitas dari Spreadsheet.'),
          });
          return;
        }
        const items = Array.isArray(gasRes.data)
          ? (gasRes.data as unknown as LogRow[])
          : Array.isArray(gasRes.data?.items)
            ? gasRes.data.items
            : [];
        res.json({
          ok: true,
          data: {
            items,
            pagination: gasRes.data?.pagination || {
              page,
              limit,
              total: items.length,
              totalPages: 1,
            },
          },
        });
        return;
      } catch (err) {
        sendGasFailure(res, err, 'Gagal memuat log aktivitas dari Google Spreadsheet.');
        return;
      }
    }
    const db = loadDatabase();
    const start = (page - 1) * limit;
    res.json({
      ok: true,
      data: {
        items: db.log_aktivitas.slice(start, start + limit),
        pagination: {
          page,
          limit,
          total: db.log_aktivitas.length,
          totalPages: Math.max(1, Math.ceil(db.log_aktivitas.length / limit)),
        },
      },
    });
  });

  // Export CSV/Report (RBAC strictly scoped)
  app.get('/api/export/students', requireAuth, async (req, res) => {
    const s = req.session!;
    let rows: Array<PendaftaranRow & { nama_guru?: string }> = [];
    let guruLookup = new Map<string, string>();

    if (isGasConfigured()) {
      try {
        const gasRes = await callGasAction<Array<PendaftaranRow & { nama_guru?: string }>>(
          'exportReport',
          {},
          s,
        );
        if (!gasRes?.ok) {
          res.status(502).json({
            ok: false,
            message: formatGasActionError(gasRes?.message, 'Gagal mengekspor laporan dari Spreadsheet.'),
          });
          return;
        }
        rows = Array.isArray(gasRes.data) ? gasRes.data : [];
      } catch (err) {
        sendGasFailure(res, err, 'Gagal mengekspor laporan dari Google Spreadsheet.');
        return;
      }
    } else {
      const db = loadDatabase();
      rows = s.role === 'GURU' ? db.pendaftaran.filter((p) => p.id_guru === s.id_pengguna) : db.pendaftaran;
      guruLookup = new Map(db.guru.map((g) => [g.id_guru, g.nama_guru]));
    }
    const headers = [
      'No Registrasi',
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
      'Nama Guru',
      'Status Pendaftaran',
      'Catatan Admin',
    ];
    const csvLines = [headers.map(csvSafeCell).join(',')];
    for (const p of rows) {
      const guruName = p.nama_guru || guruLookup.get(p.id_guru) || '-';
      csvLines.push(
        [
          p.nomor_registrasi,
          p.tanggal_daftar,
          p.nama_lengkap,
          p.jenis_kelamin,
          p.nisn,
          p.nik,
          p.tempat_lahir,
          p.tanggal_lahir,
          p.agama,
          p.alamat,
          p.desa,
          p.kecamatan,
          p.kabupaten,
          p.asal_sekolah,
          p.tahun_lulus,
          p.nama_ayah,
          p.nama_ibu,
          p.no_hp_siswa,
          p.no_hp_orang_tua,
          p.jurusan,
          p.token_guru,
          guruName,
          p.status_pendaftaran,
          p.catatan_admin,
        ]
          .map(csvSafeCell)
          .join(','),
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laporan_ppdb_${s.role.toLowerCase()}.csv"`);
    res.send(`\uFEFF${csvLines.join('\r\n')}`);
  });

  // Serve Google Apps Script source code for Admin copy/download
  app.get('/api/setup/code-gs', requireAuth, requireRole('ADMIN'), (_req, res) => {
    try {
      if (!fs.existsSync(CODE_GS_FILE)) {
        res.status(404).json({ ok: false, message: 'File Code.gs tidak ditemukan.' });
        return;
      }
      res.json({ ok: true, data: { filename: 'Code.gs', content: fs.readFileSync(CODE_GS_FILE, 'utf-8') } });
    } catch {
      res.status(500).json({ ok: false, message: 'Gagal membaca file Code.gs.' });
    }
  });

  // Vite middleware (dev) or static dist serving (prod)
  if (NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PPDB SMK Komputama Pesahangan server running at http://localhost:${PORT}`);
  });
}


if (!process.env.VERCEL){
    startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
}

export default app;
