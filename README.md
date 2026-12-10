# SuaraCraft Studio

Webapp produksi suara & Text-to-Speech bilingual (Bahasa Indonesia & Inggris) dengan kloning suara dari sampel referensi, kontrol emosi melalui audio tags, editor naskah multi-paragraf, kamus pelafalan, generator efek suara (SFX), mixer musik latar, transkripsi Speech-to-Text + ekspor `.srt`, serta dukungan **PWA (Install / Save page as app)**.

## Fitur Utama

- **Voice Cloning Studio**: Kloning profil suara dari sampel referensi bawaan (`public/assets/aistudio/My_Video_1b31ab36.mp3`), unggah file audio, atau rekam langsung dari mikrofon.
- **Text to Speech Bilingual**: Mendukung Bahasa Indonesia, Inggris, dan campuran keduanya dengan slider *Stability*, *Similarity*, *Style*, dan *Speed*, serta *audio tags* (`[whispering]`, `[voice breaking]`, `[singing]`, `[slowly]`, `[softly]`, `[pause]`, dan lainnya).
- **Studio Project & Kamus Pelafalan**: Pecah naskah per paragraf dengan pengaturan suara dan emosi tiap blok, atur cara baca istilah Arab/nama/singkatan, lalu gabungkan ke satu file `.wav`.
- **SFX Generator & Mixer 3-Trek**: Buat efek suara dari prompt dan campurkan narasi, musik latar (*Auto-Ducking* + *Fade In/Out*), dan SFX.
- **Transcribe & Subtitle SRT**: Transkripsi audio otomatis lengkap dengan editor timestamp dan ekspor `.srt` / `.vtt`.
- **Installable PWA**: Dapat dipasang sebagai aplikasi desktop/mobile (*Save page as app* / *Add to Home Screen*) dengan Web App Manifest, Service Worker, dan tombol **Install App** di dalam aplikasi.

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env` dan isi `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
4. Build produksi & jalankan:
   ```bash
   npm run build
   npm start
   ```

## Catatan Deploy & Install PWA

- Pastikan aplikasi disajikan melalui **HTTPS** (atau `localhost`) agar browser mengaktifkan Service Worker dan opsi **Install App / Save page as app**.
- Jangan pernah meng-commit file `.env` atau API key ke GitHub (`.env*` sudah diabaikan di `.gitignore`).
