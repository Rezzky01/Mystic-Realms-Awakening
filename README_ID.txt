MYSTIC REALMS: AWAKENING — WEB PROTOTYPE
========================================

Isi:
- Game 3D first-person ringan berbasis Three.js.
- Hand tracking satu tangan menggunakan MediaPipe Hand Landmarker.
- Tombol kalibrasi untuk merekam posisi tengah dan ukuran telapak.
- Geser tangan kiri/kanan: gerak menyamping.
- Telapak tampak lebih besar: maju (perkiraan tangan mendekati kamera).
- Telapak tampak lebih kecil: mundur.
- Mode sentuh sebagai fallback.
- Preview kamera dan titik landmark tangan.

PENTING:
1. Kamera browser hanya dapat digunakan pada HTTPS atau localhost.
2. Prototipe ini belum diuji pada perangkat Infinix X6853. Performa dan akurasi perlu diuji langsung.
3. Perkiraan maju/mundur memakai ukuran telapak di gambar sebagai proksi jarak. Ini bukan pengukuran kedalaman 3D yang presisi; perubahan orientasi tangan/jarak kamera dapat memengaruhi hasil.
4. Jika CDN/model gagal dimuat atau kamera ditolak, gunakan MODE SENTUH.
5. Satu tangan harus terlihat penuh, telapak menghadap kamera, cahaya cukup, dan HP diletakkan stabil.
6. Jangan menganggap eye tracking/head tracking sudah tersedia. Belum diimplementasikan.
7. Jurus sihir, NPC interaktif, monster dengan AI, save system, dan dunia open-world penuh belum dibuat.

MENJALANKAN:
- Aktifkan GitHub Pages dari Settings > Pages.
- Pilih Deploy from a branch, branch main, folder / (root), lalu Save.
- Setelah URL Pages aktif, buka di Chrome Android.
- Tekan AKTIFKAN KAMERA dan izinkan akses kamera.
- Posisikan tangan, lalu tekan KALIBRASI TANGAN.

Catatan kontrol:
- Kalibrasi dilakukan dengan tangan pada jarak nyaman di tengah preview.
- Untuk maju, dekatkan tangan sedikit ke kamera sehingga telapak terlihat lebih besar.
- Untuk mundur, jauhkan tangan sehingga telapak terlihat lebih kecil.
- Kembali ke ukuran telapak awal untuk berhenti.
