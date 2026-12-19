# Taten v0.7.0 — perbaikan bug & peningkatan atas v0.6.0

## Bug yang diperbaiki
- **Halaman Tantangan hemat & Pencapaian crash**: `orderBy('createdAt')` pada kolom yang tidak berindeks (Dexie `SchemaError`). Sekarang diurutkan di JS, tanpa perubahan skema.
- **Cadangan tidak memuat tabel baru** (tantangan, pencapaian, dana darurat, jadwal arus kas): kini ikut dicadangkan/dipulihkan; cadangan lama tetap bisa dipulihkan. Kunci biometrik perangkat tidak ikut dipulihkan, `receipt` (Blob) dibuang saat ekspor, dan pesan "password salah" tidak lagi muncul untuk kegagalan pemulihan lain. Integritas dicek otomatis setelah pulih.
- **Menghapus rekening yang punya transaksi** membuat transaksi yatim → kini ditawari arsip (tidak dihitung di total saldo). Mata uang rekening tidak bisa diubah bila sudah ada transaksi.
- **Anggaran mengabaikan periode** (harian/mingguan/tahunan dihitung sebagai bulanan) → kini memakai periode kalender (minggu mulai Senin).
- **Kurs manual tertimpa** saat "Perbarui kurs" → kini dipertahankan (bisa dihapus manual). Pencarian kurs kini memakai kurs langsung/terbalik terbaru, lalu satu mata uang perantara (`findRate`), dipakai seragam di Beranda, Analitik, Alat hitung, dan Kurs.
- **Error TypeScript strict** di ExchangePage (`number | null`).
- **Pengingat tagihan** memakai `new Notification` (gagal di Android Chrome) dan muncul tiap membuka Beranda → kini lewat service worker, maksimal sekali sehari.
- **Transaksi berulang tanggal 31** bergeser permanen ke tanggal 28 → kini memakai tanggal jangkar.
- Kalkulator tabungan salah bila setoran bulanan < 1; konversi mata uang di Alat hitung bergantung pada baris kurs pertama.
- Ekspor audit CSV tidak di-escape (koma/kutip/formula).
- Input 13px memicu zoom otomatis di iOS Safari → 16px di layar kecil.
- Validasi tanggal mulai tantangan; `alert()` diganti pesan inline; kode mati di Analitik dibuang; `Item` di App tidak lagi dibuat ulang tiap render.

## Peningkatan
- Transfer antar rekening **beda mata uang** (jumlah diterima + kurs tersimpan otomatis), dengan tanggal transfer.
- Mata uang utama bisa dipilih di Pengaturan; PIN bisa diganti dan dinonaktifkan.
- Proyeksi arus kas 30/60/90 hari per mata uang; jadwal bisa dihapus.
- Pencapaian: tambah setoran & hapus; Tantangan: hitung hari berjalan & hapus.
- Laporan menampilkan total masuk/keluar/selisih per mata uang; Langganan menampilkan estimasi bulanan.
- Service worker: aset hasil build di-precache (bisa offline sejak kunjungan pertama), nama cache unik per build, halaman dimuat ulang sekali saat versi baru aktif.

- Tampilan: 10 mode (Otomatis, Terang, Gelap, AMOLED, Sepia, Samudra, Senja, Hutan, Sakura, Aurora), 10 aksen gradasi + "Otomatis" mengikuti tema, glow gradasi di latar, tombol, kartu, progres, dan grafik.

## Verifikasi
- `npm test`: 14 tes lulus (Node 22) — termasuk kurs, tanggal, periode, proyeksi.
- `node --check sw.js` dan hasil injeksi build: lulus.
- Pemeriksaan tipe `tsc --strict` dijalankan dengan stub untuk react/dexie/lucide/recharts (tanpa tipe aslinya): 0 error. **Ini belum menggantikan `npm run typecheck` sungguhan.**
- **Belum dijalankan**: `npm install`, `npm run typecheck`, `npm run build`, uji di browser/perangkat (PWA, offline, backup/restore, Dexie di data lama). Jalankan ketiga perintah npm itu sebelum rilis.

## Belum ada
- Sinkronisasi cloud, OCR struk, notifikasi terjadwal di latar belakang, impor mutasi bank, layout PDF lengkap, tagihan kartu kredit, tautan pembayaran utang ke transaksi.
- Dependensi `xlsx@0.18.5` dari npm punya advisori lama; app hanya menulis berkas (tidak membaca berkas asing), risikonya kecil.
