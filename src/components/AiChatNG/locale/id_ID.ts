const id_ID = {
  "toolbar": {
    "current_chat": "Sesi saat ini",
    "new_chat": "Sesi baru",
    "history": "Riwayat sesi",
    "share": "Bagikan",
    "share_copied": "Tautan berbagi disalin",
    "switch_to_drawer": "Beralih ke mode panel samping",
    "switch_to_floating": "Beralih ke mode jendela mengambang"
  },
  "history": {
    "untitled": "Sesi baru",
    "today": "Hari ini",
    "yesterday": "Kemarin",
    "earlier": "Lebih lama",
    "unknown_time": "--:--",
    "delete_confirm": "Hapus sesi ini?",
    "empty": "Belum ada sesi dalam riwayat",
    "search_placeholder": "Cari sesi",
    "share": "Bagikan sesi",
    "rename": "Ganti nama",
    "more_actions": "Tindakan sesi lainnya"
  },
  "nightingale": {
    "title": "Nightingale AI",
    "new_chat": "Sesi baru",
    "sessions": "Sesi",
    "llm_configs": "Manajemen LLM",
    "skills": "Manajemen skill",
    "mcp_servers": "Manajemen MCP",
    "ai_task": "Kanal tugas",
    "collapse_sidebar": "Ciutkan panel AI",
    "expand_sidebar": "Bentangkan panel AI",
    "welcome_cards": {
      "overview": {
        "title": "Kenali Nightingale dengan cepat",
        "description": "Pahami dalam satu menit apa yang bisa dilakukan produk ini dan asisten AI-nya",
        "prompt": "Jelaskan dalam satu menit fitur utama Nightingale dan apa yang bisa kamu bantu"
      },
      "alerts": {
        "title": "Tinjau alert saya",
        "description": "Aturan mana yang paling sering berbunyi dan mana yang belum pernah terpicu",
        "prompt": "Tinjau aturan alert saya: mana yang paling sering terpicu dalam 7 hari terakhir dan mana yang belum pernah terpicu sama sekali"
      },
      "create_alert": {
        "title": "Buat satu alert lewat satu kalimat",
        "description": "Ceritakan skenarionya dan saya buatkan PromQL beserta ambang batasnya",
        "prompt": "Buatkan aturan alert: berbunyi jika penggunaan CPU host di atas 80% selama 5 menit"
      }
    }
  },
  "input": {
    "placeholder": "Ketik pertanyaan Anda. Enter untuk mengirim, Shift + Enter untuk baris baru",
    "share_readonly_placeholder": "Mode berbagi hanya-baca",
    "send": "Kirim",
    "stop": "Hentikan"
  },
  "query": {
    "title": "Kueri",
    "copied": "Kueri disalin",
    "copy": "Salin",
    "execute": "Jalankan kueri",
    "execute_disabled": "Tidak ada callback eksekusi yang diberikan, jadi hanya penyalinan yang tersedia"
  },
  "action": {
    "query_generator": "Buat kueri"
  },
  "message": {
    "generating": "Sedang berpikir...",
    "processing": "Masih diproses",
    "hint": "Petunjuk",
    "no_llm_title": "Belum ada model bahasa yang dikonfigurasi di lingkungan ini",
    "no_llm_content": "Buka halaman <a>Manajemen LLM</a> untuk menambahkan konfigurasi model",
    "stopped": "Pembuatan dihentikan",
    "request_failed": "Permintaan gagal",
    "retry_later": "Coba lagi nanti.",
    "empty_response": "Belum ada balasan",
    "thinking": "Proses berpikir",
    "unsupported_type": "Jenis konten belum didukung: {{type}}",
    "retry": "Coba lagi"
  },
  "form_select": {
    "title": "Lengkapi data berikut untuk melanjutkan:",
    "approval_title": "Konfirmasi apakah tindakan di atas akan dijalankan:",
    "busi_group": "Grup bisnis",
    "datasource": "Sumber data",
    "team": "Tim",
    "skill_scope": "Visibilitas",
    "placeholder_select": "Pilih",
    "confirm": "Konfirmasi"
  },
  "alert_rule": {
    "title": "Aturan alert",
    "copy": "Salin",
    "copied": "ID aturan disalin",
    "duration_seconds": "Selama {{seconds}} detik",
    "field": {
      "id": "ID aturan",
      "name": "Nama aturan",
      "group": "Grup bisnis",
      "datasource": "Sumber data",
      "cate": "Jenis sumber data",
      "severity": "Tingkat keparahan alert",
      "metric": "Metrik yang dipantau",
      "condition": "Kondisi pemicu",
      "note": "Isi alert"
    },
    "severity": {
      "critical": "Critical",
      "warning": "Warning",
      "info": "Info"
    }
  },
  "dashboard": {
    "title": "Dasbor",
    "copied": "ID dasbor disalin",
    "field": {
      "id": "ID dasbor",
      "name": "Nama",
      "group": "Grup bisnis",
      "datasource": "Sumber data bawaan",
      "panels_count": "Panel",
      "variables_count": "Variabel",
      "tags": "Label"
    }
  },
  "input_request": {
    "title": "Perlu konfirmasi"
  },
  "page_action": {
    "title": "Tindakan halaman",
    "malformed": "Tindakan ini tidak memiliki isi dan tidak dapat dijalankan",
    "not_run": "Tidak dijalankan di halaman ini",
    "done": "Selesai",
    "failed": "Gagal",
    "declined": "Belum diterapkan",
    "running": "Berjalan",
    "done_count": "Hasil: {{count}}",
    "done_empty": "Tidak ada data",
    "time_range": "Rentang waktu",
    "failed_reason": "Gagal: {{message}}"
  },
  "dock": {
    "placeholder_draft": "Tulis pesan berikutnya, kirim setelah selesai",
    "wait_to_send": "Masih berjalan. Draf tersimpan; kirim setelah selesai.",
    "close_and_stop": "Tutup dan hentikan",
    "new_conversation": "Percakapan baru",
    "try": "Coba",
    "key_fill": "Isi",
    "key_send": "Kirim",
    "prompt_cpu": "CPU host",
    "prompt_cpu_query": "Buat kueri untuk penggunaan CPU host",
    "prompt_memory": "Memori host",
    "prompt_memory_query": "Buat kueri untuk penggunaan memori host",
    "prompt_disk": "Disk host",
    "prompt_disk_query": "Buat kueri untuk penggunaan disk host",
    "prompt_sql_tables": "Tabel apa saja yang ada",
    "prompt_sql_tables_query": "Daftar tabel di sumber data ini",
    "prompt_sql_per_minute": "Baris per menit, satu jam terakhir",
    "prompt_sql_per_minute_query": "Tulis kueri yang menghitung baris per menit selama satu jam terakhir",
    "prompt_sql_group": "Hitung per status",
    "prompt_sql_group_query": "Tulis kueri yang menghitung baris dikelompokkan per status",
    "prompt_log_errors": "Log error, satu jam terakhir",
    "prompt_log_errors_query": "Tulis SQL yang menampilkan log error dari satu jam terakhir",
    "prompt_log_per_minute": "Volume log per menit",
    "prompt_log_per_minute_query": "Tulis SQL yang menghitung log per menit selama satu jam terakhir",
    "prompt_log_group": "Hitung per layanan",
    "prompt_log_group_query": "Tulis SQL yang menghitung log dikelompokkan per layanan",
    "prompt_search_errors": "Log error, satu jam terakhir",
    "prompt_search_errors_query": "Cari log error dari satu jam terakhir",
    "prompt_search_service": "Log satu layanan",
    "prompt_search_service_query": "Cari log terbaru dari satu layanan",
    "prompt_search_timeout": "Log yang menyebut timeout",
    "prompt_search_timeout_query": "Cari log yang menyebut timeout",
    "open": "Minta kueri ke AI",
    "close": "Tutup",
    "expand": "Tampilkan",
    "collapse": "Sembunyikan",
    "idle": "Belum ada",
    "understanding": "Membuat kueri",
    "stopped": "Dihentikan",
    "failed": "Kueri gagal",
    "asked": "Perlu informasi tambahan",
    "replied": "Sudah dijawab",
    "applying": "Mengisi kueri",
    "querying": "Menjalankan kueri",
    "success": "Kueri selesai",
    "success_count": "{{count}} seri ditemukan",
    "success_rows": "Ditemukan {{count}} baris",
    "empty": "Data tidak ditemukan",
    "changed": "Halaman berubah, kueri belum diterapkan",
    "undone": "Perubahan dibatalkan",
    "undo": "Batalkan perubahan ini",
    "stopped_unchanged": "Dihentikan, belum ada perubahan",
    "stopped_filled": "Dihentikan sebelum dijalankan",
    "stopped_queried": "Dihentikan; kueri terkirim",
    "turn_failed": "Balasan gagal",
    "timeout": "Waktu kueri habis, coba lagi",
    "placeholder_first": "Jelaskan kueri, mis. \"penggunaan CPU per host\"",
    "placeholder_first_sql": "Jelaskan kueri yang Anda inginkan, mis. \"baris per menit selama satu jam terakhir\"",
    "placeholder_follow_up": "Lanjut sesuaikan…",
    "placeholder_answer": "Jawab…",
    "reviewing": "Memeriksa hasil",
    "view_reply": "Lihat jawaban",
    "changed_touched": "Halaman Anda ubah; asisten berhenti",
    "reply_failed": "Kueri selesai; jawaban gagal"
  },
  "empty": {
    "greeting_prefix": "Halo, saya"
  }
};

export default id_ID;
