# Project Plan: HRIS Operasional & Multi-Cabang (Shift & Harian)

Sistem **Human Resource Information System (HRIS)** modern yang dirancang khusus untuk bisnis operasional multi-lokasi seperti **pabrik/manufaktur kecil-menengah, gudang, distributor, *central kitchen*, dan jaringan outlet F&B**.

Dokumen ini menjadi acuan teknis, keamanan, desain, dan tahapan pengerjaan mulai dari **MVP** hingga fitur lanjutan.

---

## 1. Visi & Nilai Jual Utama
* **Multi-Branch / Multi-Site:** Mendukung banyak cabang, gudang, atau outlet dalam satu dashboard terpusat.
* **Dynamic Shift & Skema Gaji Fleksibel:** Mendukung shift tetap, shift bergilir (1/2/3), pekerja *part-time*, serta skema gaji bulanan, harian, atau per jam.
* **Absensi Anti-Curang & Praktis:** Kombinasi **Dynamic QR Code (berubah tiap 30 detik)** + **GPS Geofencing** + **Live Selfie**.
* **Keamanan Tingkat Tinggi & RBAC Granular:** Perlindungan data karyawan, gaji, dan dokumen sensitif dengan kontrol akses ketat serta *audit trail*.

---

## 2. Arsitektur Keamanan Tingkat Tinggi
Keamanan dirancang dari lapisan jaringan hingga database (*Defense in Depth*):

1. **Autentikasi & Sesi:**
   * Password hashing menggunakan **Argon2id** atau **Bcrypt** dengan *cost factor* tinggi.
   * **MFA / 2FA (TOTP)** wajib untuk role **Super Admin, HR Admin, dan Finance**.
   * Manajemen sesi aman (`HttpOnly`, `Secure`, `SameSite=Strict` cookies) + rotasi session token otomatis dan fitur *Force Logout* perangkat.
   * **Rate Limiting & Brute-Force Protection** pada endpoint login, reset password, dan validasi QR.
2. **Keamanan Data & Privasi:**
   * **Enkripsi Data Sensitif (At-Rest):** NIK/KTP, NPWP, nomor rekening bank, dan data gaji dienkripsi di level database/aplikasi (AES-256).
   * **Enkripsi Jalur (In-Transit):** Wajib HTTPS/TLS 1.3 dengan HSTS header.
   * **Proteksi File Upload:** Foto selfie absensi, KTP, dan struk *reimburse* disimpan di *private bucket* (S3/MinIO) dan hanya bisa diakses melalui **Signed URL** berbatas waktu.
   * Validasi MIME type, batasan ukuran file, dan sanitasi nama file untuk mencegah upload script berbahaya.
3. **Integritas Aplikasi & API:**
   * Proteksi **CSRF**, **XSS** (Content Security Policy / CSP header), dan **SQL Injection** (parameterized query / ORM).
   * **Signed Dynamic QR Token:** Token QR dibuat dengan algoritma **HMAC-SHA256** (seperti konsep TOTP) yang kedaluwarsa dalam 30 detik, mencegah *screenshot* atau pemakaian ulang QR lama.
4. **Audit Trail (Log Aktivitas Immutable):**
   * Mencatat setiap perubahan sensitif: siapa mengubah gaji/absensi, nilai sebelum & sesudah, waktu, IP Address, dan *User-Agent*.

---

## 3. Role-Based Access Control (RBAC)
Hak akses menggunakan sistem **Role + Granular Permission** sehingga fleksibel untuk berbagai struktur organisasi.

| Role | Cakupan Akses Utama |
| :--- | :--- |
| **Super Admin (Owner)** | Akses penuh lintas seluruh cabang, pengaturan keamanan, manajemen role & permission, melihat seluruh audit log. |
| **HR Admin** | Kelola database karyawan, kontrak, jadwal shift, *approval* akhir cuti/lembur, rekap absensi, export laporan. |
| **Finance / Payroll** | Kelola komponen gaji, hitung *payroll*, PPh 21/BPJS, *approval* *reimbursement*, generate slip gaji (tidak bisa ubah jadwal shift). |
| **Branch Manager / SPV** | Hanya melihat dan mengelola data karyawan di **cabangnya sendiri**, atur shift cabang, *approval* tahap 1 cuti/lembur/izin. |
| **Kiosk / Display Device** | Akun khusus berizin sangat terbatas — hanya bisa menampilkan layar **Dynamic QR Code Absensi** untuk satu cabang tertentu. |
| **Karyawan** | *Employee Self-Service*: scan QR untuk absen, lihat jadwal shift, ajukan cuti/izin/lembur/reimburse, download slip gaji pribadi. |

*Contoh permission granular:* `attendance.view_branch`, `attendance.manual_override`, `payroll.calculate`, `payroll.export`, `employee.view_sensitive_data`, `qr_kiosk.display`.

---

## 4. Sistem Absensi Dynamic QR Code (30 Detik) & UX Praktis
Dirancang agar karyawan bisa absen dalam hitungan **< 10 detik** tanpa ribet, namun tetap tahan kecurangan.

### Alur Kerja Absensi (Kiosk + Mobile Web)
1. **Layar Kiosk di Cabang / Gerbang Pabrik:**
   * Admin atau perangkat tablet di meja resepsionis/pos satpam membuka mode **Kiosk Attendance** (terikat ke `branch_id` tertentu).
   * Layar menampilkan **QR Code besar**, nama cabang, jam server *real-time*, dan *countdown ring* (30 detik).
   * Setiap 30 detik, sistem memperbarui token QR menggunakan **HMAC-SHA256** (kombinasi `secret_key_cabang` + `time_window_30s` + `nonce`).
2. **Alur Karyawan (Dua Cara Mudah):**
   * **Cara 1 (Langsung dari Kamera HP / App):** Karyawan scan QR → otomatis membuka halaman form absen (jika sudah login, langsung masuk ke layar konfirmasi).
   * **Cara 2 (Dari Dashboard Karyawan):** Karyawan menekan tombol besar **"Absen Sekarang"** → kamera scan QR langsung terbuka di browser.
3. **Validasi Multi-Lapis Saat Submit Absen:**
   * Token QR valid & belum kedaluwarsa (toleransi *grace period* 5 detik untuk keterlambatan jaringan).
   * **GPS Geofencing** berada di dalam radius cabang (misal 50–100m).
   * **Live Selfie Capture** (hanya kamera langsung, tidak boleh upload galeri) untuk mencegah titip absen.
   * Server memvalidasi waktu menggunakan **jam server** (bukan jam HP karyawan).
4. **Feedback Instan:**
   * Animasi sukses singkat + status (*Tepat Waktu / Terlambat X menit*) dan tombol langsung kembali ke dashboard.

---

## 5. Arahan Desain UI/UX (Modern, Mewah, & Mudah Digunakan)
Konsep visual: **Executive Minimalist / Modern Enterprise** — terasa premium, bersih, dan sangat ramah digunakan bahkan oleh operator pabrik atau staf outlet yang tidak terbiasa dengan software rumit.

* **Palet Warna:**
  * **Surface & Background:** Slate/Zinc sangat terang (`#F8FAFC` / `#FFFFFF`) untuk mode terang; **Obsidian/Deep Slate** (`#0B1120` / `#0F172A`) untuk mode gelap dan layar **Kiosk QR**.
  * **Primary Brand:** Deep Navy / Indigo (`#1E293B` & `#4F46E5`) atau Emerald elegan untuk aksi konfirmasi.
  * **Aksen Status:** Emerald (Hadir/Tepat waktu), Amber (Terlambat/Pending), Rose (Alpha/Ditolak).
* **Tipografi:**
  * **Inter** atau **Plus Jakarta Sans** untuk antarmuka yang tajam, modern, dan mudah dibaca di layar HP.
  * `tabular-nums` untuk jam, nominal gaji, dan angka laporan agar sejajar rapi.
* **Prinsip Kemudahan Pengguna (UX):**
  * **Mobile-First untuk Karyawan:** Navigasi bawah (*bottom navigation bar*) dengan tombol **Scan Absen** menonjol di tengah.
  * **Desktop Command Center untuk HR/Owner:** Sidebar rapi, kartu KPI ringkas di atas, tabel dengan filter cepat (Cabang, Shift, Tanggal, Status), serta **Command Palette (`Ctrl + K`)**.
  * **Micro-interactions & Transisi Halus:** Skeleton loading, *countdown progress bar* mulus di layar QR Kiosk, dan toast notification yang jelas.

---

## 6. Rekomendasi Tech Stack
* **Backend & Fullstack:** **Laravel** + **Inertia.js (React)** + **TypeScript** (atau **Next.js** jika ingin fokus ke arsitektur Node/JS).
* **Styling & UI Components:** **Tailwind CSS** + **shadcn/ui** + **Lucide Icons** + **Framer Motion** (transisi ringan).
* **Database:** **PostgreSQL** (mendukung tipe data JSONB untuk log/snapshot, indeks geospasial, dan integritas transaksi ACID untuk payroll).
* **Cache & Real-time:** **Redis** (untuk *rate limiting*, session, antrean queue, dan cache token/nonce QR).
* **Storage:** **S3 Compatible / MinIO** (private bucket untuk selfie absensi & dokumen karyawan).
* **Notifikasi:** WhatsApp Gateway (pengingat kontrak habis, notifikasi *approval* cuti/lembur) & Email.

---

## 7. Ringkasan Modul & Roadmap Pengerjaan

### Fase 1: Fondasi & Keamanan (MVP Core)
- [ ] Setup project, PostgreSQL, Redis, dan arsitektur *multi-branch*.
- [ ] Sistem Autentikasi + **MFA/2FA** untuk Admin/HR/Finance.
- [ ] Implementasi **RBAC Granular** + Middleware otorisasi.
- [ ] Manajemen **Master Data** (Cabang + koordinat GPS, Departemen, Jabatan, Karyawan).
- [ ] **Audit Log** untuk aktivitas penting.

### Fase 2: Operasional & Absensi QR Dinamis (MVP Launch)
- [ ] Modul **Manajemen Shift** (Shift tetap, bergilir, & jadwal per cabang).
- [ ] Layar **Kiosk Dynamic QR Code** (rotasi otomatis tiap 30 detik + HMAC-SHA256).
- [ ] Halaman **Scan Absen Mobile** (Validasi QR + GPS Geofencing + Live Selfie).
- [ ] Fitur **Import CSV Absensi** (kompatibilitas mesin *fingerprint* pabrik).
- [ ] Pengajuan **Cuti, Izin, & Lembur** dengan *approval* berjenjang (SPV Cabang → HR).

### Fase 3: Payroll & Keuangan
- [ ] Skema gaji fleksibel (**Bulanan, Harian, Per Jam**).
- [ ] Perhitungan otomatis potongan telat/alpha & lembur berbasis jam riil.
- [ ] Modul **Reimbursement** (upload foto struk + *approval*).
- [ ] Generate **Slip Gaji PDF** otomatis (dilindungi password opsional).
- [ ] Kalkulasi BPJS & PPh 21 (TER).

### Fase 4: Analitik, Otomatisasi & Pembeda
- [ ] Dashboard Analitik Eksekutif (tingkat kehadiran, tren lembur, *turnover* per cabang).
- [ ] Notifikasi WhatsApp otomatis (*approval* & pengingat kontrak mau habis).
- [ ] Fitur lanjutan: **AI OCR** untuk ekstraksi foto KTP/struk *reimburse*.
- [ ] **AI HR Assistant (RAG)** untuk tanya-jawab SOP perusahaan.

---

## 8. Rancangan Awal Tabel Database (Ringkas)
* `branches` — data lokasi, alamat, latitude, longitude, `geofence_radius_meters`, `qr_secret_key`.
* `roles`, `permissions`, `role_permissions`, `user_roles` — struktur RBAC granular.
* `users` & `employees` — data login, data karyawan, `branch_id`, `pay_type` (`monthly`/`daily`/`hourly`), field sensitif terenkripsi.
* `shifts` & `employee_schedules` — jam masuk/pulang, toleransi telat, jadwal shift per tanggal.
* `attendances` — `employee_id`, `branch_id`, `clock_in_at`, `clock_out_at`, koordinat GPS, `selfie_path`, `verification_method` (`qr_dynamic`/`fingerprint_import`).
* `leave_requests` & `overtime_requests` — pengajuan beserta status *approval* berjenjang.
* `payrolls` & `payroll_items` — periode gaji, rincian tunjangan/potongan/lembur, status pembayaran.
* `audit_logs` — `user_id`, `action`, `auditable_type`, `old_values`, `new_values`, `ip_address`, `created_at`.