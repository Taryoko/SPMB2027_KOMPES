# Panduan Instalasi & Deployment
## Website PPDB Online SMK Komputama Pesahangan 2027/2028

Aplikasi ini dilengkapi arsitektur dua mode:
- **Mode Lokal Persisten (Default saat preview):** Menyimpan data di `data/ppdb_database.json` dan berkas di `data/uploads/<nomor_registrasi>/` dengan skema 7 tabel yang identik dengan Google Spreadsheet.
- **Mode Google Spreadsheet & Drive (Produksi):** Terhubung langsung ke Google Spreadsheet dan Google Drive melalui Web App Google Apps Script (`backend/Code.gs`).

---

### 1. Membuat Google Spreadsheet
1. Buka Google Drive menggunakan akun Google panitia/sekolah.
2. Buat Google Spreadsheet baru dengan nama:
   `DATABASE_PPDB_SMK_KOMPUTAMA_2027_2028`
3. Catat **Spreadsheet ID** dari URL (bagian di antara `/d/` dan `/edit`).
4. Pastikan akses sharing Spreadsheet tetap **Dibatasi (Private)** — jangan dibagikan publik.

### 2. Membuat Google Apps Script
1. Di dalam Google Spreadsheet, klik menu **Ekstensi > Apps Script**.
2. Hapus isi `Code.gs` bawaan, lalu salin seluruh kode dari file `backend/Code.gs` (juga tersedia untuk disalin langsung di menu **Dashboard Admin > Pengaturan > Integrasi Google Apps Script**).
3. Klik ikon **Simpan (Save)**.

### 3. Mengatur Google Drive (Penyimpanan Dokumen Privat)
1. Di Google Drive, buat folder baru bernama `DOKUMEN_PPDB_SMK_KOMPUTAMA_2027_2028`.
2. Pastikan izin folder tetap **Privat (Hanya Saya / Panitia)**.
3. Catat **Folder ID** dari URL folder (`.../folders/<FOLDER_ID>`).

### 4. Konfigurasi Script Properties & Environment Variables
Di Google Apps Script (**Project Settings > Script Properties**), tambahkan:
- `SPREADSHEET_ID` : ID Spreadsheet Anda
- `DRIVE_ROOT_FOLDER_ID` : ID folder Drive privat Anda
- `SESSION_SECRET` : string acak minimal 32 karakter
- `API_SECRET` : string rahasia bersama (harus sama dengan `GAS_API_SECRET`)

Di server aplikasi / Vercel (**Settings > Environment Variables**), tambahkan:
```env
GAS_WEBAPP_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
GAS_API_SECRET=nilai_rahasia_yang_sama
```

### 5. Deploy Backend Google Apps Script
1. Di editor Apps Script, pilih fungsi `initializeDatabase` lalu klik **Run** (beri izin akses saat diminta). Semua 7 sheet (`GURU`, `PENDAFTARAN`, `DOKUMEN`, `AKUN`, `JURUSAN`, `PENGATURAN`, `LOG_AKTIVITAS`) akan otomatis terbentuk lengkap dengan header.
2. Klik **Deploy > New deployment**.
3. Pilih tipe **Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone *(akses data tetap dikunci oleh autentikasi sesi & `API_SECRET` di backend)*
4. Klik **Deploy** dan salin URL Web App (`https://script.google.com/macros/s/.../exec`).

### 6. Deploy Frontend & Server
1. Hubungkan repository ke platform hosting (Vercel / Cloud Run / Node server).
2. Pastikan semua Environment Variables pada langkah 4 sudah diisi tanpa prefix `VITE_` agar tidak pernah bocor ke browser.
3. Jalankan build (`npm run build`).

### 7. Membuat Akun Admin Pertama
- **Pada Mode Lokal / Preview:** Buka halaman **Login Admin**. Jika belum ada admin aktif, formulir **Aktivasi Admin Pertama** akan muncul otomatis untuk membuat akun dengan password ter-hash (`scrypt`). Setelah diklaim, formulir setup otomatis terkunci permanen.
- **Pada Mode Google Apps Script:** Di editor Apps Script, jalankan sekali:
  ```javascript
  createInitialAdmin('Nama Admin', 'admin@smkkomputamapesahangan.sch.id', 'PasswordKuat2027!');
  ```

### 8. Menambahkan Akun Guru
1. Login ke **Dashboard Admin**.
2. Buka menu **Data Guru**, klik **Tambah Guru**.
3. Isi nama guru, email, dan password minimal 8 karakter.
4. Sistem otomatis membuat akun guru sekaligus menghasilkan **Token Unik** (contoh: `KMP-BD82K9`).

### 9. Menghasilkan & Mengelola Token Guru
1. Buka menu **Token Guru** di Dashboard Admin.
2. Anda dapat:
   - Mengaktifkan atau menonaktifkan token guru kapan saja.
   - Mengklik **Buat Token Baru** untuk mengganti token guru (token lama otomatis dinonaktifkan).
3. Guru dapat login di **Login Guru** untuk melihat token miliknya, menyalin token, atau membagikannya langsung melalui WhatsApp.

### 10. Pengujian Pendaftaran End-to-End
1. Salin token guru aktif (contoh: `KMP-XXXXXX`).
2. Kembali ke halaman utama, klik **Daftar Sekarang**.
3. Selesaikan 8 tahap formulir (Validasi Token → Data Diri → Alamat → Sekolah Asal → Orang Tua → Jurusan TJKT → Upload KK & Akta → Konfirmasi).
4. Setelah terkirim, catat **Nomor Registrasi** otomatis (`PPDB-2027-XXXX`) dan uji **Cetak Bukti Pendaftaran PDF**.
5. Login sebagai **Guru** pemilik token: pastikan siswa tersebut muncul di daftar pribadi guru tersebut (dan guru lain tidak dapat melihatnya).
6. Login sebagai **Admin**: periksa dokumen, ubah status menjadi **Diterima** / **Perlu Perbaikan**, dan unduh laporan Excel (`.xlsx`) / CSV / PDF.
