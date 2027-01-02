/* ======================================================
   SIMBOK — IMPORT MODULE
====================================================== */
import { smartofficeGetSession } from "../../core/session.js";
import logoSimbok from "../../assets/icons/logo-simbok.svg";
import { smartofficeFirestore } from "../../core/firebase-firestore.js";
import {
  collection,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "firebase/firestore";
// Preview dokumen Google Drive
import { smartofficeOpenPreviewDokumen } from "../../components/preview/preview.js";


/* ======================================================
   SIMBOK — STATE DAN VARIABEL GLOBAL
====================================================== */

/* Menyimpan event listener untuk dibersihkan saat halaman ditutup. */
let simbokHandlers = [];

/* Menyimpan daftar Master Detail Menu selama sesi halaman. */
let simbokMasters = [];

/* Menyimpan rencana bulanan berdasarkan master, tahun, bulan, dan komponen. */
let simbokMonthlyPlans = {};

/* Menyimpan ID master yang sedang diedit. */
let simbokEditingId = null;

/* Menyimpan ID sementara untuk master baru. */
let simbokNextId = 1;

/* Menyimpan ID sementara untuk komponen baru. */
let simbokNextComponentId = 1;

/* Menyimpan elemen yang terakhir mendapatkan fokus. */
let simbokLastFocus = null;

/* RPD */
let simbokRPDData = [];
let simbokRPDLoaded = false;
let simbokRPDLoadPromise = null; // Mencegah pembacaan RPD berulang secara bersamaan.

// Menyimpan pengaturan Petugas Efektif berdasarkan tahun.
let simbokPetugasEfektifData = {};

// Status pemuatan cache Petugas Efektif.
let simbokPetugasEfektifLoaded = false;
let simbokPetugasEfektifLoadPromise = null;

let simbokRpdEditingMaster = null;
let simbokRpdLastFocus = null;

let simbokRpdDraftComponents = [];

let simbokRecapCurrentView = "table";

/* ======================================================
   SIMBOK — STATE RENCANA BULANAN (POA)
====================================================== */
let simbokPoaData = [];
let simbokPoaLoaded = false;
let simbokPoaLoadPromise = null;


/* ======================================================
   SIMBOK — CACHE MASTER FIRESTORE
====================================================== */

/* Menampung seluruh data referensi simBOK. */
const SIMBOK_REF = {
  menu: [],
  rincian: [],
  detailMenu: [],
  rekeningKegiatan: [],
  rekeningBelanja: [],
  satuan: [],
  pegawai: []
};

/* Menandai apakah cache sudah dimuat. */
let simbokCacheLoaded = false;

/* Menyimpan proses pemuatan cache yang sedang berjalan. */
let simbokCachePromise = null;

/* Menandai apakah referensi master sudah dimuat. */
let simbokReferenceLoaded = false;

/* Menyimpan proses pemuatan referensi yang sedang berjalan. */
let simbokReferenceLoadPromise = null;

/* Mengambil seluruh dokumen dari satu collection Firestore. */
async function simbokGetCollection(collectionName) {
  const snapshot = await getDocs(
    collection(smartofficeFirestore, collectionName)
  );

  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
}

/* Memuat seluruh master simBOK dan data pegawai ke cache. */
/* Memuat data pegawai ke cache referensi simBOK. */
async function simbokLoadCache() {
  if (simbokCacheLoaded) return;

  if (simbokCachePromise) {
    return simbokCachePromise;
  }

  simbokCachePromise = (async () => {
    const pegawai = await simbokGetCollection("pegawai");

    SIMBOK_REF.pegawai = pegawai
      .map(item => ({
        id: item.id,
        nama: item.nama || "",
        nip: item.nip || item.id,
        statusKepegawaian: item.statusKepegawaian || ""
      }))
      .filter(item => item.nama && item.nip)
      .sort((a, b) =>
        a.nama.localeCompare(b.nama, "id")
      );

    simbokCacheLoaded = true;
  })();

  try {
    await simbokCachePromise;
  } catch (error) {
    simbokCacheLoaded = false;
    throw error;
  } finally {
    simbokCachePromise = null;
  }
}

/* Menentukan label NIP atau NRP berdasarkan status pegawai. */
function simbokGetLabelIdentitas(statusKepegawaian) {
  const status = String(statusKepegawaian || "")
    .trim()
    .toUpperCase();

  const statusASN = [
    "PNS",
    "PPPK",
    "PPPK PARUH WAKTU"
  ];

  return statusASN.includes(status) ? "NIP" : "NRP";
}


/* Mengambil status kepegawaian pemegang program. */
function simbokGetStatusPemegangProgram(master) {
  const nomorIdentitas = String(
    master?.nipPemegangProgram || ""
  ).trim();

  const pegawai = SIMBOK_REF.pegawai.find(item =>
    String(item.nip || "").trim() === nomorIdentitas ||
    String(item.id || "").trim() === nomorIdentitas
  );

  return master?.statusKepegawaianPemegangProgram ||
    pegawai?.statusKepegawaian ||
    master?.statusKepegawaian ||
    "";
}

/* Mengambil seluruh dokumen dari collection master Firestore. */
async function simbokGetMasterCollection(collectionName) {
  console.log(`[simBOK] FIRESTORE FETCH: ${collectionName}`);

  try {
    const snapshot = await getDocs(
      collection(smartofficeFirestore, collectionName)
    );

    console.log(
      `[simBOK] FIRESTORE SUCCESS: ${collectionName} (${snapshot.size} dokumen)`
    );

    return snapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

  } catch (error) {
    console.error(
      `[simBOK] FIRESTORE ERROR pada collection: ${collectionName}`,
      {
        code: error.code,
        message: error.message,
        error
      }
    );

    throw error;
  }
}

/* Collection transaksi Master Kegiatan BOK. */
const SIMBOK_COLLECTION_MASTER = "simbok_master_kegiatan_bok";

// Status dan Promise cache Master Kegiatan.
let simbokMastersLoaded = false;
let simbokMastersLoadPromise = null;

/* Memuat Master Kegiatan dengan cache agar tidak membaca Firestore berulang. */
async function simbokLoadMasters(forceRefresh = false) {

  // Gunakan cache jika sudah pernah berhasil dimuat.
  if (simbokMastersLoaded && !forceRefresh) {
    return simbokMasters;
  }

  // Hindari pembacaan bersamaan.
  if (simbokMastersLoadPromise) {
    return simbokMastersLoadPromise;
  }

  simbokMastersLoadPromise = (async () => {
    try {
      const records = await simbokGetMasterCollection(
        SIMBOK_COLLECTION_MASTER
      );

      simbokMasters = records.map((item, index) => ({
        ...item,

        // ID internal numerik dipertahankan agar fungsi lama tetap berjalan.
        id: index + 1,

        // ID dokumen asli Firestore untuk update dan delete.
        firestoreId: item.id,

        tahunAnggaran: Number(item.tahunAnggaran),
        komponenBelanja: Array.isArray(item.komponenBelanja)
          ? item.komponenBelanja
          : [],
        totalPagu: Number(item.totalPagu || 0)
      }));

      simbokNextId = simbokMasters.length + 1;

      // Tandai cache berhasil dimuat, termasuk jika koleksi kosong.
      simbokMastersLoaded = true;

      return simbokMasters;

    } catch (error) {
      simbokMastersLoaded = false;
      throw error;

    } finally {
      simbokMastersLoadPromise = null;
    }
  })();

  return simbokMastersLoadPromise;
}

/* Memuat lima master referensi dari Firestore. */
async function simbokLoadReferences() {
  if (simbokReferenceLoaded) return;

  if (simbokReferenceLoadPromise) {
    await simbokReferenceLoadPromise;
    return;
  }

  simbokReferenceLoadPromise = (async () => {
    const [
      menu,
      rincian,
      detailMenu,
      rekeningKegiatan,
      rekeningBelanja,
      satuan
    ] = await Promise.all([
      simbokGetMasterCollection("simbok_master_menu"),
      simbokGetMasterCollection("simbok_master_rincian_menu"),
      simbokGetMasterCollection("simbok_master_detail_menu"),
      simbokGetMasterCollection("simbok_master_rekening_kegiatan"),
      simbokGetMasterCollection("simbok_master_rekening_belanja"),
      simbokGetMasterCollection("simbok_master_satuan")
    ]);

    SIMBOK_REF.menu = menu.map(item => ({
      ...item,
      "KODE MENU": item.kodeMenu ?? item["KODE MENU"] ?? "",
      MENU: item.namaMenu ?? item.MENU ?? item.menu ?? "",
      STATUS: item.status ?? item.STATUS ?? ""
    }));

    SIMBOK_REF.rincian = rincian.map(item => ({
      ...item,
      "KODE MENU": item.kodeMenu ?? item["KODE MENU"] ?? "",
      MENU: item.namaMenu ?? item.MENU ?? "",
      "KODE RINCIAN MENU":
        item.kodeRincianMenu ?? item["KODE RINCIAN MENU"] ?? "",
      "RINCIAN MENU":
        item.namaRincianMenu ?? item["RINCIAN MENU"] ?? "",
      "DEFINISI OPERASIONAL":
        item.definisiOperasional ?? item["DEFINISI OPERASIONAL"] ?? "",
      "KODE REKENING KEGIATAN":
        item.kodeRekeningKegiatan ?? item["KODE REKENING KEGIATAN"] ?? "",
      "NAMA REKENING KEGIATAN":
        item.namaRekeningKegiatan ?? item["NAMA REKENING KEGIATAN"] ?? "",
      STATUS: item.status ?? item.STATUS ?? item.AKTIF ?? ""
    }));

    SIMBOK_REF.detailMenu = detailMenu.map(item => ({
      ...item,
      kodeDetailMenu: item.kodeDetailMenu ?? item.id ?? "",
      kodeMenu: item.kodeMenu ?? "",
      namaMenu: item.namaMenu ?? "",
      kodeRincianMenu: item.kodeRincianMenu ?? "",
      namaRincianMenu: item.namaRincianMenu ?? "",
      definisiOperasional: item.definisiOperasional ?? "",
      kodeRekeningKegiatan: item.kodeRekeningKegiatan ?? "",
      namaRekeningKegiatan: item.namaRekeningKegiatan ?? "",
      status: item.status ?? ""
    }));

    SIMBOK_REF.rekeningKegiatan = rekeningKegiatan.map(item => ({
      ...item,
      "KODE REKENING KEGIATAN":
        item.kodeRekeningKegiatan ?? item["KODE REKENING KEGIATAN"] ?? "",
      "NAMA REKENING KEGIATAN":
        item.namaRekeningKegiatan ?? item["NAMA REKENING KEGIATAN"] ?? "",
      STATUS: item.status ?? item.STATUS ?? ""
    }));

    SIMBOK_REF.rekeningBelanja = rekeningBelanja.map(item => ({
      ...item,
      "KODE REKENING BELANJA":
        item.kodeRekeningBelanja ?? item["KODE REKENING BELANJA"] ?? "",
      "NAMA REKENING BELANJA":
        item.namaRekeningBelanja ?? item["NAMA REKENING BELANJA"] ?? "",
      "JENIS BELANJA": item.jenisBelanja ?? item["JENIS BELANJA"] ?? "",
      "HARGA SATUAN": item.hargaSatuan ?? item["HARGA SATUAN"] ?? 0,
      SATUAN: item.satuan ?? item.SATUAN ?? "",
      STATUS: item.status ?? item.STATUS ?? ""
    }));

    SIMBOK_REF.satuan = satuan.map(item => ({
      ...item,
      "KELOMPOK SATUAN": item.kelompokSatuan ?? item["KELOMPOK SATUAN"] ?? "",
      "KODE SATUAN": item.kodeSatuan ?? item["KODE SATUAN"] ?? "",
      "NAMA SATUAN": item.namaSatuan ?? item["NAMA SATUAN"] ?? "",
      STATUS: item.status ?? item.STATUS ?? ""
    }));

    simbokReferenceLoaded = true;
  })();

  try {
    await simbokReferenceLoadPromise;
  } finally {
    simbokReferenceLoadPromise = null;
  }
}


/* ======================================================
   SIMBOK — HELPER DAN UTILITAS UMUM
====================================================== */

/* Mengubah angka menjadi format mata uang Rupiah. */
const simbokCurrency = value => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0
}).format(Number(value) || 0);

/* Memastikan nilai yang digunakan merupakan angka valid. */
const simbokNumber = value => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
};

/* Mendaftarkan event listener sekaligus menyimpan referensinya. */
function simbokAddHandler(element, eventName, handler) {
  if (!element) return;
  element.addEventListener(eventName, handler);
  simbokHandlers.push([element, eventName, handler]);
}

/* Mengamankan teks sebelum ditampilkan ke HTML. */
function simbokEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}


/* ======================================================
   SIMBOK — NAVIGASI DAN TAB
====================================================== */

/* Mengaktifkan tab utama dan panel yang sesuai. */
function simbokActivateTab(tab, tabs, panels, moveFocus = false) {
  const target = tab.dataset.simbokTab;
  tabs.forEach(item => {
    const active = item === tab;
    item.classList.toggle("active", active);
    item.setAttribute("aria-selected", String(active));
  });
  panels.forEach(panel => {
    panel.hidden = panel.dataset.simbokPanel !== target;
  });
  if (moveFocus) tab.focus();
}

/* Mengaktifkan subtab pada halaman perencanaan. */
function simbokActivatePlanTab(tab, tabs, views, moveFocus = false) {
  const target = tab.dataset.planTab;
  tabs.forEach(item => {
    const active = item === tab;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-selected", String(active));
  });
  views.forEach(view => {
    view.hidden = view.dataset.planView !== target;
  });
  if (moveFocus) tab.focus();
}


/* ======================================================
   SIMBOK — HAK AKSES DAN OTORISASI
====================================================== */

/* Memeriksa apakah pengguna memiliki role SUPERADMIN. */
function simbokIsSuperAdmin() {
  const session = smartofficeGetSession() || {};
  const role = String(
    session.role ||
    session.ROLE ||
    session.userRole ||
    session.akses ||
    session.level ||
    session.hakAkses ||
    ""
  ).trim().toUpperCase().replace(/[\s-]+/g, "_");

  return role === "SUPERADMIN" || role === "SUPER_ADMIN";
}

/* Memeriksa apakah pengguna memiliki role PENGELOLA. */
function simbokIsPengelola() {
  const session = smartofficeGetSession() || {};

  const role = String(
    session.role ||
    session.ROLE ||
    session.userRole ||
    session.akses ||
    session.level ||
    session.hakAkses ||
    ""
  ).trim().toUpperCase().replace(/[\s-]+/g, "_");

  return role === "PENGELOLA";
}

/* Hak akses penuh modul simBOK, selain penguncian bulan. */
function simbokCanManageAll() {
  return simbokIsSuperAdmin() || simbokIsPengelola();
}

// PEMERIKSAAN SEMENTARA
console.log("[CEK ROLE SIMBOK]", {
  session: smartofficeGetSession(),
  role: smartofficeGetSession()?.role,
  isSuperAdmin: simbokIsSuperAdmin()
});

function simbokGetSessionUser() {
  return smartofficeGetSession() || {};
}

function simbokGetSessionNip() {
  const session = simbokGetSessionUser();
  return String(session.nip || "").trim();
}

function simbokCanManageRPD(master) {
  const session = simbokGetSessionUser();

  // SUPERADMIN dan PENGELOLA dapat mengelola seluruh RPD.
  if (simbokCanManageAll()) {
    return true;
  }

  // PJ tetap hanya dapat mengelola Detail Menu miliknya.
  const sessionNip = String(session.nip || "").trim();
  const pemegangNip = String(
    master?.nipPemegangProgram || ""
  ).trim();

  return Boolean(
    sessionNip &&
    pemegangNip &&
    sessionNip === pemegangNip
  );
}


/* ======================================================
   SIMBOK — MASTER REFERENSI
====================================================== */

/* Mengisi dropdown Menu, filter Menu, dan Detail Menu. */
function simbokPopulateReferences() {
  const menu = document.getElementById("simbokMasterMenu");
  const filter = document.getElementById("simbokMasterMenuFilter");
  const rpdFilter = document.getElementById("simbokRpdMenuFilter");

  if (menu || filter || rpdFilter) {
    SIMBOK_REF.menu
      .filter(item => String(item.STATUS).toUpperCase() === "AKTIF")
      .forEach(item => {
        const option = document.createElement("option");
        option.value = item["KODE MENU"];
        option.textContent = `${item["KODE MENU"]} — ${item.MENU}`;

        if (menu) menu.appendChild(option.cloneNode(true));
        if (filter) filter.appendChild(option.cloneNode(true));
        if (rpdFilter) rpdFilter.appendChild(option.cloneNode(true));
      });
  }

  // Mengisi dropdown Nama Detail Menu.
  simbokPopulateDetailMenuOptions();
}

/* Mengisi dropdown Rincian Menu berdasarkan Menu terpilih dari cache. */
function simbokPopulateRincianOptions(selected = "") {
  const menuCode = document.getElementById("simbokMasterMenu").value;
  const select = document.getElementById("simbokMasterRincian");

  console.log("[simBOK] CACHE FILTER RINCIAN:", menuCode);

  select.innerHTML = '<option value="">Pilih rincian menu</option>';

  const hasil = SIMBOK_REF.rincian.filter(item =>
    String(item["KODE MENU"]).trim() === String(menuCode).trim() &&
    String(item.STATUS).trim().toUpperCase() === "AKTIF"
  );

  console.log("[simBOK] HASIL FILTER CACHE:", hasil.length, "data");

  hasil.forEach(item => {
    const option = document.createElement("option");

    option.value = item["KODE RINCIAN MENU"];
    option.textContent =
      `${item["KODE RINCIAN MENU"]} — ${item["RINCIAN MENU"]}`;

    select.appendChild(option);
  });

  select.disabled = !menuCode;
  select.value = selected;

  simbokUpdateRincianSnapshot();
}

/* Mengisi dropdown Nama Detail Menu dari Firestore. */
function simbokPopulateDetailMenuOptions() {
  const select = document.getElementById("simbokMasterDetailMenu");
  if (!select) return;

  select.innerHTML = '<option value="">Pilih detail menu</option>';

  SIMBOK_REF.detailMenu
    .filter(item => String(item.status).trim().toUpperCase() === "AKTIF")
    .forEach(item => {
      const option = document.createElement("option");

      option.value = item.kodeDetailMenu;
      option.textContent = item.namaDetailMenu;

      select.appendChild(option);
    });

  simbokInitDetailMenuCustomSelect();
}


/* Menginisialisasi custom dropdown Detail Menu dengan pencarian. */
function simbokInitDetailMenuCustomSelect() {
  const wrapper = document.getElementById("simbokDetailMenuCustom");
  const select = document.getElementById("simbokMasterDetailMenu");

  if (!wrapper || !select) return;

  const trigger = wrapper.querySelector(
    ".simbok-custom-select-trigger"
  );

  const triggerText = trigger?.querySelector("span:first-child");

  const optionsBox = wrapper.querySelector(
    ".simbok-custom-select-options"
  );

  if (!trigger || !triggerText || !optionsBox) return;

  // Area pencarian dan daftar pilihan.
  optionsBox.innerHTML = `
    <div class="simbok-detail-search">
      <input
        type="search"
        class="simbok-detail-search-input"
        placeholder="Cari nama atau kode detail menu..."
        autocomplete="off"
      >
    </div>
    <div class="simbok-detail-option-list"></div>
  `;

  const searchInput = optionsBox.querySelector(
    ".simbok-detail-search-input"
  );

  const optionList = optionsBox.querySelector(
    ".simbok-detail-option-list"
  );

  // Memperbarui tampilan pilihan aktif.
  const updateDisplay = () => {
    const selected = select.options[select.selectedIndex];

    triggerText.textContent =
      selected?.textContent || "Pilih detail menu";

    trigger.classList.toggle("has-value", !!select.value);

    optionList.querySelectorAll(".simbok-custom-option")
      .forEach(option => {
        option.classList.toggle(
          "active",
          option.dataset.value === select.value
        );
      });
  };

  // Memfilter daftar berdasarkan nama atau kode.
  const filterOptions = () => {
    const keyword = searchInput.value.trim().toLowerCase();
    let visibleCount = 0;

    optionList.querySelectorAll(".simbok-custom-option")
      .forEach(option => {
        const match = option.dataset.search.includes(keyword);

        option.hidden = !match;

        if (match) visibleCount++;
      });

    let emptyMessage = optionList.querySelector(
      ".simbok-detail-no-result"
    );

    if (visibleCount === 0) {
      if (!emptyMessage) {
        emptyMessage = document.createElement("div");
        emptyMessage.className = "simbok-detail-no-result";
        emptyMessage.textContent = "Detail menu tidak ditemukan.";
        optionList.appendChild(emptyMessage);
      }
    } else {
      emptyMessage?.remove();
    }
  };

  // Membuat daftar pilihan dari select yang sudah ada.
  optionList.innerHTML = "";

  Array.from(select.options).forEach(option => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "simbok-custom-option";
    button.textContent = option.textContent;
    button.dataset.value = option.value;
    button.dataset.search = (
      option.textContent + " " + option.value
    ).toLowerCase();

    button.addEventListener("click", () => {
      select.value = option.value;

      // Memicu fungsi change yang sudah ada.
      select.dispatchEvent(
        new Event("change", { bubbles: true })
      );

      updateDisplay();

      optionsBox.hidden = true;
      trigger.setAttribute("aria-expanded", "false");

      searchInput.value = "";
      filterOptions();
    });

    optionList.appendChild(button);
  });

  // Event pencarian.
  searchInput.addEventListener("input", filterOptions);

  // Membuka dan menutup dropdown.
  trigger.onclick = () => {
    const isOpen = !optionsBox.hidden;

    optionsBox.hidden = isOpen;

    trigger.setAttribute(
      "aria-expanded",
      String(!isOpen)
    );

    if (!isOpen) {
      searchInput.value = "";
      filterOptions();

      requestAnimationFrame(() => searchInput.focus());
    }
  };

  // Sinkronisasi perubahan dari JavaScript.
  if (select.dataset.customDisplayBound !== "true") {
    select.addEventListener("change", updateDisplay);
    select.dataset.customDisplayBound = "true";
  }

  filterOptions();
  updateDisplay();
}


/* Mengisi identitas otomatis berdasarkan Detail Menu terpilih. */
function simbokUpdateDetailMenuSnapshot() {
  const select = document.getElementById("simbokMasterDetailMenu");
  if (!select) return;

  const kode = select.value;

  const record = SIMBOK_REF.detailMenu.find(item =>
    String(item.kodeDetailMenu).trim() === String(kode).trim()
  );

  // Kode Detail Menu.
  document.getElementById("simbokMasterKode").value =
    record?.kodeDetailMenu || "";

  // Identitas Menu.
  document.getElementById("simbokMasterKodeMenu").value =
    record?.kodeMenu || "";

  document.getElementById("simbokMasterNamaMenu").value =
    record?.namaMenu || "";

  // Identitas Rincian Menu.
  document.getElementById("simbokMasterKodeRincian").value =
    record?.kodeRincianMenu || "";

  document.getElementById("simbokMasterNamaRincian").value =
    record?.namaRincianMenu || "";

  // Definisi Operasional.
  document.getElementById("simbokMasterDefinisi").value =
    record?.definisiOperasional || "";

  // Rekening Kegiatan.
  document.getElementById("simbokMasterRekKegiatan").value =
    record?.kodeRekeningKegiatan || "";

  document.getElementById("simbokMasterNamaRekKegiatan").value =
    record?.namaRekeningKegiatan || "";
}

/* Mengisi kode rincian, definisi operasional, dan rekening kegiatan otomatis. */
function simbokUpdateRincianSnapshot() {
  const code = document.getElementById("simbokMasterRincian").value;
  const record = SIMBOK_REF.rincian.find(
    item => item["KODE RINCIAN MENU"] === code
  );

  document.getElementById("simbokMasterKode").value =
    record?.["KODE RINCIAN MENU"] || "";
  // Mengambil Definisi Operasional langsung dari Master Rincian Menu.
  const definisi = document.getElementById("simbokMasterDefinisi");

  definisi.value = record
    ? (record["DEFINISI OPERASIONAL"] ?? "")
    : "";
  document.getElementById("simbokMasterRekKegiatan").value =
    record?.["KODE REKENING KEGIATAN"] || "";
  document.getElementById("simbokMasterNamaRekKegiatan").value =
    record?.["NAMA REKENING KEGIATAN"] || "";
}

/* Mengisi nama rekening kegiatan berdasarkan kode rekening. */
function simbokUpdateNamaRekeningKegiatan() {
  const code = document.getElementById("simbokMasterRekKegiatan").value;
  const account = SIMBOK_REF.rekeningKegiatan.find(
    item => item["KODE REKENING KEGIATAN"] === code
  );

  document.getElementById("simbokMasterNamaRekKegiatan").value =
    account?.["NAMA REKENING KEGIATAN"] || "";
}

// Memeriksa apakah bulan RPD sedang terkunci.
function simbokIsRPDMonthLocked(month) {
  const rpd = simbokGetActiveRPDRecord();

  return rpd?.statusBulan?.[month]?.locked === true;
}

/* ======================================================
   SIMBOK — MODAL NOTIFIKASI GLOBAL
====================================================== */
function simbokShowFeedback(
  message,
  type = "success",
  title = ""
) {
  const modal = document.getElementById("simbokFeedbackModal");

  if (!modal) {
    console.error(
      "[simBOK] Elemen simbokFeedbackModal tidak ditemukan."
    );
    return false;
  }

  const icon = document.getElementById("simbokFeedbackIcon");
  const titleElement = document.getElementById("simbokFeedbackTitle");
  const messageElement = document.getElementById("simbokFeedbackMessage");

  const settings = {
    success: { title: "Berhasil", icon: "✓" },
    error: { title: "Terjadi Kesalahan", icon: "!" },
    warning: { title: "Perhatian", icon: "!" },
    info: { title: "Informasi", icon: "i" }
  };

  const config = settings[type] || settings.info;

  if (!icon || !titleElement || !messageElement) {
    console.error("[simBOK] Elemen isi modal notifikasi tidak lengkap.");
    return false;
  }

  icon.className = `simbok-feedback-icon ${type}`;
  icon.querySelector("span").textContent = config.icon;

  titleElement.textContent = title || config.title;
  messageElement.textContent = message;

  // Paksa modal tampil di atas seluruh modal lainnya.
  modal.hidden = false;
  modal.style.display = "flex";
  modal.style.visibility = "visible";
  modal.style.opacity = "1";
  modal.style.zIndex = "30000";

  document.body.classList.add("simbok-modal-open");

  console.log("[simBOK] Modal notifikasi ditampilkan.");

  return true;
}

// Menutup modal notifikasi.
function simbokCloseFeedback() {
  const modal = document.getElementById("simbokFeedbackModal");

  if (!modal) return;

  modal.hidden = true;
  modal.style.display = "none";
}


/* ======================================================
   SIMBOK — MASTER PEGAWAI
====================================================== */

/* Mengisi dropdown Nama Pemegang Program. */
function simbokPopulatePegawai(selectedNip = "") {
  const select = document.getElementById(
    "simbokMasterPemegang"
  );

  if (!select) return;

  select.innerHTML = `
    <option value="">Pilih nama pegawai</option>
  `;

  SIMBOK_REF.pegawai.forEach(pegawai => {
    const option = document.createElement("option");

    option.value = pegawai.nip;
    option.textContent = pegawai.nama;

    select.appendChild(option);
  });

  select.value = selectedNip;

  simbokUpdatePegawaiTerpilih();
}

/* Mengisi NIP/NRP dan Status Kepegawaian otomatis. */
function simbokUpdatePegawaiTerpilih() {
  const select = document.getElementById(
    "simbokMasterPemegang"
  );

  const nipInput = document.getElementById(
    "simbokMasterNip"
  );

  const statusInput = document.getElementById(
    "simbokMasterStatus"
  );

  if (!select || !nipInput || !statusInput) return;

  const pegawai = SIMBOK_REF.pegawai.find(item =>
    String(item.nip || "").trim() ===
    String(select.value || "").trim()
  );

  nipInput.value = pegawai?.nip || "";
  statusInput.value = pegawai?.statusKepegawaian || "";
}


/* ======================================================
   SIMBOK — TAB 1: DETAIL MENU / KEGIATAN
====================================================== */

/* ------------------------------------------------------
   MODAL DETAIL MENU
------------------------------------------------------ */

/* Membuka modal tambah atau edit Detail Menu. */
async function simbokOpenMasterModal(id = null, mode = "edit") {
  if (mode !== "view" && !simbokIsSuperAdmin()) return;

  await simbokLoadCache();

  const modal = document.getElementById("simbokMasterModal");

  simbokLastFocus = document.activeElement;
  simbokResetMasterForm();

  if (id !== null) {
    const master = simbokMasters.find(
      item => item.id === id
    );

    if (!master) return;

    simbokEditingId = id;

    document.getElementById("simbokMasterTahun").value =
      master.tahunAnggaran;

    // Pilih Detail Menu dan isi identitas otomatis.
    const detailMenu = document.getElementById(
      "simbokMasterDetailMenu"
    );

    detailMenu.value = master.kodeDetailMenu || "";
    simbokUpdateDetailMenuSnapshot();

    document.querySelector(
      "#simbokDetailMenuCustom .simbok-custom-select-trigger span:first-child"
    ).textContent =
      detailMenu.options[detailMenu.selectedIndex]?.textContent ||
      "Pilih detail menu";

    // Pemegang Program.
    simbokPopulatePegawai(master.nipPemegangProgram);

    // Komponen Belanja.
    master.komponenBelanja.forEach(item => {
      simbokAddKomponenRow(item);
    });

    document.getElementById(
      "simbokMasterModalTitle"
    ).textContent = "Edit Detail Menu / Kegiatan";

    document.getElementById(
      "simbokSaveMaster"
    ).textContent = "Simpan Perubahan";

  } else {
    document.getElementById("simbokMasterTahun").value =
      document.getElementById("simbokPlanYearMaster").value || 2027;

    simbokPopulatePegawai();
    simbokAddKomponenRow();

    document.getElementById(
      "simbokMasterModalTitle"
    ).textContent = "Tambah Detail Menu / Kegiatan";

    document.getElementById(
      "simbokSaveMaster"
    ).textContent = "Simpan Detail Menu";
  }

  // Hitung ulang Total Pagu dari seluruh komponen belanja.
  simbokUpdateMasterTotal();

  /* ======================================================
    MODE READ-ONLY MASTER DETAIL MENU
    Hanya SUPERADMIN yang dapat mengubah data.
  ====================================================== */
  const readOnly =
    mode === "view" || !simbokIsSuperAdmin();

  const form = document.getElementById("simbokMasterForm");
  const saveButton = document.getElementById("simbokSaveMaster");
  const addButton = document.getElementById("simbokAddKomponen");

  // Terapkan disabled pada seluruh kontrol form.
  // Simpan kondisi disabled awal agar tidak merusak
  // pengaturan field ketika SUPERADMIN membuka mode edit.
  if (form) {
    form.querySelectorAll("input, select, textarea, button")
      .forEach(element => {

        if (element.dataset.masterOriginalDisabled === undefined) {
          element.dataset.masterOriginalDisabled =
            element.disabled ? "true" : "false";
        }

        element.disabled = readOnly
          ? true
          : element.dataset.masterOriginalDisabled === "true";
      });
  }

  // Sembunyikan tombol simpan untuk pengguna selain SUPERADMIN.
  if (saveButton) {
    saveButton.hidden = readOnly;
    saveButton.disabled = readOnly;
  }

  // Sembunyikan tombol tambah komponen saat hanya melihat.
  if (addButton) {
    addButton.hidden = readOnly;
  }

  // Nonaktifkan trigger custom dropdown.
  const customTrigger = document.querySelector(
    "#simbokDetailMenuCustom .simbok-custom-select-trigger"
  );

  if (customTrigger) {
    customTrigger.style.pointerEvents = readOnly ? "none" : "";
    customTrigger.setAttribute(
      "aria-disabled",
      readOnly ? "true" : "false"
    );
  }

  // Ubah judul sesuai mode.
  if (mode === "view") {
    document.getElementById("simbokMasterModalTitle").textContent =
      "Detail Detail Menu / Kegiatan";
  }

  // Tampilkan modal.
  modal.hidden = false;
  document.body.classList.add("simbok-modal-open");

  // Fokus hanya jika modal dapat diedit.
  if (!readOnly) {
    document.getElementById("simbokMasterTahun").focus();
  }
}

/* Menutup modal dan mengembalikan fokus ke tombol sebelumnya. */
function simbokCloseMasterModal() {
  document.getElementById("simbokMasterModal").hidden = true;
  document.body.classList.remove("simbok-modal-open");
  simbokResetMasterForm();
  if (simbokLastFocus && typeof simbokLastFocus.focus === "function") simbokLastFocus.focus();
}

/* Mengosongkan form Detail Menu. */
function simbokResetMasterForm() {
  const form = document.getElementById("simbokMasterForm");
  if (!form) return;

  form.reset();
  simbokEditingId = null;

  // Reset identitas Detail Menu.
  const detailMenu = document.getElementById(
    "simbokMasterDetailMenu"
  );

  if (detailMenu) {
    detailMenu.value = "";
  }

  // Reset tampilan custom dropdown.
  const customSelect = document.getElementById(
    "simbokDetailMenuCustom"
  );

  if (customSelect) {
    const trigger = customSelect.querySelector(
      ".simbok-custom-select-trigger"
    );

    const optionsBox = customSelect.querySelector(
      ".simbok-custom-select-options"
    );

    if (trigger) {
      const text = trigger.querySelector("span:first-child");

      if (text) {
        text.textContent = "Pilih detail menu";
      }

      trigger.setAttribute("aria-expanded", "false");
    }

    if (optionsBox) {
      optionsBox.hidden = true;

      optionsBox.querySelectorAll(".simbok-custom-option")
        .forEach(option => {
          option.classList.remove("active");
        });
    }
  }

  // Reset seluruh identitas otomatis.
  const fieldIds = [
    "simbokMasterKode",
    "simbokMasterKodeMenu",
    "simbokMasterNamaMenu",
    "simbokMasterKodeRincian",
    "simbokMasterNamaRincian",
    "simbokMasterDefinisi",
    "simbokMasterRekKegiatan",
    "simbokMasterNamaRekKegiatan"
  ];

  fieldIds.forEach(id => {
    const field = document.getElementById(id);
    if (field) field.value = "";
  });

  // Reset daftar komponen belanja.
  const komponenList = document.getElementById(
    "simbokKomponenList"
  );

  if (komponenList) {
    komponenList.innerHTML = "";
  }

  // Reset total anggaran.
  const total = document.getElementById(
    "simbokMasterTotal"
  );

  if (total) {
    total.textContent = simbokCurrency(0);
  }
}


/* ------------------------------------------------------
   KOMPONEN JENIS BELANJA
------------------------------------------------------ */

/* Menambahkan kartu komponen Jenis Belanja. */
function simbokAddKomponenRow(data = {}) {
  const list = document.getElementById("simbokKomponenList");
  const row = document.createElement("article");

  row.className = "simbok-component-card";
  row.dataset.componentKey = data.key || `komponen-${simbokNextComponentId++}`;

  // Mengambil Jenis Belanja yang berstatus AKTIF.
  const options = SIMBOK_REF.rekeningBelanja
    .filter(item =>
      String(item.STATUS).toUpperCase() === "AKTIF"
    )
    .map(item => {
      const key = `${item["KODE REKENING BELANJA"]}||${item["JENIS BELANJA"]}`;

      return `
        <option value="${simbokEscape(key)}">
          ${simbokEscape(item["JENIS BELANJA"])}
        </option>
      `;
    })
    .join("");

  row.innerHTML = `
    <!-- Header Komponen -->
    <div class="simbok-component-card-head">
      <div>
        <span class="simbok-component-index"></span>
        <h5>Komponen Jenis Belanja</h5>
      </div>

      <button
        type="button"
        class="simbok-plan-remove"
        aria-label="Hapus komponen"
      >×</button>
    </div>

    <div class="simbok-component-grid">

      <!-- BARIS 1: Jenis Belanja dan Rekening -->
      <div class="simbok-component-main-row">

        <label class="simbok-component-type">
          Jenis Belanja
          <select class="simbok-component-account" required>
            <option value="">Pilih jenis belanja</option>
            ${options}
          </select>
        </label>

        <label class="simbok-component-code-field">
          Kode Rekening Belanja
          <input
            class="simbok-component-code"
            type="text"
            readonly
          >
        </label>

        <label class="simbok-component-name-field">
          Nama Rekening Belanja
          <input
            class="simbok-component-name"
            type="text"
            readonly
          >
        </label>

      </div>

      <!-- BARIS 2: Volume Kegiatan -->
      <div class="simbok-component-volume-row">

        <label>
          Jumlah Orang
          <input
            class="simbok-component-people"
            type="number"
            min="1"
            step="1"
            value="1"
            required
          >
        </label>

        <label>
          Satuan Orang
          <select class="simbok-component-people-unit" required>
            ${simbokBuildUnitOptions(
              "ORANG",
              data.satuanOrang ?? "Org"
            )}
          </select>
        </label>

        <label>
          Jumlah Lokasi
          <input
            class="simbok-component-location"
            type="number"
            min="1"
            step="1"
            value="1"
            required
          >
        </label>

        <label>
          Satuan Lokasi
          <select class="simbok-component-location-unit" required>
            ${simbokBuildUnitOptions(
              "LOKASI",
              data.satuanLokasi ?? "Lokasi"
            )}
          </select>
        </label>

        <label>
          Frekuensi
          <input
            class="simbok-component-frequency"
            type="number"
            min="1"
            step="1"
            value="1"
            required
          >
        </label>

        <label>
          Satuan Frekuensi
          <select class="simbok-component-frequency-unit" required>
            ${simbokBuildUnitOptions(
              "FREKUENSI",
              data.satuanFrekuensi ?? "Kali"
            )}
          </select>
        </label>

      </div>

      <!-- BARIS 3: Ringkasan Perhitungan -->
      <div class="simbok-component-summary-row">

        <!-- Volume -->
        <div class="simbok-component-total">
          <svg viewBox="0 0 24 24" class="simbok-summary-icon blue">
            <path d="M12 3 2.5 8 12 13 21.5 8 12 3Z"/>
            <path d="m2.5 12 9.5 5 9.5-5"/>
            <path d="m2.5 16 9.5 5 9.5-5"/>
          </svg>
          <div>
            <span>Volume</span>
            <strong data-component-volume-formula></strong>
          </div>
        </div>

        <!-- Total Volume -->
        <div class="simbok-component-total">
          <svg viewBox="0 0 24 24" class="simbok-summary-icon blue">
            <path d="M12 3 2.5 8 12 13 21.5 8 12 3Z"/>
            <path d="m2.5 12 9.5 5 9.5-5"/>
            <path d="m2.5 16 9.5 5 9.5-5"/>
          </svg>
          <div>
            <span>Total Volume</span>
            <strong data-component-volume>1</strong>
          </div>
        </div>

        <!-- Harga Satuan -->
        <div class="simbok-component-total">
          <svg viewBox="0 0 24 24" class="simbok-summary-icon blue">
            <path d="M20 13 11 22 2 13V4h9l9 9Z"/>
            <circle cx="7" cy="9" r="1.5"/>
          </svg>
          <div>
            <span>Harga Satuan</span>
            <strong data-component-price>Rp0</strong>
          </div>
        </div>

        <!-- Satuan Harga -->
        <div class="simbok-component-total is-green">
          <svg viewBox="0 0 24 24" class="simbok-summary-icon green">
            <rect x="3" y="3" width="18" height="18" rx="2"/>
            <path d="M7 7h10M7 11h2m3 0h2m3 0h.01M7 15h2m3 0h2m3 0h.01M7 19h2m3 0h2"/>
          </svg>
          <div>
            <span>Satuan Harga</span>
            <strong data-component-price-unit>-</strong>
          </div>
        </div>

        <!-- Total Belanja -->
        <div class="simbok-component-total is-budget">
          <svg viewBox="0 0 24 24" class="simbok-summary-icon green">
            <rect x="3" y="5" width="18" height="14" rx="2"/>
            <path d="M3 10h18M7 15h3"/>
          </svg>
          <div>
            <span>Total Belanja</span>
            <strong data-component-budget>Rp0</strong>
          </div>
        </div>

      </div>

      <!-- Input tersembunyi untuk mempertahankan fungsi perhitungan. -->
      <input
        class="simbok-component-price"
        type="hidden"
        value=""
      >

      <input
        class="simbok-component-price-unit"
        type="hidden"
        value=""
      >

    </div>
  `;

  list.appendChild(row);

  const select = row.querySelector(".simbok-component-account");

  // Mengembalikan pilihan Jenis Belanja berdasarkan data tersimpan.
  const savedKey =
    `${data.kodeRekeningBelanja || ""}||${data.jenisBelanja || ""}`;

  if (savedKey !== "||") {
    select.value = savedKey;
  }

  /* Menampilkan rumus volume dengan ikon SVG. */
  const updateVolumeFormula = () => {
    const jumlahOrang =
      row.querySelector(".simbok-component-people").value || 0;

    const satuanOrang =
      row.querySelector(".simbok-component-people-unit").value || "Org";

    const jumlahLokasi =
      row.querySelector(".simbok-component-location").value || 0;

    const satuanLokasi =
      row.querySelector(".simbok-component-location-unit").value || "Lokasi";

    const frekuensi =
      row.querySelector(".simbok-component-frequency").value || 0;

    const satuanFrekuensi =
      row.querySelector(".simbok-component-frequency-unit").value || "Kali";

    const iconMultiply = `
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        aria-hidden="true"
        focusable="false"
        style="display:inline-block;vertical-align:middle;margin:0 4px"
      >
        <path
          d="M4 4 L12 12 M12 4 L4 12"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
      </svg>
    `;

    row.querySelector("[data-component-volume-formula]").innerHTML = `
      ${simbokEscape(jumlahOrang)}
      ${simbokEscape(satuanOrang)}
      ${iconMultiply}
      ${simbokEscape(jumlahLokasi)}
      ${simbokEscape(satuanLokasi)}
      ${iconMultiply}
      ${simbokEscape(frekuensi)}
      ${simbokEscape(satuanFrekuensi)}
    `;
  };

  /* Mengisi kode, nama, harga, dan satuan dari Master Rekening Belanja. */
  const fillAccount = () => {
    const account = SIMBOK_REF.rekeningBelanja.find(item =>
      `${item["KODE REKENING BELANJA"]}||${item["JENIS BELANJA"]}` === select.value
    );

    row.querySelector(".simbok-component-code").value =
      account?.["KODE REKENING BELANJA"] || "";

    row.querySelector(".simbok-component-name").value =
      account?.["NAMA REKENING BELANJA"] || "";

    row.querySelector(".simbok-component-price").value =
      data.hargaSatuan ?? account?.["HARGA SATUAN"] ?? "";

    row.querySelector(".simbok-component-price-unit").value =
      data.satuanHarga ?? account?.SATUAN ?? "";

    row.querySelector(".simbok-component-people").value =
      data.jumlahOrang ?? 1;

    // Mengubah data lama Orang menjadi Org saat form dibuka.
    const satuanOrang = data.satuanOrang ?? "Org";

    row.querySelector(".simbok-component-people-unit").value =
      String(satuanOrang).trim().toUpperCase() === "ORANG"
        ? "Org"
        : satuanOrang;

    row.querySelector(".simbok-component-location").value =
      data.jumlahLokasi ?? 1;

    row.querySelector(".simbok-component-location-unit").value =
      data.satuanLokasi ?? "Lokasi";

    row.querySelector(".simbok-component-frequency").value =
      data.frekuensi ?? 1;

    row.querySelector(".simbok-component-frequency-unit").value =
      data.satuanFrekuensi ?? "Kali";

    updateVolumeFormula();
    simbokUpdateComponentTotal(row);
  };

  /* Memperbarui data saat Jenis Belanja berubah. */
  select.addEventListener("change", () => {
    data = {};
    fillAccount();
  });

  if (select.value) {
    fillAccount();
  } else {
    updateVolumeFormula();
  }

  /* Memperbarui rumus volume saat isian berubah. */
  row.querySelectorAll("input").forEach(input => {
    input.addEventListener("input", updateVolumeFormula);
    input.addEventListener("input", simbokUpdateMasterTotal);
  });

  /* Menghapus komponen belanja. */
  row.querySelector(".simbok-plan-remove").addEventListener("click", async () => {
    if (list.children.length > 1) {
      row.remove();
      simbokRenumberComponents();
      simbokUpdateMasterTotal();
    } else {
      await simbokShowFeedbackModal({
        type: "error",
        title: "Komponen Belanja",
        message: "Minimal harus ada satu komponen jenis belanja."
      });
    }
  });

  simbokRenumberComponents();
  simbokUpdateComponentTotal(row);
}

/* Membuat pilihan satuan dari Master Satuan. */
function simbokBuildUnitOptions(kelompok, selected = "") {
  const normalize = value => String(value || "")
    .trim()
    .toUpperCase();

  const keyword = normalize(kelompok);

  // Konversi nilai lama Orang menjadi Org khusus kelompok ORANG.
  const normalizeUnit = value => {
    const name = String(value || "").trim();

    return keyword === "ORANG" && normalize(name) === "ORANG"
      ? "Org"
      : name;
  };

  const selectedValue = normalizeUnit(selected);

  const units = SIMBOK_REF.satuan.filter(item => {
    const group = normalize(item["KELOMPOK SATUAN"]);

    return (
      normalize(item.STATUS) === "AKTIF" &&
      group.includes(keyword)
    );
  });

  const options = units.map(item => {
    const name = normalizeUnit(item["NAMA SATUAN"]);

    return `
      <option
        value="${simbokEscape(name)}"
        ${name === selectedValue ? "selected" : ""}
      >
        ${simbokEscape(name)}
      </option>
    `;
  });

  // Pertahankan satuan lama jika sudah tidak aktif di master.
  if (
    selectedValue &&
    !units.some(item =>
      normalizeUnit(item["NAMA SATUAN"]) === selectedValue
    )
  ) {
    options.unshift(`
      <option value="${simbokEscape(selectedValue)}" selected>
        ${simbokEscape(selectedValue)}
      </option>
    `);
  }

  return `
    <option value="">Pilih satuan</option>
    ${options.join("")}
  `;
}


/* ------------------------------------------------------
   PERHITUNGAN KOMPONEN DAN TOTAL PAGU
------------------------------------------------------ */

/* Menghitung volume, menampilkan rumus SVG, dan menghitung pagu komponen. */
function simbokUpdateComponentTotal(row) {
  const people = simbokNumber(
    row.querySelector(".simbok-component-people").value
  );

  const locations = simbokNumber(
    row.querySelector(".simbok-component-location").value
  );

  const frequency = simbokNumber(
    row.querySelector(".simbok-component-frequency").value
  );

  const price = simbokNumber(
    row.querySelector(".simbok-component-price").value
  );

  const peopleUnit =
    row.querySelector(".simbok-component-people-unit").value || "Org";

  const locationUnit =
    row.querySelector(".simbok-component-location-unit").value || "Lokasi";

  const frequencyUnit =
    row.querySelector(".simbok-component-frequency-unit").value || "Kali";

  const priceUnit =
    row.querySelector(".simbok-component-price-unit").value || "-";

  const volume = people * locations * frequency;
  const budget = volume * price;

  // Ikon SVG perkalian.
  const multiplyIcon = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      style="vertical-align:middle; margin:0 4px; flex-shrink:0;"
    >
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
      />
    </svg>
  `;

  // Menampilkan rumus volume menggunakan SVG.
  row.querySelector("[data-component-volume-formula]").innerHTML = `
    ${simbokEscape(people)}
    ${simbokEscape(peopleUnit)}
    ${multiplyIcon}
    ${simbokEscape(locations)}
    ${simbokEscape(locationUnit)}
    ${multiplyIcon}
    ${simbokEscape(frequency)}
    ${simbokEscape(frequencyUnit)}
  `;

  // Menampilkan total volume.
  row.querySelector("[data-component-volume]").textContent =
    new Intl.NumberFormat("id-ID").format(volume);

  // Menampilkan harga satuan.
  row.querySelector("[data-component-price]").textContent =
    simbokCurrency(price);

  // Menampilkan satuan harga.
  row.querySelector("[data-component-price-unit]").textContent =
    priceUnit;

  // Menampilkan total belanja per komponen.
  row.querySelector("[data-component-budget]").textContent =
    simbokCurrency(budget);

  return { volume, budget };
}

/* Mengatur nomor urut kartu komponen. */
function simbokRenumberComponents() {
  document.querySelectorAll("#simbokKomponenList .simbok-component-card").forEach((row, index) => {
    row.querySelector(".simbok-component-index").textContent =
      `KOMPONEN ${String(index + 1).padStart(2, "0")}`;
  });
}

/* Membaca seluruh data komponen dari form. */
function simbokReadKomponen() {
  return Array.from(document.querySelectorAll("#simbokKomponenList .simbok-component-card")).map(row => {
    const account = SIMBOK_REF.rekeningBelanja.find(item =>
      `${item["KODE REKENING BELANJA"]}||${item["JENIS BELANJA"]}` ===
      row.querySelector(".simbok-component-account").value
    );
    const calculation = simbokUpdateComponentTotal(row);

    return {
      key: row.dataset.componentKey,
      kodeRekeningBelanja: account?.["KODE REKENING BELANJA"] || "",
      namaRekeningBelanja: account?.["NAMA REKENING BELANJA"] || "",
      jenisBelanja: account?.["JENIS BELANJA"] || "",
      hargaSatuan: simbokNumber(row.querySelector(".simbok-component-price").value),
      satuanHarga: row.querySelector(".simbok-component-price-unit").value,
      jumlahOrang: simbokNumber(row.querySelector(".simbok-component-people").value),
      satuanOrang: row.querySelector(".simbok-component-people-unit").value.trim(),
      jumlahLokasi: simbokNumber(row.querySelector(".simbok-component-location").value),
      satuanLokasi: row.querySelector(".simbok-component-location-unit").value.trim(),
      frekuensi: simbokNumber(row.querySelector(".simbok-component-frequency").value),
      satuanFrekuensi: row.querySelector(".simbok-component-frequency-unit").value.trim(),
      totalVolume: calculation.volume,
      totalPagu: calculation.budget
    };
  });
}

/* Menjumlahkan pagu seluruh komponen menjadi total Detail Menu. */
function simbokUpdateMasterTotal() {
  let total = 0;
  document.querySelectorAll("#simbokKomponenList .simbok-component-card").forEach(row => {
    total += simbokUpdateComponentTotal(row).budget;
  });
  document.getElementById("simbokMasterTotal").textContent = simbokCurrency(total);
}

/* Mengambil total pagu dari seluruh komponen master. */
function simbokGetMasterTotal(master) {
  return master.komponenBelanja.reduce((sum, item) => sum + item.totalPagu, 0);
}



/* ------------------------------------------------------
   TAMPILAN DAFTAR DETAIL MENU
------------------------------------------------------ */

/* Menampilkan daftar Detail Menu dalam bentuk kartu premium. */
function simbokRenderMasters() {
  const wrap = document.getElementById("simbokMasterTableWrap");
  const count = document.getElementById("simbokMasterCount");
  const year = Number(
    document.getElementById("simbokPlanYearMaster")?.value || 2027
  );

  const search = document.getElementById("simbokMasterSearch")
    ?.value.trim().toLowerCase() || "";

  const menuFilter = document.getElementById(
    "simbokMasterMenuFilter"
  )?.value || "";

  if (!wrap || !count) return;

  const addButton = document.getElementById("simbokOpenMasterModal");

  if (addButton) {
    addButton.hidden = !simbokIsSuperAdmin();
  }

  const yearMasters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === year
  );

  const filtered = yearMasters.filter(master => {
    const components = master.komponenBelanja || [];

    const searchable = [
      master.kodeDetailMenu,
      master.namaDetailMenu,
      master.kodeMenu,
      master.namaMenu,
      master.kodeRincianMenu,
      master.namaRincianMenu,
      master.namaPemegangProgram,
      master.nipPemegangProgram,
      ...components.map(component => component.jenisBelanja)
    ].join(" ").toLowerCase();

    return searchable.includes(search) &&
      (!menuFilter || master.kodeMenu === menuFilter);
  });

  count.textContent = `${yearMasters.length} detail menu`;

  // Sinkronisasi dropdown workspace bulanan.
  const monthlySelect = document.getElementById("simbokPlanMenuSelect");

  if (monthlySelect) {
    const previousValue = monthlySelect.value;

    monthlySelect.innerHTML =
      '<option value="">Pilih detail menu</option>';

    yearMasters.forEach(master => {
      const option = document.createElement("option");

      option.value = master.id;
      option.textContent =
        `${master.kodeRincianMenu} — ${master.namaRincianMenu}`;

      monthlySelect.appendChild(option);
    });

    if (
      Array.from(monthlySelect.options)
        .some(option => option.value === previousValue)
    ) {
      monthlySelect.value = previousValue;
    }
  }

  if (!filtered.length) {
    wrap.innerHTML = `
      <div class="simbok-plan-empty simbok-master-empty">
        <span class="simbok-master-empty-icon">⌕</span>

        <strong>
          ${yearMasters.length
            ? "Data tidak ditemukan"
            : "Belum ada Dokumen Master BOK"}
        </strong>

        <p>
          ${yearMasters.length
            ? "Coba ubah kata pencarian atau filter menu."
            : `Belum ada detail menu untuk Tahun Anggaran ${year}.`}
        </p>
      </div>
    `;
  } else {
    const canManage = simbokIsSuperAdmin();

    wrap.innerHTML = filtered.map(master => {
      const components = master.komponenBelanja || [];

      const statusKepegawaian =
        simbokGetStatusPemegangProgram(master);

      const labelIdentitas =
        simbokGetLabelIdentitas(statusKepegawaian);

      const componentChips = components.length
        ? components.map(component => `
            <span class="simbok-master-component-chip">
              ${simbokEscape(component.jenisBelanja || "-")}
            </span>
          `).join("")
        : `<span class="simbok-master-component-empty">
             Belum ada komponen
           </span>`;

      const actions = `
        <div class="simbok-master-card-actions">

          <button
            type="button"
            class="simbok-master-view"
            data-master-view="${master.id}"
            title="Lihat Detail Menu"
            aria-label="Lihat Detail Menu"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
            <span>Detail</span>
          </button>

          ${canManage ? `
            <button
              type="button"
              data-master-edit="${master.id}"
              title="Edit"
              aria-label="Edit"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m14 5 5 5M4 20l4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16z"/>
              </svg>
              <span>Edit</span>
            </button>

            <button
              type="button"
              class="is-danger"
              data-master-delete="${master.id}"
              title="Hapus"
              aria-label="Hapus"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3"/>
              </svg>
              <span>Hapus</span>
            </button>
          ` : ""}

        </div>
      `;

      return `
        <article class="simbok-master-card simbok-master-card-premium">

          <!-- Identitas utama -->
          <div class="simbok-master-card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="m12 3 9 4.5-9 4.5-9-4.5z"/>
              <path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5"/>
            </svg>
          </div>

          <div class="simbok-master-card-content">

            <div class="simbok-master-card-heading">
              <h4>
                ${simbokEscape(master.namaDetailMenu || "-")}
              </h4>

              <span class="simbok-master-year-badge">
                TA ${simbokEscape(master.tahunAnggaran)}
              </span>
            </div>

            <!-- Nama Menu -->
            <div class="simbok-master-info-row">
              <span class="simbok-master-info-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </span>

              <span class="simbok-master-info-label">Menu </span>

              <strong>
                ${simbokEscape(master.namaMenu || "-")}
              </strong>
            </div>

            <!-- Nama Rincian Menu -->
            <div class="simbok-master-info-row">
              <span class="simbok-master-info-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="4" y="4" width="4" height="4" rx="1"/>
                  <rect x="4" y="10" width="4" height="4" rx="1"/>
                  <rect x="4" y="16" width="4" height="4" rx="1"/>
                  <path d="M12 6h8M12 12h8M12 18h8"/>
                </svg>
              </span>

              <span class="simbok-master-info-label">Rincian Menu </span>

              <span>
                ${simbokEscape(master.namaRincianMenu || "-")}
              </span>
            </div>

            <!-- Pemegang Program -->
            <div class="simbok-master-info-row simbok-master-holder">
              <span class="simbok-master-info-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="8" r="4"/>
                  <path d="M4 20c0-4 3.5-6 8-6s8 2 8 6z"/>
                </svg>
              </span>

              <span class="simbok-master-info-label">
                PJ Kegiatan 
              </span>

              <div class="simbok-master-holder-content">
                <strong>
                  ${simbokEscape(master.namaPemegangProgram || "-")}
                </strong>

                <span class="simbok-master-holder-nip">
                  <b>${labelIdentitas} :</b>
                  ${simbokEscape(master.nipPemegangProgram || "-")}
                </span>
              </div>
            </div>

            <div class="simbok-master-card-divider"></div>

            <!-- Kode Detail dan Komponen -->
            <div class="simbok-master-card-bottom">

              <!-- Kode Detail Menu -->
              <div class="simbok-master-detail-code">

                <span class="simbok-master-detail-label">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M20.5 13.5 13 21l-10-10V3h8z"/>
                    <circle cx="7.5" cy="7.5" r="1.5"/>
                  </svg>
                  Kode Detail Menu
                </span>

                <strong>
                  ${simbokEscape(master.kodeDetailMenu || "-")}
                </strong>

              </div>

              <!-- Komponen -->
              <div class="simbok-master-component-list">

                <strong>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m12 2 9 5-9 5-9-5z"/>
                    <path d="m3 12 9 5 9-5"/>
                    <path d="m3 17 9 5 9-5"/>
                  </svg>

                  <span class="simbok-master-component-count">
                    ${components.length}
                  </span>

                  Komponen
                </strong>

                <div class="simbok-master-card-components">
                  ${componentChips}
                </div>

              </div>

            </div>
          
          </div> <!-- Penutup simbok-master-card-content -->

          <!-- Total Pagu dan Aksi -->
          <div class="simbok-master-card-side">

            <div class="simbok-master-card-budget">

              <div class="simbok-master-budget-heading">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="6" width="18" height="15" rx="2"/>
                  <path d="M16 3v6M8 3v6M3 11h18"/>
                </svg>
                <small>Total Pagu</small>
              </div>

              <strong>
                ${simbokCurrency(master.totalPagu)}
              </strong>

              <!-- Ilustrasi tumpukan uang -->
              <div class="simbok-master-budget-illustration">
                <svg viewBox="0 0 180 105" aria-hidden="true">

                  <!-- Koin belakang -->
                  <ellipse cx="124" cy="27" rx="25" ry="9"/>
                  <path d="M99 27v38c0 5 11 9 25 9s25-4 25-9V27"/>
                  <path d="M99 40c0 5 11 9 25 9s25-4 25-9"/>
                  <path d="M99 53c0 5 11 9 25 9s25-4 25-9"/>

                  <!-- Koin depan -->
                  <ellipse cx="62" cy="55" rx="29" ry="11"/>
                  <path d="M33 55v22c0 6 13 11 29 11s29-5 29-11V55"/>
                  <path d="M33 67c0 6 13 11 29 11s29-5 29-11"/>

                  <!-- Koin logo rupiah -->
                  <circle cx="101" cy="68" r="25"/>
                  <circle cx="101" cy="68" r="19"/>
                  <text x="101" y="75" text-anchor="middle"
                    font-size="21" font-weight="800"
                    fill="currentColor" stroke="none">Rp</text>

                </svg>
              </div>

            </div>

            ${actions}

          </div>

        </article>
      `;
    }).join("");
  }

  /*simbokRenderMonthlyWorkspace();
  simbokRenderBudgetRecap();*/
  simbokUpdateSummary();
}



/* ------------------------------------------------------
   TAMBAH, EDIT, DAN DUPLIKASI DETAIL MENU
------------------------------------------------------ */

/* Membuka kembali modal untuk mengedit Detail Menu. */
function simbokEditMaster(id) {
  if (!simbokIsSuperAdmin()) return;
  simbokOpenMasterModal(id);
}

/* Menggandakan Detail Menu menjadi draft baru. */
function simbokDuplicateMaster(id) {
  if (!simbokIsSuperAdmin()) return;

  const source = simbokMasters.find(master => master.id === id);
  if (!source) return;

  simbokOpenMasterModal(id);
  simbokEditingId = null;

  document.getElementById("simbokMasterTahun").value =
    Number(document.getElementById("simbokPlanYearMaster").value || 2027);
  document.getElementById("simbokMasterModalTitle").textContent =
    "Duplikasi Detail Menu / Kegiatan";
  document.getElementById("simbokSaveMaster").textContent =
    "Simpan Salinan";
}

/* Membuka Detail Menu dalam mode hanya-baca. */
async function simbokViewMaster(id) {
  await simbokOpenMasterModal(id, "view");
}


/* ======================================================
   SIMBOK — PREMIUM FEEDBACK MODAL
====================================================== */
function simbokShowFeedbackModal({
  type = "success",
  title = "",
  message = "",
  confirmText = "Mengerti",
  cancelText = "",
  confirmLabel = "",
  onConfirm = null
}) {
  return new Promise(resolve => {
    document.getElementById("simbokFeedbackModal")?.remove();

    const isConfirm = type === "confirm" || type === "danger";
    const isDanger = type === "danger";
    const isError = type === "error";

    const icon = isConfirm || isDanger
      ? `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 8v5"/>
          <circle cx="12" cy="16.5" r=".5" fill="currentColor"/>
        </svg>
      `
      : isError
        ? `
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m8 8 8 8M16 8l-8 8"/>
          </svg>
        `
        : `
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 12 5 5L20 7"/>
          </svg>
        `;

    const backdrop = document.createElement("div");
    backdrop.id = "simbokFeedbackModal";
    backdrop.className = "simbok-feedback-backdrop";

    backdrop.innerHTML = `
      <section
        class="simbok-feedback-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="simbokFeedbackTitle"
      >
        <button
          type="button"
          class="simbok-feedback-close"
          data-feedback-cancel
          aria-label="Tutup"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m18 6-12 12M6 6l12 12"/>
          </svg>
        </button>

        <div class="simbok-feedback-icon ${type}">
          ${icon}
        </div>

        <div class="simbok-feedback-content">
          <h3 id="simbokFeedbackTitle">
            ${simbokEscape(title)}
          </h3>

          <p>${simbokEscape(message)}</p>
        </div>

        <div class="simbok-feedback-actions">
          ${
            isConfirm
              ? `
                <button
                  type="button"
                  class="simbok-feedback-btn secondary"
                  data-feedback-cancel
                >${simbokEscape(cancelText || "Batal")}</button>
              `
              : ""
          }

          <button
            type="button"
            class="simbok-feedback-btn ${isDanger ? "danger" : "primary"}"
            data-feedback-confirm
          >
            ${simbokEscape(confirmText)}
          </button>
        </div>
      </section>
    `;

    document.body.appendChild(backdrop);

    requestAnimationFrame(() => {
      backdrop.classList.add("show");
    });

    const close = result => {
      backdrop.classList.remove("show");

      setTimeout(() => {
        backdrop.remove();
        resolve(result);
      }, 180);
    };

    backdrop.querySelectorAll("[data-feedback-cancel]")
      .forEach(button => {
        button.addEventListener("click", () => close(false));
      });

    backdrop.querySelector("[data-feedback-confirm]")
      .addEventListener("click", async () => {
        if (onConfirm) {
          await onConfirm();
        }

        close(true);
      });

    backdrop.addEventListener("click", event => {
      if (event.target === backdrop) {
        close(false);
      }
    });

    const escapeHandler = event => {
      if (
        event.key === "Escape" &&
        document.getElementById("simbokFeedbackModal") === backdrop
      ) {
        document.removeEventListener("keydown", escapeHandler);
        close(false);
      }
    };

    document.addEventListener("keydown", escapeHandler);
  });
}


/* ------------------------------------------------------
   SIMPAN DETAIL MENU
------------------------------------------------------ */

/* Memvalidasi dan menyimpan Master Kegiatan ke Firestore. */
async function simbokSaveMaster(event) {
  event.preventDefault();

  if (!simbokIsSuperAdmin()) return;

  const saveButton = document.getElementById("simbokSaveMaster");

  if (saveButton.disabled) return;

  const year = Number(
    document.getElementById("simbokMasterTahun").value
  );

  const detailCode = document.getElementById(
    "simbokMasterDetailMenu"
  ).value;

  const detail = SIMBOK_REF.detailMenu.find(item =>
    String(item.kodeDetailMenu).trim() === String(detailCode).trim()
  );

  const components = simbokReadKomponen();

  if (!Number.isInteger(year) || year < 2027 || year > 2100) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Tahun Anggaran Tidak Valid",
      message: "Tahun Anggaran dimulai dari 2027."
    });
    return;
  }

  if (!detail || !detailCode) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Detail Menu Belum Dipilih",
      message: "Pilih Detail Menu terlebih dahulu."
    });
    return;
  }

  const nip = document.getElementById(
    "simbokMasterNip"
  ).value.trim();

  const namaPemegangSelect = document.getElementById(
    "simbokMasterPemegang"
  );

  const namaPemegang =
    namaPemegangSelect.selectedOptions[0]?.textContent.trim() || "";

  // TAMBAHKAN MULAI DARI SINI
  const pegawaiTerpilih = SIMBOK_REF.pegawai.find(item =>
    String(item.nip || "").trim() === nip
  );

  const statusKepegawaianPemegangProgram =
    pegawaiTerpilih?.statusKepegawaian || "";
  // SAMPAI SINI

  if (!nip || !namaPemegang || !namaPemegangSelect.value) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Data Belum Lengkap",
      message: "Lengkapi NIP/NRP dan Nama Penanggungjawab Kegiatan."
    });
    return;
  }

  if (namaPemegang === nip) {
   await simbokShowFeedbackModal({
      type: "error",
      title: "Nama Tidak Valid",
      message: "Nama Penanggungjawab Kegiatan tidak valid. Silakan pilih nama pegawai yang benar."
    });
    return;
  }

  if (!components.length || components.some(item =>
    !item.key ||
    !item.kodeRekeningBelanja ||
    item.hargaSatuan <= 0 ||
    item.jumlahOrang <= 0 ||
    item.jumlahLokasi <= 0 ||
    item.frekuensi <= 0 ||
    !item.satuanHarga ||
    !item.satuanOrang ||
    !item.satuanLokasi ||
    !item.satuanFrekuensi
  )) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Komponen Belum Lengkap",
      message: "Lengkapi seluruh field pada setiap komponen jenis belanja."
    });
    return;
  }

  // Cegah Detail Menu yang sama terdaftar dua kali
  // dalam Tahun Anggaran yang sama.
  const duplicate = simbokMasters.some(master =>
    Number(master.tahunAnggaran) === year &&
    String(master.kodeDetailMenu) === String(detailCode) &&
    master.id !== simbokEditingId
  );

  if (duplicate) {
   await simbokShowFeedbackModal({
      type: "error",
      title: "Detail Menu Sudah Terdaftar",
      message: "Detail Menu tersebut sudah terdaftar pada Tahun Anggaran ini."
    });
    return;
  }

  const totalPagu = components.reduce(
    (sum, item) => sum + Number(item.totalPagu || 0),
    0
  );

  console.log("[simBOK] Data Penanggungjawab Kegiatan:", {
    nip,
    namaPemegang,
    statusKepegawaianPemegangProgram
  });

  const masterData = {
    tahunAnggaran: year,

    kodeDetailMenu: detail.kodeDetailMenu,
    namaDetailMenu: detail.namaDetailMenu || "",

    kodeMenu: detail.kodeMenu || "",
    namaMenu: detail.namaMenu || "",

    kodeRincianMenu: detail.kodeRincianMenu || "",
    namaRincianMenu: detail.namaRincianMenu || "",

    definisiOperasional: detail.definisiOperasional || "",

    kodeRekeningKegiatan: detail.kodeRekeningKegiatan || "",
    namaRekeningKegiatan: detail.namaRekeningKegiatan || "",

    nipPemegangProgram: nip,
    namaPemegangProgram: namaPemegang,
    statusKepegawaianPemegangProgram:
      statusKepegawaianPemegangProgram,

    komponenBelanja: components,
    totalPagu,

    updatedAt: serverTimestamp()
  };

  saveButton.disabled = true;
  const originalText = saveButton.textContent;
  saveButton.textContent = "Menyimpan...";

  try {
    if (simbokEditingId !== null) {
      // UPDATE dokumen yang sudah ada.
      const existing = simbokMasters.find(
        item => item.id === simbokEditingId
      );

      if (!existing?.firestoreId) {
        throw new Error("ID dokumen Firestore tidak ditemukan.");
      }

      await updateDoc(
        doc(
          smartofficeFirestore,
          SIMBOK_COLLECTION_MASTER,
          existing.firestoreId
        ),
        masterData
      );

    } else {
      // INSERT dokumen baru.
      masterData.createdAt = serverTimestamp();

      const masterDocId =
        `${year}_${detail.kodeDetailMenu}`;

      await setDoc(
        doc(
          smartofficeFirestore,
          SIMBOK_COLLECTION_MASTER,
          masterDocId
        ),
        {
          ...masterData,
          createdAt: serverTimestamp()
        }
      );
    }

    // Paksa refresh setelah simpan atau edit Master berhasil.
    await simbokLoadMasters(true);

    document.getElementById("simbokPlanYearMaster").value = year;
    document.getElementById("simbokPlanYearMonthly").value = year;
    document.getElementById("simbokPlanYearRecap").value = year;

    simbokCloseMasterModal();
    simbokRenderMasters();

    await simbokShowFeedbackModal({
      type: "success",
      title: "Berhasil Disimpan!",
      message: "Data Master Kegiatan BOK telah berhasil disimpan ke database.",
      confirmText: "Selesai"
    });

  } catch (error) {
    console.error("[simBOK] Gagal menyimpan Master Kegiatan:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Menyimpan Master",
      message:
        "Master Kegiatan gagal disimpan ke Firestore. " +
        (error.message || "Periksa koneksi dan izin akses.")
    });

  } finally {
    saveButton.disabled = false;
    saveButton.textContent = originalText;
  }
}


/* ------------------------------------------------------
   HAPUS DETAIL MENU
------------------------------------------------------ */

/* Menghapus dokumen Master Kegiatan dari Firestore. */
async function simbokDeleteMaster(id) {
  if (!simbokIsSuperAdmin()) return;

  const master = simbokMasters.find(
    item => item.id === id
  );

  if (!master) return;

  if (!master.firestoreId) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "ID Dokumen Tidak Ditemukan",
      message: "ID dokumen Firestore tidak ditemukan. Data tidak dapat dihapus.",
      confirmText: "Mengerti"
    });

    return;
  }

  /* KONFIRMASI HAPUS */
  const confirmed = await simbokShowFeedbackModal({
    type: "danger",
    title: "Hapus Master Kegiatan?",
    message: `Apakah Anda yakin ingin menghapus Detail Menu "${master.namaRincianMenu}"? Data yang dihapus tidak dapat dikembalikan.`,
    confirmText: "Ya, Hapus",
    cancelText: "Batal"
  });

  if (!confirmed) return;

  try {
    await deleteDoc(
      doc(
        smartofficeFirestore,
        SIMBOK_COLLECTION_MASTER,
        master.firestoreId
      )
    );

    /* PERBARUI CACHE */
    simbokMasters = simbokMasters.filter(
      item => item.id !== id
    );

    simbokRenderMasters();

    /* NOTIFIKASI BERHASIL */
    await simbokShowFeedbackModal({
      type: "success",
      title: "Berhasil Dihapus!",
      message: "Master Kegiatan BOK berhasil dihapus dari database.",
      confirmText: "Selesai"
    });

  } catch (error) {
    console.error(
      "[simBOK] Gagal menghapus Master Kegiatan:",
      error
    );

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Menghapus!",
      message: error.message ||
        "Terjadi kesalahan saat menghapus data. Periksa koneksi dan izin akses.",
      confirmText: "Mengerti"
    });
  }
}


/* ------------------------------------------------------
   FILTER DAN TAHUN ANGGARAN DETAIL MENU
------------------------------------------------------ */

/* Mengisi pilihan Tahun Anggaran pada filter master. */
function simbokPopulateMasterYearFilter() {
  const select = document.getElementById("simbokPlanYearMaster");
  if (!select) return;

  const currentYear = new Date().getFullYear();
  const firstYear = 2027;
  const defaultYear = Math.max(firstYear, currentYear);
  const lastYear = Math.max(defaultYear + 5, 2032);
  const selectedYear = Number(select.value) || defaultYear;

  select.innerHTML = "";

  for (let year = firstYear; year <= lastYear; year += 1) {
    const option = document.createElement("option");
    option.value = String(year);
    option.textContent = String(year);
    select.appendChild(option);
  }

  select.value = String(
    selectedYear >= firstYear && selectedYear <= lastYear
      ? selectedYear
      : defaultYear
  );
}


/* ======================================================
   SIMBOK — TAB 2: RENCANA BULANAN
====================================================== */

/* ------------------------------------------------------
   IDENTITAS DAN KUNCI RENCANA BULANAN
------------------------------------------------------ */

/* Membuat kunci unik berdasarkan master, tahun, dan bulan. */
function simbokPlanKey(masterId, year, month) {
  return `${masterId}-${year}-${month}`;
}


/* ------------------------------------------------------
   TAMPILAN WORKSPACE RENCANA BULANAN
------------------------------------------------------ */

/* Menampilkan pagu dan rencana bulanan setiap komponen. */
function simbokRenderMonthlyWorkspace() {
  const wrap = document.getElementById("simbokMonthlyWorkspace");
  const save = document.getElementById("simbokSaveMonthly");
  const masterId = Number(document.getElementById("simbokPlanMenuSelect")?.value);
  const month = Number(document.getElementById("simbokPlanMonth")?.value || 1);
  const year = Number(document.getElementById("simbokPlanYearMonthly")?.value || 2027);
  const master = simbokMasters.find(item =>
    item.id === masterId && Number(item.tahunAnggaran) === year
  );

  if (!wrap || !save) return;

  if (!master) {
    wrap.innerHTML = '<div class="simbok-plan-empty">Pilih detail menu untuk menampilkan komponen jenis belanja.</div>';
    save.disabled = true;
    document.getElementById("simbokPlanMonthTotal").textContent = simbokCurrency(0);
    simbokUpdateSummary();
    return;
  }

  const allocations = simbokMonthlyPlans[simbokPlanKey(master.id, year, month)] || {};

  const rows = master.komponenBelanja.map(component => {
    const planned = Number(allocations[component.key] || 0);
    const otherMonths = Object.entries(simbokMonthlyPlans).reduce((sum, [key, values]) => {
      const [storedMasterId, storedYear, storedMonth] = key.split("-").map(Number);
      if (storedMasterId === master.id && storedYear === year && storedMonth !== month) {
        return sum + Number(values[component.key] || 0);
      }
      return sum;
    }, 0);

    const available = Math.max(0, component.totalPagu - otherMonths);

    return `
      <tr>
        <td>
          <strong>${simbokEscape(component.jenisBelanja)}</strong>
          <small class="simbok-table-subtext">${simbokEscape(component.kodeRekeningBelanja)}</small>
        </td>
        <td>${simbokEscape(component.totalVolume)} ${simbokEscape(component.satuanHarga)}</td>
        <td class="simbok-plan-number">${simbokCurrency(component.totalPagu)}</td>
        <td>
          <input
            class="simbok-plan-inline-input"
            type="number"
            min="0"
            max="${available}"
            step="1"
            value="${planned}"
            data-monthly-index="${simbokEscape(component.key)}"
          >
        </td>
        <td class="simbok-plan-number" data-monthly-remaining="${simbokEscape(component.key)}">
          ${simbokCurrency(available - planned)}
        </td>
      </tr>
    `;
  }).join("");

  wrap.innerHTML = `
    <table class="simbok-plan-table">
      <thead>
        <tr>
          <th>Jenis Belanja</th>
          <th>Total Volume</th>
          <th class="simbok-plan-number">Pagu Komponen</th>
          <th>Rencana Bulan Ini (Rp)</th>
          <th class="simbok-plan-number">Sisa Tersedia</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  wrap.querySelectorAll("[data-monthly-index]").forEach(input => {
    input.addEventListener("input", simbokUpdateMonthlyTotal);
  });

  save.disabled = false;
  simbokUpdateMonthlyTotal();
}


/* ------------------------------------------------------
   PERHITUNGAN ALOKASI BULANAN
------------------------------------------------------ */

/* Menghitung total rencana dan sisa pagu bulan terpilih. */
function simbokUpdateMonthlyTotal() {
  const masterId = Number(document.getElementById("simbokPlanMenuSelect")?.value);
  const month = Number(document.getElementById("simbokPlanMonth")?.value || 1);
  const year = Number(document.getElementById("simbokPlanYearMonthly")?.value || 2027);
  const master = simbokMasters.find(item =>
    item.id === masterId && Number(item.tahunAnggaran) === year
  );
  const wrap = document.getElementById("simbokMonthlyWorkspace");

  if (!master || !wrap) return;

  let total = 0;

  wrap.querySelectorAll("[data-monthly-index]").forEach(input => {
    const componentKey = input.dataset.monthlyIndex;
    const component = master.komponenBelanja.find(item => item.key === componentKey);
    if (!component) return;

    const otherMonths = Object.entries(simbokMonthlyPlans).reduce((sum, [planKey, values]) => {
      const [storedMasterId, storedYear, storedMonth] = planKey.split("-").map(Number);
      if (
        storedMasterId === master.id &&
        storedYear === year &&
        storedMonth !== month
      ) {
        return sum + Number(values[componentKey] || 0);
      }
      return sum;
    }, 0);

    const available = Math.max(0, component.totalPagu - otherMonths);
    let value = simbokNumber(input.value);

    if (value > available) {
      value = available;
      input.value = String(available);
    }

    total += value;

    const remaining = wrap.querySelector(
      `[data-monthly-remaining="${componentKey}"]`
    );

    if (remaining) {
      remaining.textContent = simbokCurrency(available - value);
    }
  });

  document.getElementById("simbokPlanMonthTotal").textContent = simbokCurrency(total);
  simbokUpdateSummary();
}


/* ------------------------------------------------------
   SIMPAN RENCANA BULANAN
------------------------------------------------------ */

/* Menyimpan alokasi setiap komponen pada bulan terpilih. */
async function simbokSaveMonthlyPlan() {
  const masterId = Number(document.getElementById("simbokPlanMenuSelect").value);
  const month = Number(document.getElementById("simbokPlanMonth").value);
  const year = Number(document.getElementById("simbokPlanYearMonthly").value || 2027);
  const master = simbokMasters.find(item =>
    item.id === masterId && Number(item.tahunAnggaran) === year
  );

  if (!master) return;

  const allocations = {};

  document.querySelectorAll("#simbokMonthlyWorkspace [data-monthly-index]")
    .forEach(input => {
      allocations[input.dataset.monthlyIndex] = simbokNumber(input.value);
    });

  simbokMonthlyPlans[simbokPlanKey(masterId, year, month)] = allocations;

  simbokRenderMonthlyWorkspace();
  simbokRenderBudgetRecap();
  simbokUpdateSummary();

  await simbokShowFeedbackModal({
    type: "success",
    title: "Rencana Bulanan",
    message: "Rencana bulan ini tersimpan sementara pada sesi halaman ini. Penyimpanan permanen belum diaktifkan."
  });
}


/* ======================================================
   SIMBOK — TAB 3: REKAP PAGU DAN RENCANA
====================================================== */

/* ============================================================
   SIMBOK — RENDER REKAP RENCANA
   Sumber data: Master + Cache POA Firestore
============================================================ */
async function simbokRenderBudgetRecap() {
  const wrap = document.getElementById("simbokBudgetRecap");
  const cardWrap = document.getElementById("simbokBudgetRecapCards");

  if (!wrap) return;

  const year = Number(
    document.getElementById("simbokPlanYearRecap")?.value || 2027
  );

  const selectedMonth = Number(
    document.getElementById("simbokPlanMonthRecap")?.value || 1
  );

  const recapType =
    document.getElementById("simbokPlanRecapType")?.value || "menu";

  const monthNames = [
    "Januari", "Februari", "Maret", "April",
    "Mei", "Juni", "Juli", "Agustus",
    "September", "Oktober", "November", "Desember"
  ];

  const recapTitles = {
    menu: "Rekap Rencana Menu",
    rincian: "Rekap Rencana Rincian Menu",
    detail: "Rekap Rencana Detail Menu",
    rekeningKegiatan: "Rekap Rencana Kode Rekening Kegiatan",
    rekeningBelanja: "Rekap Rencana Kode Rekening Belanja",
    jumlahKegiatan: "Rekap Jumlah Kegiatan"
  };

  const titleEl = document.getElementById("simbokRecapTableTitle");

  if (titleEl) {
    titleEl.textContent = recapTitles[recapType] || "Rekap Rencana";
  }

  // Pastikan cache POA tersedia.
  if (!simbokPoaLoaded) {
    await simbokLoadPoa();
  }

  const masters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === year
  );

  if (!masters.length) {
    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Belum ada data Master untuk Tahun Anggaran ${year}.
      </div>
    `;

    if (cardWrap) cardWrap.innerHTML = "";
    return;
  }

  // Rekap Jumlah Kegiatan menggunakan perhitungan volume,
  // bukan nominal anggaran.
  if (recapType === "jumlahKegiatan") {
    simbokRenderRecapJumlahKegiatan(
      masters,
      year,
      selectedMonth,
      monthNames,
      wrap,
      cardWrap
    );

    return;
  }

  /*
   * Membentuk kelompok rekap.
   * Setiap kelompok memiliki pagu dan rencana 12 bulan.
   */
  const groups = new Map();

  const addGroup = (key, code, name, pagu, monthIndex, amount) => {
    if (!groups.has(key)) {
      groups.set(key, {
        kode: code || "",
        nama: name || "Tanpa nama",
        pagu: 0,
        bulanan: Array(12).fill(0)
      });
    }

    const group = groups.get(key);

    group.pagu += Number(pagu || 0);

    if (monthIndex !== null) {
      group.bulanan[monthIndex] += Number(amount || 0);
    }
  };

  masters.forEach(master => {
    const poa = simbokPoaData.find(item =>
      String(item.masterId) === String(master.firestoreId) &&
      Number(item.tahunAnggaran) === year
    );

    const monthlyData = poa?.rencanaBulanan || {};

    // --------------------------------------------------------
    // REKAP KODE REKENING BELANJA
    // --------------------------------------------------------
    if (recapType === "rekeningBelanja") {
      const masterComponents = Array.isArray(master.komponenBelanja)
        ? master.komponenBelanja
        : [];

      masterComponents.forEach(masterComponent => {
        const code = String(
          masterComponent.kodeRekeningBelanja || ""
        ).trim();

        const name =
          masterComponent.namaRekeningBelanja ||
          masterComponent.jenisBelanja ||
          "Komponen Belanja";

        const key = code || name;

        if (!key) return;

        // Pagu komponen berasal dari Master Detail Menu.
        addGroup(
          key,
          code,
          name,
          Number(masterComponent.totalPagu || 0),
          null,
          0
        );

        monthNames.forEach((monthName, monthIndex) => {
          const monthData = monthlyData[monthName];

          if (!monthData) return;

          const components = Array.isArray(monthData.komponenRPD)
            ? monthData.komponenRPD
            : [];

          const actuals = Array.isArray(monthData.rencanaAktual)
            ? monthData.rencanaAktual
            : [];

          components.forEach(component => {
            if (
              String(component.kodeRekeningBelanja || "") !== code
            ) return;

            const actual = actuals.find(item =>
              String(item.key) === String(component.key)
            );

            if (!actual || actual.digunakan !== true) return;

            addGroup(
              key,
              code,
              name,
              0,
              monthIndex,
              Number(actual.jumlah || 0)
            );
          });
        });
      });

      return;
    }

    // --------------------------------------------------------
    // REKAP BERDASARKAN IDENTITAS MASTER
    // --------------------------------------------------------
    let code = "";
    let name = "";

    if (recapType === "menu") {
      code = master.kodeMenu;
      name = master.namaMenu;
    } else if (recapType === "rincian") {
      code = master.kodeRincianMenu;
      name = master.namaRincianMenu;
    } else if (recapType === "detail") {
      code = master.kodeDetailMenu;
      name = master.namaDetailMenu;
    } else if (recapType === "rekeningKegiatan") {
      code = master.kodeRekeningKegiatan;
      name = master.namaRekeningKegiatan;
    }

    const key = String(code || name || "").trim();

    if (!key) return;

    // Pagu Master dijumlahkan ke kelompok yang sesuai.
    addGroup(
      key,
      code,
      name,
      Number(master.totalPagu || 0),
      null,
      0
    );

    // Rencana bulanan diambil dari POA.
    monthNames.forEach((monthName, monthIndex) => {
      const amount = Number(
        monthlyData[monthName]?.totalRencana || 0
      );

      addGroup(
        key,
        code,
        name,
        0,
        monthIndex,
        amount
      );
    });
  });

  // Jumlah Kegiatan belum dihitung sebelum aturan disepakati.
  if (recapType === "jumlahKegiatan") {
    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Aturan perhitungan Jumlah Kegiatan belum ditetapkan.
        Rekap ini belum ditampilkan agar tidak menghasilkan angka
        yang keliru.
      </div>
    `;

    if (cardWrap) cardWrap.innerHTML = "";
    return;
  }

  const rows = Array.from(groups.values());

  let grandPagu = 0;
  const grandMonthly = Array(12).fill(0);

  rows.forEach(group => {
    grandPagu += group.pagu;

    group.bulanan.forEach((value, index) => {
      grandMonthly[index] += value;
    });
  });

  const grandCumulative = grandMonthly
    .slice(0, selectedMonth)
    .reduce((sum, value) => sum + value, 0);

  const grandPercent = grandPagu > 0
    ? grandCumulative / grandPagu * 100
    : 0;

  const grandRemaining = grandPagu - grandCumulative;

  // ----------------------------------------------------------
  // TABEL BULANAN
  // ----------------------------------------------------------
  const tableRows = rows.map((group, index) => {
    const cumulative = group.bulanan
      .slice(0, selectedMonth)
      .reduce((sum, value) => sum + value, 0);

    const percent = group.pagu > 0
      ? cumulative / group.pagu * 100
      : 0;

    const remaining = group.pagu - cumulative;

    const monthlyCells = group.bulanan.map((value, monthIndex) => `
      <td class="
        simbok-plan-number
        ${monthIndex + 1 === selectedMonth ? "is-selected-month" : ""}
      ">
        ${value > 0 ? simbokCurrency(value) : "-"}
      </td>
    `).join("");

    return `
      <tr>
        <td class="simbok-recap-sticky-no">${index + 1}</td>

        <td class="simbok-recap-sticky-menu">
          <strong>${simbokEscape(group.nama)}</strong>
          ${group.kode
            ? `<small>${simbokEscape(group.kode)}</small>`
            : ""}
        </td>

        <td class="simbok-plan-number simbok-recap-sticky-pagu">
          ${simbokCurrency(group.pagu)}
        </td>

        ${monthlyCells}

        <td class="simbok-plan-number simbok-recap-total">
          ${simbokCurrency(cumulative)}
        </td>

        <td class="simbok-plan-number">
          <span class="simbok-recap-percent">
            ${percent.toFixed(2).replace(".", ",")}%
          </span>
        </td>

        <td class="simbok-plan-number simbok-recap-remaining">
          ${simbokCurrency(remaining)}
        </td>
      </tr>
    `;
  }).join("");

  const totalMonthlyCells = grandMonthly.map((value, index) => `
    <td class="
      simbok-plan-number
      ${index + 1 === selectedMonth ? "is-selected-month" : ""}
    ">
      ${value > 0 ? simbokCurrency(value) : "-"}
    </td>
  `).join("");

  wrap.innerHTML = `
    <table class="simbok-plan-table simbok-recap-table">
      <thead>
        <tr>
          <th rowspan="2" class="simbok-recap-sticky-no">No</th>
          <th rowspan="2" class="simbok-recap-sticky-menu">
            ${recapType === "menu" ? "Menu" :
              recapType === "rincian" ? "Rincian Menu" :
              recapType === "detail" ? "Detail Menu" :
              recapType === "rekeningKegiatan" ? "Kode Rekening Kegiatan" :
              "Kode Rekening Belanja"}
          </th>
          <th rowspan="2" class="simbok-recap-sticky-pagu">
            Total Pagu
          </th>
          <th colspan="12">Rencana per Bulan (Rp)</th>
          <th rowspan="2">
            Total Rencana<br>
            (Jan–${monthNames[selectedMonth - 1]})
          </th>
          <th rowspan="2">Capaian</th>
          <th rowspan="2">Sisa Pagu</th>
        </tr>
        <tr>
          ${monthNames.map((month, index) => `
            <th class="${index + 1 === selectedMonth ? "is-selected-month" : ""}">
              ${month.slice(0, 3)}
            </th>
          `).join("")}
        </tr>
      </thead>

      <tbody>
        ${tableRows || `
          <tr>
            <td colspan="18">Belum ada data untuk direkap.</td>
          </tr>
        `}
      </tbody>

      <tfoot>
        <tr>
          <th colspan="2">TOTAL KESELURUHAN</th>
          <th class="simbok-plan-number">
            ${simbokCurrency(grandPagu)}
          </th>
          ${totalMonthlyCells}
          <th class="simbok-plan-number">
            ${simbokCurrency(grandCumulative)}
          </th>
          <th class="simbok-plan-number">
            ${grandPercent.toFixed(2).replace(".", ",")}%
          </th>
          <th class="simbok-plan-number">
            ${simbokCurrency(grandRemaining)}
          </th>
        </tr>
      </tfoot>
    </table>
  `;

  // ----------------------------------------------------------
  // CARD VIEW
  // ----------------------------------------------------------
  if (cardWrap) {
    cardWrap.innerHTML = rows.map(group => {
      const cumulative = group.bulanan
        .slice(0, selectedMonth)
        .reduce((sum, value) => sum + value, 0);

      const percent = group.pagu > 0
        ? cumulative / group.pagu * 100
        : 0;

      return `
        <article class="simbok-recap-card">
          <h4>${simbokEscape(group.nama)}</h4>

          <div class="simbok-recap-card-row">
            <span>Total Pagu</span>
            <strong>${simbokCurrency(group.pagu)}</strong>
          </div>

          <div class="simbok-recap-card-row">
            <span>Total Rencana</span>
            <strong>${simbokCurrency(cumulative)}</strong>
          </div>

          <div class="simbok-recap-card-row">
            <span>Capaian</span>
            <strong>${percent.toFixed(2).replace(".", ",")}%</strong>
          </div>

          <div class="simbok-recap-card-row">
            <span>Sisa Pagu</span>
            <strong>${simbokCurrency(group.pagu - cumulative)}</strong>
          </div>
        </article>
      `;
    }).join("");
  }

  // ----------------------------------------------------------
  // LIMA KARTU RINGKASAN
  // ----------------------------------------------------------
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  setText("simbokRecapSummaryPagu", simbokCurrency(grandPagu));

  setText(
    "simbokRecapSummaryMonthPlan",
    simbokCurrency(grandMonthly[selectedMonth - 1])
  );

  setText(
    "simbokRecapSummaryPlanned",
    simbokCurrency(grandCumulative)
  );

  setText(
    "simbokRecapSummaryPercent",
    `${grandPercent.toFixed(2).replace(".", ",")}%`
  );

  setText(
    "simbokRecapSummaryRemaining",
    simbokCurrency(grandRemaining)
  );

  setText(
    "simbokRecapMonthPlanLabel",
    `Rencana ${monthNames[selectedMonth - 1]}`
  );

  setText(
    "simbokRecapSummaryPeriod",
    `Total Rencana (Jan–${monthNames[selectedMonth - 1]})`
  );

  // Kembalikan pilihan tampilan setelah isi tabel diperbarui.
  simbokSetRecapView(
    typeof simbokRecapCurrentView !== "undefined"
      ? simbokRecapCurrentView
      : "table"
  );
}



/* ============================================================
   SIMBOK — REKAP JUMLAH KEGIATAN
   Satu Detail Menu dihitung satu kali per bulan.
   Rumus: Jumlah Lokasi x Frekuensi.
============================================================ */
function simbokRenderRecapJumlahKegiatan(
  masters,
  year,
  selectedMonth,
  monthNames,
  wrap,
  cardWrap
) {
  const rows = [];

  masters.forEach(master => {
    const poa = simbokPoaData.find(item =>
      String(item.masterId) === String(master.firestoreId) &&
      Number(item.tahunAnggaran) === year
    );

    const monthlyData = poa?.rencanaBulanan || {};
    const bulanan = Array(12).fill(0);

    monthNames.forEach((monthName, monthIndex) => {
      const monthData = monthlyData[monthName];

      if (!monthData) return;

      const actuals = Array.isArray(monthData.rencanaAktual)
        ? monthData.rencanaAktual
        : [];

      /*
       * Ambil satu volume kegiatan dari komponen aktif.
       * Komponen belanja lain tidak dijumlahkan lagi,
       * agar satu Detail Menu tidak dihitung berulang.
       */
      const volume = actuals.find(item =>
        item.digunakan === true &&
        Number(item.jumlahLokasi || 0) > 0 &&
        Number(item.frekuensi || 0) > 0
      );

      if (!volume) return;

      bulanan[monthIndex] =
        Number(volume.jumlahLokasi || 0) *
        Number(volume.frekuensi || 0);
    });

    // Ambil target kegiatan tahunan dari Master Detail Menu.
    // Satu Detail Menu dihitung satu kali, tidak menjumlahkan
    // komponen Transport, Mamin, Snack, dan komponen lainnya.
    const masterComponents = Array.isArray(master.komponenBelanja)
      ? master.komponenBelanja
      : [];

    const masterVolume = masterComponents.find(component =>
      Number(component.jumlahLokasi || 0) > 0 &&
      Number(component.frekuensi || 0) > 0
    );

    const totalTahunan = masterVolume
      ? Number(masterVolume.jumlahLokasi || 0) *
        Number(masterVolume.frekuensi || 0)
      : 0;

    rows.push({
      kodeMenu: master.kodeMenu || "",
      namaMenu: master.namaMenu || "",
      kodeRincian: master.kodeRincianMenu || "",
      namaRincian: master.namaRincianMenu || "",
      kodeDetail: master.kodeDetailMenu || "",
      namaDetail: master.namaDetailMenu || "Tanpa nama",
      totalTahunan,
      bulanan
    });
  });

  // Urutkan berdasarkan Menu, Rincian Menu, dan Detail Menu.
  rows.sort((a, b) =>
    a.kodeMenu.localeCompare(b.kodeMenu, "id") ||
    a.kodeRincian.localeCompare(b.kodeRincian, "id") ||
    a.kodeDetail.localeCompare(b.kodeDetail, "id")
  );

  const grandMonthly = Array(12).fill(0);

  rows.forEach(row => {
    row.bulanan.forEach((value, index) => {
      grandMonthly[index] += value;
    });
  });

  const totalKegiatan = grandMonthly
    .slice(0, selectedMonth)
    .reduce((sum, value) => sum + value, 0);

  const totalBulanTerpilih = grandMonthly[selectedMonth - 1];

  const rataRata = selectedMonth > 0
    ? totalKegiatan / selectedMonth
    : 0;

  const busiestMonthIndex = grandMonthly
    .slice(0, selectedMonth)
    .reduce(
      (bestIndex, value, index, values) =>
        value > values[bestIndex] ? index : bestIndex,
      0
    );

  // ----------------------------------------------------------
  // KARTU RINGKASAN KHUSUS JUMLAH KEGIATAN
  // ----------------------------------------------------------
  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };

  const summaryLabels = document.querySelectorAll(
    ".simbok-recap-summary-card > div > span"
  );

  const labels = [
    "Total Detail Menu",
    `Kegiatan ${monthNames[selectedMonth - 1]}`,
    `Total Kegiatan (Jan–${monthNames[selectedMonth - 1]})`,
    "Rata-rata per Bulan",
    "Bulan Terbanyak"
  ];

  summaryLabels.forEach((element, index) => {
    if (labels[index]) element.textContent = labels[index];
  });

  setText("simbokRecapSummaryPagu", rows.length);
  setText("simbokRecapSummaryMonthPlan", totalBulanTerpilih);
  setText("simbokRecapSummaryPlanned", totalKegiatan);
  setText(
    "simbokRecapSummaryPercent",
    rataRata.toFixed(1).replace(".", ",")
  );
  setText(
    "simbokRecapSummaryRemaining",
    totalKegiatan > 0
      ? `${monthNames[busiestMonthIndex]} (${grandMonthly[busiestMonthIndex]})`
      : "-"
  );

  // ----------------------------------------------------------
  // TABEL JUMLAH KEGIATAN
  // ----------------------------------------------------------  
  const tableRows = rows.map((row, index) => {
    // Target kegiatan selama satu tahun.
    const totalTahunan = Number(row.totalTahunan || 0);

    // Kegiatan yang sudah direncanakan sampai bulan terpilih.
    const totalTerlaksana = row.bulanan
      .slice(0, selectedMonth)
      .reduce((sum, value) => sum + value, 0);

    // Sisa target kegiatan tahunan.
    const sisaKegiatan = totalTahunan - totalTerlaksana;

    return `
      <tr>
        <td class="simbok-recap-sticky-no">${index + 1}</td>

        <td class="simbok-recap-sticky-menu">
          <strong>${simbokEscape(row.namaMenu)}</strong>
          <small>${simbokEscape(row.kodeMenu)}</small>
        </td>

        <td>
          <strong>${simbokEscape(row.namaRincian)}</strong>
          <small>${simbokEscape(row.kodeRincian)}</small>
        </td>

        <td>
          <strong>${simbokEscape(row.namaDetail)}</strong>
          <small>${simbokEscape(row.kodeDetail)}</small>
        </td>

        <!-- Total target kegiatan satu tahun -->
        <td class="simbok-plan-number">
          <strong>${totalTahunan}</strong>
        </td>

        <!-- Jumlah kegiatan per bulan -->
        ${row.bulanan.map((value, monthIndex) => `
          <td class="
            simbok-plan-number
            ${monthIndex + 1 === selectedMonth ? "is-selected-month" : ""}
          ">
            ${value > 0 ? value : "-"}
          </td>
        `).join("")}

        <!-- Total kegiatan sampai bulan terpilih -->
        <td class="simbok-plan-number simbok-recap-total">
          <strong>${totalTerlaksana}</strong>
        </td>

        <!-- Sisa target kegiatan tahunan -->
        <td class="simbok-plan-number simbok-recap-remaining">
          <strong>${sisaKegiatan}</strong>
        </td>
      </tr>
    `;
  }).join("");
  
  const grandTotalTahunan = rows.reduce(
    (sum, row) => sum + row.totalTahunan,
    0
  );

  const grandTotalTerlaksana = grandMonthly
    .slice(0, selectedMonth)
    .reduce((sum, value) => sum + value, 0);

  const grandSisaKegiatan =
    grandTotalTahunan - grandTotalTerlaksana;

  wrap.innerHTML = `
    <table class="simbok-plan-table simbok-recap-table simbok-recap-activity-table">
      <colgroup>
        <col style="width: 32px;">
        <col style="width: 190px;">
        <col style="width: 420px;">
        <col style="width: 420px;">
        <col style="width: 70px;">

        ${monthNames.map(() => `
          <col style="width: 58px;">
        `).join("")}

        <col style="width: 80px;">
        <col style="width: 70px;">
      </colgroup>

      <thead>
        <tr>
          <th rowspan="2" class="simbok-recap-sticky-no">No</th>
          <th rowspan="2" class="simbok-recap-sticky-menu">Menu</th>
          <th rowspan="2">Rincian Menu</th>
          <th rowspan="2">Detail Menu</th>

          <th rowspan="2">
            Total Kegiatan<br>
            1 Tahun
          </th>

          <th colspan="12">Jumlah Kegiatan per Bulan</th>

          <th rowspan="2">
            Total Terlaksana<br>
            (Jan–${monthNames[selectedMonth - 1]})
          </th>

          <th rowspan="2">Sisa Kegiatan</th>
        </tr>

        <tr>
          ${monthNames.map((month, index) => `
            <th class="${index + 1 === selectedMonth ? "is-selected-month" : ""}">
              ${month.slice(0, 3)}
            </th>
          `).join("")}
        </tr>
      </thead>

      <tbody>
        ${tableRows || `
          <tr>
            <td colspan="19">
              Belum ada data kegiatan yang tersimpan pada POA tahun ${year}.
            </td>
          </tr>
        `}
      </tbody>

      <tfoot>
        <tr>
          <th colspan="4">TOTAL KESELURUHAN</th>

          <th class="simbok-plan-number">
            ${grandTotalTahunan}
          </th>

          ${grandMonthly.map((value, index) => `
            <th class="
              simbok-plan-number
              ${index + 1 === selectedMonth ? "is-selected-month" : ""}
            ">
              ${value || "-"}
            </th>
          `).join("")}

          <th class="simbok-plan-number">
            ${grandTotalTerlaksana}
          </th>

          <th class="simbok-plan-number">
            ${grandSisaKegiatan}
          </th>
        </tr>
      </tfoot>
    </table>
  `;


  // ----------------------------------------------------------
  // CARD VIEW
  // ----------------------------------------------------------
  if (cardWrap) {
    cardWrap.innerHTML = rows.map(row => {
      const total = row.bulanan
        .slice(0, selectedMonth)
        .reduce((sum, value) => sum + value, 0);

      return `
        <article class="simbok-recap-card">
          <h4>${simbokEscape(row.namaDetail)}</h4>

          <div class="simbok-recap-card-row">
            <span>Menu</span>
            <strong>${simbokEscape(row.namaMenu)}</strong>
          </div>

          <div class="simbok-recap-card-row">
            <span>Rincian Menu</span>
            <strong>${simbokEscape(row.namaRincian)}</strong>
          </div>

          <div class="simbok-recap-card-row">
            <span>Total Kegiatan</span>
            <strong>${total} kegiatan</strong>
          </div>

          <div class="simbok-recap-card-row">
            <span>${monthNames[selectedMonth - 1]}</span>
            <strong>${row.bulanan[selectedMonth - 1]} kegiatan</strong>
          </div>
        </article>
      `;
    }).join("");
  }

  // Perbarui judul dan tampilan.
  setText(
    "simbokRecapSummaryPeriod",
    `Total Kegiatan (Jan–${monthNames[selectedMonth - 1]})`
  );

  simbokSetRecapView(simbokRecapCurrentView || "table");
}


/* ============================================================
   SIMBOK — PENGATUR TAMPILAN REKAP RENCANA
============================================================ */
function simbokSetRecapView(view) {
  const tableWrap = document.getElementById("simbokBudgetRecap");
  const cardWrap = document.getElementById("simbokBudgetRecapCards");
  const tableButton = document.getElementById("simbokRecapTableView");
  const cardButton = document.getElementById("simbokRecapCardView");

  if (!tableWrap || !cardWrap) return;

  const showTable = view !== "card";

  tableWrap.hidden = !showTable;
  cardWrap.hidden = showTable;

  tableButton?.classList.toggle("is-active", showTable);
  cardButton?.classList.toggle("is-active", !showTable);

  tableButton?.setAttribute("aria-pressed", String(showTable));
  cardButton?.setAttribute("aria-pressed", String(!showTable));

  // Simpan pilihan tampilan selama halaman aktif.
  simbokRecapCurrentView = showTable ? "table" : "card";
}



/* ======================================================
   SIMBOK — RINGKASAN DAN STATISTIK
====================================================== */

/* Memperbarui seluruh kartu ringkasan berdasarkan tahun terpilih. */
function simbokUpdateSummary() {
  const masterYear = Number(
    document.getElementById("simbokPlanYearMaster")?.value || 2027
  );
  const monthlyYear = Number(
    document.getElementById("simbokPlanYearMonthly")?.value || 2027
  );
  const recapYear = Number(
    document.getElementById("simbokPlanYearRecap")?.value || 2027
  );
  
  // Mengambil seluruh master berdasarkan tahun anggaran.
  const masterList = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === masterYear
  );

  // Mengambil pilihan filter menu pada Tab Master Detail Menu.
  const selectedMasterMenu =
    document.getElementById("simbokMasterMenuFilter")?.value || "";

  // Jika menu dipilih, perhitungan Total Pagu hanya menggunakan
  // Detail Menu yang termasuk dalam menu tersebut.
  // Jika Semua Menu dipilih, seluruh master tetap dihitung.
  const masterPaguList = selectedMasterMenu
    ? masterList.filter(master =>
        master.kodeMenu === selectedMasterMenu
      )
    : masterList;

  const monthlyList = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === monthlyYear
  );
  const recapList = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === recapYear
  );

  const sumPagu = list => list.reduce(
    (sum, master) => sum + Number(master.totalPagu || 0),
    0
  );

  // Total Pagu mengikuti filter menu, tanpa mengubah KPI lainnya.
  const masterPagu = sumPagu(masterPaguList);
  const monthlyPagu = sumPagu(monthlyList);
  const recapPagu = sumPagu(recapList);

  const masterComponents = masterList.reduce(
    (sum, master) => sum + master.komponenBelanja.length,
    0
  );

  let totalYearPlan = 0;
  let selectedMonthPlan = 0;
  const selectedMonth = Number(
    document.getElementById("simbokPlanMonth")?.value || 1
  );

  Object.entries(simbokMonthlyPlans).forEach(([key, allocation]) => {
    const [masterId, year, month] = key.split("-").map(Number);
    const total = Object.values(allocation).reduce(
      (sum, value) => sum + Number(value || 0),
      0
    );

    if (year === monthlyYear) {
      totalYearPlan += total;
      if (month === selectedMonth) {
        selectedMonthPlan += total;
      }
    }
  });
  
  // Ringkasan Rekap Rencana mengikuti bulan yang dipilih.
  const recapMonth = Number(
    document.getElementById("simbokPlanMonthRecap")?.value || 1
  );

  let recapPlan = 0;
  let recapMonthPlan = 0;

  Object.entries(simbokMonthlyPlans).forEach(([key, allocation]) => {
    const [, storedYear, storedMonth] = key.split("-").map(Number);

    if (storedYear !== recapYear) return;

    const total = Object.values(allocation || {}).reduce(
      (sum, value) => sum + Number(value || 0),
      0
    );

    if (storedMonth <= recapMonth) {
      recapPlan += total;
    }

    if (storedMonth === recapMonth) {
      recapMonthPlan += total;
    }
  });

  const recapRemaining = recapPagu - recapPlan;
  const recapPercent = recapPagu > 0
    ? recapPlan / recapPagu * 100
    : 0;

  document.getElementById("simbokMasterSummaryPagu").textContent =
    simbokCurrency(masterPagu);
  // Hitung Menu dan Rincian Menu unik agar satu menu yang memiliki
  // banyak detail tidak dihitung berulang pada ringkasan.
  const uniqueMenuCount = new Set(
    masterList
      .map(master => String(master.namaMenu || "").trim())
      .filter(Boolean)
  ).size;

  const uniqueRincianCount = new Set(
    masterList
      .map(master => String(master.namaRincianMenu || "").trim())
      .filter(Boolean)
  ).size;

  document.getElementById("simbokMasterSummaryMenuRincian").textContent =
    `${uniqueMenuCount}/${uniqueRincianCount}`;

  document.getElementById("simbokMasterSummaryCount").textContent =
    new Intl.NumberFormat("id-ID").format(masterList.length);

  document.getElementById("simbokMasterSummaryComponents").textContent =
    new Intl.NumberFormat("id-ID").format(masterComponents);

  document.getElementById("simbokMonthlySummaryPagu").textContent =
    simbokCurrency(monthlyPagu);
  document.getElementById("simbokMonthlySummaryPlan").textContent =
    simbokCurrency(selectedMonthPlan);
  document.getElementById("simbokMonthlySummaryRemaining").textContent =
    simbokCurrency(monthlyPagu - totalYearPlan);

  // Ringkasan Rekap Rencana.
  // Elemen diperiksa terlebih dahulu karena bisa tidak tersedia
  // pada halaman atau tampilan yang sedang aktif.
  const recapSummaryPagu = document.getElementById("simbokRecapSummaryPagu");
  const recapSummaryMonthPlan = document.getElementById("simbokRecapSummaryMonthPlan");
  const recapSummaryPlanned = document.getElementById("simbokRecapSummaryPlanned");
  const recapSummaryRemaining = document.getElementById("simbokRecapSummaryRemaining");
  const recapSummaryPercent = document.getElementById("simbokRecapSummaryPercent");

  if (recapSummaryPagu) {
    recapSummaryPagu.textContent = simbokCurrency(recapPagu);
  }

  if (recapSummaryMonthPlan) {
    recapSummaryMonthPlan.textContent = simbokCurrency(recapMonthPlan);
  }

  if (recapSummaryPlanned) {
    recapSummaryPlanned.textContent = simbokCurrency(recapPlan);
  }

  if (recapSummaryRemaining) {
    recapSummaryRemaining.textContent = simbokCurrency(recapRemaining);
  }

  if (recapSummaryPercent) {
    recapSummaryPercent.textContent =
      `${recapPercent.toFixed(2).replace(".", ",")}%`;
  }

  const recapMonthNames = [
    "Januari", "Februari", "Maret", "April",
    "Mei", "Juni", "Juli", "Agustus",
    "September", "Oktober", "November", "Desember"
  ];

  const monthLabel = recapMonthNames[recapMonth - 1];

  const recapPeriod = document.getElementById(
    "simbokRecapSummaryPeriod"
  );

  if (recapPeriod) {
    recapPeriod.textContent = `Akumulasi Januari–${monthLabel}`;
  }

  const recapMonthLabel = document.getElementById(
    "simbokRecapMonthPlanLabel"
  );

  if (recapMonthLabel) {
    recapMonthLabel.textContent = `Rencana ${monthLabel}`;
  }
}


/* ======================================================
   SIMBOK — RENCANA PENGGUNAAN DANA
====================================================== */

/* Helper pembentuk ID dokumen */
function simbokGetRPDDocumentId(master) {
  return `RPD_${master.tahunAnggaran}_${master.kodeDetailMenu}`;
}

/* Memuat data RPD dengan cache agar tidak membaca Firestore berulang. */
async function simbokLoadRPD(forceRefresh = false) {

  // Gunakan cache jika data sudah pernah berhasil dimuat.
  if (!forceRefresh && simbokRPDLoaded) {
    return simbokRPDData;
  }

  // Gunakan proses pemuatan yang sedang berjalan jika ada.
  if (simbokRPDLoadPromise) {
    return simbokRPDLoadPromise;
  }

  simbokRPDLoadPromise = (async () => {
    try {
      // Log proses refresh RPD.
      console.log(
        "[simBOK] FIRESTORE FETCH: simbok_rpd",
        { forceRefresh }
      );

      const records = await simbokGetCollection("simbok_rpd");

      console.log(
        `[simBOK] FIRESTORE SUCCESS: simbok_rpd (${records.length} dokumen)`
      );

      simbokRPDData = records.map(item => ({
        ...item,
        tahunAnggaran: Number(item.tahunAnggaran || 0),
        totalRPD: Number(item.totalRPD || 0),
        komponenRPD: Array.isArray(item.komponenRPD)
          ? item.komponenRPD
          : []
      }));

      // Tetap dianggap berhasil meskipun koleksi kosong.
      simbokRPDLoaded = true;

      return simbokRPDData;

    } catch (error) {
      console.error("Gagal memuat data RPD:", error);
      simbokRPDLoaded = false;
      throw error;

    } finally {
      // Kosongkan Promise agar pemuatan berikutnya dapat dilakukan.
      simbokRPDLoadPromise = null;
    }
  })();

  return simbokRPDLoadPromise;
}


/* ======================================================
   SIMBOK RPD — SIMPAN KE FIRESTORE
====================================================== */
async function simbokSaveRPD(event) {
  event.preventDefault();

  const modal = document.getElementById("simbokRpdModal");
  const saveButton = document.getElementById("simbokSaveRpd");
  const master = simbokRpdEditingMaster;

  // Validasi akses.
  if (
    !master ||
    modal?.dataset.mode !== "edit" ||
    !simbokCanManageRPD(master)
  ) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Akses Ditolak",
      message: "Anda tidak memiliki akses untuk menyimpan RPD."
    });
    return;
  }

  if (saveButton?.disabled) return;

  const totalPagu = Number(master.totalPagu || 0);
  const totalRPD = simbokCalculateDraftRPD();

  const componentOverages = simbokGetRPDComponentOverages();

  if (componentOverages.length) {
    const detailKelebihan = componentOverages
      .map(component =>
        `• ${component.nama}: kelebihan ${simbokCurrency(component.kelebihan)}`
      )
      .join("\n");

    await simbokShowFeedbackModal({
      type: "error",
      title: "Pagu Komponen Belanja Terlampaui",
      message:
        "RPD tidak dapat disimpan karena terdapat komponen yang melebihi pagunya:\n\n" +
        detailKelebihan
    });

    return;
  }

  if (totalRPD > totalPagu) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Melebihi Total Pagu",
      message: "Total RPD melebihi Total Pagu."
    });

    return;
  }

  if (totalRPD > totalPagu) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Melebihi Total Pagu",
      message: "Total RPD melebihi Total Pagu."
    });
    return;
  }
  
  /* ======================================================
     VALIDASI WAJIB TARGET PROGRAM RPD
  ====================================================== */
  const targetUraianInput = document.getElementById(
    "simbokRpdTargetUraian"
  );

  const targetJumlahInput = document.getElementById(
    "simbokRpdTargetJumlah"
  );

  const targetSatuanInput = document.getElementById(
    "simbokRpdTargetSatuan"
  );

  const targetUraian = targetUraianInput?.value.trim() || "";
  const targetJumlahValue = targetJumlahInput?.value.trim() || "";
  const targetSatuan = targetSatuanInput?.value.trim() || "";

  // Uraian wajib diisi.
  if (!targetUraian) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Indikator Output Kegiatan Belum Lengkap",
      message: "Uraian Indikator Output wajib diisi."
    });
    targetUraianInput?.focus();
    return;
  }

  // Jumlah wajib diisi dan harus lebih dari nol.
  if (
    targetJumlahValue === "" ||
    !Number.isFinite(Number(targetJumlahValue)) ||
    Number(targetJumlahValue) <= 0 ||
    !targetJumlahInput?.checkValidity()
  ) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Jumlah Target Tidak Valid",
      message: "Jumlah Target Program wajib diisi dan harus lebih dari 0."
    });
    targetJumlahInput?.focus();
    return;
  }

  // Satuan wajib dipilih.
  if (!targetSatuan) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Satuan Belum Dipilih",
      message: "Satuan Target Program wajib dipilih."
    });
    targetSatuanInput?.focus();
    return;
  }

  /* ======================================================
     LANJUTKAN PROSES PENYIMPANAN
  ====================================================== */
  const session = simbokGetSessionUser();

  const rpdId = simbokGetRPDDocumentId(master);
  const existingRPD = simbokRPDData.find(
    item => item.id === rpdId
  );

  const nowActor = {
    nip: String(session.nip || ""),
    nama: String(session.nama || ""),
    role: String(session.role || "")
  };

  // Bentuk data 12 bulan untuk setiap komponen.
  const komponenRPD = simbokRpdDraftComponents.map(component => {
    const bulan = {};

    SIMBOK_RPD_MONTHS.forEach(namaBulan => {
      const data = component.bulan?.[namaBulan] || {};

      bulan[namaBulan] = {
        digunakan: data.digunakan === true,
        jumlahLokasi: Number(data.jumlahLokasi || 0),
        frekuensi: Number(data.frekuensi || 0),
        hargaSatuan: Number(data.hargaSatuan || 0),
        // Komponen yang tidak digunakan tidak boleh membawa nilai anggaran.
        jumlah: data.digunakan === true
          ? Number(data.jumlah || 0)
          : 0,

        // Dipertahankan untuk kompatibilitas data lama.
        locked: data.locked === true
      };
    });

    return {
      ...component,
      bulan
    };
  });

  // Status kunci bulan disiapkan pada dokumen RPD yang sama.
  const statusBulan = existingRPD?.statusBulan || {};

  SIMBOK_RPD_MONTHS.forEach(namaBulan => {
    if (!statusBulan[namaBulan]) {
      statusBulan[namaBulan] = {
        locked: false
      };
    }
  });

  const payload = {
    tahunAnggaran: Number(master.tahunAnggaran),
    kodeDetailMenu: master.kodeDetailMenu,
    namaDetailMenu: master.namaDetailMenu,
    kodeMenu: master.kodeMenu,
    namaMenu: master.namaMenu,
    kodeRincianMenu: master.kodeRincianMenu,
    namaRincianMenu: master.namaRincianMenu,

    namaPemegangProgram: master.namaPemegangProgram,
    nipPemegangProgram: master.nipPemegangProgram,
    statusKepegawaianPemegangProgram:
      master.statusKepegawaianPemegangProgram ||
      simbokGetStatusPemegangProgram(master),

    totalPagu,
    totalRPD,

    targetProgram: {
      uraian: targetUraian,
      jumlah: targetJumlahValue === ""
        ? null
        : Number(targetJumlahValue),
      satuan: targetSatuan
    },

    komponenRPD,
    statusBulan,

    updatedAt: serverTimestamp(),
    updatedBy: nowActor
  };

  if (!existingRPD) {
    payload.createdAt = serverTimestamp();
    payload.createdBy = nowActor;
  }

  try {
    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = "Menyimpan...";
    }

    await setDoc(
      doc(
        smartofficeFirestore,
        "simbok_rpd",
        rpdId
      ),
      payload,
      { merge: true }
    );

    // Perbarui cache RPD setelah penyimpanan berhasil.
    const updatedRPD = {
      ...existingRPD,
      ...payload,
      id: rpdId
    };

    const existingIndex = simbokRPDData.findIndex(
      item => item.id === rpdId
    );

    if (existingIndex >= 0) {
      simbokRPDData[existingIndex] = updatedRPD;
    } else {
      simbokRPDData.push(updatedRPD);
    }

    simbokRPDLoaded = true;

    await simbokShowFeedbackModal({
      type: "success",
      title: "RPD Berhasil Disimpan",
      message: existingRPD
        ? "Perubahan RPD berhasil disimpan."
        : "RPD berhasil dibuat dan disimpan."
    });

    simbokCloseRPDModal();
    await simbokRenderRPD();

  } catch (error) {
    console.error("Gagal menyimpan RPD:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Menyimpan RPD",
      message: "RPD gagal disimpan ke Firestore. Periksa koneksi dan izin akses."
    });

  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = existingRPD
        ? "Simpan Perubahan"
        : "Simpan RPD";
    }
  }
}


/* ======================================================
   HITUNG TOTAL RPD PER DETAIL MENU
====================================================== */
/* Menghitung total RPD berdasarkan komponen dan bulan yang digunakan. */
function simbokCalculateTotalRPD(rpd) {
  if (!rpd || !Array.isArray(rpd.komponenRPD)) return 0;

  return rpd.komponenRPD.reduce((total, komponen) => {
    const bulan = komponen.bulan || {};

    const totalKomponen = Object.values(bulan).reduce(
      (sum, dataBulan) => {
        // Abaikan nilai bulan yang sudah tidak dicentang.
        if (dataBulan?.digunakan !== true) return sum;

        return sum + Number(dataBulan.jumlah || 0);
      },
      0
    );

    return total + totalKomponen;
  }, 0);
}

/* Membentuk indikator status RPD Januari sampai Desember pada kartu. */
function simbokRenderRPDMonthIndicators(rpd) {
  const months = SIMBOK_RPD_MONTHS;

  // Memeriksa apakah setiap bulan memiliki komponen RPD yang digunakan.
  const monthlyStatus = months.map(name => {
    const exists = Boolean(
      rpd?.komponenRPD?.some(component =>
        component.bulan?.[name]?.digunakan === true
      )
    );

    return { name, exists };
  });

  // Menghitung jumlah bulan yang sudah memiliki RPD.
  const completed = monthlyStatus.filter(item => item.exists).length;

  return `
    <section class="simbok-rpd-month-section">

      <!-- Judul dan ringkasan status bulan -->
      <div class="simbok-rpd-month-heading">
        <strong>Status RPD per Bulan</strong>
        <span>${completed}/12 bulan terisi</span>
      </div>

      <!-- Indikator status Januari sampai Desember -->
      <div class="simbok-rpd-month-status">
        ${monthlyStatus.map(item => `
          <div
            class="simbok-rpd-month-chip ${item.exists ? "is-filled" : "is-empty"}"
            title="${item.name}: ${item.exists ? "Sudah diisi" : "Belum diisi"}"
          >
            <span>${item.name.slice(0, 3)}</span>

            <!-- Ikon menggunakan karakter langsung -->
            <span class="simbok-rpd-month-icon">
              ${item.exists ? "✓" : "+"}
            </span>
          </div>
        `).join("")}
      </div>

      <!-- Legenda status -->
      <div class="simbok-rpd-month-legend">
        <span>
          <b class="simbok-rpd-legend-check">✓</b>
          Sudah Direncanakan
        </span>

        <span>
          <b class="simbok-rpd-legend-plus">+</b>
          Belum Direncanakan
        </span>
      </div>

    </section>
  `;
}


/* ======================================================
   SIMBOK — RENDER DAFTAR RPD
   CSS DAN STRUKTUR KARTU MANDIRI
====================================================== */

async function simbokRenderRPD() {
  const wrap = document.getElementById("simbokRpdCardList");
  const count = document.getElementById("simbokRpdCount");
  const searchInput = document.getElementById("simbokRpdSearch");
  const yearSelect = document.getElementById("simbokPlanYearRpd");
  const menuFilter = document.getElementById("simbokRpdMenuFilter");
  const selectedMenu = String(menuFilter?.value || "");

  if (!wrap || !count || !yearSelect) return;

  const year = Number(yearSelect.value || 2027);
  const search = String(searchInput?.value || "")
    .trim()
    .toLowerCase();

  wrap.innerHTML = `
    <div class="simbok-plan-empty">
      Memuat daftar RPD...
    </div>
  `;

  try {
    if (!simbokRPDLoaded) {
      await simbokLoadRPD();
    }

    const yearMasters = simbokMasters.filter(master =>
      Number(master.tahunAnggaran) === year
    );

    // ======================================================
    // RINGKASAN ANGGARAN RPD BERDASARKAN TAHUN
    // ======================================================

    const ringkasanPagu = yearMasters.reduce(
      (total, master) =>
        total + Number(master.totalPagu || 0),
      0
    );

    const ringkasanRPD = simbokGetRingkasanRPD(year);

    const ringkasanPersentase = ringkasanPagu > 0
      ? (ringkasanRPD / ringkasanPagu) * 100
      : 0;

    const ringkasanSisa = ringkasanPagu - ringkasanRPD;

    // Tampilkan ringkasan.
    document.getElementById("simbokRpdOverviewYear").textContent =
      `Tahun Anggaran: ${year}`;

    document.getElementById("simbokRpdOverviewPagu").textContent =
      simbokCurrency(ringkasanPagu);

    document.getElementById("simbokRpdOverviewTotal").textContent =
      simbokCurrency(ringkasanRPD);

    // Format persentase maksimal dua desimal, tanpa nol tambahan.
    document.getElementById("simbokRpdOverviewPercent").textContent =
      `${ringkasanPersentase.toLocaleString("id-ID", {
        maximumFractionDigits: 2
      })}%`;

    document.getElementById("simbokRpdOverviewSisa").textContent =
      simbokCurrency(ringkasanSisa);

    const filtered = yearMasters.filter(master => {
      const searchable = [
        master.kodeDetailMenu,
        master.namaDetailMenu,
        master.namaMenu,
        master.namaRincianMenu,
        master.namaPemegangProgram,
        master.nipPemegangProgram
      ].join(" ").toLowerCase();

      const matchSearch = searchable.includes(search);

      const matchMenu = !selectedMenu ||
        String(master.kodeMenu || "") === selectedMenu;

      return matchSearch && matchMenu;
    });

    count.textContent = `${yearMasters.length} detail menu`;

    if (!filtered.length) {
      wrap.innerHTML = `
        <div class="simbok-rpd-empty">
          <span class="simbok-rpd-empty-icon">⌕</span>
          <strong>
            ${yearMasters.length
              ? "Data tidak ditemukan"
              : "Belum ada Detail Menu"}
          </strong>
          <p>
            ${yearMasters.length
              ? "Coba ubah kata pencarian."
              : `Belum ada Detail Menu untuk Tahun Anggaran ${year}.`}
          </p>
        </div>
      `;

      return;
    }

    const bulan = [
      "Januari", "Februari", "Maret", "April",
      "Mei", "Juni", "Juli", "Agustus",
      "September", "Oktober", "November", "Desember"
    ];

    wrap.innerHTML = filtered.map(master => {

      // Identitas pemegang program.
      const statusKepegawaian =
        simbokGetStatusPemegangProgram(master);

      const labelIdentitas =
        simbokGetLabelIdentitas(statusKepegawaian);

      const rpdId = simbokGetRPDDocumentId(master);

      const rpd = simbokRPDData.find(item =>
        item.id === rpdId
      );

      const komponen = rpd?.komponenRPD || [];

      const komponenTerpilih = komponen.filter(item =>
        item.digunakan !== false
      );

      const totalPagu = Number(master.totalPagu || 0);

      const totalRPD = rpd
        ? simbokCalculateTotalRPD(rpd)
        : 0;

      const sisaAnggaran = totalPagu - totalRPD;

      // Menghitung persentase penggunaan pagu.
      const persentaseRPD = totalPagu > 0
        ? (totalRPD / totalPagu) * 100
        : 0;

      // Menentukan warna persentase.
      const kelasPersentase = totalPagu <= 0
        ? "is-neutral"
        : persentaseRPD < 30 || persentaseRPD > 100
          ? "is-danger"
          : persentaseRPD < 80
            ? "is-warning"
            : "is-success";

      // Format persentase maksimal dua desimal, tanpa nol tambahan.
      const teksPersentase = totalPagu > 0
        ? `${persentaseRPD.toLocaleString("id-ID", {
            maximumFractionDigits: 2
          })}%`
        : "–";

      // Progress bar maksimal 100%.
      const lebarProgress = Math.min(
        Math.max(persentaseRPD, 0),
        100
      );

      // Menghitung jumlah bulan yang dikunci SUPERADMIN.
      const statusBulan = rpd?.statusBulan || {};

      const bulanTerkunci = bulan.filter(namaBulan =>
        statusBulan[namaBulan]?.locked === true
      ).length;

      const statusRPD = !rpd
        ? "Belum dibuat"
        : totalRPD > totalPagu
          ? "Melebihi Pagu"
          : totalRPD > 0
            ? "Sudah diisi"
            : "Belum diisi";

      const canManage = simbokCanManageRPD(master);

      return `
        <article class="simbok-rpd-card">

          <!-- IDENTITAS KARTU -->
          <div class="simbok-rpd-card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="m12 3 9 5-9 5-9-5 9-5z"/>
              <path d="m3 12 9 5 9-5"/>
              <path d="m3 16 9 5 9-5"/>
            </svg>
          </div>

          <!-- INFORMASI DETAIL MENU -->
          <div class="simbok-rpd-card-content">

            <div class="simbok-rpd-card-heading">
              <h4>
                ${simbokEscape(master.namaDetailMenu || "-")}
              </h4>

              <span class="simbok-rpd-year-badge">
                TA ${simbokEscape(master.tahunAnggaran)}
              </span>
            </div>
            
            <div class="simbok-rpd-info-list">

              <!-- MENU -->
              <div class="simbok-rpd-info-row">
                <span class="simbok-rpd-info-icon">
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                </span>
                <span class="simbok-rpd-info-label">Menu </span>
                <strong>${simbokEscape(master.namaMenu || "-")}</strong>
              </div>

              <!-- RINCIAN MENU -->
              <div class="simbok-rpd-info-row">
                <span class="simbok-rpd-info-icon">
                  <svg viewBox="0 0 24 24">
                    <path d="M9 6h11M9 12h11M9 18h11"/>
                    <circle cx="4" cy="6" r="1"/>
                    <circle cx="4" cy="12" r="1"/>
                    <circle cx="4" cy="18" r="1"/>
                  </svg>
                </span>
                <span class="simbok-rpd-info-label">Rincian Menu </span>
                <strong>${simbokEscape(master.namaRincianMenu || "-")}</strong>
              </div>

              <!-- PEMEGANG PROGRAM -->
              <div class="simbok-rpd-info-row">
                <span class="simbok-rpd-info-icon">
                  <svg viewBox="0 0 24 24">
                    <circle cx="12" cy="8" r="4"/>
                    <path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7"/>
                  </svg>
                </span>
                <span class="simbok-rpd-info-label">PJ Kegiatan </span>

                <div class="simbok-rpd-holder">
                  <strong>${simbokEscape(master.namaPemegangProgram || "-")}</strong>
                  <span class="simbok-rpd-holder-nip">
                    <b>${labelIdentitas} :</b>
                    ${simbokEscape(master.nipPemegangProgram || "-")}
                  </span>
                </div>
              </div>

            </div>

            <!-- KODE DAN KOMPONEN -->
            <div class="simbok-rpd-card-footer">

              <div class="simbok-rpd-code">
                <span class="simbok-rpd-code-label">
                  <svg viewBox="0 0 24 24">
                    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/>
                    <circle cx="8" cy="8" r="1.5"/>
                  </svg>
                  Kode Detail Menu
                </span>

                <strong>${simbokEscape(master.kodeDetailMenu || "-")}</strong>
              </div>

              <div class="simbok-rpd-components">

                <div class="simbok-rpd-components-heading">
                  <svg viewBox="0 0 24 24">
                    <path d="m12 3 9 5-9 5-9-5 9-5z"/>
                    <path d="m3 12 9 5 9-5"/>
                    <path d="m3 16 9 5 9-5"/>
                  </svg>

                  <strong>
                    ${komponenTerpilih.length} Komponen
                  </strong>
                </div>

                <div class="simbok-rpd-component-chips">
                  ${
                    komponenTerpilih.length
                      ? komponenTerpilih.map(item => `
                          <span class="simbok-rpd-component-chip">
                            ${simbokEscape(item.jenisBelanja || item.kodeRekeningBelanja || "Komponen")}
                          </span>
                        `).join("")
                      : `<span class="simbok-rpd-component-empty">Belum ada komponen dipilih</span>`
                  }
                </div>

                <div class="simbok-rpd-locked-info">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="4" y="10" width="16" height="11" rx="2"/>
                    <path d="M8 10V7a4 4 0 0 1 8 0v3"/>
                    <path d="M12 14v3"/>
                  </svg>

                  <span>
                    Bulan terkunci: <strong>${bulanTerkunci} / 12</strong>
                  </span>
                </div>

              </div>

            </div>
            
            <!-- STATUS RPD JANUARI - DESEMBER -->
            ${simbokRenderRPDMonthIndicators(rpd)}

          </div>

          <!-- RINGKASAN ANGGARAN -->
          <aside class="simbok-rpd-card-side">
            
            <div class="simbok-rpd-budget">

              <div class="simbok-rpd-budget-item">
                <div class="simbok-rpd-budget-heading">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="6" width="18" height="14" rx="2"/>
                    <path d="M3 10h18M7 15h3"/>
                    <path d="M7 3h10"/>
                  </svg>
                  <span>Total Pagu</span>
                </div>
                <strong>${simbokCurrency(totalPagu)}</strong>
              </div>

              <div class="simbok-rpd-budget-item">
                <div class="simbok-rpd-budget-heading">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="4" y="3" width="16" height="18" rx="2"/>
                    <path d="M8 8h8M8 12h8M8 16h5"/>
                  </svg>
                  <span>Total RPD</span>
                </div>
                <strong>${simbokCurrency(totalRPD)}</strong>
              </div>

              <div class="simbok-rpd-usage ${kelasPersentase}">

                <div class="simbok-rpd-usage-heading">
                  <span>Persentase RPD</span>
                  <strong>${teksPersentase}</strong>
                </div>

                ${
                  totalPagu > 0
                    ? `
                      <div class="simbok-rpd-progress">
                        <div
                          class="simbok-rpd-progress-bar"
                          style="width: ${lebarProgress}%"
                        ></div>
                      </div>
                    `
                    : ""
                }

              </div>

              <div class="simbok-rpd-budget-item">
                <div class="simbok-rpd-budget-heading">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9"/>
                    <path d="M8 12h8M12 8v8"/>
                  </svg>
                  <span>Sisa Anggaran</span>
                </div>
                <strong>${simbokCurrency(sisaAnggaran)}</strong>
              </div>

              <span class="simbok-rpd-status ${
                totalRPD > totalPagu
                  ? "is-warning"
                  : rpd && totalRPD > 0
                    ? "is-filled"
                    : ""
              }">
                ${statusRPD}
              </span>

            </div>

            <!-- AKSI RPD -->            
            <div class="simbok-rpd-actions">

              ${canManage ? `
                <button
                  type="button"
                  class="simbok-rpd-edit-button"
                  data-rpd-edit="${simbokEscape(rpdId)}"
                  title="${rpd ? "Edit RPD" : "Buat RPD"}"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m14 5 5 5M4 20l4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16z"/>
                  </svg>
                  <span>${rpd ? "Edit RPD" : "Buat RPD"}</span>
                </button>
              ` : ""}

              <button
                type="button"
                class="simbok-rpd-view-button"
                data-rpd-view="${simbokEscape(rpdId)}"
                title="Lihat detail RPD (hanya baca)"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
                <span>Lihat Detail</span>
              </button>
            </div>

          </aside>

        </article>
      `;
    }).join("");

  } catch (error) {
    console.error("Gagal menampilkan daftar RPD:", error);

    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Gagal memuat data RPD. Silakan coba kembali.
      </div>
    `;
  }
}


// ======================================================
// HITUNG RINGKASAN RPD BERDASARKAN TAHUN DAN BULAN
// ======================================================
function simbokGetRingkasanRPD(year, month = 0) {
  const yearMasters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === Number(year)
  );

  return yearMasters.reduce((total, master) => {
    const rpdId = simbokGetRPDDocumentId(master);

    const rpd = simbokRPDData.find(item =>
      item.id === rpdId
    );

    if (!rpd) return total;

    // Semua bulan: gunakan perhitungan total RPD.
    if (!month) {
      return total + simbokCalculateTotalRPD(rpd);
    }

    // Hitung bulan tertentu hanya jika masih digunakan.
    const namaBulan = SIMBOK_RPD_MONTHS[month - 1];

    const totalBulan = (rpd.komponenRPD || []).reduce(
      (subtotal, komponen) => {
        const dataBulan = komponen.bulan?.[namaBulan];

        // Abaikan bulan yang tidak dicentang.
        if (dataBulan?.digunakan !== true) {
          return subtotal;
        }

        return subtotal + Number(dataBulan.jumlah || 0);
      },
      0
    );

    return total + totalBulan;
  }, 0);
}



// ======================================================
// DASHBOARD — GRAFIK RPD BULANAN DAN KUMULATIF
// ======================================================
function simbokDashboardRenderRPDChart(tahun, totalPagu) {
  const container = document.getElementById("simbokDashboardRpdChart");

  if (!container) return;

  // Pastikan data RPD sudah tersedia di cache.
  if (!simbokRPDLoaded) {
    container.innerHTML = `
      <div class="text-muted">Memuat data RPD...</div>
    `;
    return;
  }

  // Ambil total RPD setiap bulan berdasarkan tahun.
  const dataBulanan = SIMBOK_RPD_MONTHS.map((namaBulan, index) => {
    return {
      bulan: namaBulan,
      total: simbokGetRingkasanRPD(tahun, index + 1)
    };
  });

  // Hitung nilai tertinggi untuk skala grafik batang.
  const nilaiMaksimum = Math.max(
    ...dataBulanan.map(item => item.total),
    1
  );

  // Hitung persentase kumulatif terhadap total pagu.
  let akumulasi = 0;

  const dataKumulatif = dataBulanan.map(item => {
    akumulasi += item.total;

    return totalPagu > 0
      ? (akumulasi / totalPagu) * 100
      : 0;
  });

  // Format nominal rupiah.
  const formatRupiah = angka =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(angka);

  // Ukuran area grafik SVG.
  const lebar = 720;
  const tinggi = 230;
  const kiri = 48;
  const kanan = 18;
  const atas = 20;
  const bawah = 35;

  const areaLebar = lebar - kiri - kanan;
  const areaTinggi = tinggi - atas - bawah;
  const jarak = areaLebar / 12;
  // Perlebar batang agar label persentase lebih tertampung.
  const lebarBatang = jarak * 0.68;

  // Format nominal ringkas untuk label di dalam grafik.
  const formatNominalRingkas = angka => {
    if (angka >= 1000000000) {
      return "Rp" + (angka / 1000000000).toFixed(1).replace(/\.0$/, "") + " M";
    }

    if (angka >= 1000000) {
      return "Rp" + (angka / 1000000).toFixed(1).replace(/\.0$/, "") + " jt";
    }

    if (angka >= 1000) {
      return "Rp" + (angka / 1000).toFixed(0) + " rb";
    }

    return "Rp" + angka.toLocaleString("id-ID");
  };

  // Buat batang grafik RPD bulanan.
  const batang = dataBulanan.map((item, index) => {
    const tinggiBatang =
      (item.total / nilaiMaksimum) * areaTinggi;

    const x = kiri + (index * jarak) + ((jarak - lebarBatang) / 2);
    const y = atas + areaTinggi - tinggiBatang;

    return `
      <rect
        x="${x}"
        y="${y}"
        width="${lebarBatang}"
        height="${tinggiBatang}"
        rx="4"
        fill="#3B82F6"
      >
        <title>${item.bulan}: ${formatRupiah(item.total)}</title>
      </rect>

      <!-- Label nominal RPD di atas batang. -->
      <text
        x="${x + (lebarBatang / 2)}"
        y="${Math.max(11, y - 5)}"
        text-anchor="middle"
        font-size="8"
        font-weight="600"
        fill="currentColor"
      >${formatNominalRingkas(item.total)}</text>
    `;
  }).join("");

  // Buat garis persentase kumulatif.
  const titikGaris = dataKumulatif.map((persen, index) => {
    const x = kiri + (index * jarak) + (jarak / 2);
    const y = atas + areaTinggi - (Math.min(persen, 100) / 100) * areaTinggi;

    return { x, y, persen };
  });

  const garis = titikGaris.map((titik, index) =>
    `${index === 0 ? "M" : "L"} ${titik.x} ${titik.y}`
  ).join(" ");

  // Tampilkan titik dan angka persentase kumulatif.
  const titik = titikGaris.map((item, index) => `
    <circle cx="${item.x}" cy="${item.y}" r="3.5" fill="#F59E0B">
      <title>${SIMBOK_RPD_MONTHS[index]}: ${item.persen.toLocaleString("id-ID", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      })}%</title>
    </circle>

    <text
      x="${item.x}"
      y="${Math.max(10, item.y - 9)}"
      text-anchor="middle"
      font-size="7"
      font-weight="700"
      fill="#1D4ED8"
      paint-order="stroke"
      stroke="#FFFFFF"
      stroke-width="3"
      stroke-linejoin="round"
    >${item.persen.toLocaleString("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    })}%</text>
  `).join("");

  // Label bulan pada sumbu horizontal.
  const labelBulan = dataBulanan.map((item, index) => {
    const x = kiri + (index * jarak) + (jarak / 2);

    return `
      <text
        x="${x}"
        y="${tinggi - 20}"
        text-anchor="middle"
        font-size="8"
        fill="currentColor"
      >${item.bulan.substring(0, 3)}</text>
    `;
  }).join("");

  // Tampilkan grafik pada Dashboard.
  container.innerHTML = `
    <div style="width:100%; overflow-x:auto;">
      <svg
        viewBox="0 0 ${lebar} ${tinggi}"
        style="width:100%; min-width:560px; height:auto; display:block;"
        role="img"
        aria-label="Grafik RPD bulanan dan persentase kumulatif tahun ${tahun}"
      >
        ${[0, 0.25, 0.5, 0.75, 1].map(nilai => {
          const y = atas + areaTinggi * (1 - nilai);

          return `
            <line
              x1="${kiri}"
              y1="${y}"
              x2="${lebar - kanan}"
              y2="${y}"
              stroke="currentColor"
              opacity="0.12"
              stroke-dasharray="4 4"
            />
          `;
        }).join("")}

        ${batang}

        <path
          d="${garis}"
          fill="none"
          stroke="#F59E0B"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        ${titik}
        ${labelBulan}
      </svg>
    </div>

    <!-- Legenda grafik dibuat lebih dekat dengan label bulan. -->
    <div style="display:flex; gap:18px; flex-wrap:wrap; margin-top:-8px; font-size:11px;">
      <span>
        <span style="display:inline-block;width:10px;height:10px;background:#3B82F6;border-radius:2px;margin-right:5px;"></span>
        RPD Bulanan
      </span>
      <span>
        <span style="display:inline-block;width:10px;height:3px;background:#F59E0B;margin-right:5px;vertical-align:middle;"></span>
        Persentase Kumulatif
      </span>
    </div>
  `;
}




/* Membentuk ringkasan volume, harga satuan, dan pagu komponen belanja pada modal RPD. */
function simbokRenderRPDComponentSummary(master, rpd = null) {
  const wrap = document.getElementById(
    "simbokRpdComponentSummary"
  );

  if (!wrap || !master) return;

  // Gunakan snapshot Firestore jika tersedia.
  // Untuk RPD lama, gunakan data dari Master Detail Menu.
  const components = Array.isArray(rpd?.ringkasanKomponenBelanja)
    ? rpd.ringkasanKomponenBelanja
    : Array.isArray(master.komponenBelanja)
      ? master.komponenBelanja
      : [];

  const formatNumber = value =>
    new Intl.NumberFormat("id-ID").format(Number(value || 0));

  const formatCurrency = value =>
    simbokCurrency(Number(value || 0));

  // Hitung total pagu seluruh komponen.
  const totalPagu = components.reduce(
    (total, item) => total + Number(item.totalPagu || 0),
    0
  );

  if (!components.length) {
    wrap.innerHTML = `
      <div class="simbok-rpd-summary-empty">
        Belum ada komponen belanja pada Master Detail Menu.
      </div>
    `;
    return;
  }

  // Bentuk baris tabel setiap komponen belanja.
  const rows = components.map((item, index) => {
    const jumlahOrang = Number(item.jumlahOrang || 0);
    const jumlahLokasi = Number(item.jumlahLokasi || 0);
    const frekuensi = Number(item.frekuensi || 0);

    const volume = Number(
      item.totalVolume ??
      (jumlahOrang * jumlahLokasi * frekuensi)
    );

    const volumeText = [
      `${formatNumber(jumlahOrang)} ${simbokEscape(item.satuanOrang || "Orang")}`,
      `${formatNumber(jumlahLokasi)} ${simbokEscape(item.satuanLokasi || "Lokasi")}`,
      `${formatNumber(frekuensi)} ${simbokEscape(item.satuanFrekuensi || "Kali")}`
    ].join(" × ");

    const hargaSatuan = Number(item.hargaSatuan || 0);
    const satuanHarga = item.satuanHarga || "";

    return `
      <tr>
        <td class="simbok-rpd-summary-no">
          ${index + 1}
        </td>

        <td class="simbok-rpd-summary-name">
          <strong>
            ${simbokEscape(item.jenisBelanja || "-")}
          </strong>
          <small>
            ${simbokEscape(item.kodeRekeningBelanja || "")}
            ${simbokEscape(item.namaRekeningBelanja || "")}
          </small>
        </td>

        <td class="simbok-rpd-summary-volume">
          <span>${volumeText}</span>
          <small>Total volume: ${formatNumber(volume)}</small>
        </td>

        <td class="simbok-rpd-summary-unit-price">
          ${formatCurrency(hargaSatuan)}
          ${satuanHarga
            ? `<small>Per ${simbokEscape(satuanHarga)}</small>`
            : ""}
        </td>

        <td class="simbok-rpd-summary-budget">
          ${formatCurrency(item.totalPagu)}
        </td>
      </tr>
    `;
  }).join("");

  wrap.innerHTML = `
    <div class="simbok-rpd-summary-table-wrap">
      <table class="simbok-rpd-summary-table">
        <thead>
          <tr>
            <th>No</th>
            <th>Jenis Belanja</th>
            <th>Volume (Rincian Kebutuhan)</th>
            <th>Harga Satuan</th>
            <th>Total Pagu</th>
          </tr>
        </thead>

        <tbody>
          ${rows}
        </tbody>

        <tfoot>
          <tr>
            <td colspan="3">
              Total
              <span class="simbok-rpd-summary-count">
                ${components.length} Komponen Belanja
              </span>
            </td>
            <td></td>
            <td>${formatCurrency(totalPagu)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  `;
}



/* ======================================================
   MEMBUKA MODAL BUAT / EDIT / LIHAT DETAIL RPD
====================================================== */
async function simbokOpenRPDModal(master, forceReadOnly = false) {
  if (!master) return;

  try {
    await simbokLoadCache();

    if (!simbokRPDLoaded) {
      await simbokLoadRPD();
    }

    const modal = document.getElementById("simbokRpdModal");
    const rpdId = simbokGetRPDDocumentId(master);

    if (!modal) return;

    // Pemeriksaan hak akses.
    const canManage = simbokCanManageRPD(master);
    const canEdit = !forceReadOnly && canManage;
    const isSuperAdmin = simbokIsSuperAdmin();

    simbokRpdLastFocus = document.activeElement;
    simbokRpdEditingMaster = master;

    const rpd = simbokRPDData.find(item => item.id === rpdId);

    // Menampilkan ringkasan komponen belanja pada bagian 02.
    simbokRenderRPDComponentSummary(master, rpd);

    // Identitas Detail Menu.
    document.getElementById("simbokRpdTahun").value =
      master.tahunAnggaran || "";

    document.getElementById("simbokRpdKode").value =
      master.kodeDetailMenu || "";

    document.getElementById("simbokRpdNama").value =
      master.namaDetailMenu || "";

    // Definisi Operasional diambil dari Master Detail Menu.
    // Field hanya ditampilkan dan tidak diedit melalui formulir RPD.
    const definisiOperasional = document.getElementById(
      "simbokRpdDefinisi"
    );

    if (definisiOperasional) {
      definisiOperasional.value =
        master.definisiOperasional || "";
    }

    document.getElementById("simbokRpdPemegang").value =
      master.namaPemegangProgram || "";

    document.getElementById("simbokRpdNip").value =
      master.nipPemegangProgram || "";

    document.getElementById("simbokRpdStatus").value =
      simbokGetStatusPemegangProgram(master); 
      
    document.getElementById("simbokRpdNipLabel").textContent =
      simbokGetLabelIdentitas(
        simbokGetStatusPemegangProgram(master)
      );

    // Target Program.
    const targetProgram = rpd?.targetProgram || {};

    const targetUraian = document.getElementById(
      "simbokRpdTargetUraian"
    );

    const targetJumlah = document.getElementById(
      "simbokRpdTargetJumlah"
    );

    const targetSatuan = document.getElementById(
      "simbokRpdTargetSatuan"
    );

    if (targetUraian) {
      targetUraian.value = targetProgram.uraian || "";
      targetUraian.disabled = !canEdit;
    }

    if (targetJumlah) {
      targetJumlah.value = targetProgram.jumlah ?? "";
      targetJumlah.disabled = !canEdit;
    }

    if (targetSatuan) {
      targetSatuan.value = targetProgram.satuan || "";
      targetSatuan.disabled = !canEdit;
    }

    // Ringkasan anggaran.
    const totalPagu = Number(master.totalPagu || 0);

    const totalRPD = rpd
      ? simbokCalculateTotalRPD(rpd)
      : 0;

    const sisa = totalPagu - totalRPD;

    document.getElementById("simbokRpdPagu").textContent =
      simbokCurrency(totalPagu);

    document.getElementById("simbokRpdTotal").textContent =
      simbokCurrency(totalRPD);

    // Menampilkan persentase RPD saat modal pertama kali dibuka.
    simbokUpdateRPDPercentage(totalPagu, totalRPD);

    document.getElementById("simbokRpdSisa").textContent =
      simbokCurrency(sisa);

    document.getElementById("simbokRpdFooterSisa").textContent =
      simbokCurrency(sisa);

    // Judul modal.
    document.getElementById("simbokRpdModalTitle").textContent =
      canEdit
        ? (rpd
            ? "Edit Rencana Penggunaan Dana"
            : "Buat Rencana Penggunaan Dana")
        : "Lihat Rencana Penggunaan Dana";

    // Tombol Simpan hanya untuk pengguna yang berhak.
    const saveButton = document.getElementById("simbokSaveRpd");

    if (saveButton) {
      saveButton.textContent =
        rpd ? "Simpan Perubahan" : "Simpan RPD";

      saveButton.hidden = !canEdit;
    }

    // Tombol Kunci Bulan hanya untuk SUPERADMIN
    // dan hanya saat modal dalam mode edit.
    const lockButton = document.getElementById(
      "simbokOpenRpdLockModal"
    );

    if (lockButton) {
      lockButton.hidden = !(isSuperAdmin && canEdit);
    }

    // Simpan mode akses sebelum renderer bulanan dijalankan.
    modal.dataset.mode = canEdit ? "edit" : "view";

    // Render komponen Master dan data RPD tersimpan.
    simbokRenderRPDComponents(master, rpd);

    // Tampilkan modal.
    modal.hidden = false;
    document.body.classList.add("simbok-modal-open");

    // Reset posisi scroll setiap kali modal dibuka.
    const scrollArea = modal.querySelector(".simbok-rpd-scroll-area");

    if (scrollArea) {
      scrollArea.scrollTop = 0;
    }

    document.getElementById("simbokCloseRpdModal").focus();

  } catch (error) {
    console.error("Gagal membuka modal RPD:", error);
    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Membuka Formulir",
      message: "Gagal membuka formulir RPD. Silakan coba kembali."
    });
  }
}



/* ======================================================
   MENUTUP MODAL RPD
====================================================== */

function simbokCloseRPDModal() {
  const modal = document.getElementById("simbokRpdModal");

  if (!modal) return;

  modal.hidden = true;
  document.body.classList.remove("simbok-modal-open");

  simbokRpdEditingMaster = null;

  if (
    simbokRpdLastFocus &&
    typeof simbokRpdLastFocus.focus === "function"
  ) {
    simbokRpdLastFocus.focus();
  }
}


/* ======================================================
   SIMBOK RPD — RENCANA BULANAN
====================================================== */

const SIMBOK_RPD_MONTHS = [
  "Januari", "Februari", "Maret", "April",
  "Mei", "Juni", "Juli", "Agustus",
  "September", "Oktober", "November", "Desember"
];

let simbokRpdOpenMonth = "Januari";


/* ======================================================
   RPD — STATUS KUNCI BULAN
====================================================== */

// Mengambil dokumen RPD yang sedang dibuka.
function simbokGetActiveRPDRecord() {
  if (!simbokRpdEditingMaster) return null;

  const rpdId = simbokGetRPDDocumentId(
    simbokRpdEditingMaster
  );

  return simbokRPDData.find(item => item.id === rpdId) || null;
}



/* ======================================================
   MENGUNCI / MEMBUKA KUNCI BULAN RPD
   KHUSUS SUPERADMIN
====================================================== */
async function simbokSetRPDMonthLock(months, locked) {

  // 1. Pemeriksaan hak akses.
  if (!simbokIsSuperAdmin()) {
    simbokShowFeedback(
      "Hanya SUPERADMIN yang dapat mengunci atau membuka kunci bulan.",
      "warning"
    );
    return false;
  }

  // 2. Pemeriksaan data.
  const master = simbokRpdEditingMaster;

  if (!master || !Array.isArray(months) || !months.length) {
    return false;
  }

  const rpd = simbokGetActiveRPDRecord();

  if (!rpd) {
    simbokShowFeedback(
      "Simpan RPD terlebih dahulu sebelum mengunci bulan.",
      "warning"
    );
    return false;
  }

  // 3. Identitas pengguna.
  const session = simbokGetSessionUser();

  const actor = {
    nip: String(session.nip || ""),
    nama: String(session.nama || ""),
    role: String(session.role || "")
  };

  const rpdId = simbokGetRPDDocumentId(master);

  // 4. Siapkan perubahan status bulan.
  const updates = {
    updatedAt: serverTimestamp(),
    updatedBy: actor
  };

  months.forEach(month => {
    updates[`statusBulan.${month}`] = locked
      ? {
          locked: true,
          lockedAt: serverTimestamp(),
          lockedBy: actor
        }
      : {
          locked: false,
          unlockedAt: serverTimestamp(),
          unlockedBy: actor
        };
  });

  // 5. Simpan ke Firestore.
  try {
    await updateDoc(
      doc(smartofficeFirestore, "simbok_rpd", rpdId),
      updates
    );

    // 6. Perbarui cache lokal.
    if (!rpd.statusBulan) {
      rpd.statusBulan = {};
    }

    months.forEach(month => {
      rpd.statusBulan[month] = {
        locked,
        ...(locked
          ? {
              lockedAt: new Date(),
              lockedBy: actor
            }
          : {
              unlockedAt: new Date(),
              unlockedBy: actor
            })
      };
    });

    // 7. Render ulang panel bulanan dan ringkasan.
    simbokRenderRPDMonthlyList();
    simbokUpdateRPDSummary();

    // 8. Beri tahu event listener bahwa penyimpanan berhasil.
    return true;

  } catch (error) {
    console.error(
      "Gagal memperbarui status kunci bulan:",
      error
    );

    simbokShowFeedback(
      "Status kunci bulan gagal diperbarui. Periksa koneksi dan izin Firestore.",
      "error",
      "Gagal Memperbarui Kunci Bulan"
    );

    return false;
  }
}


/* Membentuk draft komponen dan data bulanan. */
function simbokRenderRPDComponents(master, rpd = null) {
  if (!master) return;

  const masterComponents = Array.isArray(master.komponenBelanja)
    ? master.komponenBelanja
    : [];

  const savedComponents = Array.isArray(rpd?.komponenRPD)
    ? rpd.komponenRPD
    : [];

  simbokRpdDraftComponents = masterComponents.map(component => {
    const saved = savedComponents.find(item =>
      String(item.key) === String(component.key)
    );

    const bulanTersimpan = saved?.bulan || {};

    const bulan = {};

    SIMBOK_RPD_MONTHS.forEach(namaBulan => {
      const data = bulanTersimpan[namaBulan] || {};

      bulan[namaBulan] = {
        digunakan: data.digunakan === true,
        jumlahLokasi: Number(data.jumlahLokasi ?? component.jumlahLokasi ?? 0),
        frekuensi: Number(data.frekuensi ?? component.frekuensi ?? 0),
        hargaSatuan: Number(data.hargaSatuan ?? component.hargaSatuan ?? 0),
        jumlah: Number(data.jumlah || 0),
        locked: data.locked === true
      };
    });

    return {
      ...component,
      bulan
    };
  });

  simbokRpdOpenMonth = "Januari";

  simbokRenderRPDMonthlyList();
  simbokUpdateRPDSummary();
}


/* Menghitung anggaran satu komponen pada satu bulan. */
function simbokCalculateRPDMonthComponent(component, namaBulan) {
  const data = component.bulan?.[namaBulan];

  if (!data || data.digunakan !== true) return 0;

  const jumlahOrang = Number(component.jumlahOrang || 0);
  const jumlahLokasi = Number(data.jumlahLokasi || 0);
  const frekuensi = Number(data.frekuensi || 0);
  const hargaSatuan = Number(data.hargaSatuan || 0);

  const volume = jumlahOrang * jumlahLokasi * frekuensi;
  const jumlah = volume * hargaSatuan;

  data.jumlah = jumlah;

  return jumlah;
}


/* Menghitung total seluruh RPD. */
function simbokCalculateDraftRPD() {
  return simbokRpdDraftComponents.reduce((total, component) => {
    return total + SIMBOK_RPD_MONTHS.reduce((subtotal, namaBulan) => {
      return subtotal +
        simbokCalculateRPDMonthComponent(component, namaBulan);
    }, 0);
  }, 0);
}



/* Menampilkan 12 panel bulan. */
function simbokRenderRPDMonthlyList() {
  const wrap = document.getElementById("simbokRpdMonthlyList");
  if (!wrap) return;

  const modal = document.getElementById("simbokRpdModal");

  const canEdit = Boolean(
    modal?.dataset.mode === "edit" &&
    simbokRpdEditingMaster &&
    simbokCanManageRPD(simbokRpdEditingMaster)
  );

  const canLock = simbokIsSuperAdmin();
  const rpdRecord = simbokGetActiveRPDRecord();

  const formatNumber = value =>
    new Intl.NumberFormat("id-ID").format(Number(value || 0));

  const isUsed = value =>
    value === true || value === "true" || value === 1 || value === "1";

  if (!simbokRpdDraftComponents.length) {
    wrap.innerHTML = `
      ${!canEdit ? `
        <div class="simbok-rpd-view-notice">
          <strong>Mode Lihat</strong>
          <span>
            Anda dapat melihat RPD ini, tetapi tidak memiliki hak
            untuk mengisi atau mengubah anggaran.
          </span>
        </div>
      ` : ""}

      <div class="simbok-plan-empty">
        Belum ada komponen belanja pada Detail Menu ini.
      </div>
    `;
    return;
  }

  const viewNotice = !canEdit ? `
    <div class="simbok-rpd-view-notice">
      <strong>Mode Lihat</strong>
      <span>
        Anda dapat melihat RPD ini, tetapi hanya SUPERADMIN/PENGELOLA
        dan Penanggungjawab Kegiatan dengan NIP/NRP yang sesuai
        yang dapat mengisi dan mengubah anggaran.
      </span>
    </div>
  ` : "";

  wrap.innerHTML = viewNotice + SIMBOK_RPD_MONTHS.map(
    (namaBulan, index) => {

      const isOpen = simbokRpdOpenMonth === namaBulan;

      const selected = simbokRpdDraftComponents.filter(component =>
        isUsed(component.bulan?.[namaBulan]?.digunakan)
      );

      const totalBulan = selected.reduce(
        (total, component) =>
          total + simbokCalculateRPDMonthComponent(component, namaBulan),
        0
      );

      const monthStatus =
        rpdRecord?.statusBulan?.[namaBulan] || {};

      const locked = monthStatus.locked === true;

      return `
        <section
          class="simbok-rpd-month ${isOpen ? "is-open" : ""}"
          data-rpd-month="${namaBulan}"
        >

          <button
            type="button"
            class="simbok-rpd-month-header"
            data-rpd-month-toggle="${namaBulan}"
            aria-expanded="${isOpen}"
          >
            <span class="simbok-rpd-month-number">
              ${String(index + 1).padStart(2, "0")}
            </span>

            <span class="simbok-rpd-month-heading">
              <strong>${namaBulan}</strong>
              <small class="simbok-rpd-month-meta">
                <span>${selected.length} komponen dipilih</span>

                ${locked ? `
                  <span class="simbok-rpd-locked-label">
                    <svg
                      viewBox="0 0 24 24"
                      width="13"
                      height="13"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="4" y="10" width="16" height="11" rx="2"/>
                      <path d="M8 10V7a4 4 0 0 1 8 0v3"/>
                    </svg>
                    Terkunci
                  </span>
                ` : ""}
              </small>
            </span>

            <span class="simbok-rpd-month-total">
              ${simbokCurrency(totalBulan)}
            </span>

            <span class="simbok-rpd-month-chevron">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 9 6 6 6-6"/>
              </svg>
            </span>
          </button>

          ${isOpen ? `
            <div class="simbok-rpd-month-body">

              <!-- PILIH KOMPONEN -->
              <div class="simbok-rpd-month-component-list">

                ${simbokRpdDraftComponents.map(component => {
                  const data = component.bulan[namaBulan];
                  const isLocked = locked;

                  return `
                    <label class="simbok-rpd-month-component-option">
                      <input
                        type="checkbox"
                        data-rpd-month-component="${simbokEscape(component.key)}"
                        data-rpd-month-name="${namaBulan}"
                        ${isUsed(data.digunakan) ? "checked" : ""}
                        ${isLocked || !canEdit ? "disabled" : ""}
                      >

                      <span>
                        <strong>
                          ${simbokEscape(component.jenisBelanja || "-")}
                        </strong>
                        <small>
                          ${simbokEscape(component.kodeRekeningBelanja || "-")}
                        </small>
                      </span>
                    </label>
                  `;
                }).join("")}

              </div>

              <!-- DETAIL KOMPONEN TERPILIH -->
              <div class="simbok-rpd-month-detail">

                ${selected.length
                  ? selected.map(component => {

                    const data = component.bulan[namaBulan];
                    const isLocked = locked;

                    const jenisBelanjaNormalized = String(
                      component.jenisBelanja || ""
                    ).trim().toLowerCase();

                    const canEditHargaSatuan =
                      canEdit &&
                      !isLocked &&
                      [
                        "pmt lokal bumil",
                        "pmt lokal balita"
                      ].includes(jenisBelanjaNormalized);

                    const jumlahOrang = Number(component.jumlahOrang || 0);
                    const jumlahLokasi = Number(data.jumlahLokasi || 0);
                    const frekuensi = Number(data.frekuensi || 0);
                    const hargaSatuan = Number(data.hargaSatuan || 0);

                    const satuanOrang = component.satuanOrang || "Orang";
                    const satuanLokasi = component.satuanLokasi || "Lokasi";
                    const satuanFrekuensi = component.satuanFrekuensi || "Kali";
                    const satuanHarga = component.satuanHarga || "";

                    const volume =
                      jumlahOrang * jumlahLokasi * frekuensi;

                    const jumlah =
                      simbokCalculateRPDMonthComponent(
                        component,
                        namaBulan
                      );
                    
                      return `
                        <article class="simbok-rpd-month-detail-card"
                          data-rpd-detail="${simbokEscape(component.key)}">

                          <div class="simbok-rpd-month-detail-heading">
                            <strong>${simbokEscape(component.jenisBelanja || "-")}</strong>
                          </div>

                          <div class="simbok-rpd-month-fields simbok-rpd-fields-top">
                            <label>
                              Jenis Belanja
                              <input type="text"
                                value="${simbokEscape(component.jenisBelanja || "-")}"
                                readonly>
                            </label>

                            <label>
                              Kode Rekening Belanja
                              <input type="text"
                                value="${simbokEscape(component.kodeRekeningBelanja || "-")}"
                                readonly>
                            </label>

                            <label>
                              Nama Rekening Belanja
                              <input type="text"
                                value="${simbokEscape(component.namaRekeningBelanja || "-")}"
                                readonly>
                            </label>
                          </div>

                          <div class="simbok-rpd-month-fields simbok-rpd-fields-volume">
                            <label>
                              Jumlah
                              <input type="number"
                                value="${jumlahOrang}"
                                readonly>
                            </label>

                            <label>
                              Satuan
                              <input type="text"
                                value="${simbokEscape(component.satuanOrang || "Orang")}"
                                readonly>
                            </label>

                            <label>
                              Jumlah
                              <input type="number"
                                min="0"
                                step="1"
                                data-rpd-field="jumlahLokasi"
                                data-rpd-key="${simbokEscape(component.key)}"
                                data-rpd-month="${namaBulan}"
                                value="${jumlahLokasi}"
                                ${isLocked || !canEdit ? "readonly" : ""}>
                            </label>

                            <label>
                              Satuan
                              <input type="text"
                                value="${simbokEscape(component.satuanLokasi || "Lokasi")}"
                                readonly>
                            </label>

                            <label>
                              Jumlah
                              <input type="number"
                                min="0"
                                step="1"
                                data-rpd-field="frekuensi"
                                data-rpd-key="${simbokEscape(component.key)}"
                                data-rpd-month="${namaBulan}"
                                value="${frekuensi}"
                                ${isLocked || !canEdit ? "readonly" : ""}>
                            </label>

                            <label>
                              Satuan
                              <input type="text"
                                value="${simbokEscape(component.satuanFrekuensi || "Kali")}"
                                readonly>
                            </label>
                          </div>

                          <div class="simbok-rpd-volume-summary">

                            <div class="simbok-rpd-summary-item simbok-rpd-summary-volume">
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="m12 3 9 5-9 5-9-5 9-5Z"/>
                                <path d="m3 12 9 5 9-5"/>
                                <path d="m3 16 9 5 9-5"/>
                              </svg>
                              <div>
                                <span>Volume</span>
                                <strong>
                                  ${jumlahOrang} ${simbokEscape(component.satuanOrang || "Orang")}
                                  × ${jumlahLokasi} ${simbokEscape(component.satuanLokasi || "Lokasi")}
                                  × ${frekuensi} ${simbokEscape(component.satuanFrekuensi || "Kali")}
                                </strong>
                              </div>
                            </div>

                            <div class="simbok-rpd-summary-item">
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="m12 3 9 5-9 5-9-5 9-5Z"/>
                                <path d="m3 12 9 5 9-5"/>
                                <path d="m3 16 9 5 9-5"/>
                              </svg>
                              <div>
                                <span>Total Volume</span>
                                <strong>${new Intl.NumberFormat("id-ID").format(volume)}</strong>
                              </div>
                            </div>

                            <div class="simbok-rpd-summary-item simbok-rpd-summary-price">
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M20 13 11 22 2 13V4h9l9 9Z"/>
                                <circle cx="7" cy="9" r="1.5"/>
                              </svg>
                              <div>
                                <span>Harga Satuan</span>
                                <strong>${simbokCurrency(hargaSatuan)}</strong>
                              </div>
                            </div>

                            <div class="simbok-rpd-summary-item simbok-rpd-summary-unit">
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <rect x="4" y="3" width="16" height="18" rx="2"/>
                                <path d="M8 7h8M8 11h2m4 0h2M8 15h2m4 0h2M8 18h2m4 0h2"/>
                              </svg>
                              <div>
                                <span>Satuan Harga</span>
                                <strong>${simbokEscape(component.satuanHarga || "-")}</strong>
                              </div>
                            </div>

                            <div class="simbok-rpd-summary-item simbok-rpd-summary-total">
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <rect x="2.5" y="5" width="19" height="14" rx="2"/>
                                <path d="M2.5 10h19M7 15h4"/>
                              </svg>
                              <div>
                                <span>Total Ajuan</span>
                                <strong data-rpd-field="totalAnggaran">
                                  ${simbokCurrency(jumlah)}
                                </strong>
                              </div>
                            </div>

                          </div>
                        </article>
                      `;

                  }).join("")
                  : `
                    <div class="simbok-plan-empty">
                      Pilih komponen belanja untuk bulan ${namaBulan}.
                    </div>
                  `
                }

              </div>
            </div>
          ` : ""}

        </section>
      `;
    }
  ).join("");
}


/* Mengambil komponen yang akumulasi RPD tahunannya melebihi pagu komponen. */
function simbokGetRPDComponentOverages() {
  return simbokRpdDraftComponents
    .map(component => {
      const totalRPD = SIMBOK_RPD_MONTHS.reduce(
        (total, namaBulan) =>
          total + simbokCalculateRPDMonthComponent(component, namaBulan),
        0
      );

      const totalPagu = Number(component.totalPagu || 0);

      return {
        key: component.key,
        nama: component.jenisBelanja ||
          component.namaRekeningBelanja ||
          component.kodeRekeningBelanja ||
          "Komponen Belanja",
        totalPagu,
        totalRPD,
        kelebihan: totalRPD - totalPagu
      };
    })
    .filter(component => component.kelebihan > 0);
}


/* Menghitung dan menampilkan persentase RPD terhadap Total Pagu. */
function simbokUpdateRPDPercentage(totalPagu, totalRPD) {
  const element = document.getElementById("simbokRpdPersentase");
  if (!element) return;

  const persentase = totalPagu > 0
    ? (totalRPD / totalPagu) * 100
    : 0;

  element.textContent =
    `${persentase.toLocaleString("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    })}% dari Total Pagu`;
}


/* Memperbarui ringkasan dan peringatan pagu RPD. */
function simbokUpdateRPDSummary() {
  const master = simbokRpdEditingMaster;
  if (!master) return;

  const totalPagu = Number(master.totalPagu || 0);
  const totalRPD = simbokCalculateDraftRPD();
  const sisa = totalPagu - totalRPD;

  const isOverBudget = totalRPD > totalPagu;
  const componentOverages = simbokGetRPDComponentOverages();
  const hasAnyOverage = isOverBudget || componentOverages.length > 0;

  document.getElementById("simbokRpdPagu").textContent =
    simbokCurrency(totalPagu);

  document.getElementById("simbokRpdTotal").textContent =
    simbokCurrency(totalRPD);

  // Memperbarui persentase RPD terhadap Total Pagu.
  simbokUpdateRPDPercentage(totalPagu, totalRPD);

  document.getElementById("simbokRpdSisa").textContent =
    simbokCurrency(sisa);

  const footerSisa = document.getElementById(
    "simbokRpdFooterSisa"
  );

  if (footerSisa) {
    footerSisa.textContent = simbokCurrency(sisa);
    footerSisa.classList.toggle(
      "is-over-budget",
      hasAnyOverage
    );
  }

  const warning = document.getElementById(
    "simbokRpdBudgetWarning"
  );

  if (warning) {
    const warningItems = [];

    if (isOverBudget) {
      warningItems.push(`
        <li>
          <strong>Total RPD:</strong>
          melebihi Total Pagu sebesar
          ${simbokCurrency(totalRPD - totalPagu)}.
        </li>
      `);
    }

    if (componentOverages.length) {
      warningItems.push(...componentOverages.map(component => `
        <li>
          <strong>${simbokEscape(component.nama)}:</strong>
          kelebihan ${simbokCurrency(component.kelebihan)}.
        </li>
      `));
    }

    warning.hidden = !hasAnyOverage;

    warning.innerHTML = hasAnyOverage
      ? `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 9v4"/>
          <path d="M12 17h.01"/>
          <path d="M10.3 3.9 2.5 17.4a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>
        </svg>
        <span>
          <strong>Pagu RPD terlampaui. Periksa komponen berikut:</strong>
          <ul>${warningItems.join("")}</ul>
        </span>
      `
      : "";
  }

  const saveButton = document.getElementById("simbokSaveRpd");

  if (saveButton) {
    saveButton.disabled = hasAnyOverage;
  }
}


/* ============================================================
   SIMBOK — MATERI RPD
============================================================ */

/*
 * Konfigurasi daftar materi.
 * Isi fileId dengan ID Google Drive setelah dokumen diunggah.
 * Jangan masukkan URL lengkap, cukup ID file Drive.
 */
const SIMBOK_RPD_MATERIALS = [
  {
    id: "tata-kelola-pkp",
    title: "Menu Tata Kelola PKP (MP)",
    description: "Materi dan referensi kegiatan Tata Kelola PKP.",
    fileId: "1TSdHxEwKNXB5WTRBupqGwLJA0hSY_kjr",
    fileName: "Materi Tata Kelola PKP.pdf"
  },
  {
    id: "keswa-perkesmas-lansia",
    title: "Menu Keswa, Perkesmas, Lansia",
    description: "Materi Kesehatan Jiwa, Perkesmas, dan Lansia.",
    fileId: "1YJXRDBzVXpGZ1-Mwpg5olvqT1AW5tCgQ",
    fileName: "Materi Keswa Perkesmas Lansia.pdf"
  },
  {
    id: "kesehatan-keluarga",
    title: "Menu Kesehatan Keluarga",
    description: "Materi Siklus Hidup dan Pemberian Makanan Tambahan (PMT).",
    fileId: "1t8I2Kb5RZzqOMK_1A2qhyeQ4nQT0r9YW",
    fileName: "Materi Kesehatan Keluarga.pdf"
  },
  {
    id: "promkeskom",
    title: "Menu Promkeskom",
    description: "Materi dan referensi kegiatan Promkeskom.",
    fileId: "1WQsR5lkIjg5UeWL-l9tHt6B1jIIwhZpR",
    fileName: "Materi Promkeskom.pdf"
  },
  {
    id: "surveilans",
    title: "Menu Surveilans",
    description: "Materi dan referensi kegiatan Surveilans.",
    fileId: "1eSWmqQtdlLb-VfxkGvmE_Yv0txUJYTjW",
    fileName: "Materi Surveilans.pdf"
  },
  {
    id: "jukops-bok-2027",
    title: "Petunjuk Operasional BOK Tahun Anggaran 2027",
    description: "Pedoman pelaksanaan dan penggunaan Dana BOK TA 2027.",
    fileId: "1JwQ1AQg76VOdDem2YtTnj0YZ6SxJBsdr",
    fileName: "Petunjuk Operasional BOK TA 2027.pdf"
  }
];


/* Membuat daftar materi pada modal. */
function simbokRenderRPDMaterials() {
  const container = document.getElementById(
    "simbokRpdMaterialList"
  );

  if (!container) return;

  container.innerHTML = SIMBOK_RPD_MATERIALS.map(material => `
    <article class="simbok-rpd-material-item">

      <div class="simbok-rpd-material-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M5 3.75h10l4 4V20.25H5z"/>
          <path d="M14.5 3.75v4.5H19"/>
          <path d="M8 12h8M8 15.5h8"/>
        </svg>
      </div>

      <div class="simbok-rpd-material-info">
        <h4>${material.title}</h4>
        <p>${material.description}</p>
      </div>

      <button
        type="button"
        class="simbok-rpd-material-view"
        data-rpd-material-view="${material.id}"
        ${material.fileId ? "" : "disabled"}
        title="${material.fileId ? "Lihat dokumen" : "Dokumen belum tersedia"}"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/>
          <circle cx="12" cy="12" r="3"/>
        </svg>
        Lihat
      </button>

    </article>
  `).join("");
}


/* Membuka modal daftar Materi RPD. */
function simbokOpenRPDMaterials() {
  const modal = document.getElementById(
    "simbokRpdMaterialModal"
  );

  if (!modal) {
    console.warn("[simBOK] Modal Materi RPD tidak ditemukan.");
    return;
  }

  simbokRenderRPDMaterials();
  modal.hidden = false;
}

/* Membuka dokumen Materi RPD melalui preview.js. */
function simbokOpenRPDMaterial(materialId) {
  const material = SIMBOK_RPD_MATERIALS.find(
    item => item.id === materialId
  );

  if (!material || !material.fileId) return;

  // Pastikan fungsi preview tersedia.
  if (
    typeof smartofficeOpenPreviewDokumen !== "function"
  ) {
    console.error(
      "[simBOK] Fungsi smartofficeOpenPreviewDokumen tidak tersedia."
    );

    simbokShowFeedback(
      "Fitur preview dokumen belum tersedia. Silakan muat ulang halaman.",
      "error"
    );

    return;
  }

  // Tutup modal Materi RPD.
  simbokCloseRPDMaterials();

  // Buka dokumen melalui preview.js.
  smartofficeOpenPreviewDokumen(
    material.fileId,
    material.fileName
  );
}


/* Menutup modal daftar materi. */
function simbokCloseRPDMaterials() {
  const modal = document.getElementById(
    "simbokRpdMaterialModal"
  );

  if (!modal) return;

  modal.hidden = true;
}



/* ======================================================
   SIMBOK RPD — CETAK DOKUMEN
====================================================== */

/* Format angka untuk dokumen cetak. */
function simbokFormatPrintNumber(value) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

/* Format rupiah untuk dokumen cetak. */
function simbokFormatPrintCurrency(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}


/* Membuat HTML dokumen RPD. */
function simbokGenerateRPDPrintHTML(master, components, targetProgram) {
  const escape = value => simbokEscape(value ?? "-");
  const months = SIMBOK_RPD_MONTHS;
  const totalPagu = Number(master.totalPagu || 0);
  const monthTotals = Object.fromEntries(months.map(month => [month, 0]));
  const monthVolumes = Object.fromEntries(months.map(month => [month, 0]));

  const statusKepegawaian =
    simbokGetStatusPemegangProgram(master);

  const labelIdentitas =
    simbokGetLabelIdentitas(statusKepegawaian);

  const formatPercent = value => new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(Number(value) || 0);

  const stageDefinitions = [
    { name: "TAHAP 1", period: "Januari – April", months: ["Januari", "Februari", "Maret", "April"] },
    { name: "TAHAP 2", period: "Mei – Agustus", months: ["Mei", "Juni", "Juli", "Agustus"] },
    {
      name: "TAHAP 3",
      period: "September – Desember",
      months: ["September", "Oktober", "November", "Desember"]
    }
  ];

  
  // Hitung total RPD dan kebutuhan petugas per bulan.
  months.forEach(month => {
    const activeComponents = components.filter(component =>
      component.bulan?.[month]?.digunakan === true
    );

    // Kondisi khusus Lokakarya Mini Lintas Klaster dan Lintas Sektor.
    const namaKegiatan = [
      master.namaDetailMenu,
      master.namaMenu,
      master.namaRincianMenu
    ].filter(Boolean).join(" ").toUpperCase();

    if (
      namaKegiatan.includes(
        "LOKAKARYA MINI LINTAS KLASTER DAN LINTAS SEKTOR"
      )
    ) {
      monthVolumes[month] = activeComponents.length > 0 ? 7 : 0;
      return;
    }

    // Total nominal RPD tetap menghitung seluruh komponen.
    activeComponents.forEach(component => {
      const data = component.bulan[month];

      const volume =
        Number(component.jumlahOrang || 0) *
        Number(data.jumlahLokasi || 0) *
        Number(data.frekuensi || 0);

      monthTotals[month] +=
        volume * Number(data.hargaSatuan || 0);
    });

    const getName = component =>
      String(component.jenisBelanja || "").toUpperCase();

    const transportPetugas = activeComponents.filter(component =>
      getName(component).includes("TRANSPORT PETUGAS")
    );

    if (transportPetugas.length > 0) {
      // Prioritas pertama: Transport Petugas.
      monthVolumes[month] = transportPetugas.reduce(
        (total, component) => {
          const data = component.bulan[month];

          return total +
            Number(component.jumlahOrang || 0) *
            Number(data.jumlahLokasi || 0) *
            Number(data.frekuensi || 0);
        },
        0
      );

      return;
    }

    // Jika tidak ada Transport Petugas, gunakan perhitungan alternatif.
    const transportPeserta = activeComponents.find(component =>
      getName(component).includes("TRANSPORT PESERTA")
    );

    // Prioritaskan Mamin. Jika tidak ada, gunakan Snack.
    const konsumsi =
      activeComponents.find(component =>
        getName(component).includes("MAMIN")
      ) ||
      activeComponents.find(component =>
        getName(component).includes("SNACK")
      );

    if (!transportPeserta || !konsumsi) {
      monthVolumes[month] = 0;
      return;
    }

    const selisihOrang = Math.max(
      0,
      Number(konsumsi.jumlahOrang || 0) -
      Number(transportPeserta.jumlahOrang || 0)
    );

    const dataKonsumsi = konsumsi.bulan[month];

    monthVolumes[month] =
      selisihOrang *
      Number(dataKonsumsi.jumlahLokasi || 0) *
      Number(dataKonsumsi.frekuensi || 0);
  });


  const totalRPD = months.reduce((sum, month) => sum + monthTotals[month], 0);
  const sisaAnggaran = totalPagu - totalRPD;
  const persentaseRPD = totalPagu > 0 ? (totalRPD / totalPagu) * 100 : 0;

  const stageTotals = stageDefinitions.map(stage => ({
    ...stage,
    total: stage.months.reduce((sum, month) => sum + monthTotals[month], 0),
    volume: stage.months.reduce((sum, month) => sum + monthVolumes[month], 0)
  }));

  // Target Tahap 3 sebesar 35% dari total pagu.
  const targetTahap3 = totalPagu * 0.35;

  // Akumulasi RPD Tahap 1 dan Tahap 2.
  const akumulasiRPDTahap12 =
    stageTotals[0].total + stageTotals[1].total;

  // Persentase akumulasi RPD terhadap total pagu.
  const realisasiTahap3Percent = totalPagu > 0
    ? (akumulasiRPDTahap12 / totalPagu) * 100
    : 0;

  // Selisih akumulasi RPD terhadap target Tahap 3.
  const selisihTargetTahap3 =
    akumulasiRPDTahap12 - targetTahap3;

  // Cari bulan pertama ketika akumulasi RPD mencapai target 35% pagu.
  let akumulasiRPDPerBulan = 0;
  let bulanTercapaiTarget3 = null;

  months.some(month => {
    akumulasiRPDPerBulan += Number(monthTotals[month] || 0);

    if (
      totalPagu > 0 &&
      akumulasiRPDPerBulan >= targetTahap3
    ) {
      bulanTercapaiTarget3 = month;
      return true;
    }

    return false;
  });

  // =====================================================
  // RINGKASAN KOMPONEN BELANJA UNTUK DOKUMEN CETAK
  // =====================================================
  // Mengambil komponen belanja dari Master Detail Menu.
  const summaryComponents = Array.isArray(master.komponenBelanja)
    ? master.komponenBelanja
    : [];

  // Membentuk baris ringkasan komponen belanja.
  const componentSummaryRows = summaryComponents.map((item, index) => {
    const jumlahOrang = Number(item.jumlahOrang || 0);
    const jumlahLokasi = Number(item.jumlahLokasi || 0);
    const frekuensi = Number(item.frekuensi || 0);

    const volume = Number(
      item.totalVolume ??
      (jumlahOrang * jumlahLokasi * frekuensi)
    );

    const volumeText = [
      `${simbokFormatPrintNumber(jumlahOrang)} ${escape(item.satuanOrang || "Orang")}`,
      `${simbokFormatPrintNumber(jumlahLokasi)} ${escape(item.satuanLokasi || "Lokasi")}`,
      `${simbokFormatPrintNumber(frekuensi)} ${escape(item.satuanFrekuensi || "Kali")}`
    ].join(" × ");

    return `
      <tr>
        <td class="print-summary-no">${index + 1}</td>

        <td class="print-summary-name">
          <strong>${escape(item.jenisBelanja)}</strong>
          <small>
            ${escape(item.kodeRekeningBelanja)}
            ${escape(item.namaRekeningBelanja)}
          </small>
        </td>

        <td class="print-summary-volume">
          ${volumeText}
          <small>Total volume: ${simbokFormatPrintNumber(volume)}</small>
        </td>

        <td class="print-summary-price">
          ${simbokFormatPrintCurrency(item.hargaSatuan)}
          <small>Per ${escape(item.satuanHarga || "-")}</small>
        </td>

        <td class="print-summary-total">
          ${simbokFormatPrintCurrency(item.totalPagu)}
        </td>
      </tr>
    `;
  }).join("");

  // Total pagu seluruh komponen belanja.
  const componentSummaryTotal = summaryComponents.reduce(
    (total, item) => total + Number(item.totalPagu || 0),
    0
  );

  // HTML tabel ringkasan komponen belanja.
  const componentSummaryHTML = `
    <section class="print-component-summary">

      <h3>RINGKASAN KOMPONEN BELANJA</h3>

      <table class="print-component-table">
        <thead>
          <tr>
            <th class="print-summary-no">No</th>
            <th>Jenis Belanja / Rekening</th>
            <th>Volume (Rincian Kebutuhan)</th>
            <th>Harga Satuan</th>
            <th>Total Pagu</th>
          </tr>
        </thead>

        <tbody>
          ${componentSummaryRows || `
            <tr>
              <td colspan="5" class="print-summary-empty">
                Belum ada komponen belanja.
              </td>
            </tr>
          `}
        </tbody>

        <tfoot>
          <tr>
            <td colspan="4">
              TOTAL ${summaryComponents.length} KOMPONEN BELANJA
            </td>
            <td class="number">
              ${simbokFormatPrintCurrency(componentSummaryTotal)}
            </td>
          </tr>
        </tfoot>
      </table>

    </section>
  `;

  // =====================================================
  // TABEL RPD PER BULAN
  // =====================================================
  const monthSections = months.map((month, monthIndex) => {
    const rows = [];
    let totalBulan = 0;

    components.forEach(component => {
      const data = component.bulan?.[month] || {};
      if (data.digunakan !== true) return;

      const jumlahOrang = Number(component.jumlahOrang || 0);
      const jumlahLokasi = Number(data.jumlahLokasi || 0);
      const frekuensi = Number(data.frekuensi || 0);
      const hargaSatuan = Number(data.hargaSatuan || 0);

      const volume = jumlahOrang * jumlahLokasi * frekuensi;
      const jumlah = volume * hargaSatuan;

      totalBulan += jumlah;

      const volumeText = [
        `${simbokFormatPrintNumber(jumlahOrang)} ${escape(component.satuanOrang)}`,
        `${simbokFormatPrintNumber(jumlahLokasi)} ${escape(component.satuanLokasi)}`,
        `${simbokFormatPrintNumber(frekuensi)} ${escape(component.satuanFrekuensi)}`
      ].join(" × ");

      rows.push(`
        <tr>
          <td class="center">${rows.length + 1}</td>
          <td class="component-name">
            <strong>${escape(component.jenisBelanja)}</strong>
            <small>${escape(component.kodeRekeningBelanja)} ${escape(component.namaRekeningBelanja)}</small>
          </td>
          <td class="volume">${volumeText}</td>
          <td class="number">${simbokFormatPrintCurrency(hargaSatuan)}</td>
          <td class="number">${simbokFormatPrintCurrency(jumlah)}</td>
        </tr>
      `);
    });

    if (!rows.length) return "";

    rows.push(`
      <tr class="month-total">
        <td colspan="4">TOTAL ${month.toUpperCase()}</td>
        <td class="number">${simbokFormatPrintCurrency(totalBulan)}</td>
      </tr>
    `);

    return `
      <section class="month-section ${monthIndex === 0 ? "first-month" : ""}">
        <h3>${monthIndex + 1}. ${month.toUpperCase()}</h3>
        <table class="rpd-table">
          <thead>
            <tr>
              <th class="col-no">No</th>
              <th class="col-component">Komponen / Uraian Belanja</th>
              <th class="col-volume">Volume</th>
              <th class="col-price">Satuan Harga</th>
              <th class="col-amount">Jumlah</th>
            </tr>
          </thead>
          <tbody>${rows.join("")}</tbody>
        </table>
      </section>
    `;
  }).join("");

  // =====================================================
  // GRAFIK RPD BULANAN DAN KUMULATIF
  // =====================================================
  const chartW = 720;
  const chartH = 202;
  const plotLeft = 48;
  const plotRight = 680;
  const plotTop = 18;
  const plotBottom = 174;

  const maxMonthly = Math.max(1, ...months.map(month => monthTotals[month]));
  const barStep = (plotRight - plotLeft) / months.length;

  let cumulative = 0;
  let previousPct = null;

  const barRects = [];
  const monthLabels = [];
  const linePoints = [];

  const lineLabels = [];

  const displayValue = value =>
    Number(value).toLocaleString("id-ID");

  months.forEach((month, index) => {
    const value = monthTotals[month];

    cumulative += value;

    // Sisakan ruang 22% di atas batang tertinggi untuk label nominal
    const barHeight = (value / maxMonthly) * (plotBottom - plotTop) * 0.85;
    const x = plotLeft + index * barStep + 7;
    const y = plotBottom - barHeight;
    
    barRects.push(`
      <rect
        x="${x.toFixed(1)}"
        y="${y.toFixed(1)}"
        width="${Math.max(8, barStep - 14).toFixed(1)}"
        height="${Math.max(0, barHeight).toFixed(1)}"
        rx="3"
        fill="#93C5FD"
      >
        <title>${escape(month)}: ${escape(simbokFormatPrintCurrency(value))}</title>
      </rect>

      <text
        x="${(x + Math.max(8, barStep - 14) / 2).toFixed(1)}"
        y="${(y - 7).toFixed(1)}"
        text-anchor="middle"
        font-size="7"
        font-weight="bold"
        fill="${value > 0 ? "#17365d" : "#334155"}"
      >${displayValue(value)}</text>
    `);

    monthLabels.push(`
      <text
        x="${(plotLeft + index * barStep + barStep / 2).toFixed(1)}"
        y="192"
        text-anchor="middle"
      >
        ${["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][index]}
      </text>
    `);

    const pct = totalPagu > 0
      ? Math.min(100, (cumulative / totalPagu) * 100)
      : 0;

    const pointX = plotLeft + index * barStep + barStep / 2;

    // Skala garis mengikuti tinggi maksimum batang (85% area grafik).
    const maxLinePct = totalPagu > 0
      ? Math.min(
          100,
          (months.reduce(
            (total, namaBulan) => total + monthTotals[namaBulan],
            0
          ) / totalPagu) * 100
        )
      : 0;

    const maxBarHeight = (plotBottom - plotTop) * 0.85;

    const pointY = plotBottom - (
      maxLinePct > 0
        ? (pct / maxLinePct) * maxBarHeight
        : 0
    );

    linePoints.push(`${pointX.toFixed(1)},${pointY.toFixed(1)}`);

    // Garis kumulatif tanpa label angka pada setiap bulan.
    // Angka kumulatif akhir ditampilkan di bagian atas grafik.
    previousPct = pct;
  });

  const monthlyChart = `
    <svg
      class="chart-svg"
      viewBox="0 0 ${chartW} ${chartH}"
      role="img"
      aria-label="Grafik RPD bulanan dan persentase kumulatif"
    >
      <line
        x1="${plotLeft}" y1="${plotBottom}"
        x2="${plotRight}" y2="${plotBottom}"
        stroke="#94a3b8" stroke-width="1"
      />

      <line
        x1="${plotLeft}" y1="${plotTop}"
        x2="${plotLeft}" y2="${plotBottom}"
        stroke="#cbd5e1" stroke-width="1"
      />

      <line
        x1="${plotLeft}" y1="${plotTop}"
        x2="${plotRight}" y2="${plotTop}"
        stroke="#e2e8f0" stroke-dasharray="3 4"
      />

      ${barRects.join("")}

      <polyline
        points="${linePoints.join(" ")}"
        fill="none"
        stroke="#e28a21"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      ${linePoints.map(point => {
        const [x, y] = point.split(",");
        return `<circle cx="${x}" cy="${y}" r="3" fill="#e28a21"/>`;
      }).join("")}

      ${lineLabels.join("")}

      ${monthLabels.join("")}

      <text x="${plotLeft}" y="12" class="axis-label">
        RPD bulanan (batang)
      </text>

      <text x="${plotRight}" y="12" text-anchor="end" class="axis-label">
        Kumulatif: ${formatPercent(persentaseRPD)}%
      </text>
 
    </svg>
  `;

  // =====================================================
  // GRAFIK VOLUME KEGIATAN
  // =====================================================
  const maxVolume = Math.max(1, ...months.map(month => monthVolumes[month]));

  const volumeBars = months.map((month, index) => {
    const value = monthVolumes[month];
    const height = (value / maxVolume) * 88;
    const x = 34 + index * 54;

    return `
      <rect
        x="${x}"
        y="${116 - height}"
        width="31"
        height="${height}"
        rx="3"
        fill="#0f9f83"
      >
        <title>${escape(month)}: ${simbokFormatPrintNumber(value)} volume</title>
      </rect>

      <text
        x="${x + 15.5}"
        y="${109 - height}"
        text-anchor="middle"
        font-size="8"
        font-weight="bold"
        fill="#047863"
      >${Number(value).toLocaleString("id-ID")}</text>

      <text
        x="${x + 15.5}"
        y="134"
        text-anchor="middle"
      >
        ${["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][index]}
      </text>
    `;
  }).join("");

  const volumeChart = `
    <svg
      class="chart-svg"
      viewBox="0 0 700 140"
      role="img"
      aria-label="Grafik volume kebutuhan petugas per bulan"
    >
      <line
        x1="24"
        y1="116"
        x2="674"
        y2="116"
        stroke="#94a3b8"
      />

      ${volumeBars}
    </svg>
  `;

  // =====================================================
  // RINGKASAN TAHAP
  // =====================================================
  const stageCards = stageTotals.map((stage, index) => `
    <div class="stage-card stage-${index + 1}">
      <span>${stage.name}</span>

      <strong>${simbokFormatPrintCurrency(stage.total)}</strong>

      <small>
        ${stage.period} ·
        ${formatPercent(totalPagu > 0 ? stage.total / totalPagu * 100 : 0)}% dari pagu
      </small>
    </div>
  `).join("");

  const targetStatus = selisihTargetTahap3 >= 0
    ? "Mencapai target"
    : "Belum mencapai target";

  const targetCard = `
    <div class="stage-card target-card">
      <span>TARGET TAHAP 3 · 35% PAGU</span>

      <strong>${simbokFormatPrintCurrency(targetTahap3)}</strong>

      <small>
        Akumulasi RPD Tahap 1 + 2:
        ${simbokFormatPrintCurrency(akumulasiRPDTahap12)}
        (${formatPercent(realisasiTahap3Percent)}% dari pagu)
      </small>

      <small class="target-result">
        ${
          selisihTargetTahap3 >= 0
            ? `Melebihi target sebesar ${simbokFormatPrintCurrency(selisihTargetTahap3)}`
            : `Belum mencapai target, kurang ${simbokFormatPrintCurrency(Math.abs(selisihTargetTahap3))}`
        }
        ${
          bulanTercapaiTarget3
            ? ` · Target 35% tercapai pada bulan ${bulanTercapaiTarget3}.`
            : ""
        }
      </small>
    </div>
  `;

  const tanggalCetak = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  // =====================================================
  // HTML DOKUMEN CETAK
  // =====================================================

  return `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">

      <title>RPD ${escape(master.namaDetailMenu)}</title>

      <style>
        * {
          box-sizing: border-box;
        }

        @page {
          size: A4 portrait;
          margin: 7mm 12mm 12mm;
        }

        body {
          margin: 0;
          color: #222;
          font-family: Arial, sans-serif;
          font-size: 10px;
          line-height: 1.4;
        }

        .kop {
          display: flex;
          align-items: center;
          gap: 14px;
          padding-bottom: 8px;
          border-bottom: 3px double #000;
        }

        .kop img {
          width: 85px;
          height: 85px;
          object-fit: contain;
        }

        .kop-text {
          flex: 1;
          text-align: center;
          transform: translateX(-30px);
        }

        .kop-text div {
          margin: 1px 0;
        }

        .kop-pemerintah {
          font-size: 14px;
        }

        .kop-dinas {
          font-size: 18px;
          font-weight: bold;
        }

        .kop-instansi {
          font-size: 18px;
          font-weight: bold;
        }

        .kop-alamat {
          font-size: 8px;
        }

        .document-title {
          margin: 16px 0 12px;
          text-align: center;
        }

        .document-title h2 {
          margin: 0;
          font-size: 15px;
          text-decoration: underline;
        }

        .document-title p {
          margin: 3px 0;
          font-size: 11px;
          font-weight: bold;
        }

        .identity {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 12px;
        }

        .identity td {
          padding: 3px 5px;
          vertical-align: top;
        }

        .identity td:first-child {
          width: 155px;
        }

        .analysis {
          margin: 14px 0 18px;
          break-inside: auto;
        }

        .analysis-title {
          margin: 0 0 8px;
          padding-bottom: 5px;
          border-bottom: 2px solid #1e3a5f;
          color: #1e3a5f;
          font-size: 12px;
        }

        .chart-panel {
          margin: 8px 0;
          padding: 9px 10px 6px;
          border: 1px solid #d8e1ec;
          border-right: 1.5px solid #555;
          border-radius: 7px;
          break-inside: avoid;
        }

        .chart-panel h4 {
          margin: 0 0 5px;
          color: #24364f;
          font-size: 10px;
        }

        .chart-svg {
          display: block;
          width: 100%;
          height: auto;
        }

        .chart-svg text {
          fill: #475569;
          font-family: Arial, sans-serif;
          font-size: 10px;
        }

        .chart-svg .axis-label {
          fill: #64748b;
          font-size: 9px;
        }

        .chart-legend {
          display: flex;
          gap: 15px;
          margin: 0;
          padding-top: 2px;
          color: #475569;
          font-size: 8px;
        }

        .legend-dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          margin-right: 4px;
          border-radius: 2px;
        }

        .stage-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 7px;
          margin: 9px 0;
        }

        .stage-card {
          min-width: 0;
          padding: 9px 10px;
          border: 1px solid #d8e1ec;
           border-right: 1.5px solid #555;
          border-left: 4px solid #2563eb;
          border-radius: 6px;
          background: #f8fafc;
          break-inside: avoid;
        }

        .stage-card span {
          display: block;
          margin-bottom: 4px;
          color: #475569;
          font-size: 8px;
          font-weight: bold;
          letter-spacing: .3px;
        }

        .stage-card strong {
          display: block;
          color: #172b4d;
          font-size: 12px;
        }

        .stage-card small {
          display: block;
          margin-top: 3px;
          color: #64748b;
          font-size: 8px;
        }

        .stage-2 {
          border-left-color: #0f9f83;
        }

        .stage-3 {
          border-left-color: #d97706;
        }

        .target-card {
          border-left-color: #7c3aed;
          background: #faf7ff;
        }

        .target-card .target-result {
          color: ${selisihTargetTahap3 >= 0 ? "#047857" : "#b45309"};
          font-weight: bold;
        }

        .period-note {
          margin: 6px 0 10px;
          padding: 7px 9px;
          border: 1px solid #e2e8f0;
          background: #f8fafc;
          color: #475569;
          font-size: 8px;
        }

        .month-section {
          margin-top: 12px;
        }

        .month-section h3 {
          margin: 0 0 5px;
          padding: 5px 7px;
          background: #e8edf3;
          border: 1px solid #777;
          border-right: 1.5px solid #555;
          font-size: 10px;
          box-sizing: border-box;
          width: calc(100% - 1px);
        }

        /* Memulai halaman kedua dari ringkasan komponen belanja */
        .rpd-detail-page {
          break-before: page;
          page-break-before: always;
          padding-top: 9mm;
        }

        /* Januari tidak lagi memulai halaman baru karena sudah
          berada tepat setelah ringkasan pada halaman kedua. */
        .rpd-detail-page .first-month {
          break-before: auto;
          page-break-before: auto;
        }

        /* Definisi operasional pada awal halaman kedua. */
        .print-definition {
          margin: 0 0 12px;
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .print-definition h3 {
          margin: 0 0 6px;
          padding: 6px 8px;
          border: 1px solid #777;
          background: #e8edf3;
          color: #222;
          font-size: 10px;
          font-weight: bold;
        }

        /* Kotak definisi operasional fleksibel mengikuti isi teks. */
        .print-definition-content {
          display: block;
          width: 100%;
          height: auto;
          min-height: 0;
          box-sizing: border-box;

          margin: 0;
          padding: 8px 10px;

          border: 1px solid #b8c0ca;
          background: #fff;
          color: #333;

          font-family: Arial, Helvetica, sans-serif;
          font-size: 9px;
          line-height: 1.6;

          text-align: justify;
          text-indent: 0;

          white-space: normal;
          overflow-wrap: anywhere;
        }

        /* Pastikan paragraf tidak memiliki margin otomatis. */
        .print-definition-content p {
          margin: 0;
          text-align: justify !important;
          text-indent: 0;
        }

        /* Ringkasan dijaga agar tidak terpotong antarhalaman */
        .print-component-summary {
          margin: 0 0 12px;
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .print-component-summary h3 {
          margin: 0 0 7px;
          padding: 6px 8px;
          border: 1px solid #777;
          background: #e8edf3;
          font-size: 10px;
        }

        /* Judul bagian Rencana Penggunaan Dana Bulanan */
        .print-monthly-summary {
          margin: 20px 0 2px;
          break-after: avoid;
          page-break-after: avoid;
        }

        /* Tampilan judul bagian */
        .print-monthly-summary h3 {
          margin: 0;
          padding: 6px 8px;
          border: 1px solid #777;
          background: #e8edf3;
          color: #222;
          font-size: 10px;
          font-weight: bold;
        }

        /* Merapatkan judul bulan pertama ke judul bagian bulanan */
        .rpd-detail-page .month-section.first-month {
          margin-top: 5px;
        }

        .print-component-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          border: 1px solid #777;
        }

        .print-component-table th,
        .print-component-table td {
          padding: 5px 4px;
          border: 1px solid #777;
          font-size: 8px;
          overflow-wrap: anywhere;
        }

        .print-component-table th {
          background: #f0f0f0;
          text-align: center;
        }

        .print-component-table tbody tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .print-component-table tfoot td {
          background: #f0f0f0;
          font-weight: bold;
        }

        .print-summary-no {
          width: 5%;
          text-align: center;
        }

        .print-summary-name {
          width: 31%;
        }

        .print-summary-volume {
          width: 29%;
        }

        .print-summary-price {
          width: 15%;
          text-align: right;
        }

        .print-summary-total {
          width: 20%;
          text-align: right;
          font-weight: bold;
        }

        .print-component-table small {
          display: block;
          margin-top: 2px;
          color: #444;
          font-size: 7px;
        }

        .print-summary-empty {
          text-align: center;
          color: #555;
        }

        .rpd-table {
          width: calc(100% - 1px);
          max-width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          border: 1px solid #777;
        }

        .rpd-table th,
        .rpd-table td {
          border: 1px solid #777;
          padding: 5px 4px;
          overflow-wrap: anywhere;
        }

        .rpd-table th {
          background: #f0f0f0;
          text-align: center;
          font-size: 8px;
        }

        .rpd-table td {
          font-size: 8px;
        }

        .rpd-table {
          border-right: 1.5px solid #555;
        }

        .rpd-table th:last-child,
        .rpd-table td:last-child {
          border-right: 1.5px solid #555;
        }

        .col-no {
          width: 4%;
        }

        .col-component {
          width: 37%;
        }

        .col-volume {
          width: 34%;
        }

        .col-price {
          width: 12%;
        }

        .col-amount {
          width: 13%;
        }

        .center {
          text-align: center;
        }

        .number {
          text-align: right;
        }

        .volume {
          text-align: center;
        }

        .component-name small,
        .rpd-table td small {
          display: block;
          margin-top: 2px;
          color: #555;
          font-size: 7px;
        }

        .month-total td {
          font-weight: bold;
          background: #f0f0f0;
        }

        .month-total td:first-child {
          text-align: right;
        }

        .summary {
          width: calc(100% - 1px);
          max-width: 100%;
          margin-top: 18px;
          border-collapse: collapse;
          table-layout: fixed;
          border: 1px solid #777;
        }

        .summary td {
          padding: 5px 7px;
          border: 1px solid #777;
        }

        .summary td:last-child {
          text-align: right;
          width: 190px;
          border-right: 1px solid #777;
        }

        .summary .grand-total {
          font-weight: bold;
          background: #f0f0f0;
        }

        .signature {
          width: 100%;
          margin-top: 35px;
          page-break-inside: avoid;
          break-inside: avoid;
        }

        .signature td {
          width: 33.33%;
          text-align: center;
          vertical-align: top;
          padding: 0 5px;
          font-size: 9px;
        }

        .signature-space {
          height: 65px;
        }

        .document-footer {
          margin-top: 8px;
          margin-bottom: 15px;
          text-align: left;
          font-size: 6px;
          color: #777;
        }

        .print-button {
          display: block;
          margin: 20px auto;
          padding: 10px 22px;
          border: 0;
          border-radius: 5px;
          background: #0f766e;
          color: white;
          cursor: pointer;
        }

        @media print {
          .print-button {
            display: none;
          }

          thead {
            display: table-header-group;
          }

          tr {
            break-inside: avoid;
          }

          .month-section {
            break-inside: auto;
          }

          .analysis-title,
          .chart-panel,
          .stage-card {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }

          /* Samakan ketebalan garis kanan pada hasil PDF */
          .chart-panel,
          .stage-card {
            border-right: 1px solid #d8e1ec !important;
          }
        }
      </style>
    </head>

    <body>
      <div class="first-page-header">

        <div class="kop">
          <img
            src="https://i.ibb.co.com/tMMPJP0T/Kabupaten-Bandung.png"
            alt="Logo Kabupaten Bandung"
          >

          <div class="kop-text">
            <div class="kop-pemerintah">PEMERINTAH KABUPATEN BANDUNG</div>
            <div class="kop-dinas">DINAS KESEHATAN</div>
            <div class="kop-instansi">PUSKESMAS NAMBO</div>
            <div class="kop-alamat">
              Jl. Raya Arjasari No.110 Arjasari 40379 Kabupaten Bandung Provinsi Jawa Barat Telp. (022) 5940017
            </div>
            <div class="kop-alamat">
              Email: pkmnambo.bandungkab@gmail.com |
              Website: www.pkmnambo.bandungkab.go.id
            </div>
          </div>
        </div>

        <div class="document-title">
          <h2>RENCANA PENGGUNAAN DANA</h2>
          <p>DAK NON FISIK - BANTUAN OPERASIONAL KESEHATAN</p>
          <p>TAHUN ANGGARAN ${escape(master.tahunAnggaran)}</p>
        </div>

        <table class="identity">
          <tr><td>Kode Detail Menu</td><td>:</td><td>${escape(master.kodeDetailMenu)}</td></tr>
          <tr><td>Nama Detail Menu</td><td>:</td><td>${escape(master.namaDetailMenu)}</td></tr>
          <tr><td>Menu</td><td>:</td><td>${escape(master.namaMenu)}</td></tr>
          <tr><td>Rincian Menu</td><td>:</td><td>${escape(master.namaRincianMenu)}</td></tr>
          <tr><td>Penanggungjawab Kegiatan</td><td>:</td><td>${escape(master.namaPemegangProgram)}</td></tr>
          <tr>
            <td>${labelIdentitas}</td>
            <td>:</td>
            <td>${escape(master.nipPemegangProgram)}</td>
          </tr>
          <tr><td>Indikator Output</td><td>:</td><td>${escape(targetProgram.uraian)}</td></tr>
          <tr><td>Jumlah Target</td><td>:</td><td>${escape(targetProgram.jumlah)} ${escape(targetProgram.satuan)}</td></tr>
        </table>
      </div>

      <section class="analysis">
        <h3 class="analysis-title">RINGKASAN DAN ANALISIS RPD</h3>

        <div class="chart-panel">
          <h4>Grafik RPD Bulanan dan Persentase Kumulatif</h4>
          ${monthlyChart}

          <div class="chart-legend">
            <span><i class="legend-dot" style="background:#2563eb"></i>RPD bulanan</span>
            <span><i class="legend-dot" style="background:#e28a21"></i>Persentase kumulatif terhadap pagu</span>
          </div>
        </div>

        <div class="stage-grid">
          ${stageCards}
          ${targetCard}
        </div>

        <div class="chart-panel">
          <h4>Grafik Kebutuhan Petugas per Bulan</h4>
          ${volumeChart}
        </div>
       
      </section>
      
      <!-- HALAMAN KEDUA: DEFINISI, RINGKASAN KOMPONEN DAN RPD BULANAN -->
      <div class="rpd-detail-page">

        <!-- Definisi operasional dari Master Detail Menu -->
        <section class="print-definition">

          <h3>DEFINISI OPERASIONAL</h3>

          <div class="print-definition-content">
            ${escape(master.definisiOperasional || "Belum ada definisi operasional.")}
          </div>

        </section>

        <!-- Ringkasan komponen belanja -->
        ${componentSummaryHTML}

        <!-- Judul bagian rencana penggunaan dana bulanan -->
        <section class="print-monthly-summary">
          <h3>RENCANA PENGGUNAAN DANA BULANAN</h3>
        </section>

        <!-- Rincian RPD Januari sampai Desember -->
        ${monthSections || "<p>Belum ada komponen RPD yang digunakan.</p>"}

      </div>

      <table class="summary">
        <tr>
          <td>Total Pagu</td>
          <td>${simbokFormatPrintCurrency(totalPagu)}</td>
        </tr>
        <tr>
          <td>Total RPD</td>
          <td>${simbokFormatPrintCurrency(totalRPD)}</td>
        </tr>
        <tr>
          <td>Persentase RPD</td>
          <td>${formatPercent(persentaseRPD)}%</td>
        </tr>
        <tr class="grand-total">
          <td>Sisa Anggaran</td>
          <td>${simbokFormatPrintCurrency(sisaAnggaran)}</td>
        </tr>
      </table>

      <div class="document-footer">
        Dokumen ini dihasilkan secara elektronik melalui
        <strong>SimBOK – Smart Office Puskesmas Nambo</strong>
      </div>

      <table class="signature">
        <tr>
          <td>
            Mengetahui,<br>
            Kepala Puskesmas Nambo

            <div class="signature-space"></div>

            <strong>dr. Hengky Farnando</strong><br>
            NIP 198410292009021002
          </td>

          <td>
            Menyetujui,<br>
            Pejabat Pelaksana Teknis Kegiatan

            <div class="signature-space"></div>

            <strong>Yulvia Widhiyaningsih, S.KM, M.M</strong><br>
            NIP 197307192005012006
          </td>

          <td>
            Arjasari, ${tanggalCetak}<br>
            Penanggungjawab Kegiatan

            <div class="signature-space"></div>

            <strong>${escape(master.namaPemegangProgram)}</strong><br>
            ${labelIdentitas} ${escape(master.nipPemegangProgram)}
          </td>
        </tr>
      </table>

      <button class="print-button" onclick="window.print()">
        Cetak / Simpan PDF
      </button>
    </body>
    </html>
  `;
}




/* Membuka dokumen RPD dan langsung menampilkan dialog Print. */
function simbokPrintRPD() {
  const master = simbokRpdEditingMaster;

  if (!master) {
    simbokShowFeedbackModal({
      type: "error",
      title: "RPD Tidak Ditemukan",
      message: "Silakan buka RPD terlebih dahulu."
    });
    return;
  }

  const components = simbokRpdDraftComponents;

  const targetProgram = {
    uraian: document.getElementById("simbokRpdTargetUraian")?.value || "",
    jumlah: document.getElementById("simbokRpdTargetJumlah")?.value || "",
    satuan: document.getElementById("simbokRpdTargetSatuan")?.value || ""
  };

  const html = simbokGenerateRPDPrintHTML(
    master,
    components,
    targetProgram
  );

  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    simbokShowFeedbackModal({
      type: "error",
      title: "Popup Diblokir",
      message: "Izinkan popup pada browser untuk mencetak dokumen RPD."
    });
    return;
  }

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();

  // Tunggu dokumen selesai dirender, kemudian buka dialog cetak.
  setTimeout(() => {
    if (printWindow.closed) return;

    printWindow.focus();
    printWindow.print();
  }, 1000);
}



/* ==========================================================================================================================
   SIMBOK — RENCANA BULANAN (POA)
========================================================================================================================== */
/* ======================================================
   SIMBOK — DATA DAN FIRESTORE POA
====================================================== */
const SIMBOK_COLLECTION_POA = "simbok_poa_bulanan";


/* Satu dokumen untuk satu Detail Menu dalam satu tahun anggaran. */
function simbokGetPoaDocumentId(master) {
  if (!master || !master.kodeDetailMenu) return "";

  const year = Number(master.tahunAnggaran);

  if (!Number.isInteger(year)) return "";

  return `POA_${year}_${master.kodeDetailMenu}`;
}
  

/* ======================================================
   SIMBOK — STATUS KUNCI BULAN POA
   Collection dan dokumen terpisah dari penguncian RPD.
====================================================== */

// Collection khusus status kunci bulan POA.
const SIMBOK_COLLECTION_POA_LOCK = "simbok_poa_kunci_bulan";

// Cache status penguncian POA.
let simbokPoaLockRecords = [];
let simbokPoaLockLoaded = false;
let simbokPoaLockLoadPromise = null;


/* Membentuk ID dokumen kunci berdasarkan tahun anggaran. */
function simbokGetPoaLockDocumentId(year) {
  const tahun = Number(year);

  if (!Number.isInteger(tahun)) return "";

  return `POA_LOCK_${tahun}`;
}


/* Memuat status penguncian bulan POA dari Firestore. */
async function simbokLoadPoaLock(forceRefresh = false) {
  if (simbokPoaLockLoaded && !forceRefresh) {
    return simbokPoaLockRecords;
  }

  if (simbokPoaLockLoadPromise) {
    return simbokPoaLockLoadPromise;
  }

  simbokPoaLockLoadPromise = (async () => {
    try {
      simbokPoaLockRecords = await simbokGetCollection(
        SIMBOK_COLLECTION_POA_LOCK
      );

      simbokPoaLockLoaded = true;

      return simbokPoaLockRecords;

    } catch (error) {
      simbokPoaLockLoaded = false;
      throw error;

    } finally {
      simbokPoaLockLoadPromise = null;
    }
  })();

  return simbokPoaLockLoadPromise;
}


/* Mengambil dokumen penguncian untuk tahun tertentu. */
function simbokGetPoaLockRecord(year) {
  const documentId = simbokGetPoaLockDocumentId(year);

  if (!documentId) return null;

  return simbokPoaLockRecords.find(item =>
    item.id === documentId
  ) || null;
}


/* Memeriksa apakah bulan POA sedang terkunci. */
function simbokIsPoaMonthLocked(year, month) {
  const monthNumber = Number(month);
  const monthName = SIMBOK_RPD_MONTHS[monthNumber - 1];

  if (!monthName) return false;

  const record = simbokGetPoaLockRecord(year);

  return record?.statusBulan?.[monthName]?.locked === true;
}


/* Menyimpan status kunci atau buka kunci bulan POA. */
async function simbokSetPoaMonthLock(months, locked, year) {

  // Pastikan hanya SUPERADMIN yang dapat mengelola penguncian.
  if (!simbokIsSuperAdmin()) {
    simbokShowFeedback(
      "Hanya SUPERADMIN yang dapat mengelola kunci bulan POA.",
      "warning"
    );
    return false;
  }

  const tahun = Number(year);

  if (
    !Number.isInteger(tahun) ||
    !Array.isArray(months) ||
    !months.length
  ) {
    return false;
  }

  try {
    await simbokLoadPoaLock();

    const documentId = simbokGetPoaLockDocumentId(tahun);
    const existing = simbokGetPoaLockRecord(tahun);
    const session = simbokGetSessionUser();

    // Identitas pengguna yang melakukan perubahan.
    const actor = {
      nip: String(session.nip || ""),
      nama: String(session.nama || ""),
      role: String(session.role || "")
    };

    // Pertahankan status bulan lain yang tidak diubah.
    const statusBulan = {
      ...(existing?.statusBulan || {})
    };

    // Perbarui bulan yang dipilih.
    months.forEach(month => {
      if (!SIMBOK_RPD_MONTHS.includes(month)) return;

      statusBulan[month] = locked
        ? {
            locked: true,
            lockedAt: new Date(),
            lockedBy: actor
          }
        : {
            locked: false,
            unlockedAt: new Date(),
            unlockedBy: actor
          };
    });

    // Simpan ke collection khusus penguncian POA.
    await setDoc(
      doc(
        smartofficeFirestore,
        SIMBOK_COLLECTION_POA_LOCK,
        documentId
      ),
      {
        tahunAnggaran: tahun,
        statusBulan,
        updatedAt: serverTimestamp(),
        updatedBy: actor
      },
      { merge: true }
    );

    // Perbarui cache lokal agar tampilan langsung mengikuti data terbaru.
    const updatedRecord = {
      id: documentId,
      tahunAnggaran: tahun,
      statusBulan
    };

    const index = simbokPoaLockRecords.findIndex(item =>
      item.id === documentId
    );

    if (index >= 0) {
      simbokPoaLockRecords[index] = updatedRecord;
    } else {
      simbokPoaLockRecords.push(updatedRecord);
    }

    simbokPoaLockLoaded = true;

    return true;

  } catch (error) {
    console.error(
      "Gagal menyimpan status kunci POA:",
      error
    );

    simbokShowFeedback(
      "Status kunci POA gagal disimpan. Periksa koneksi dan izin Firestore.",
      "error"
    );

    return false;
  }
}


/* ======================================================
   SIMBOK — RENDER MODAL KUNCI BULAN POA
====================================================== */

/* Menampilkan 12 bulan beserta status pengunciannya. */
function simbokRenderPoaLockChoices() {
  const list = document.getElementById("simbokPoaLockMonthList");
  const action = document.getElementById("simbokPoaLockAction");
  const info = document.getElementById("simbokPoaLockInfo");

  if (!list || !action) return;

  const year = Number(
    document.getElementById("simbokPoaLockModal")?.dataset.year || 0
  );

  const record = simbokGetPoaLockRecord(year);
  const isLocking = action.value === "lock";

  list.innerHTML = SIMBOK_RPD_MONTHS.map((month, index) => {

    // Status bulan berdasarkan data Firestore.
    const locked =
      record?.statusBulan?.[month]?.locked === true;

    // Bulan hanya dapat dipilih jika statusnya sesuai tindakan.
    const available = isLocking ? !locked : locked;

    return `
      <label class="simbok-rpd-lock-month ${!available ? "is-disabled" : ""}">

        <input
          type="checkbox"
          value="${simbokEscape(month)}"
          data-poa-lock-month
          ${available ? "" : "disabled"}
        >

        <span class="simbok-rpd-lock-month-number">
          ${String(index + 1).padStart(2, "0")}
        </span>

        <span class="simbok-rpd-lock-month-name">
          <strong>${simbokEscape(month)}</strong>
          <small>${locked ? "Terkunci" : "Terbuka"}</small>
        </span>

        <span class="simbok-rpd-lock-status ${locked ? "is-locked" : "is-open"}">
          ${locked ? "Terkunci" : "Terbuka"}
        </span>

      </label>
    `;
  }).join("");

  if (info) {
    info.textContent = isLocking
      ? "Centang bulan yang akan dikunci. Data POA tetap tersimpan."
      : "Centang bulan yang akan dibuka kembali agar dapat diedit.";
  }

  simbokUpdatePoaLockCount();
}


/* Memperbarui jumlah bulan yang dipilih. */
function simbokUpdatePoaLockCount() {
  const list = document.getElementById("simbokPoaLockMonthList");
  const count = document.getElementById("simbokPoaLockCount");
  const confirmButton = document.getElementById("simbokConfirmPoaLock");

  if (!list) return;

  const selected = list.querySelectorAll(
    "[data-poa-lock-month]:checked"
  ).length;

  const available = list.querySelectorAll(
    "[data-poa-lock-month]:not(:disabled)"
  ).length;

  if (count) {
    count.textContent = `${selected} dari ${available} bulan dipilih`;
  }

  if (confirmButton) {
    confirmButton.disabled = selected === 0;
  }
}


/* Menutup modal pengaturan kunci bulan POA. */
function simbokClosePoaLockModal() {
  const modal = document.getElementById("simbokPoaLockModal");

  if (modal) {
    modal.hidden = true;
  }
}


/* Memuat seluruh dokumen POA ke cache. */
async function simbokLoadPoa(forceRefresh = false) {
  if (simbokPoaLoaded && !forceRefresh) {
    return simbokPoaData;
  }

  if (simbokPoaLoadPromise) {
    return simbokPoaLoadPromise;
  }

  simbokPoaLoadPromise = (async () => {
    try {
      const records = await simbokGetCollection(
        SIMBOK_COLLECTION_POA
      );

      simbokPoaData = records.map(item => ({
        ...item,
        tahunAnggaran: Number(item.tahunAnggaran || 0),
        rencanaBulanan:
          item.rencanaBulanan &&
          typeof item.rencanaBulanan === "object"
            ? item.rencanaBulanan
            : {}
      }));

      simbokPoaLoaded = true;
      return simbokPoaData;

    } catch (error) {
      simbokPoaLoaded = false;
      throw error;

    } finally {
      simbokPoaLoadPromise = null;
    }
  })();

  return simbokPoaLoadPromise;
}

/* Mengambil dokumen induk POA satu kegiatan. */
function simbokGetPoaDocument(master) {
  const documentId = simbokGetPoaDocumentId(master);

  if (!documentId) return null;

  return simbokPoaData.find(item =>
    item.id === documentId
  ) || null;
}

/* Menghapus seluruh dokumen POA tahunan dari card Rencana Bulanan. */
async function simbokDeletePoaCard(firestoreId, button) {
  const master = simbokMasters.find(item =>
    String(item.firestoreId) === String(firestoreId)
  );

  if (!master) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Data Tidak Ditemukan",
      message: "Master Detail Menu tidak ditemukan."
    });
    return;
  }

  // Penghapusan seluruh POA tahunan khusus SUPERADMIN & PENGELOLA.
  if (!simbokCanManageAll()) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Akses Ditolak",
      message: "Hanya SUPERADMIN & PENGELOLA yang dapat menghapus POA kegiatan."
    });
    return;
  }

  const documentId = simbokGetPoaDocumentId(master);

  if (!documentId) return;

  // Pastikan cache POA tersedia.
  try {
    if (!simbokPoaLoaded) {
      await simbokLoadPoa();
    }

    const poa = simbokPoaData.find(item =>
      item.id === documentId
    );

    if (!poa) {
      await simbokShowFeedbackModal({
        type: "warning",
        title: "POA Tidak Ditemukan",
        message: "Dokumen POA kegiatan ini tidak ditemukan."
      });
      return;
    }

    // Konfirmasi sebelum menghapus seluruh rencana tahunan.
    const confirmed = await simbokShowFeedbackModal({
      type: "danger",
      title: "Hapus POA Kegiatan?",
      message:
        `Anda akan menghapus seluruh POA tahunan untuk kegiatan:\n\n` +
        `${master.namaDetailMenu}\n` +
        `Kode: ${master.kodeDetailMenu}\n` +
        `Tahun Anggaran: ${master.tahunAnggaran}\n\n` +
        "Seluruh rencana bulanan yang tersimpan akan dihapus. " +
        "Data Master Detail Menu dan RPD tetap dipertahankan.",
      confirmText: "Ya, Hapus POA",
      cancelText: "Batal"
    });

    if (!confirmed) return;

    if (button) button.disabled = true;

    // Hapus hanya dokumen pada collection POA.
    await deleteDoc(
      doc(
        smartofficeFirestore,
        SIMBOK_COLLECTION_POA,
        documentId
      )
    );

    // Sinkronkan cache lokal.
    simbokPoaData = simbokPoaData.filter(item =>
      item.id !== documentId
    );

    // Render ulang daftar card POA.
    await simbokRenderPoaCards();

    await simbokShowFeedbackModal({
      type: "success",
      title: "POA Berhasil Dihapus",
      message:
        `POA kegiatan ${master.namaDetailMenu} berhasil dihapus. ` +
        "Data Master dan RPD tetap tersimpan."
    });

  } catch (error) {
    console.error("[simBOK] Gagal menghapus POA:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Menghapus POA",
      message:
        error.message ||
        "Terjadi kesalahan saat menghapus POA. Periksa koneksi dan izin Firestore."
    });

  } finally {
    if (button) button.disabled = false;
  }
}

/* Mengambil data POA pada bulan tertentu. */
function simbokGetPoa(master, month) {
  const document = simbokGetPoaDocument(master);
  const monthNumber = Number(month);

  if (
    !document ||
    !Number.isInteger(monthNumber) ||
    monthNumber < 1 ||
    monthNumber > 12
  ) {
    return null;
  }

  const monthName = SIMBOK_RPD_MONTHS[monthNumber - 1];
  const monthData = document.rencanaBulanan?.[monthName];

  if (!monthData) return null;

  return {
    ...document,
    ...monthData,
    id: document.id,
    bulan: monthNumber,
    namaBulan: monthName
  };
}


/* Mengambil baseline RPD berdasarkan Detail Menu dan bulan terpilih. */
function simbokGetPoaBaseline(master, month) {
  if (!master) return null;

  const rpdId = simbokGetRPDDocumentId(master);
  const rpd = simbokRPDData.find(item => item.id === rpdId);
  const monthNumber = Number(month);

  if (
    !rpd ||
    !Number.isInteger(monthNumber) ||
    monthNumber < 1 ||
    monthNumber > 12
  ) {
    return null;
  }

  const monthName = SIMBOK_RPD_MONTHS[monthNumber - 1];

  const components = (rpd.komponenRPD || []).map(component => {
    const monthlyData = component.bulan?.[monthName] || {};

    return {
      ...component,
      dataRPD: {
        digunakan: monthlyData.digunakan === true,
        jumlahLokasi: Number(monthlyData.jumlahLokasi || 0),
        frekuensi: Number(monthlyData.frekuensi || 0),
        hargaSatuan: Number(monthlyData.hargaSatuan || 0),
        jumlah: Number(monthlyData.jumlah || 0)
      }
    };
  });

  return {
    masterId: master.firestoreId,
    tahunAnggaran: Number(master.tahunAnggaran),
    bulan: monthNumber,
    namaBulan: monthName,
    rpdId,
    totalPagu: Number(master.totalPagu || 0),
    komponenRPD: components
  };
}


/* Mengambil sumber data POA: POA tersimpan lebih utama daripada baseline RPD. */
function simbokGetPoaSource(master, month) {
  const existingPoa = simbokGetPoa(master, month);

  if (existingPoa) {
    return {
      source: "poa",
      data: existingPoa
    };
  }

  return {
    source: "rpd",
    data: simbokGetPoaBaseline(master, month)
  };
}



/* ======================================================
   SIMBOK — POA: MODAL DAN EDITOR RENCANA AKTUAL
====================================================== */

let simbokPoaEditingMaster = null;
let simbokPoaEditingMonth = 0;
let simbokPoaDraftComponents = [];
let simbokPoaCurrentSource = "rpd";

let simbokPoaAvailableMasters = [];


/* Membuka modal Add POA dengan daftar Detail Menu
   yang belum memiliki POA pada bulan terpilih. */
async function simbokOpenPoaAddModal() {
  
  const modal = document.getElementById("simbokPoaModal");

  const month = Number(
    document.getElementById("simbokPoaMonthFilter")?.value || 0
  );

  const year = Number(
    document.getElementById("simbokPlanYearMonthly")?.value || 0
  );

  if (!modal) return;

  if (!month) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Pilih Bulan Terlebih Dahulu",
      message: "Pilih bulan pada filter Rencana Bulanan sebelum menambahkan POA."
    });
    return;
  }

    try {
    // Pastikan status kunci POA sudah dimuat dari Firestore.
    if (!simbokPoaLockLoaded) {
      await simbokLoadPoaLock();
    }

    // Bulan terkunci tidak boleh membuat POA baru.
    if (simbokIsPoaMonthLocked(year, month)) {
      await simbokShowFeedbackModal({
        type: "warning",
        title: "Bulan Rencana Terkunci",
        message:
          `Rencana Bulanan ${SIMBOK_RPD_MONTHS[month - 1]} ${year} ` +
          "sudah dikunci. POA baru tidak dapat ditambahkan."
      });

      return;
    }

    if (!simbokRPDLoaded) {
      await simbokLoadRPD();
    }

    if (!simbokPoaLoaded) {
      await simbokLoadPoa();
    }

    simbokPoaEditingMaster = null;
    simbokPoaEditingMonth = month;
    simbokPoaDraftComponents = [];
    simbokPoaCurrentSource = "empty";

    const pickerSection = document.getElementById(
      "simbokPoaPickerSection"
    );

    if (pickerSection) pickerSection.hidden = false;

    // Pastikan editor belum tampil sebelum Detail Menu dipilih.
    const editorSection = document.getElementById(
      "simbokPoaEditorSection"
    );

    if (editorSection) editorSection.hidden = true;

    const monthSelect = document.getElementById(
      "simbokPoaModalMonth"
    );

    if (monthSelect) {
      // Mengisi bulan sesuai filter yang dipilih.
      monthSelect.value = String(month);

      // Mengunci pilihan bulan pada mode tambah POA.
      monthSelect.disabled = true;
    }

    const monthName = SIMBOK_RPD_MONTHS[month - 1];

    const monthLabel = document.getElementById(
      "simbokPoaSelectedMonth"
    );

    if (monthLabel) {
      monthLabel.textContent = monthName;
    }

    const yearLabel = document.getElementById(
      "simbokPoaSelectedYear"
    );

    if (yearLabel) {
      yearLabel.textContent = String(year);
    }

    // Detail Menu yang sudah memiliki POA bulan ini
    // tidak dimasukkan ke daftar pilihan.
    simbokPoaAvailableMasters = simbokMasters.filter(master => {
      if (Number(master.tahunAnggaran) !== year) {
        return false;
      }

      return !simbokGetPoa(master, month);
    });

    const search = document.getElementById(
      "simbokPoaDetailSearchModal"
    );

    if (search) search.value = "";

    simbokRenderPoaDetailChoices();

    simbokResetPoaIdentity();

    const sourceLabel = document.getElementById(
      "simbokPoaSource"
    );

    if (sourceLabel) {
      sourceLabel.textContent =
        `Periode rencana: ${monthName} ${year}`;
    }

    const saveButton = document.getElementById(
      "simbokSavePoa"
    );

    if (saveButton) {
      saveButton.disabled = true;
    }

    const addComponentButton = document.getElementById(
      "simbokPoaAddComponent"
    );

    if (addComponentButton) {
      addComponentButton.hidden = true;
    }

    modal.dataset.mode = "add";

    const modalTitle = document.getElementById(
      "simbokPoaModalTitle"
    );

    if (modalTitle) {
      modalTitle.textContent = "Tambah Rencana Bulanan";
    }

    modal.hidden = false;
    console.log("TES: MODAL POA DITAMPILKAN", modal.hidden);

  } catch (error) {
    console.error("Gagal membuka modal Add POA:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Membuka Add POA",
      message:
        "Data Detail Menu atau POA gagal dimuat. Silakan coba kembali."
    });
  }
}

/* Membuka modal POA yang sudah tersimpan untuk diedit atau dilihat. */
async function simbokOpenPoaModal(
  master,
  month = 0,
  requestedMode = "edit"
) {
  if (!master) return;

  const modal = document.getElementById("simbokPoaModal");
  const monthSelect = document.getElementById("simbokPoaModalMonth");

  if (!modal || !monthSelect) return;

  // Mengaktifkan pilihan bulan kembali pada mode edit.
  monthSelect.disabled = false;

  simbokPoaEditingMaster = master;
  
  // Mengisi identitas Detail Menu sesuai ID yang tersedia di HTML.
  const identity = {
    simbokPoaKode: master.kodeDetailMenu || "-",
    simbokPoaNama: master.namaDetailMenu || "-",
    simbokPoaKodeMenu: master.kodeMenu || "-",
    simbokPoaNamaMenu: master.namaMenu || "-",
    simbokPoaKodeRincianMenu: master.kodeRincianMenu || "-",
    simbokPoaNamaRincianMenu: master.namaRincianMenu || "-",
    simbokPoaPemegang: master.namaPemegangProgram || "-"
  };

  // Mengisi elemen hanya jika ID tersedia di HTML.
  Object.entries(identity).forEach(([id, value]) => {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = value;
    } else {
      console.warn(`[simBOK] Elemen ${id} tidak ditemukan di HTML.`);
    }
  });

  // Muat ulang metadata berdasarkan Master Detail Menu yang sedang dibuka.
  // Mencegah metadata kegiatan sebelumnya tertinggal di modal.
  simbokPopulatePoaMetadata(master);

  // Mengisi Tahun Anggaran pada input editor POA.
  const yearInput = document.getElementById("simbokPoaEditorYear");

  if (yearInput) {
    yearInput.value = String(master.tahunAnggaran || "");
  }

  const initialMonth = Number(
    month || simbokGetPoaSelectedMonth() || 0
  );

  monthSelect.value =
    initialMonth >= 1 && initialMonth <= 12
      ? String(initialMonth)
      : "";

  // Mode lihat detail selalu read-only.
  // Mode edit tetap harus memenuhi hak akses pengguna.
  const canManage = simbokCanManageRPD(master);

  const readOnly =
    requestedMode === "view" || !canManage;

  modal.dataset.mode = readOnly ? "view" : "edit";

  // Kunci seluruh informasi pelaksanaan pada mode Lihat Detail.
  monthSelect.disabled = readOnly;

  [
    "simbokPoaLokasiPelaksanaan",
    "simbokPoaTenagaPelaksana"
  ].forEach(id => {
    const input = document.getElementById(id);
    if (input) input.disabled = readOnly;
  });

  const saveButton = document.getElementById("simbokSavePoa");

  if (saveButton) {
    saveButton.hidden = readOnly;
    saveButton.disabled = readOnly;
  }

  // Sembunyikan pemilih Detail Menu karena pengguna membuka
  // POA yang sudah ada melalui tombol Edit atau Lihat Detail.
  const pickerSection = document.getElementById(
    "simbokPoaPickerSection"
  );

  if (pickerSection) {
    pickerSection.hidden = true;
  }

  // Tampilkan editor POA agar seluruh isi modal terlihat.
  const editorSection = document.getElementById(
    "simbokPoaEditorSection"
  );

  if (editorSection) {
    editorSection.hidden = false;
  }

  // Tampilkan modal setelah editor siap.
  modal.hidden = false;

  if (monthSelect.value) {
    await simbokLoadPoaModalMonth(Number(monthSelect.value));
  } else {
    document.getElementById("simbokPoaComponentList").innerHTML = `
      <div class="simbok-plan-empty">
        Pilih bulan rencana terlebih dahulu.
      </div>
    `;

    simbokUpdatePoaModalTotal();
  }
}


/* Menutup modal POA. */
function simbokClosePoaModal() {
  const modal = document.getElementById("simbokPoaModal");
  if (modal) modal.hidden = true;

  simbokPoaEditingMaster = null;
  simbokPoaEditingMonth = 0;
  simbokPoaDraftComponents = [];
}

/* Mengosongkan informasi Detail Menu sebelum pengguna memilih kegiatan */
function simbokResetPoaIdentity() {
  const fields = [
    "simbokPoaKode",
    "simbokPoaNama",
    "simbokPoaMenu",
    "simbokPoaPemegang",
    "simbokPoaTahun",
    "simbokPoaKodeMenu",
    "simbokPoaNamaMenu",
    "simbokPoaKodeRincianMenu",
    "simbokPoaNamaRincianMenu",

    // Reset metadata Detail Menu agar tidak terbawa kegiatan sebelumnya.
    "simbokPoaDefinisiOperasional",
    "simbokPoaPemegangNip",
    "simbokPoaPemegangStatus",
    "simbokPoaIdentityLabel"
  ];

  fields.forEach(id => {
    const element = document.getElementById(id);
    if (element) element.textContent = "-";
  });

  const componentList = document.getElementById(
    "simbokPoaComponentList"
  );

  if (componentList) {
    componentList.innerHTML = `
      <div class="simbok-plan-empty">
        Pilih Detail Menu terlebih dahulu.
      </div>
    `;
  }

  const total = document.getElementById("simbokPoaModalTotal");
  if (total) total.textContent = simbokCurrency(0);

  const remaining = document.getElementById(
    "simbokPoaModalRemaining"
  );

  if (remaining) remaining.textContent = "Sisa pagu: Rp0";

  const source = document.getElementById("simbokPoaSource");

  if (source) {
    source.textContent = "Pilih Detail Menu untuk memulai.";
  }
}

/* Menampilkan pilihan Detail Menu untuk Tambah POA. */
function simbokRenderPoaDetailChoices() {
  const wrap = document.getElementById("simbokPoaDetailChoices");
  const search = document.getElementById("simbokPoaDetailSearchModal");

  if (!wrap) return;

  const keyword = String(search?.value || "")
    .trim()
    .toLowerCase();

  const month = Number(simbokPoaEditingMonth);
  const monthName = SIMBOK_RPD_MONTHS[month - 1];

  const masters = simbokPoaAvailableMasters.filter(master => {
    const text = [
      master.kodeDetailMenu,
      master.namaDetailMenu,
      master.kodeMenu,
      master.namaMenu,
      master.kodeRincianMenu,
      master.namaRincianMenu
    ].join(" ").toLowerCase();

    return !keyword || text.includes(keyword);
  });

  if (!masters.length) {
    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Tidak ada Detail Menu yang sesuai.
      </div>
    `;
    return;
  }

  wrap.innerHTML = masters.map(master => {
    const rpdId = simbokGetRPDDocumentId(master);

    const rpd = simbokRPDData.find(item =>
      item.id === rpdId
    );

    const hasRPD = Boolean(
      monthName &&
      rpd?.komponenRPD?.some(component =>
        component.bulan?.[monthName]?.digunakan === true
      )
    );

    return `
      <button
        type="button"
        class="simbok-poa-detail-choice"
        data-poa-detail-select="${simbokEscape(master.firestoreId)}"
      >
        <span class="simbok-poa-detail-choice-info">
          <strong>${simbokEscape(master.namaDetailMenu || "-")}</strong>
          <small>
            ${simbokEscape(master.kodeDetailMenu || "-")}
            · ${simbokEscape(master.namaPemegangProgram || "-")}
          </small>
        </span>

        <span class="simbok-poa-rpd-status ${hasRPD ? "has-rpd" : "no-rpd"}">
          ${hasRPD ? "Ada RPD" : "Tidak Ada RPD"}
        </span>
      </button>
    `;
  }).join("");
}


/* Mengisi metadata POA dari Master dan snapshot bulanan yang tersimpan. */
function simbokPopulatePoaMetadata(master, monthData = {}) {
  if (!master) return;

  const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = value || "-";
    }
  };

  const setValue = (id, value) => {
    const element = document.getElementById(id);
    if (element) {
      element.value = value || "";
    }
  };

  const status =
    master.statusKepegawaianPemegangProgram ||
    simbokGetStatusPemegangProgram(master) ||
    "";

  // Definisi operasional.
  setText(
    "simbokPoaDefinisiOperasional",
    master.definisiOperasional || ""
  );

  // Identitas pemegang program.
  setText(
    "simbokPoaPemegang",
    master.namaPemegangProgram || ""
  );

  setText(
    "simbokPoaPemegangNip",
    master.nipPemegangProgram || ""
  );

  setText("simbokPoaPemegangStatus", status);

  setText(
    "simbokPoaIdentityLabel",
    simbokGetLabelIdentitas(status)
  );

  // Tahun anggaran dan informasi pelaksanaan.
  setValue(
    "simbokPoaEditorYear",
    master.tahunAnggaran
  );

  setValue(
    "simbokPoaLokasiPelaksanaan",
    monthData.lokasiPelaksanaan || ""
  );

  setValue(
    "simbokPoaTenagaPelaksana",
    monthData.tenagaPelaksana || ""
  );

  // Atur hak edit lokasi dan tenaga pelaksana.
  const readOnly =
    document.getElementById("simbokPoaModal")?.dataset.mode === "view";

  [
    "simbokPoaLokasiPelaksanaan",
    "simbokPoaTenagaPelaksana"
  ].forEach(id => {
    const input = document.getElementById(id);
    if (input) input.disabled = readOnly;
  });
}


/* Memilih Detail Menu untuk penyusunan POA bulanan. */
async function simbokSelectPoaDetail(firestoreId) {
  const master = simbokPoaAvailableMasters.find(item =>
    String(item.firestoreId) === String(firestoreId)
  );

  if (!master) return;

  // Cek hak akses sebelum identitas dan editor POA ditampilkan.
  if (!simbokCanManageRPD(master)) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Akses Ditolak",
      message:
        "Detail Menu ini bukan tanggung jawab Anda. " +
        "POA hanya dapat diisi oleh pemegang kegiatan yang bersangkutan."
    });

    return;
  }

  const month = Number(simbokPoaEditingMonth);

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    simbokShowFeedback(
      "Bulan rencana belum dipilih.",
      "warning"
    );
    return;
  }

  // Pastikan Detail Menu belum memiliki POA pada bulan ini.
  if (simbokGetPoa(master, month)) {
    simbokShowFeedback(
      "Detail Menu ini sudah memiliki POA pada bulan terpilih.",
      "warning"
    );

    simbokPoaAvailableMasters =
      simbokPoaAvailableMasters.filter(item =>
        String(item.firestoreId) !== String(firestoreId)
      );

    simbokRenderPoaDetailChoices();
    return;
  }

  // Simpan master yang sedang disusun.
  simbokPoaEditingMaster = master;

  // Isi identitas Detail Menu.
  const identity = {
    simbokPoaKode: master.kodeDetailMenu,
    simbokPoaNama: master.namaDetailMenu,
    simbokPoaKodeMenu: master.kodeMenu,
    simbokPoaNamaMenu: master.namaMenu,
    simbokPoaKodeRincianMenu: master.kodeRincianMenu,
    simbokPoaNamaRincianMenu: master.namaRincianMenu
  };

  Object.entries(identity).forEach(([id, value]) => {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = value || "-";
    }
  });

  // Tentukan hak akses sebelum mengisi metadata.
  const canManage = simbokCanManageRPD(master);
  const modal = document.getElementById("simbokPoaModal");
  const saveButton = document.getElementById("simbokSavePoa");

  if (modal) {
    modal.dataset.mode = canManage ? "edit" : "view";
  }

  if (saveButton) {
    saveButton.hidden = !canManage;
    saveButton.disabled = !canManage;
  }

  // Isi definisi operasional, pemegang program,
  // tahun anggaran, lokasi, dan tenaga pelaksana.
  simbokPopulatePoaMetadata(master);

  // Tampilkan editor dan sembunyikan pemilih Detail Menu.
  const picker = document.getElementById(
    "simbokPoaPickerSection"
  );

  if (picker) picker.hidden = true;

  const editor = document.getElementById(
    "simbokPoaEditorSection"
  );

  if (editor) editor.hidden = false;

  // Muat baseline RPD atau POA bulan terpilih.
  await simbokLoadPoaModalMonth(month);
}


/* Fungsi menangani pilihan Detail Menu */
function simbokHandlePoaDetailChoice(event) {
  const button = event.target.closest("[data-poa-detail-select]");
  if (!button) return;

  const firestoreId = button.dataset.poaDetailSelect;
  if (!firestoreId) return;

  simbokSelectPoaDetail(firestoreId);
}

/* Memasang event listener pada daftar Detail Menu dan kolom pencarian */
function simbokBindPoaDetailPickerEvents() {
  const choices = document.getElementById("simbokPoaDetailChoices");
  const search = document.getElementById("simbokPoaDetailSearchModal");

  if (choices && choices.dataset.poaEventsBound !== "true") {
    choices.addEventListener("click", simbokHandlePoaDetailChoice);
    choices.dataset.poaEventsBound = "true";
  }

  if (search && search.dataset.poaEventsBound !== "true") {
    search.addEventListener("input", simbokRenderPoaDetailChoices);
    search.dataset.poaEventsBound = "true";
  }
}

/* Membentuk draft aktual dari POA tersimpan atau baseline RPD. */
function simbokBuildPoaDraft(master, month) {
  const source = simbokGetPoaSource(master, month);
  const data = source.data;

  if (!data) {
    return {
      source: "empty",
      components: []
    };
  }

  const savedComponents = Array.isArray(data.rencanaAktual)
    ? data.rencanaAktual
    : [];

  const components = (data.komponenRPD || []).map(component => {
    const saved = savedComponents.find(item =>
      String(item.key) === String(component.key)
    );

    const baseline = component.dataRPD || {};

    const actual = saved || {
      digunakan: baseline.digunakan === true,
      jumlahLokasi: Number(baseline.jumlahLokasi || 0),
      frekuensi: Number(baseline.frekuensi || 0),
      hargaSatuan: Number(baseline.hargaSatuan || 0)
    };

    return {
      key: String(component.key || ""),
      kodeRekeningBelanja: component.kodeRekeningBelanja || "",
      namaRekeningBelanja: component.namaRekeningBelanja || "",
      jenisBelanja: component.jenisBelanja || "",
      jumlahOrang: Number(component.jumlahOrang || 0),
      satuanOrang: component.satuanOrang || "Orang",
      jumlahLokasi: Number(actual.jumlahLokasi || 0),
      satuanLokasi: component.satuanLokasi || "Lokasi",
      frekuensi: Number(actual.frekuensi || 0),
      satuanFrekuensi: component.satuanFrekuensi || "Kali",
      hargaSatuan: Number(actual.hargaSatuan || 0),
      satuanHarga: component.satuanHarga || "",
      digunakan: actual.digunakan === true,
      manual: component.manual === true
    };
  });

  return {
    source: source.source,
    components
  };
}

/* Memuat data satu bulan ke editor modal. */
async function simbokLoadPoaModalMonth(month) {
  const master = simbokPoaEditingMaster;
  const wrap = document.getElementById("simbokPoaComponentList");

  if (!master || !wrap) return;

  if (!Number.isInteger(month) || month < 1 || month > 12) return;

  simbokPoaEditingMonth = month;

  wrap.innerHTML = `
    <div class="simbok-plan-empty">
      Memuat komponen rencana...
    </div>
  `;

  try {
    if (!simbokRPDLoaded) await simbokLoadRPD();
    if (!simbokPoaLoaded) await simbokLoadPoa();

    
    // Bentuk data POA untuk bulan yang sedang dipilih.
    const result = simbokBuildPoaDraft(master, month);

    simbokPoaCurrentSource = result.source;
    simbokPoaDraftComponents = result.components;

    // Pastikan status kunci POA tersedia sebelum menentukan hak edit.
    if (!simbokPoaLockLoaded) {
      await simbokLoadPoaLock();
    }

    const year = Number(master.tahunAnggaran || 0);
    const monthLocked = simbokIsPoaMonthLocked(year, month);    

    // Ambil elemen modal dan tombol terlebih dahulu.
    const modal = document.getElementById("simbokPoaModal");
    const saveButton = document.getElementById("simbokSavePoa");
    const addButton = document.getElementById("simbokPoaAddComponent");

    // Periksa hak akses pengguna.
    const canManage = simbokCanManageRPD(master);

    // Pertahankan mode lihat detail jika modal dibuka melalui tombol Lihat Detail.
    const requestedView = modal?.dataset.mode === "view";

    // Mode hanya bisa diedit jika pengguna berhak dan bulan tidak terkunci.
    const readOnly =
      requestedView || !canManage || monthLocked;

    // Terapkan mode ke modal.
    if (modal) {
      modal.dataset.mode = readOnly ? "view" : "edit";
    }

    // Atur tombol simpan.
    if (saveButton) {
      saveButton.hidden = readOnly;
      saveButton.disabled = readOnly;
    }

    // Atur tombol tambah komponen.
    if (addButton) {
      addButton.hidden = readOnly;
      addButton.disabled = readOnly;
    }

    // Tampilkan informasi sumber data dan status kunci bulan.
    const sourceLabel = document.getElementById("simbokPoaSource");

    if (sourceLabel) {
      if (monthLocked && result.source === "poa") {
        sourceLabel.textContent =
          `Bulan ${SIMBOK_RPD_MONTHS[month - 1]} terkunci — ` +
          "POA tersimpan hanya dapat dilihat.";
      } else if (monthLocked) {
        sourceLabel.textContent =
          `Bulan ${SIMBOK_RPD_MONTHS[month - 1]} terkunci — ` +
          "POA baru tidak dapat ditambahkan.";
      } else {
        sourceLabel.textContent =
          result.source === "poa"
            ? "Sumber data: POA tersimpan"
            : result.source === "rpd"
              ? "Sumber data: Baseline RPD bulan " +
                SIMBOK_RPD_MONTHS[month - 1]
              : "Sumber data: Belum ada RPD";
      }
    }


    simbokRenderPoaComponents();
    simbokUpdatePoaModalTotal();

  } catch (error) {
    console.error("Gagal memuat komponen POA:", error);

    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Gagal memuat data komponen. Silakan coba kembali.
      </div>
    `;
  }
}



/* Render komponen POA dari RPD maupun input manual. */
function simbokRenderPoaComponents() {
  const wrap = document.getElementById("simbokPoaComponentList");
  if (!wrap) return;

  const modal = document.getElementById("simbokPoaModal");
  const readOnly = modal?.dataset.mode === "view";

  const addButton = document.getElementById("simbokPoaAddComponent");

  if (addButton) {
    addButton.hidden = readOnly;
    addButton.disabled = readOnly;
  }

  if (!simbokPoaDraftComponents.length) {
    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Belum ada komponen belanja pada Detail Menu ini.
      </div>
    `;
    return;
  }

  const rekeningOptions = SIMBOK_REF.rekeningBelanja
    .filter(item => String(item.STATUS || "").toUpperCase() === "AKTIF")
    .map(item => {
      const key = `${item["KODE REKENING BELANJA"]}||${item["JENIS BELANJA"]}`;
      return `<option value="${simbokEscape(key)}">${simbokEscape(item["JENIS BELANJA"])}</option>`;
    }).join("");

  const numberFormat = value =>
    new Intl.NumberFormat("id-ID").format(Number(value || 0));

  const iconStack = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 3 9 5-9 5-9-5 9-5Z"/>
      <path d="m3 12 9 5 9-5"/>
      <path d="m3 16 9 5 9-5"/>
    </svg>
  `;

  wrap.innerHTML = simbokPoaDraftComponents.map((component, index) => {
    const digunakan = component.digunakan === true;
    const jumlahOrang = Number(component.jumlahOrang || 0);
    const jumlahLokasi = Number(component.jumlahLokasi || 0);
    const frekuensi = Number(component.frekuensi || 0);
    const hargaSatuan = Number(component.hargaSatuan || 0);

    const jenis = String(component.jenisBelanja || "").toUpperCase();

    // Harga satuan hanya bisa diedit untuk PMT dan INSENTIF.
    const hargaEditable =
      jenis.includes("PMT") ||
      jenis.includes("INSENTIF");

    const volume = jumlahOrang * jumlahLokasi * frekuensi;
    const total = digunakan ? volume * hargaSatuan : 0;
    const disabled = readOnly || !digunakan;

    const field = (label, key, value, options = {}) => {
      const editable =
        options.editable === true &&
        !readOnly &&
        (options.always || digunakan);

      const type = options.type || "text";

      const attrs = editable
        ? `data-poa-field="${key}" data-poa-index="${index}" ${type === "number" ? 'min="0" step="1"' : ""}`
        : "readonly";

      return `
        <label>
          ${label}
          <input
            type="${type}"
            value="${simbokEscape(value ?? "")}"
            ${attrs}>
        </label>
      `;
    };

    // Jenis Belanja selalu mengikuti Master dan tidak dapat diubah.
    const jenisField = `
      <label>
        Jenis Belanja
        <input
          type="text"
          value="${simbokEscape(component.jenisBelanja || "-")}"
          readonly>
      </label>
    `;

    const hargaInput = `
      <input
        class="simbok-poa-price-input"
        type="number"
        min="0"
        step="1"
        value="${hargaSatuan}"
        ${
          hargaEditable && !disabled
            ? `data-poa-field="hargaSatuan" data-poa-index="${index}"`
            : disabled
              ? "disabled"
              : "readonly"
        }>
    `;

    return `
      <article
        class="simbok-poa-month-detail-card simbok-poa-component-card ${digunakan ? "is-used" : "is-unused"}"
        data-poa-component="${index}">

        <div class="simbok-poa-month-detail-heading">
          <label class="simbok-poa-component-toggle">
            <input
              type="checkbox"
              data-poa-field="digunakan"
              data-poa-index="${index}"
              ${digunakan ? "checked" : ""}
              ${readOnly ? "disabled" : ""}>
            <strong>${simbokEscape(component.jenisBelanja || "Komponen Belanja")}</strong>
          </label>
        </div>

        <div class="simbok-poa-month-fields simbok-poa-fields-top">
          ${jenisField}

          <label>
            Kode Rekening Belanja
            <input
              type="text"
              value="${simbokEscape(component.kodeRekeningBelanja || "-")}"
              readonly>
          </label>

          <label>
            Nama Rekening Belanja
            <input
              type="text"
              value="${simbokEscape(component.namaRekeningBelanja || "-")}"
              readonly>
          </label>
        </div>

        <div class="simbok-poa-month-fields simbok-poa-fields-volume">

          ${field("Jumlah", "jumlahOrang", jumlahOrang, {
            type: "number",
            editable: jenis.includes("INSENTIF")
          })}

          ${field("Satuan", "satuanOrang", component.satuanOrang || "Orang", {
            editable: jenis.includes("INSENTIF")
          })}

          ${field("Jumlah", "jumlahLokasi", jumlahLokasi, {
            type: "number",
            editable: true
          })}

          ${field("Satuan", "satuanLokasi", component.satuanLokasi || "Lokasi", {
            editable: component.manual === true
          })}

          ${field("Jumlah", "frekuensi", frekuensi, {
            type: "number",
            editable: true
          })}

          ${field("Satuan", "satuanFrekuensi", component.satuanFrekuensi || "Kali", {
            editable: component.manual === true
          })}
        </div>

        <div class="simbok-poa-volume-summary">

          <div class="simbok-poa-summary-item simbok-poa-summary-volume">
            ${iconStack}
            <div>
              <span>Volume</span>
              <strong data-poa-volume-text="${index}">
                ${numberFormat(jumlahOrang)}
                ${simbokEscape(component.satuanOrang || "Orang")}
                × ${numberFormat(jumlahLokasi)}
                ${simbokEscape(component.satuanLokasi || "Lokasi")}
                × ${numberFormat(frekuensi)}
                ${simbokEscape(component.satuanFrekuensi || "Kali")}
              </strong>
            </div>
          </div>

          <div class="simbok-poa-summary-item">
            ${iconStack}
            <div>
              <span>Total Volume</span>
              <strong data-poa-volume-total="${index}">
                ${numberFormat(volume)}
              </strong>
            </div>
          </div>

          <div class="simbok-poa-summary-item simbok-poa-summary-price">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 13 11 22 2 13V4h9l9 9Z"/>
              <circle cx="7" cy="9" r="1.5"/>
            </svg>
            <div>
              <span>Harga Satuan</span>
              ${hargaInput}
            </div>
          </div>

          <div class="simbok-poa-summary-item simbok-poa-summary-unit">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4" y="3" width="16" height="18" rx="2"/>
              <path d="M8 7h8M8 11h2m4 0h2M8 15h2m4 0h2M8 18h2m4 0h2"/>
            </svg>
            <div>
              <span>Satuan Harga</span>
              <strong>${simbokEscape(component.satuanHarga || "-")}</strong>
            </div>
          </div>

          <div class="simbok-poa-summary-item simbok-poa-summary-total">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2.5" y="5" width="19" height="14" rx="2"/>
              <path d="M2.5 10h19M7 15h4"/>
            </svg>
            <div>
              <span>Total Ajuan</span>
              <strong data-poa-total="${index}">
                ${simbokCurrency(total)}
              </strong>
            </div>
          </div>

        </div>
      </article>
    `;
  }).join("");

  // Kembalikan pilihan rekening komponen manual.
  wrap.querySelectorAll('[data-poa-field="rekening"]').forEach(select => {
    const component =
      simbokPoaDraftComponents[Number(select.dataset.poaIndex)];

    if (component) {
      select.value =
        `${component.kodeRekeningBelanja || ""}||${component.jenisBelanja || ""}`;
    }
  });
}




/* Menambahkan komponen POA berdasarkan Master Detail Menu. */
function simbokAddManualPoaComponent() {
  const modal = document.getElementById("simbokPoaModal");
  const master = simbokPoaEditingMaster;

  if (
    !master ||
    modal?.dataset.mode !== "edit" ||
    !Array.isArray(master.komponenBelanja)
  ) {
    return;
  }

  // Cari komponen master yang belum ada di draft POA.
  const availableComponents = master.komponenBelanja.filter(masterItem => {
    const masterKey = String(masterItem.key || "");

    if (!masterKey) return false;

    return !simbokPoaDraftComponents.some(
      draftItem => String(draftItem.key || "") === masterKey
    );
  });

  // Tidak boleh menambahkan komponen di luar Master Detail Menu.
  if (!availableComponents.length) {
    simbokShowFeedbackModal({
      type: "info",
      title: "Komponen Tidak Tersedia",
      message:
        "Seluruh komponen dari Master Detail Menu sudah tersedia. " +
        "Tidak dapat menambahkan komponen di luar master."
    });
    return;
  }

  // Ambil komponen pertama yang belum digunakan.
  const masterComponent = availableComponents[0];

  // Bentuk draft berdasarkan identitas dan pagu komponen master.
  const component = {
    key: String(masterComponent.key),

    kodeRekeningBelanja:
      masterComponent.kodeRekeningBelanja || "",

    namaRekeningBelanja:
      masterComponent.namaRekeningBelanja || "",

    jenisBelanja:
      masterComponent.jenisBelanja || "",

    jumlahOrang:
      Number(masterComponent.jumlahOrang || 0),

    satuanOrang:
      masterComponent.satuanOrang || "Orang",

    jumlahLokasi:
      Number(masterComponent.jumlahLokasi || 0),

    satuanLokasi:
      masterComponent.satuanLokasi || "Lokasi",

    frekuensi:
      Number(masterComponent.frekuensi || 0),

    satuanFrekuensi:
      masterComponent.satuanFrekuensi || "Kali",

    hargaSatuan:
      Number(masterComponent.hargaSatuan || 0),

    satuanHarga:
      masterComponent.satuanHarga || "",

    totalPagu:
      Number(masterComponent.totalPagu || 0),

    digunakan: true,
    manual: true
  };

  simbokPoaDraftComponents.push(component);

  simbokRenderPoaComponents();
  simbokUpdatePoaModalTotal();
}


/* Menghitung total POA dan menampilkan ringkasan pagu setiap komponen. */
function simbokUpdatePoaModalTotal() {
  const master = simbokPoaEditingMaster;
  const month = Number(simbokPoaEditingMonth);

  if (!master || !month) return;

  const wrap = document.getElementById("simbokPoaComponentList");
  const modal = document.getElementById("simbokPoaModal");
  const saveButton = document.getElementById("simbokSavePoa");
  const readOnly = modal?.dataset.mode !== "edit";

  const masterComponents = Array.isArray(master.komponenBelanja)
    ? master.komponenBelanja
    : [];

  const getDraftAmount = component => {
    if (component.digunakan !== true) return 0;

    return Number(component.jumlahOrang || 0) *
      Number(component.jumlahLokasi || 0) *
      Number(component.frekuensi || 0) *
      Number(component.hargaSatuan || 0);
  };

  // Total rencana bulan yang sedang dibuka.
  const totalBulanIni = simbokPoaDraftComponents.reduce(
    (sum, component) => sum + getDraftAmount(component),
    0
  );

  // Total rencana bulan lainnya.
  const totalBulanLain = SIMBOK_RPD_MONTHS.reduce(
    (sum, namaBulan, index) => {
      const monthNumber = index + 1;

      if (monthNumber === month) return sum;

      const poa = simbokGetPoa(master, monthNumber);
      return sum + Number(poa?.totalRencana || 0);
    },
    0
  );

  const totalTahunan = totalBulanLain + totalBulanIni;
  const paguTahunan = Number(master.totalPagu || 0);
  const sisaPaguTahunan = paguTahunan - totalTahunan;

  // Perbarui ringkasan anggaran Detail Menu.
  const summaryPagu = document.getElementById(
    "simbokPoaSummaryPagu"
  );

  const summaryAkumulasi = document.getElementById(
    "simbokPoaSummaryAkumulasi"
  );

  const summarySisa = document.getElementById(
    "simbokPoaSummarySisa"
  );

  const summaryStatus = document.getElementById(
    "simbokPoaSummaryStatus"
  );

  if (summaryPagu) {
    summaryPagu.textContent = simbokCurrency(paguTahunan);
  }

  if (summaryAkumulasi) {
    summaryAkumulasi.textContent = simbokCurrency(totalTahunan);
  }

  if (summarySisa) {
    summarySisa.textContent = simbokCurrency(
      Math.abs(sisaPaguTahunan)
    );
  }

  if (summaryStatus) {
    const label = summaryStatus.querySelector("span");

    if (label) {
      label.textContent = sisaPaguTahunan < 0
        ? "Kelebihan Pagu"
        : "Sisa Pagu";
    }

    summaryStatus.classList.toggle(
      "is-negative",
      sisaPaguTahunan < 0
    );

    summaryStatus.classList.toggle(
      "is-positive",
      sisaPaguTahunan >= 0
    );
  }

  const totalElement = document.getElementById("simbokPoaModalTotal");
  const remainingElement = document.getElementById("simbokPoaModalRemaining");

  if (totalElement) {
    totalElement.textContent = simbokCurrency(totalBulanIni);
  }

  if (remainingElement) {
    remainingElement.textContent =
      `Sisa pagu tahunan: ${simbokCurrency(sisaPaguTahunan)}`;

    remainingElement.classList.toggle(
      "is-negative",
      sisaPaguTahunan < 0
    );
  }

  let adaKomponenMelebihiPagu = false;

  simbokPoaDraftComponents.forEach((component, index) => {
    const card = wrap?.querySelector(
      `[data-poa-component="${index}"]`
    );

    const totalElement = wrap?.querySelector(
      `[data-poa-total="${index}"]`
    );

    if (!card) return;

    const jumlah = getDraftAmount(component);

    if (totalElement) {
      totalElement.textContent = simbokCurrency(jumlah);
    }

    // Perbarui informasi volume.
    const volume =
      Number(component.jumlahOrang || 0) *
      Number(component.jumlahLokasi || 0) *
      Number(component.frekuensi || 0);

    const volumeTotal = card.querySelector(
      `[data-poa-volume-total="${index}"]`
    );

    if (volumeTotal) {
      volumeTotal.textContent =
        new Intl.NumberFormat("id-ID").format(volume);
    }

    const volumeText = card.querySelector(
      `[data-poa-volume-text="${index}"]`
    );

    if (volumeText) {
      volumeText.textContent =
        `${Number(component.jumlahOrang || 0)} ${component.satuanOrang || "Orang"} × ` +
        `${Number(component.jumlahLokasi || 0)} ${component.satuanLokasi || "Lokasi"} × ` +
        `${Number(component.frekuensi || 0)} ${component.satuanFrekuensi || "Kali"}`;
    }

    // Cari pagu komponen berdasarkan key Master Detail Menu.
    const masterComponent = masterComponents.find(item =>
      String(item.key || "") === String(component.key || "")
    );

    let summary = card.querySelector(".simbok-poa-budget-summary");

    if (!summary) {
      summary = document.createElement("div");
      summary.className = "simbok-poa-budget-summary";

      const heading = card.querySelector(
        ".simbok-poa-month-detail-heading, .simbok-rpd-month-detail-heading"
      );

      if (heading) {
        heading.insertAdjacentElement("afterend", summary);
      } else {
        card.prepend(summary);
      }
    }

    if (component.digunakan !== true) {
      summary.innerHTML = `
        <div>
          <span>Pagu Komponen</span>
          <strong>${masterComponent
            ? simbokCurrency(masterComponent.totalPagu)
            : "-"}</strong>
        </div>
        <div>
          <span>Akumulasi POA</span>
          <strong>-</strong>
        </div>
        <div class="is-neutral">
          <span>Status Anggaran</span>
          <strong>Tidak digunakan</strong>
        </div>
      `;

      card.classList.remove("is-over-budget");
      return;
    }

    if (!masterComponent) {
      adaKomponenMelebihiPagu = true;

      summary.innerHTML = `
        <div>
          <span>Pagu Komponen</span>
          <strong>-</strong>
        </div>
        <div>
          <span>Akumulasi POA</span>
          <strong>${simbokCurrency(jumlah)}</strong>
        </div>
        <div class="is-over">
          <span>Status Anggaran</span>
          <strong>Komponen tidak valid</strong>
        </div>
      `;

      card.classList.add("is-over-budget");
      return;
    }

    const paguKomponen = Number(masterComponent.totalPagu || 0);

    const akumulasiBulanLain =
      simbokGetPoaComponentYearTotal(
        master,
        component.key,
        month
      );

    const akumulasiPoa = akumulasiBulanLain + jumlah;
    const sisaPagu = paguKomponen - akumulasiPoa;
    const melebihiPagu = sisaPagu < 0;

    if (melebihiPagu) {
      adaKomponenMelebihiPagu = true;
    }

    summary.innerHTML = `
      <div>
        <span>Pagu Komponen</span>
        <strong>${simbokCurrency(paguKomponen)}</strong>
      </div>

      <div>
        <span>Akumulasi POA Tahunan</span>
        <strong>${simbokCurrency(akumulasiPoa)}</strong>
      </div>

      <div class="${melebihiPagu ? "is-over" : "is-safe"}">
        <span>${melebihiPagu ? "Kelebihan Pagu" : "Sisa Pagu"}</span>
        <strong>${simbokCurrency(Math.abs(sisaPagu))}</strong>
      </div>
    `;

    card.classList.toggle("is-over-budget", melebihiPagu);
  });

  // Validasi keseluruhan komponen.
  const issues = simbokGetPoaComponentOverages(master, month);

  // Tambahkan peringatan jika total Detail Menu juga melebihi pagu.
  if (totalTahunan > paguTahunan) {
    issues.push({
      key: "__total_menu__",
      nama: "Total Detail Menu",
      reason: "total_menu_over",
      kelebihan: totalTahunan - paguTahunan,
      message: "Total akumulasi POA tahunan melebihi pagu Detail Menu."
    });
  }

  const hasIssues = issues.length > 0;

  // Tampilkan atau hilangkan notifikasi kelebihan pagu.
  let alertElement = document.getElementById("simbokPoaBudgetAlert");

  if (hasIssues) {
    if (!alertElement) {
      alertElement = document.createElement("div");
      alertElement.id = "simbokPoaBudgetAlert";
      alertElement.className = "simbok-poa-budget-alert";
      wrap?.prepend(alertElement);
    }

    alertElement.innerHTML = `
      <strong>Rencana POA Melebihi Batas Pagu Anggaran.</strong>
      <ul>
        ${issues.map(issue => {
          const nama = simbokEscape(issue.nama || "Komponen");

          if (issue.reason === "over_budget") {
            return `
              <li>
                ${nama}: melebihi pagu sebesar
                <strong>${simbokCurrency(issue.kelebihan)}</strong>.
              </li>
            `;
          }

          if (issue.reason === "total_menu_over") {
            return `
              <li>
                ${nama}: melebihi pagu sebesar
                <strong>${simbokCurrency(issue.kelebihan)}</strong>.
              </li>
            `;
          }

          return `<li>${nama}: ${simbokEscape(issue.message || "Data komponen tidak valid.")}</li>`;
        }).join("")}
      </ul>
      <span>Sesuaikan kembali nilai rencana agar tidak melebihi pagu anggaran sebelum menyimpan POA.</span>
    `;
  } else if (alertElement) {
    alertElement.remove();
  }

  // Kunci tombol simpan jika masih ada masalah.
  if (saveButton && !readOnly) {
    saveButton.disabled = hasIssues;
    saveButton.classList.toggle("is-disabled", hasIssues);

    saveButton.title = hasIssues
      ? "Perbaiki komponen yang melebihi atau tidak memenuhi pagu sebelum menyimpan."
      : "";
  }
}




/* Mengubah draft ketika input komponen POA diedit. */
function simbokHandlePoaComponentChange(event) {
  const input = event.target.closest("[data-poa-field]");
  if (!input) return;

  if (
    document.getElementById("simbokPoaModal")?.dataset.mode !== "edit"
  ) return;

  const index = Number(input.dataset.poaIndex);
  const field = input.dataset.poaField;
  const component = simbokPoaDraftComponents[index];

  if (!component) return;

  // Checkbox penggunaan komponen RPD.
  if (field === "digunakan") {
    component.digunakan = input.checked;
    simbokRenderPoaComponents();
    simbokUpdatePoaModalTotal();
    return;
  }

  // Pilihan rekening untuk komponen manual.
  if (field === "rekening" && component.manual) {
    const selected = String(input.value || "");
    const separator = selected.indexOf("||");

    if (separator < 0) return;

    const kode = selected.slice(0, separator);
    const jenis = selected.slice(separator + 2);

    const rekening = SIMBOK_REF.rekeningBelanja.find(item =>
      String(item["KODE REKENING BELANJA"] || "") === kode &&
      String(item["JENIS BELANJA"] || "") === jenis
    );

    if (!rekening) return;

    component.kodeRekeningBelanja =
      rekening["KODE REKENING BELANJA"] || "";

    component.namaRekeningBelanja =
      rekening["NAMA REKENING BELANJA"] || "";

    component.jenisBelanja =
      rekening["JENIS BELANJA"] || "";

    simbokRenderPoaComponents();
    return;
  }

  // Input angka.
  const numericFields = [
    "jumlahOrang",
    "jumlahLokasi",
    "frekuensi",
    "hargaSatuan"
  ];

  if (numericFields.includes(field)) {
    if (!component.manual && field === "jumlahOrang") return;

    component[field] = Math.max(0, Number(input.value || 0));
    simbokUpdatePoaModalTotal();
    return;
  }

  // Input satuan hanya untuk komponen manual.
  const textFields = [
    "satuanOrang",
    "satuanLokasi",
    "satuanFrekuensi",
    "satuanHarga"
  ];

  if (component.manual && textFields.includes(field)) {
    component[field] = input.value.trim();
  }
}



/* Menghitung total POA komponen pada bulan lain dalam tahun yang sama. */
function simbokGetPoaComponentYearTotal(master, componentKey, excludeMonth = 0) {
  return SIMBOK_RPD_MONTHS.reduce((total, namaBulan, index) => {
    const month = index + 1;

    if (month === Number(excludeMonth)) return total;

    const poa = simbokGetPoa(master, month);

    const component = (poa?.rencanaAktual || []).find(
      item => String(item.key) === String(componentKey)
    );

    // Komponen yang tidak digunakan tidak dihitung.
    if (!component || component.digunakan !== true) return total;

    const jumlah = Number(component.jumlah || 0);

    return total + (Number.isFinite(jumlah) && jumlah > 0 ? jumlah : 0);
  }, 0);
}



/* Memvalidasi pagu setiap komponen POA berdasarkan akumulasi satu tahun. */
function simbokGetPoaComponentOverages(master, month) {
  const issues = [];

  const masterComponents = Array.isArray(master?.komponenBelanja)
    ? master.komponenBelanja
    : [];

  if (!masterComponents.length) {
    return [{
      key: "",
      nama: "Master Detail Menu",
      reason: "master_empty",
      message: "Komponen Master Detail Menu tidak tersedia."
    }];
  }

  const checkedKeys = new Set();

  for (const item of simbokPoaDraftComponents) {
    if (item.digunakan !== true) continue;

    const key = String(item.key || "").trim();

    // Setiap komponen wajib mempunyai identitas master.
    if (!key) {
      issues.push({
        key: "",
        nama: item.jenisBelanja || "Komponen tanpa identitas",
        reason: "missing_key",
        message: "Komponen tidak memiliki identitas Master Detail Menu."
      });
      continue;
    }

    // Cegah komponen master yang sama dihitung dua kali.
    if (checkedKeys.has(key)) {
      issues.push({
        key,
        nama: item.jenisBelanja || "Komponen",
        reason: "duplicate",
        message: "Komponen yang sama tercantum lebih dari satu kali."
      });
      continue;
    }

    checkedKeys.add(key);

    // Cocokkan identitas komponen dengan Master Detail Menu.
    const masterComponent = masterComponents.find(
      component => String(component.key || "").trim() === key
    );

    // Jangan pernah melewatkan komponen yang tidak ditemukan di master.
    if (!masterComponent) {
      issues.push({
        key,
        nama: item.jenisBelanja || "Komponen",
        reason: "not_in_master",
        message: "Komponen tidak terdaftar pada Master Detail Menu."
      });
      continue;
    }

    const paguKomponen = Number(masterComponent.totalPagu);

    if (!Number.isFinite(paguKomponen) || paguKomponen < 0) {
      issues.push({
        key,
        nama: masterComponent.jenisBelanja || item.jenisBelanja || "Komponen",
        reason: "invalid_budget",
        message: "Pagu komponen pada Master Detail Menu tidak valid."
      });
      continue;
    }

    // Hitung rencana bulan yang sedang diedit dari draft terbaru.
    const jumlahOrang = Number(item.jumlahOrang || 0);
    const jumlahLokasi = Number(item.jumlahLokasi || 0);
    const frekuensi = Number(item.frekuensi || 0);
    const hargaSatuan = Number(item.hargaSatuan || 0);

    const angka = [
      jumlahOrang,
      jumlahLokasi,
      frekuensi,
      hargaSatuan
    ];

    if (angka.some(value => !Number.isFinite(value) || value < 0)) {
      issues.push({
        key,
        nama: masterComponent.jenisBelanja || item.jenisBelanja || "Komponen",
        reason: "invalid_number",
        message: "Nilai perhitungan komponen tidak valid."
      });
      continue;
    }

    const rencanaBulanIni =
      jumlahOrang *
      jumlahLokasi *
      frekuensi *
      hargaSatuan;

    // Akumulasi POA bulan lain, tidak termasuk bulan yang sedang diedit.
    const rencanaBulanLain = simbokGetPoaComponentYearTotal(
      master,
      key,
      month
    );

    const totalRencanaTahunan =
      rencanaBulanLain + rencanaBulanIni;

    const sisaPagu =
      paguKomponen - totalRencanaTahunan;

    // Catat jika pagu terlampaui.
    if (totalRencanaTahunan > paguKomponen) {
      issues.push({
        key,
        nama: masterComponent.jenisBelanja || item.jenisBelanja || "Komponen",
        reason: "over_budget",
        pagu: paguKomponen,
        bulanLain: rencanaBulanLain,
        bulanIni: rencanaBulanIni,
        rencanaTahunan: totalRencanaTahunan,
        sisaPagu,
        kelebihan: Math.abs(sisaPagu)
      });
    }
  }

  return issues;
}



/* ======================================================
   SIMBOK — POA: SIMPAN KE FIRESTORE
====================================================== */

async function simbokSavePoa(event) {
  event.preventDefault();

  const master = simbokPoaEditingMaster;
  const month = Number(simbokPoaEditingMonth);
  const modal = document.getElementById("simbokPoaModal");
  const saveButton = document.getElementById("simbokSavePoa");

  if (
    !master ||
    !month ||
    modal?.dataset.mode !== "edit" ||
    !simbokCanManageRPD(master)
  ) {
    await simbokShowFeedbackModal({
      type: "error",
      title: "Akses Ditolak",
      message: "Anda tidak memiliki akses untuk mengubah POA ini."
    });
    return;
  }

  // Periksa ulang status kunci langsung sebelum menyimpan.
  // Ini mencegah penyimpanan jika bulan dikunci setelah modal dibuka.
  if (!simbokPoaLockLoaded) {
    await simbokLoadPoaLock();
  }

  if (
    simbokIsPoaMonthLocked(
      Number(master.tahunAnggaran),
      month
    )
  ) {
    // Ubah modal menjadi read-only jika status bulan sudah terkunci.
    if (modal) {
      modal.dataset.mode = "view";
    }

    if (saveButton) {
      saveButton.hidden = true;
      saveButton.disabled = true;
    }

    await simbokShowFeedbackModal({
      type: "warning",
      title: "Bulan Rencana Terkunci",
      message:
        `POA bulan ${SIMBOK_RPD_MONTHS[month - 1]} sudah dikunci. ` +
        "Perubahan tidak dapat disimpan."
    });

    return;
  }

  if (!simbokPoaDraftComponents.length) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Komponen Belum Tersedia",
      message: "Tidak ada komponen RPD yang dapat disimpan."
    });
    return;
  }

  // Validasi rekening untuk komponen manual yang digunakan.
  const rekeningManualTidakValid = simbokPoaDraftComponents.some(item => {
    if (!item.digunakan || item.manual !== true) return false;

    const kode = String(item.kodeRekeningBelanja || "").trim();
    const nama = String(item.namaRekeningBelanja || "").trim();
    const jenis = String(item.jenisBelanja || "").trim();

    if (!kode || !nama || !jenis) return true;

    return !SIMBOK_REF.rekeningBelanja.some(rekening =>
      String(rekening["KODE REKENING BELANJA"] || "").trim() === kode &&
      String(rekening["NAMA REKENING BELANJA"] || "").trim() === nama &&
      String(rekening["JENIS BELANJA"] || "").trim() === jenis &&
      String(rekening.STATUS || "").trim().toUpperCase() === "AKTIF"
    );
  });

  if (rekeningManualTidakValid) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Rekening Belanja Belum Valid",
      message:
        "Pilih rekening belanja yang masih aktif pada setiap komponen manual yang digunakan."
    });
    return;
  }

  // Validasi angka perhitungan setiap komponen yang digunakan.
  const angkaTidakValid = simbokPoaDraftComponents.some(item => {
    if (!item.digunakan) return false;

    return [
      item.jumlahOrang,
      item.jumlahLokasi,
      item.frekuensi,
      item.hargaSatuan
    ].some(value =>
      value === "" ||
      value === null ||
      value === undefined ||
      !Number.isFinite(Number(value)) ||
      Number(value) < 0
    );
  });

  if (angkaTidakValid) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Nilai Perhitungan Tidak Valid",
      message:
        "Pastikan jumlah orang, jumlah lokasi, frekuensi, dan harga satuan berisi angka nol atau lebih."
    });
    return;
  }

  const totalRencana = simbokPoaDraftComponents.reduce((sum, item) => {
    if (!item.digunakan) return sum;

    return sum +
      Number(item.jumlahOrang || 0) *
      Number(item.jumlahLokasi || 0) *
      Number(item.frekuensi || 0) *
      Number(item.hargaSatuan || 0);
  }, 0);

  const totalPagu = Number(master.totalPagu || 0);

  // Validasi total rencana akumulasi satu tahun terhadap pagu Detail Menu.
  const totalRencanaBulanLain = SIMBOK_RPD_MONTHS.reduce(
    (sum, monthName, index) => {
      const monthNumber = index + 1;

      if (monthNumber === month) return sum;

      const poa = simbokGetPoa(master, monthNumber);

      return sum + Number(poa?.totalRencana || 0);
    },
    0
  );

  const totalRencanaTahunan =
    totalRencanaBulanLain + totalRencana;

  if (totalRencanaTahunan > totalPagu) {
    await simbokShowFeedbackModal({
      type: "warning",
      title: "Pagu Tahunan Detail Menu Terlampaui",
      message:
        `Total rencana tahunan ${simbokCurrency(totalRencanaTahunan)} ` +
        `melebihi pagu Detail Menu ${simbokCurrency(totalPagu)}.\n\n` +
        `Rencana bulan lain: ${simbokCurrency(totalRencanaBulanLain)}\n` +
        `Rencana bulan ini: ${simbokCurrency(totalRencana)}`
    });
    return;
  }

  // Validasi seluruh komponen menggunakan helper yang sama
  // dengan validasi realtime pada modal POA.
  const componentIssues = simbokGetPoaComponentOverages(
    master,
    month
  );

  if (componentIssues.length > 0) {
    const detail = componentIssues.map(issue => {
      const nama = issue.nama || "Komponen";

      if (issue.reason === "over_budget") {
        return `${nama}: melebihi pagu sebesar ${simbokCurrency(issue.kelebihan)}.`;
      }

      return `${nama}: ${issue.message || "Komponen tidak valid."}`;
    }).join("\n");

    await simbokShowFeedbackModal({
      type: "warning",
      title: "Validasi Pagu Komponen",
      message:
        "Rencana POA belum dapat disimpan karena terdapat masalah berikut:\n\n" +
        detail +
        "\n\nPerbaiki komponen tersebut sebelum menyimpan POA."
    });

    return;
  }

  const documentId = simbokGetPoaDocumentId(master);

  if (!documentId) return;

  const existing = simbokGetPoaDocument(master);
  const monthName = SIMBOK_RPD_MONTHS[month - 1];

  const rencanaAktual = simbokPoaDraftComponents.map(item => {
    const jumlah = item.digunakan
      ? Number(item.jumlahOrang || 0) *
        Number(item.jumlahLokasi || 0) *
        Number(item.frekuensi || 0) *
        Number(item.hargaSatuan || 0)
      : 0;

    return {
      key: item.key,
      digunakan: item.digunakan,
      jumlahOrang: Number(item.jumlahOrang || 0),
      jumlahLokasi: Number(item.jumlahLokasi || 0),
      frekuensi: Number(item.frekuensi || 0),
      hargaSatuan: Number(item.hargaSatuan || 0),
      jumlah
    };
  });

  const monthPayload = {
    bulan: month,
    namaBulan: monthName,
    totalPagu,
    totalRencana,

    definisiOperasional: master.definisiOperasional || "",
    namaPemegangProgram: master.namaPemegangProgram || "",
    nipPemegangProgram: master.nipPemegangProgram || "",
    statusKepegawaianPemegangProgram:
      master.statusKepegawaianPemegangProgram ||
      simbokGetStatusPemegangProgram(master) ||
      "",
    lokasiPelaksanaan: String(
      document.getElementById("simbokPoaLokasiPelaksanaan")?.value || ""
    ).trim(),
    tenagaPelaksana: String(
      document.getElementById("simbokPoaTenagaPelaksana")?.value || ""
    ).trim(),

    komponenRPD: simbokPoaDraftComponents.map(item => ({
      key: item.key,
      kodeRekeningBelanja: item.kodeRekeningBelanja || "",
      namaRekeningBelanja: item.namaRekeningBelanja || "",
      jenisBelanja: item.jenisBelanja || "",
      manual: item.manual === true,
      jumlahOrang: Number(item.jumlahOrang || 0),
      satuanOrang: item.satuanOrang || "Orang",
      satuanLokasi: item.satuanLokasi || "Lokasi",
      satuanFrekuensi: item.satuanFrekuensi || "Kali",
      satuanHarga: item.satuanHarga || ""
    })),

    rencanaAktual,
    status: "tersimpan",
    updatedAt: serverTimestamp()
  };

  const documentRef = doc(
    smartofficeFirestore,
    SIMBOK_COLLECTION_POA,
    documentId
  );

  try {
    if (saveButton) {
      saveButton.disabled = true;
      saveButton.textContent = "Menyimpan...";
    }

    const parentPayload = {
      masterId: master.firestoreId,
      kodeDetailMenu: master.kodeDetailMenu,
      namaDetailMenu: master.namaDetailMenu || "",
      namaMenu: master.namaMenu || "",
      namaRincianMenu: master.namaRincianMenu || "",
      namaPemegangProgram: master.namaPemegangProgram || "",
      tahunAnggaran: Number(master.tahunAnggaran),
      rpdId: simbokGetRPDDocumentId(master),
      totalPagu,
      updatedAt: serverTimestamp()
    };

    if (existing) {
      // Update hanya bulan yang sedang disimpan.
      await updateDoc(documentRef, {
        ...parentPayload,
        [`rencanaBulanan.${monthName}`]: monthPayload
      });
    } else {
      // Dokumen kegiatan dibuat ketika POA pertama kali disimpan.
      await setDoc(documentRef, {
        ...parentPayload,
        rencanaBulanan: {
          [monthName]: monthPayload
        },
        createdAt: serverTimestamp()
      });
    }

    // Perbarui cache dokumen induk.
    const updatedRecord = {
      ...(existing || {}),
      ...parentPayload,
      id: documentId,
      rencanaBulanan: {
        ...(existing?.rencanaBulanan || {}),
        [monthName]: monthPayload
      }
    };

    const existingIndex = simbokPoaData.findIndex(item =>
      item.id === documentId
    );

    if (existingIndex >= 0) {
      simbokPoaData[existingIndex] = updatedRecord;
    } else {
      simbokPoaData.push(updatedRecord);
    }

    simbokPoaLoaded = true;

    simbokClosePoaModal();

    await simbokRenderPoaCards();

    await simbokShowFeedbackModal({
      type: "success",
      title: "POA Berhasil Disimpan",
      message:
        `Rencana ${monthName} berhasil disimpan ke Firestore.`
    });

  } catch (error) {
    console.error("Gagal menyimpan POA:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Menyimpan POA",
      message:
        "Rencana bulanan gagal disimpan. Periksa koneksi dan izin Firestore."
    });

  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = "Simpan Rencana";
    }
  }
}



/* ======================================================
   SIMBOK — STATE DAN HELPER FILTER POA
====================================================== */

let simbokPoaSelectedDetails = new Set();

/* Tahun anggaran yang sedang dipilih. */
function simbokGetPoaSelectedYear() {
  const select = document.getElementById("simbokPlanYearMonthly");
  const year = Number(select?.value);

  return Number.isInteger(year) ? year : 2027;
}

/* Bulan yang sedang dipilih. Kosong berarti semua bulan. */
function simbokGetPoaSelectedMonth() {
  const select = document.getElementById("simbokPoaMonthFilter");
  const month = Number(select?.value);

  return Number.isInteger(month) && month >= 1 && month <= 12
    ? month
    : 0;
}


/* Menghitung total POA yang benar-benar tersimpan selama satu tahun. */
function simbokGetPoaYearTotal(master) {
  if (!master) return 0;

  const document = simbokGetPoaDocument(master);
  const monthlyData = document?.rencanaBulanan || {};

  return SIMBOK_RPD_MONTHS.reduce((total, monthName) => {
    return total +
      Number(monthlyData[monthName]?.totalRencana || 0);
  }, 0);
}



/* Mengisi pilihan Menu POA dari cache referensi. */
function simbokPopulatePoaMenuFilter() {
  const select = document.getElementById("simbokPoaMenuFilter");
  if (!select) return;

  const previousValue = select.value;

  select.innerHTML = '<option value="">Semua Menu</option>';

  SIMBOK_REF.menu
    .filter(item =>
      String(item.STATUS || "").toUpperCase() === "AKTIF"
    )
    .forEach(item => {
      const option = document.createElement("option");
      option.value = String(item["KODE MENU"] || "");
      option.textContent =
        `${item["KODE MENU"]} — ${item.MENU}`;

      select.appendChild(option);
    });

  select.value = previousValue;

  simbokPopulatePoaRincianFilter();
}


/* Mengisi Rincian Menu sesuai Menu yang dipilih. */
function simbokPopulatePoaRincianFilter() {
  const select = document.getElementById("simbokPoaRincianFilter");
  if (!select) return;

  const selectedMenu = String(
    document.getElementById("simbokPoaMenuFilter")?.value || ""
  );

  const previousValue = select.value;

  // Aktifkan filter hanya jika Menu sudah dipilih.
  select.disabled = !selectedMenu;

  const rincianList = SIMBOK_REF.rincian
    .filter(item => {
      const menuCode = String(item["KODE MENU"] || "");
      const status = String(item.STATUS || "").toUpperCase();

      return (
        selectedMenu &&
        menuCode === selectedMenu &&
        (!status || status === "AKTIF")
      );
    })
    .filter((item, index, array) => {
      const code = String(item["KODE RINCIAN MENU"] || "");

      return code && array.findIndex(other =>
        String(other["KODE RINCIAN MENU"] || "") === code
      ) === index;
    });

  select.innerHTML = '<option value="">Semua Rincian Menu</option>';

  rincianList.forEach(item => {
    const option = document.createElement("option");

    option.value = String(item["KODE RINCIAN MENU"] || "");
    option.textContent =
      `${item["KODE RINCIAN MENU"]} — ${item["RINCIAN MENU"]}`;

    select.appendChild(option);
  });

  // Pertahankan pilihan jika masih sesuai dengan Menu.
  select.value = Array.from(select.options).some(option =>
    option.value === previousValue
  ) ? previousValue : "";

  // Sinkronkan pilihan custom dropdown setelah daftar diperbarui.
  simbokRenderPoaRincianCustomOptions();
}



/* Menampilkan pilihan Rincian Menu pada custom dropdown. */
function simbokRenderPoaRincianCustomOptions() {
  const select = document.getElementById("simbokPoaRincianFilter");
  const wrap = document.getElementById("simbokPoaRincianOptions");
  const selectedLabel = document.getElementById("simbokPoaRincianSelected");

  if (!select || !wrap || !selectedLabel) return;

  const selectedOption = select.options[select.selectedIndex];

  selectedLabel.textContent =
    selectedOption?.textContent || "Semua Rincian Menu";

  // Membuat daftar pilihan berdasarkan option pada select internal.
  wrap.innerHTML = "";

  Array.from(select.options).forEach(option => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "simbok-poa-rincian-option";
    button.textContent = option.textContent;
    button.dataset.value = option.value;

    if (option.value === select.value) {
      button.classList.add("active");
    }

    wrap.appendChild(button);
  });
}


/* Memasang interaksi custom dropdown Rincian Menu. */
function simbokBindPoaRincianCustomEvents() {
  const select = document.getElementById("simbokPoaRincianFilter");
  const trigger = document.getElementById("simbokPoaRincianTrigger");
  const dropdown = document.getElementById("simbokPoaRincianDropdown");
  const options = document.getElementById("simbokPoaRincianOptions");

  if (!select || !trigger || !dropdown || !options) return;

  // Buka atau tutup dropdown.
  simbokAddHandler(trigger, "click", () => {
    if (select.disabled) return;

    dropdown.hidden = !dropdown.hidden;

    trigger.setAttribute(
      "aria-expanded",
      String(!dropdown.hidden)
    );
  });

  // Memilih Rincian Menu.
  simbokAddHandler(options, "click", event => {
    const button = event.target.closest("[data-value]");
    if (!button) return;

    select.value = button.dataset.value;

    // Perbarui label dan daftar pilihan.
    simbokRenderPoaRincianCustomOptions();

    // Tutup dropdown.
    dropdown.hidden = true;
    trigger.setAttribute("aria-expanded", "false");

    // Jalankan event change agar filter lama tetap bekerja.
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

  // Menutup dropdown ketika klik di luar komponen.
  simbokAddHandler(document, "click", event => {
    const container = trigger.closest(".simbok-poa-rincian-filter");

    if (container && !container.contains(event.target)) {
      dropdown.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  });
}



/* Memperbarui label jumlah Detail Menu yang dipilih. */
function simbokUpdatePoaDetailSelectedLabel() {
  const label = document.getElementById(
    "simbokPoaDetailSelectedLabel"
  );

  const countElement = document.getElementById(
    "simbokPoaDetailSelectedCount"
  );

  const selectAll = document.getElementById(
    "simbokPoaDetailSelectAll"
  );

  const options = Array.from(
    document.querySelectorAll("[data-poa-detail-option]")
  );

  const selectedCount = simbokPoaSelectedDetails.size;
  const totalCount = options.length;

  if (label) {
    label.textContent = selectedCount === 0
      ? "Tidak ada Detail Menu dipilih"
      : selectedCount === totalCount
        ? "Semua Detail Menu"
        : `${selectedCount} Detail Menu dipilih`;
  }

  if (countElement) {
    countElement.textContent =
      `${selectedCount} dari ${totalCount} dipilih`;
  }

  if (selectAll) {
    selectAll.checked =
      totalCount > 0 && selectedCount === totalCount;

    selectAll.indeterminate =
      selectedCount > 0 && selectedCount < totalCount;
  }
}


/* Menampilkan Detail Menu sesuai tahun, bulan, Menu, dan Rincian Menu. */
function simbokRenderPoaDetailOptions() {
  const wrap = document.getElementById("simbokPoaDetailOptions");
  const searchInput = document.getElementById("simbokPoaDetailSearch");

  if (!wrap) return;

  const year = simbokGetPoaSelectedYear();

  const month = simbokGetPoaSelectedMonth();

  const selectedMenu = String(
    document.getElementById("simbokPoaMenuFilter")?.value || ""
  );

  const selectedRincian = String(
    document.getElementById("simbokPoaRincianFilter")?.value || ""
  );

  const keyword = String(searchInput?.value || "")
    .trim()
    .toLowerCase();

  const details = simbokMasters.filter(master => {
    // Filter tahun anggaran.
    const yearMatch = Number(master.tahunAnggaran) === year;

    // Filter Menu.
    const menuMatch =
      !selectedMenu ||
      String(master.kodeMenu || "") === selectedMenu;

    // Filter Rincian Menu.
    const rincianMatch =
      !selectedRincian ||
      String(master.kodeRincianMenu || "") === selectedRincian;

    // Filter kegiatan berdasarkan RPD bulan terpilih.
    let monthMatch = true;

    if (month) {
      const baseline = simbokGetPoaBaseline(master, month);

      monthMatch = Boolean(
        baseline?.komponenRPD?.some(component =>
          component.dataRPD?.digunakan === true
        )
      );
    }

    // Pencarian nama dan kode Detail Menu.
    const searchText = [
      master.kodeDetailMenu,
      master.namaDetailMenu,
      master.namaMenu,
      master.namaRincianMenu
    ].join(" ").toLowerCase();

    return (
      yearMatch &&
      menuMatch &&
      rincianMatch &&
      monthMatch &&
      (!keyword || searchText.includes(keyword))
    );
  });

  if (!details.length) {
    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Tidak ada Detail Menu dengan kegiatan pada bulan terpilih.
      </div>
    `;

    simbokUpdatePoaDetailSelectedLabel();
    return;
  }

  wrap.innerHTML = details.map(master => {
    const key = String(master.firestoreId);
    const checked = simbokPoaSelectedDetails.has(key);

    return `
      <label class="simbok-poa-detail-option">
        <input
          type="checkbox"
          value="${simbokEscape(key)}"
          data-poa-detail-option
          ${checked ? "checked" : ""}
        >

        <span>
          <strong>${simbokEscape(master.kodeDetailMenu)}</strong>
          ${simbokEscape(master.namaDetailMenu)}
        </span>
      </label>
    `;
  }).join("");

  simbokUpdatePoaDetailSelectedLabel();
}


/* Render daftar kegiatan Master dengan status POA per bulan. */
async function simbokRenderPoaCards() {
  const wrap = document.getElementById("simbokPoaCardList");
  const count = document.getElementById("simbokPoaCount");

  if (!wrap) return;

  wrap.innerHTML = `
    <div class="simbok-plan-empty">
      Memuat daftar rencana bulanan...
    </div>
  `;

  try {
    // Muat RPD hanya jika cache belum pernah berhasil dimuat.
    if (!simbokRPDLoaded) {
      await simbokLoadRPD();
    }

    // Pastikan data POA sudah dimuat sebelum kartu dirender.
    if (!simbokPoaLoaded) {
      await simbokLoadPoa();
    }

    const year = Number(
      document.getElementById("simbokPlanYearMonthly")?.value || 0
    );

    const month = Number(
      document.getElementById("simbokPoaMonthFilter")?.value || 0
    );

    // Daftar kartu hanya tampil jika bulan tertentu dipilih.
    wrap.style.display = month ? "" : "none";

    // Jumlah kegiatan mengikuti visibilitas daftar kartu.
    if (count) {
      count.style.display = month ? "" : "none";
    }

    const menu = String(
      document.getElementById("simbokPoaMenuFilter")?.value || ""
    );

    const rincian = String(
      document.getElementById("simbokPoaRincianFilter")?.value || ""
    );

    const keyword = String(
      document.getElementById("simbokPoaSearch")?.value || ""
    ).trim().toLowerCase();

    const selectedDetails = simbokPoaSelectedDetails;

    const formatRupiah = value =>
      simbokCurrency(Number(value || 0));

    // Data dasar selalu berasal dari Master.
    let masters = simbokMasters.filter(master => {
      if (
        year &&
        Number(master.tahunAnggaran) !== year
      ) return false;

      if (
        menu &&
        String(master.kodeMenu || "") !== menu
      ) return false;

      if (
        rincian &&
        String(master.kodeRincianMenu || "") !== rincian
      ) return false;

      // Jika Detail Menu dipilih, tampilkan hanya pilihan tersebut.
      if (
        selectedDetails.size > 0 &&
        !selectedDetails.has(String(master.firestoreId))
      ) return false;

      const searchable = [
        master.kodeDetailMenu,
        master.namaDetailMenu,
        master.namaMenu,
        master.namaRincianMenu,
        master.namaPemegangProgram,
        master.nipPemegangProgram
      ].join(" ").toLowerCase();

      if (keyword && !searchable.includes(keyword)) {
        return false;
      }

      return true;
    });

    // Ambil status POA Januari sampai Desember dari cache.
    const getMonthlyPoa = master => {
      return SIMBOK_RPD_MONTHS.map((namaBulan, index) => {
        const monthNumber = index + 1;
        const poa = simbokGetPoa(master, monthNumber);

        return {
          month: monthNumber,
          name: namaBulan,
          data: poa,
          exists: Boolean(poa),
          total: Number(poa?.totalRencana || 0)
        };
      });
    };

    // Filter bulan tertentu:
    // hanya kegiatan yang memiliki POA dengan total > 0.
    if (month) {
      masters = masters.filter(master => {
        const poa = simbokGetPoa(master, month);

        return Boolean(
          poa &&
          Number(poa.totalRencana || 0) > 0
        );
      });
    }

    // Siapkan data kartu.
    const cards = masters.map(master => {
      const monthly = getMonthlyPoa(master);

      const selectedPoa = month
        ? monthly.find(item => item.month === month)
        : null;

      const totalPoa = month
        ? Number(selectedPoa?.total || 0)
        : monthly.reduce(
            (total, item) => total + item.total,
            0
          );

      const completedMonths = monthly.filter(
        item => item.exists
      ).length;

      return {
        master,
        monthly,
        totalPoa,
        completedMonths
      };
    });    
    
    // =====================================================
    // RINGKASAN ANGGARAN POA
    // Menggunakan pola perhitungan yang sama dengan tab RPD.
    // =====================================================

    // Pastikan seluruh data RPD sudah dimuat.
    if (!simbokRPDLoaded) {
      await simbokLoadRPD();
    }

    // Master tahunan, tidak terpengaruh filter Menu,
    // Rincian Menu, Detail Menu, maupun Bulan.
    const yearMasters = simbokMasters.filter(master =>
      Number(master.tahunAnggaran) === year
    );

    // Total Pagu seluruh Master.
    const totalPagu = yearMasters.reduce(
      (total, master) =>
        total + Number(master.totalPagu || 0),
      0
    );

    // Total RPD menggunakan fungsi ringkasan RPD yang sama.
    const totalRPD = simbokGetRingkasanRPD(year, month);

    // Total rencana POA.
    // Semua Bulan = Januari sampai Desember.
    // Bulan dipilih = hanya bulan tersebut.
    const totalRencana = yearMasters.reduce(
      (grandTotal, master) => {
        if (month) {
          const poa = simbokGetPoa(master, month);
          return grandTotal + Number(poa?.totalRencana || 0);
        }

        return grandTotal + SIMBOK_RPD_MONTHS.reduce(
          (monthlyTotal, namaBulan, index) => {
            const poa = simbokGetPoa(master, index + 1);

            return monthlyTotal +
              Number(poa?.totalRencana || 0);
          },
          0
        );
      },
      0
    );

    const sisaAnggaran = totalPagu - totalRencana;

    const persentase = totalPagu > 0
      ? (totalRencana / totalPagu) * 100
      : 0;

    // Label dinamis mengikuti filter bulan.
    const planLabel = document.getElementById(
      "simbokMonthlySummaryPlanLabel"
    );

    if (planLabel) {
      planLabel.textContent = month
        ? `Total Rencana ${SIMBOK_RPD_MONTHS[month - 1]}`
        : "Total Rencana Bulanan";
    }

    // Label dinamis Total RPD mengikuti filter bulan.
    const rpdLabel = document.getElementById(
      "simbokMonthlySummaryRPDLabel"
    );

    if (rpdLabel) {
      rpdLabel.textContent = month
        ? `Total RPD ${SIMBOK_RPD_MONTHS[month - 1]}`
        : "Total RPD";
    }

    // Tahun anggaran.
    const yearLabel = document.getElementById(
      "simbokMonthlyOverviewYear"
    );

    if (yearLabel) {
      yearLabel.textContent = `Tahun Anggaran: ${year}`;
    }

    // Tampilkan ringkasan.
    const summary = {
      simbokMonthlySummaryPagu: totalPagu,
      simbokMonthlySummaryRPD: totalRPD,
      simbokMonthlySummaryPlan: totalRencana,
      simbokMonthlySummaryRemaining: sisaAnggaran,
      simbokMonthlySummaryPercent: persentase
    };

    Object.entries(summary).forEach(([id, value]) => {
      const element = document.getElementById(id);
      if (!element) return;

      element.textContent = id.endsWith("Percent")
        ? `${value.toLocaleString("id-ID", {
            maximumFractionDigits: 1
          })}%`
        : simbokCurrency(value);
    });

    // Jumlah kegiatan.
    if (count) {
      count.textContent = `${cards.length} kegiatan`;
    }
    
    // Tampilan kosong premium ketika tidak ada kartu POA.
    if (!cards.length) {
      wrap.innerHTML = `
        <div class="simbok-poa-empty">

          <!-- Ilustrasi dokumen POA menggunakan SVG. -->
          <div class="simbok-poa-empty-icon">
            <svg
              viewBox="0 0 120 100"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect
                x="25" y="13" width="58" height="72" rx="9"
                fill="#EAF2FF"
                stroke="#BBD3FA"
                stroke-width="2"
              />

              <rect x="37" y="29" width="34" height="5" rx="2.5"
                fill="#93B8F5"/>

              <rect x="37" y="41" width="25" height="4" rx="2"
                fill="#C0D5F5"/>

              <rect x="37" y="51" width="31" height="4" rx="2"
                fill="#C0D5F5"/>

              <rect x="37" y="61" width="19" height="4" rx="2"
                fill="#C0D5F5"/>

              <circle cx="82" cy="70" r="20"
                fill="#E9F8F0"
                stroke="#B7E8CC"
                stroke-width="2"/>

              <path d="M82 60V80M72 70H92"
                stroke="#22A06B"
                stroke-width="4"
                stroke-linecap="round"/>

              <circle cx="25" cy="76" r="5" fill="#D9E8FF"/>
              <circle cx="103" cy="27" r="5" fill="#D7F3E5"/>
            </svg>
          </div>

          <!-- Judul tetap mengikuti bulan yang dipilih. -->
          <strong class="simbok-poa-empty-title">
            ${month
              ? `Belum ada POA ${SIMBOK_RPD_MONTHS[month - 1]}`
              : "Tidak ada kegiatan yang ditemukan"}
          </strong>

          <!-- Keterangan tetap mengikuti kondisi filter. -->
          <p class="simbok-poa-empty-description">
            ${month
              ? "Hanya kegiatan dengan POA tersimpan dan total rencana lebih dari Rp0 yang ditampilkan pada filter bulan ini."
              : "Coba ubah kata pencarian atau pilihan filter Anda."}
          </p>

        </div>
      `;

      return;
    }  
        
    // Render kartu POA mengikuti desain mockup premium.
    wrap.innerHTML = cards.map(item => {
      const master = item.master;

      // Hak akses tombol pada card POA.
      const canManage = simbokCanManageRPD(master);
      const isSuperAdmin = simbokIsSuperAdmin();

      // Menghitung ringkasan anggaran per Detail Menu.
      const totalPagu = Number(master.totalPagu || 0);
      const totalRencana = Number(item.totalPoa || 0);
      const sisaPagu = totalPagu - totalRencana;

      const persentase = totalPagu > 0
        ? (totalRencana / totalPagu) * 100
        : 0;

      // Menentukan warna persentase berdasarkan capaian rencana.
      const percentageLevel =
        persentase < 50
          ? "is-low"
          : persentase < 90
            ? "is-medium"
            : "is-high";

      // Menentukan label identitas berdasarkan status kepegawaian.
      const statusKepegawaian =
        master.statusKepegawaianPemegangProgram ||
        simbokGetStatusPemegangProgram(master);

      const labelIdentitas =
        simbokGetLabelIdentitas(statusKepegawaian);
      
      // Membentuk indikator POA Januari sampai Desember menggunakan SVG.
      const monthIndicators = item.monthly.map(data => {
        const isActive = month === data.month;

        return `
          <button
            type="button"
            class="simbok-poa-month-chip
              ${data.exists ? "is-saved" : "is-empty"}
              ${isActive ? "is-active" : ""}"
            data-poa-open="${master.firestoreId}"
            data-poa-month="${data.month}"
            aria-label="${data.name}: ${
              data.exists ? "POA tersimpan" : "Belum ada POA"
            }"
            aria-pressed="${isActive}"
            title="${data.exists
              ? `Edit POA ${data.name}`
              : `Buat POA ${data.name}`}">

            <span class="simbok-poa-chip-name">
              ${data.name.slice(0, 3)}
            </span>

            <span class="simbok-poa-chip-icon">
              ${data.exists
                ? `<svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m5 12 4 4L19 6"
                      fill="none" stroke="currentColor"
                      stroke-width="3" stroke-linecap="round"
                      stroke-linejoin="round"/>
                  </svg>`
                : `<svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 5v14M5 12h14"
                      fill="none" stroke="currentColor"
                      stroke-width="2.5" stroke-linecap="round"/>
                  </svg>`
              }
            </span>
          </button>
        `;
      }).join("");


      return `
        <article class="simbok-poa-card">

          <!-- BAGIAN KIRI KARTU -->
          <div class="simbok-poa-card-main">

            <!-- Identitas kegiatan -->
            <div class="simbok-poa-card-header">

              <div class="simbok-poa-card-icon">
                <svg viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" stroke-width="1.8"
                    stroke-linecap="round" stroke-linejoin="round"
                    width="29" height="29" aria-hidden="true">
                  <path d="m12 3 9 5-9 5-9-5 9-5Z"></path>
                  <path d="m3 12 9 5 9-5"></path>
                  <path d="m3 16 9 5 9-5"></path>
                </svg>
              </div>

              <div class="simbok-poa-card-identity">

                <h3>
                  ${master.namaDetailMenu || "-"}
                </h3>

                <span class="simbok-poa-card-year">
                  TA ${master.tahunAnggaran || "-"}
                </span>

              </div>
             
            </div>

            <!-- Informasi Menu dan pemegang program -->
            <div class="simbok-poa-card-meta">

              <div class="simbok-poa-meta-row">
                <span class="simbok-poa-meta-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m12 3 9 5-9 5-9-5 9-5Z"/>
                    <path d="m3 12 9 5 9-5"/>
                    <path d="m3 16 9 5 9-5"/>
                  </svg>
                </span>

                <span class="simbok-poa-meta-label">
                  Menu
                </span>

                <strong>
                  ${master.namaMenu || "-"}
                </strong>
              </div>

              <div class="simbok-poa-meta-row">
                <span class="simbok-poa-meta-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 6h11M9 12h11M9 18h11"/>
                    <circle cx="4" cy="6" r="1"/>
                    <circle cx="4" cy="12" r="1"/>
                    <circle cx="4" cy="18" r="1"/>
                  </svg>
                </span>

                <span class="simbok-poa-meta-label">
                  Rincian Menu
                </span>

                <strong>
                  ${master.namaRincianMenu || "-"}
                </strong>
              </div>

              <div class="simbok-poa-meta-row">
                <span class="simbok-poa-meta-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8" r="4"/>
                    <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>
                  </svg>
                </span>

                <span class="simbok-poa-meta-label">
                  PJ Kegiatan
                </span>

                <strong>
                  ${master.namaPemegangProgram || "-"}
                </strong>
              </div>

              <div class="simbok-poa-meta-row">
                <span class="simbok-poa-meta-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2"/>
                    <circle cx="9" cy="10" r="2"/>
                    <path d="M6 16c.5-1.5 1.5-2 3-2s2.5.5 3 2M15 9h3M15 13h3M15 17h3"/>
                  </svg>
                </span>

                <span class="simbok-poa-meta-label">
                  ${labelIdentitas}
                </span>

                <strong class="simbok-poa-meta-nip">
                  ${master.nipPemegangProgram || "-"}
                </strong>
              </div>

            </div>

            <!-- Kode Detail Menu dan status 12 bulan -->
            <div class="simbok-poa-card-bottom">

              <div class="simbok-poa-card-code-box">

                <span class="simbok-poa-section-label">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="3"/>
                    <path d="M9 3 7 21M17 3l-2 18M4 9h17M3 15h17"/>
                  </svg>
                  Kode Detail Menu
                </span>

                <strong>
                  ${master.kodeDetailMenu || "-"}
                </strong>

              </div>

              <div class="simbok-poa-card-month-area">

                <div class="simbok-poa-month-heading">
                  <strong class="simbok-poa-section-label">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="3" y="5" width="18" height="16" rx="2"/>
                      <path d="M16 3v4M8 3v4M3 10h18"/>
                      <path d="m8 15 2.5 2.5L16 12"/>
                    </svg>
                    Status POA per Bulan
                  </strong>

                  <span class="simbok-poa-saved-status ${
                    item.completedMonths > 0
                      ? "is-saved"
                      : "is-empty"
                  }">
                    <i class="fa-solid ${
                      item.completedMonths > 0
                        ? "fa-circle-check"
                        : "fa-circle-minus"
                    }"></i>
                    ${item.completedMonths}/12 Bulan
                  </span>
                </div>

                <div class="simbok-poa-month-status">
                  ${monthIndicators}
                </div>

              </div>

            </div>

          </div>

          <!-- BAGIAN KANAN: RINGKASAN ANGGARAN -->
          <div class="simbok-poa-card-summary">

            <div class="simbok-poa-summary-item">

              <span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 6.5h16a2 2 0 0 1 2 2v10H5a2 2 0 0 1-2-2v-10Z"/>
                  <path d="M3 8V5a2 2 0 0 1 2-2h13"/>
                  <path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z"/>
                  <circle cx="16.5" cy="14" r=".5"/>
                </svg>
                Total Pagu
              </span>

              <strong>
                ${formatRupiah(totalPagu)}
              </strong>

            </div>

            <div class="simbok-poa-summary-item">

              <span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="16" rx="2"/>
                  <path d="M16 3v4M8 3v4M3 10h18"/>
                  <path d="m8 15 2.5 2.5L16 12"/>
                </svg>
                Total Rencana ${
                  month ? SIMBOK_RPD_MONTHS[month - 1] : "Tahunan"
                }
              </span>

              <strong>
                ${formatRupiah(totalRencana)}
              </strong>

            </div>

            <div class="simbok-poa-summary-item simbok-poa-summary-progress">

              <div class="simbok-poa-progress-heading">
                <span>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="9"/>
                    <circle cx="12" cy="12" r="5"/>
                    <circle cx="12" cy="12" r="1"/>
                    <path d="m14 10 7-7M16 3h5v5"/>
                  </svg>
                  Persentase Rencana
                </span>

                <strong class="simbok-poa-summary-percent ${percentageLevel}">
                  ${persentase.toLocaleString("id-ID", {
                    maximumFractionDigits: 2
                  })}%
                </strong>
              </div>

              <div class="simbok-poa-progress-track ${percentageLevel}">
                <span style="width: ${
                  Math.min(Math.max(persentase, 0), 100)
                }%"></span>
              </div>

            </div>

            <div class="simbok-poa-summary-item simbok-poa-summary-remaining">

              <span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 6.5h16a2 2 0 0 1 2 2v10H5a2 2 0 0 1-2-2v-10Z"/>
                  <path d="M3 8V5a2 2 0 0 1 2-2h13"/>
                  <path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z"/>
                  <circle cx="16.5" cy="14" r=".5"/>
                </svg>
                Sisa Pagu
              </span>

              <strong>
                ${formatRupiah(sisaPagu)}
              </strong>

            </div>

            <!-- Tombol tindakan kartu POA -->
            <div class="simbok-poa-card-actions ${
              canManage ? "has-edit" : "view-only"
            } ${isSuperAdmin ? "has-delete" : ""}">

              ${canManage ? `
                <button
                  type="button"
                  class="simbok-poa-action-edit"
                  data-poa-open="${master.firestoreId}"
                  data-poa-month="${month || 0}"
                  data-poa-mode="edit">

                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 20h9"/>
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>
                  </svg>
                  Edit POA
                </button>
              ` : ""}

              <button
                type="button"
                class="simbok-poa-action-view"
                data-poa-open="${master.firestoreId}"
                data-poa-month="${month || 0}"
                data-poa-mode="view">

                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
                Lihat Detail
              </button>

              ${isSuperAdmin ? `
                <button
                  type="button"
                  class="simbok-poa-action-delete"
                  data-poa-delete="${master.firestoreId}"
                  title="Hapus POA"
                  aria-label="Hapus POA">

                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 6h18"/>
                    <path d="M8 6V4h8v2"/>
                    <path d="m19 6-1 14H6L5 6"/>
                    <path d="M10 11v5M14 11v5"/>
                  </svg>
                </button>
              ` : ""}

            </div>

          </div>

        </article>
      `;
    }).join("");

  } catch (error) {
    console.error("Gagal merender daftar POA:", error);

    wrap.innerHTML = `
      <div class="simbok-plan-empty">
        Gagal memuat daftar kegiatan. Silakan coba kembali.
      </div>
    `;
  }
}



/* ======================================================
   SIMBOK — CETAK POA PREMIUM
   Sumber data: Master dan collection simbok_poa_bulanan
====================================================== */

/* Membentuk HTML dokumen cetak POA. */
function simbokGeneratePoaPrintHTML(records, month, year) {
  const monthName = SIMBOK_RPD_MONTHS[month - 1];

  const escape = value => simbokEscape(String(value ?? "-"));

  const formatRupiah = value =>
    "Rp " + new Intl.NumberFormat("id-ID").format(
      Number(value || 0)
    );

  // Kelompokkan data berdasarkan Menu.
  const grouped = new Map();

  records.forEach(record => {
    const key = String(record.master.kodeMenu || "LAINNYA");

    if (!grouped.has(key)) {
      grouped.set(key, {
        namaMenu: record.master.namaMenu || "MENU TANPA NAMA",
        records: [],
        total: 0
      });
    }

    const group = grouped.get(key);

    group.records.push(record);
    // Menggunakan totalRencana yang sudah tersimpan.
    group.total += Number(record.poa.totalRencana || 0);
  });

  let nomor = 0;
  let grandTotal = 0;

  const tableRows = [];

  // Urutkan Menu berdasarkan kode Menu.
  [...grouped.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], "id"))
    .forEach(([kodeMenu, group]) => {

      // Baris judul Menu.
      tableRows.push(`
        <tr class="menu-heading">
          <td colspan="13">
            ${escape(kodeMenu)} — ${escape(group.namaMenu)}
          </td>
        </tr>
      `);

      // Urutkan Detail Menu dalam setiap Menu.
      group.records.sort((a, b) =>
        String(a.master.kodeDetailMenu || "").localeCompare(
          String(b.master.kodeDetailMenu || ""),
          "id"
        )
      );

      group.records.forEach(record => {
        const master = record.master;
        const poa = record.poa;

        const actuals = Array.isArray(poa.rencanaAktual)
          ? poa.rencanaAktual
          : [];

        const components = Array.isArray(poa.komponenRPD)
          ? poa.komponenRPD
          : [];

        // Pasangkan data komponen dengan nilai aktual berdasarkan key.
        const activeComponents = components.map(component => {
          const actual = actuals.find(item =>
            String(item.key) === String(component.key)
          );

          return { component, actual };
        }).filter(item =>
          item.actual && item.actual.digunakan === true
        );
        
        // Satu Detail Menu dihitung sebagai satu kegiatan.
        // Kolom identitas kegiatan digabung menggunakan rowspan.
        if (activeComponents.length > 0) {
          nomor += 1;

          const rowSpan = activeComponents.length;

          activeComponents.forEach(({ component, actual }, index) => {
            // Volume diuraikan dari data aktual POA.
            const volume = [
              `${actual.jumlahOrang ?? component.jumlahOrang ?? 0} ${component.satuanOrang || "orang"}`,
              `${actual.jumlahLokasi ?? 0} ${component.satuanLokasi || "lokasi"}`,
              `${actual.frekuensi ?? 0} ${component.satuanFrekuensi || "kali"}`
            ].join(" × ");

            const hargaSatuan = Number(actual.hargaSatuan || 0);
            const totalBelanja = Number(actual.jumlah || 0);

            // Kolom identitas hanya dicetak pada baris pertama,
            // kemudian digabung secara vertikal mengikuti jumlah belanja.
            const identityCells = index === 0 ? `
              <td class="center" rowspan="${rowSpan}">${nomor}</td>
              <td rowspan="${rowSpan}">${escape(master.namaMenu)}</td>
              <td rowspan="${rowSpan}">${escape(master.namaRincianMenu)}</td>
              <td rowspan="${rowSpan}">${escape(master.namaDetailMenu)}</td>
              <td rowspan="${rowSpan}">${escape(poa.definisiOperasional || master.definisiOperasional)}</td>
              <td rowspan="${rowSpan}">${escape(poa.lokasiPelaksanaan)}</td>
              <td rowspan="${rowSpan}">${escape(poa.tenagaPelaksana)}</td>
            ` : "";

            tableRows.push(`
              <tr class="component-row">
                ${identityCells}
                <td>${escape(component.jenisBelanja)}</td>
                <td class="volume">${escape(volume)}</td>
                <td class="number">${formatRupiah(hargaSatuan)}</td>
                <td class="number">${formatRupiah(totalBelanja)}</td>
                <td></td>
                <td></td>
              </tr>
            `);
          });
        }
      });

      // Baris jumlah per Menu.
      tableRows.push(`
        <tr class="menu-total">
          <td colspan="9">
            JUMLAH ${escape(group.namaMenu)}
          </td>
          <td colspan="2" class="number">
            ${formatRupiah(group.total)}
          </td>
          <td colspan="2"></td>
        </tr>
      `);

      grandTotal += group.total;
    });

  return `
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>POA ${escape(monthName)} ${year}</title>

<style>
  @page {
    size: A4 landscape;
    margin: 10mm;
  }

  * {
    box-sizing: border-box;
  }

  body {
    font-family: Arial, Helvetica, sans-serif;
    color: #1e293b;
    margin: 0;
    font-size: 9px;
    background: #fff;
  }

  .document {
    width: 100%;
  }

  .document-header {
    text-align: center;
    margin-bottom: 18px;
    padding-bottom: 12px;
    border-bottom: 2px solid #1e3a5f;
  }

  .document-header .eyebrow {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 2px;
    color: #64748b;
    text-transform: uppercase;
    margin-bottom: 5px;
  }

  .document-header h1 {
    font-size: 18px;
    letter-spacing: 1px;
    margin: 0;
    color: #17365d;
    font-weight: 800;
  }

  .document-header .period {
    font-size: 11px;
    font-weight: 700;
    color: #475569;
    margin-top: 7px;
  }

  .table-wrap {
    width: 100%;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  th {
    background: #17365d;
    color: #fff;
    border: 1px solid #b8c5d6;
    padding: 7px 4px;
    text-align: center;
    font-size: 8px;
    font-weight: 700;
    vertical-align: middle;
  }

  td {
    border: 1px solid #aab6c5;
    padding: 6px 4px;
    vertical-align: middle;
    overflow-wrap: anywhere;
    line-height: 1.35;
  }

  .center {
    text-align: center;
  }

  .number {
    text-align: right;
    white-space: nowrap;
  }

  .volume {
    text-align: center;
    white-space: nowrap;
    font-weight: 600;
    font-size: 8px;
  }

  .menu-heading td {
    background: #ffeb00;
    color: #172033;
    font-weight: 800;
    text-align: center;
    font-size: 10px;
    padding: 7px;
    text-transform: uppercase;
    border: 1px solid #b59b00;
  }

  .menu-total td {
    background: #f6b58b;
    color: #40220e;
    font-weight: 800;
    padding: 7px 5px;
    border: 1px solid #c98b62;
  }

  .grand-total td {
    background: #17365d;
    color: #fff;
    font-size: 10px;
    font-weight: 800;
    padding: 9px 6px;
  }

  .empty {
    text-align: center;
    padding: 25px;
    color: #64748b;
  }

  /* Menengahkan identitas kegiatan yang digabung secara vertikal. */
  .component-row td[rowspan] {
    vertical-align: middle;
  }

  /* Tata letak tanda tangan dua kolom di bawah tabel POA. */
  .signature-section {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 30px;
    margin-top: 28px;
    width: 100%;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .signature-box {
    text-align: center;
    font-size: 10px;
    line-height: 1.4;
  }

  .signature-box p {
    margin: 2px 0;
  }

  .signature-role {
    font-weight: 700;
  }

  .signature-space {
    height: 65px;
  }

  .signature-name {
    font-weight: 700;
    text-decoration: underline;
  }

  @media print {
    .signature-section {
      page-break-inside: avoid;
      break-inside: avoid;
    }
  }

  .print-footer {
    width: 100%;
    margin-top: 8px;
    margin-bottom: 18px;
    text-align: left;
    font-size: 8px;
    color: #64748b;
  }

  .print-button {
    display: block;
    margin: 18px auto;
    padding: 10px 24px;
    background: #17365d;
    color: #fff;
    border: 0;
    border-radius: 6px;
    font-weight: 700;
    cursor: pointer;
  }

  @media print {
    .print-button {
      display: none;
    }

    body {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    thead {
      display: table-header-group;
    }

    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
  }
</style>
</head>

<body>
<div class="document">

  <header class="document-header">
    <div class="eyebrow">Dokumen Rencana Kegiatan Bantuan Operasional Kesehatan - Puskesmas Nambo</div>
    <h1>PLAN OF ACTION (POA)</h1>
    <div class="period">Bulan ${escape(monthName)} ${year}</div>
  </header>

  <div class="table-wrap">
    <table>
      
      <colgroup>
        <col style="width:3%">
        <col style="width:9%">
        <col style="width:9%">
        <col style="width:10%">
        <col style="width:12%">
        <col style="width:7%">
        <col style="width:8%">
        <col style="width:8%">
        <col style="width:13%">
        <col style="width:6%">
        <col style="width:7%">
        <col style="width:4%">
        <col style="width:4%">
      </colgroup>

      <thead>
        <tr>
          <th>NO</th>
          <th>MENU</th>
          <th>RINCIAN MENU</th>
          <th>DETAIL MENU</th>
          <th>DEFINISI OPERASIONAL</th>
          <th>LOKASI</th>
          <th>TENAGA PELAKSANA</th>
          <th>JENIS BELANJA</th>
          <th>VOLUME</th>
          <th>HARGA SATUAN</th>
          <th>TOTAL BELANJA</th>
          <th>PARAF</th>
          <th>OUTPUT</th>
        </tr>
      </thead>

      <tbody>
        ${
          tableRows.length
            ? tableRows.join("")
            : `<tr><td colspan="13" class="empty">
                Belum ada data POA tersimpan untuk periode ini.
              </td></tr>`
        }

        ${
          tableRows.length
            ? `
              <tr class="grand-total">
                <td colspan="9">TOTAL KESELURUHAN</td>
                <td colspan="2" class="number">
                  ${formatRupiah(grandTotal)}
                </td>
                <td colspan="2"></td>
              </tr>
            `
            : ""
        }
      </tbody>
    </table>
  </div>

  <!-- Keterangan penerbitan otomatis dokumen -->
  <div class="print-footer">
    Dokumen ini diterbitkan secara otomatis melalui Aplikasi simNambo
    <span>· ${escape(monthName)} ${year}</span>
  </div>

  <!-- Blok tanda tangan dokumen POA -->
  <div class="signature-section">

    <div class="signature-box">
      <p>Mengetahui,</p>
      <p class="signature-role">Kepala Puskesmas Nambo</p>

      <div class="signature-space"></div>

      <p class="signature-name">(........................................)</p>
      <p>NIP. ........................................</p>
    </div>

    <div class="signature-box">
      <p>Pengelola BOK,</p>
      <p class="signature-role">&nbsp;</p>

      <div class="signature-space"></div>

      <p class="signature-name">(........................................)</p>
      <p>NIP. ........................................</p>
    </div>

  </div>  

</div>

<button class="print-button" onclick="window.print()">
  Cetak / Simpan PDF
</button>

</body>
</html>
  `;
}


/* Membuka dokumen cetak POA bulan terpilih. */
function simbokPrintPoa() {
  const month = simbokGetPoaSelectedMonth();
  const year = simbokGetPoaSelectedYear();

  if (!month) {
    simbokShowFeedbackModal({
      type: "warning",
      title: "Pilih Bulan",
      message: "Pilih bulan terlebih dahulu sebelum mencetak POA."
    });
    return;
  }

  // Buka jendela cetak langsung dari interaksi tombol.
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    simbokShowFeedbackModal({
      type: "error",
      title: "Popup Diblokir",
      message: "Izinkan popup browser untuk mencetak POA."
    });
    return;
  }

  // Ambil Master sesuai tahun dan filter yang sedang dipilih.
  const selectedMenu = String(
    document.getElementById("simbokPoaMenuFilter")?.value || ""
  );

  const selectedRincian = String(
    document.getElementById("simbokPoaRincianFilter")?.value || ""
  );

  const keyword = String(
    document.getElementById("simbokPoaSearch")?.value || ""
  ).trim().toLowerCase();

  const masters = simbokMasters.filter(master => {
    if (Number(master.tahunAnggaran) !== year) return false;

    if (
      selectedMenu &&
      String(master.kodeMenu || "") !== selectedMenu
    ) return false;

    if (
      selectedRincian &&
      String(master.kodeRincianMenu || "") !== selectedRincian
    ) return false;

    if (
      simbokPoaSelectedDetails.size > 0 &&
      !simbokPoaSelectedDetails.has(String(master.firestoreId))
    ) return false;

    const searchable = [
      master.kodeDetailMenu,
      master.namaDetailMenu,
      master.namaMenu,
      master.namaRincianMenu
    ].join(" ").toLowerCase();

    return !keyword || searchable.includes(keyword);
  });

  // Ambil POA tersimpan pada bulan terpilih.
  const records = masters.map(master => ({
    master,
    poa: simbokGetPoa(master, month)
  })).filter(record =>
    Boolean(record.poa)
  );

  const html = simbokGeneratePoaPrintHTML(
    records,
    month,
    year
  );

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();

  // Tunggu dokumen selesai dirender sebelum membuka dialog cetak.
  printWindow.onload = () => {
    printWindow.focus();
    printWindow.print();
  };
}


/* ================================================================================================
   SIMBOK — DASHBOARD
================================================================================================ */

/* ======================================================
   SIMBOK DASHBOARD — ANGGARAN PER MENU
   Mengelompokkan total pagu berdasarkan Menu Master.
====================================================== */

function simbokDashboardRenderAnggaranPerMenu(tahun) {
  // Ambil elemen tujuan pada Dashboard.
  const container = document.getElementById(
    "simbokDashboardMenuBudget"
  );

  if (!container) return;

  // Ambil Master sesuai tahun anggaran.
  const masters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === Number(tahun)
  );

  // Kelompokkan pagu berdasarkan kode Menu.
  const menuMap = new Map();

  masters.forEach(master => {
    const kode = String(master.kodeMenu || "").trim();
    const nama = String(master.namaMenu || "").trim();

    if (!kode) return;

    if (!menuMap.has(kode)) {
      menuMap.set(kode, {
        kode,
        nama,
        totalPagu: 0
      });
    }

    const menu = menuMap.get(kode);

    // Akumulasi pagu seluruh Detail Menu.
    menu.totalPagu += simbokNumber(master.totalPagu);
  });

  // Urutkan berdasarkan kode Menu.
  const daftarMenu = Array.from(menuMap.values())
    .sort((a, b) => a.kode.localeCompare(b.kode));

  // Tampilkan kondisi jika belum ada data.
  if (!daftarMenu.length) {
    container.innerHTML = `
      <div class="simbok-dashboard-empty">
        Belum ada data anggaran untuk tahun ${tahun}.
      </div>
    `;
    return;
  }

  // Hitung total pagu seluruh Menu.
  const totalPagu = daftarMenu.reduce(
    (total, menu) => total + menu.totalPagu,
    0
  );

  // Tampilkan daftar anggaran per Menu.
  container.innerHTML = daftarMenu.map(menu => {
    const persentase = totalPagu > 0
      ? (menu.totalPagu / totalPagu) * 100
      : 0;

    return `
      <div style="
        display:grid;
        gap:6px;
        padding:10px 0;
        border-bottom:1px solid #edf1f6;
      ">
        <div style="
          display:flex;
          justify-content:space-between;
          align-items:flex-start;
          gap:10px;
        ">
          <div style="min-width:0;">
            <strong style="
              display:block;
              color:#203b60;
              font-size:11px;
            ">
              ${simbokEscape(menu.kode)} — ${simbokEscape(menu.nama)}
            </strong>
          </div>

          <strong style="
            flex-shrink:0;
            color:#1768df;
            font-size:11px;
          ">
            ${simbokCurrency(menu.totalPagu)}
          </strong>
        </div>

        <div style="
          height:6px;
          overflow:hidden;
          border-radius:99px;
          background:#e8eef7;
        ">
          <div style="
            width:${Math.min(persentase, 100)}%;
            height:100%;
            border-radius:99px;
            background:#2874e8;
          "></div>
        </div>

        <small style="color:#334155;font-size:10px;font-weight:600;">
          ${persentase.toLocaleString("id-ID", {
            maximumFractionDigits: 2
          })}% dari total pagu
        </small>
      </div>
    `;
  }).join("");
}


/* ======================================================
   SIMBOK DASHBOARD — KOMPOSISI ANGGARAN PER MENU
   Menampilkan diagram donat berdasarkan total pagu Menu.
====================================================== */
function simbokDashboardRenderKomposisiMenu(tahun) {
  // Ambil elemen komposisi anggaran Dashboard.
  const container = document.getElementById(
    "simbokDashboardMenuComposition"
  );

  if (!container) return;

  // Palet warna premium glossy untuk setiap kelompok Menu.
  const colors = [
    { light: "#65A5FF", mid: "#1677FF", dark: "#0751C5" },
    { light: "#B18AFF", mid: "#7738E8", dark: "#4C1DA8" },
    { light: "#43D9A5", mid: "#00A878", dark: "#00734F" },
    { light: "#FFC45C", mid: "#F28C00", dark: "#BB6200" },
    { light: "#FF8EB0", mid: "#E84378", dark: "#B51D53" },
    { light: "#50D4E8", mid: "#009DB8", dark: "#006B83" },
    { light: "#899AFF", mid: "#4F5FD5", dark: "#303D9F" }
  ];

  // Membuat gradasi glossy untuk setiap irisan donut.
  const donutGradients = colors.map((color, index) => `
    <linearGradient
      id="simbokDonutGradient${index}"
      x1="0%"
      y1="0%"
      x2="100%"
      y2="100%"
    >
      <stop offset="0%" stop-color="${color.light}"/>
      <stop offset="48%" stop-color="${color.mid}"/>
      <stop offset="100%" stop-color="${color.dark}"/>
    </linearGradient>
  `).join("");

  // Ambil Master sesuai tahun anggaran terpilih.
  const masters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === Number(tahun)
  );

  // Kelompokkan total pagu berdasarkan kode Menu.
  const menuMap = new Map();

  masters.forEach(master => {
    const kode = String(master.kodeMenu || "").trim();
    const nama = String(master.namaMenu || "").trim();

    if (!kode) return;

    if (!menuMap.has(kode)) {
      menuMap.set(kode, {
        kode,
        nama,
        totalPagu: 0
      });
    }

    menuMap.get(kode).totalPagu +=
      simbokNumber(master.totalPagu);
  });

  // Urutkan berdasarkan kode Menu secara menaik.
  const daftarMenu = Array.from(menuMap.values())
    .filter(menu => menu.totalPagu > 0)
    .sort((a, b) => a.kode.localeCompare(b.kode, "id"));

  // Hitung keseluruhan pagu.
  const totalPagu = daftarMenu.reduce(
    (total, menu) => total + menu.totalPagu,
    0
  );

  // Tampilkan kondisi kosong jika belum ada anggaran.
  if (!daftarMenu.length || totalPagu <= 0) {
    container.innerHTML = `
      <div class="simbok-dashboard-empty">
        Belum ada komposisi anggaran untuk tahun ${tahun}.
      </div>
    `;
    return;
  }

  // Pengaturan geometri diagram donat.
  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  // Bentuk setiap segmen donut dengan animasi pembentukan.
  const donutSegments = daftarMenu.map((menu, index) => {
    const percentage = menu.totalPagu / totalPagu * 100;
    const segmentLength = circumference * percentage / 100;
    const offset = accumulated;

    accumulated += segmentLength;

    return `
      <circle
        cx="110"
        cy="110"
        r="${radius}"
        fill="none"
        stroke="url(#simbokDonutGradient${index % colors.length})"
        stroke-width="29"
        stroke-dasharray="0 ${circumference}"
        stroke-dashoffset="${-offset}"
        transform="rotate(-90 110 110)"
        stroke-linecap="butt"
      >
        <animate
          attributeName="stroke-dasharray"
          from="0 ${circumference}"
          to="${segmentLength} ${circumference - segmentLength}"
          dur="0.9s"
          begin="${index * 100}ms"
          fill="freeze"
        />
      </circle>
    `;
  }).join("");

  // Bentuk legenda dengan nilai dan persentase setiap Menu.
  const legendItems = daftarMenu.map((menu, index) => {
    const percentage = menu.totalPagu / totalPagu * 100;

    return `
      <div class="simbok-dashboard-donut-item">
        <span
          class="simbok-dashboard-donut-dot"
          style="background:linear-gradient(
            135deg,
            ${colors[index % colors.length].light},
            ${colors[index % colors.length].mid},
            ${colors[index % colors.length].dark}
          )"
        ></span>

        <div class="simbok-dashboard-donut-info">
          <strong>${simbokEscape(menu.nama)}</strong>
          <div>
            <span>${simbokCurrency(menu.totalPagu)}</span>
            <small>${percentage.toLocaleString("id-ID", {
              maximumFractionDigits: 2
            })}%</small>
          </div>
        </div>
      </div>
    `;
  }).join("");

  // Render diagram dan legenda ke Dashboard.
  container.innerHTML = `
    <div class="simbok-dashboard-donut-layout">

      <div class="simbok-dashboard-donut-chart">
        <svg
          viewBox="0 0 220 220"
          role="img"
          aria-label="Diagram komposisi anggaran per menu tahun ${tahun}"
        >
          <defs>
            ${donutGradients}
          </defs>
          <circle
            cx="110"
            cy="110"
            r="${radius}"
            fill="none"
            stroke="#edf1f7"
            stroke-width="25"
          />

          ${donutSegments}

          <text
            x="110"
            y="101"
            text-anchor="middle"
            class="simbok-dashboard-donut-label"
          >
            TOTAL PAGU
          </text>

          <text
            x="110"
            y="122"
            text-anchor="middle"
            class="simbok-dashboard-donut-total"
          >
            ${daftarMenu.length} Menu
          </text>
        </svg>
      </div>

      <div class="simbok-dashboard-donut-legend">
        ${legendItems}
      </div>

    </div>

    <div class="simbok-dashboard-donut-footer">
      <span>Total keseluruhan anggaran</span>
      <strong>${simbokCurrency(totalPagu)}</strong>
    </div>
  `;
}


/* ======================================================
   SIMBOK DASHBOARD — KOMPOSISI RINCIAN MENU
   Menghitung Rincian Menu berdasarkan Master per tahun.
====================================================== */
function simbokDashboardRenderRincianMenu() {
  // Ambil elemen tujuan card Komposisi Rincian Menu.
  const container = document.getElementById(
    "simbokDashboardRincianMenuComposition"
  );

  if (!container) return;

  // Ambil tahun anggaran yang sedang dipilih pada Dashboard.
  const tahun = Number(
    document.getElementById("simbokDashboardYear")?.value || 2027
  );

  // Ambil Master hanya untuk tahun terpilih.
  const masters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === tahun
  );

  // Tampilkan kondisi kosong jika belum ada Master tahun tersebut.
  if (!masters.length) {
    container.innerHTML = `
      <div class="simbok-dashboard-empty">
        Belum ada Rincian Menu untuk tahun ${tahun}.
      </div>
    `;
    return;
  }

  // Kelompokkan Rincian Menu berdasarkan kode Menu.
  const menuMap = new Map();

  masters.forEach(master => {
    const kodeMenu = String(master.kodeMenu || "").trim();
    const namaMenu = String(master.namaMenu || "").trim();
    const kodeRincian = String(
      master.kodeRincianMenu || ""
    ).trim();

    if (!kodeMenu || !kodeRincian) return;

    if (!menuMap.has(kodeMenu)) {
      menuMap.set(kodeMenu, {
        kode: kodeMenu,
        nama: namaMenu,
        rincian: new Set()
      });
    }

    // Gunakan Set agar kode rincian tidak dihitung ganda.
    menuMap.get(kodeMenu).rincian.add(kodeRincian);
  });

  // Siapkan hasil per Menu.
  const hasil = Array.from(menuMap.values()).map(menu => ({
    kode: menu.kode,
    nama: menu.nama,
    jumlah: menu.rincian.size
  }));

  // Urutkan berdasarkan jumlah rincian terbanyak.
  hasil.sort((a, b) =>
    b.jumlah - a.jumlah ||
    a.kode.localeCompare(b.kode, "id")
  );

  // Hitung total seluruh Rincian Menu.
  const totalRincian = hasil.reduce(
    (total, item) => total + item.jumlah,
    0
  );

  // Tentukan jumlah tertinggi untuk skala bar visual.
  const jumlahMaksimal = Math.max(
    ...hasil.map(item => item.jumlah),
    1
  );

  // Tampilkan kondisi kosong jika tidak ada rincian.
  if (!hasil.length) {
    container.innerHTML = `
      <div class="simbok-dashboard-empty">
        Belum ada Rincian Menu untuk tahun ${tahun}.
      </div>
    `;
    return;
  }

  // Buat daftar Menu beserta angka dan bar pembanding.
  const rows = hasil.map((item, index) => {
    const barWidth = item.jumlah / jumlahMaksimal * 100;

    return `
      <div class="simbok-dashboard-rincian-row">

        <div class="simbok-dashboard-rincian-info">
          <span class="simbok-dashboard-rincian-number">
            ${String(index + 1).padStart(2, "0")}
          </span>

          <div class="simbok-dashboard-rincian-name">
            <strong>${simbokEscape(item.kode)}</strong>
            <span>${simbokEscape(item.nama)}</span>
          </div>

          <span class="simbok-dashboard-rincian-count">
            ${item.jumlah} Rincian
          </span>
        </div>

        <div class="simbok-dashboard-rincian-track">
          <span style="width:${barWidth}%"></span>
        </div>

      </div>
    `;
  }).join("");

  // Tampilkan hasil sesuai tahun anggaran.
  container.innerHTML = `
    ${rows}

    <div class="simbok-dashboard-rincian-footer">
      <span>Total seluruh Rincian Menu</span>
      <strong>${totalRincian} Rincian</strong>
    </div>
  `;
}



/* ======================================================
   SIMBOK DASHBOARD — KOMPOSISI KOMPONEN BELANJA
   Donut menampilkan kelompok rekening belanja.
   Rincian di bawah menampilkan jenis belanja dan pagu.
====================================================== */

function simbokDashboardRenderKomponenBelanja(tahun) {
  // Ambil elemen tujuan card Komponen Belanja.
  const container = document.getElementById(
    "simbokDashboardKomponenBelanjaComposition"
  );

  if (!container) return;

  // Palet warna premium vibrant untuk Komponen Belanja.
  const colors = [
    { light: "#65A5FF", mid: "#1677FF", dark: "#0751C5" },
    { light: "#B18AFF", mid: "#7738E8", dark: "#4C1DA8" },
    { light: "#43D9A5", mid: "#00A878", dark: "#00734F" },
    { light: "#FFC45C", mid: "#F28C00", dark: "#BB6200" },
    { light: "#FF8EB0", mid: "#E84378", dark: "#B51D53" },
    { light: "#50D4E8", mid: "#009DB8", dark: "#006B83" },
    { light: "#899AFF", mid: "#4F5FD5", dark: "#303D9F" }
  ];

  // Siapkan gradasi glossy setiap kelompok rekening.
  const donutGradients = colors.map((color, index) => `
    <linearGradient
      id="simbokComponentGradient${index}"
      x1="0%"
      y1="0%"
      x2="100%"
      y2="100%"
    >
      <stop offset="0%" stop-color="${color.light}"/>
      <stop offset="48%" stop-color="${color.mid}"/>
      <stop offset="100%" stop-color="${color.dark}"/>
    </linearGradient>
  `).join("");

  // Ambil Master sesuai tahun anggaran terpilih.
  const masters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === Number(tahun)
  );

  // Kelompokkan komponen berdasarkan rekening dan jenis belanja.
  const kelompokMap = new Map();

  masters.forEach(master => {
    const components = Array.isArray(master.komponenBelanja)
      ? master.komponenBelanja
      : [];

    components.forEach(item => {
      const kodeRekening = String(
        item.kodeRekeningBelanja || ""
      ).trim();

      const namaRekening = String(
        item.namaRekeningBelanja || ""
      ).trim();

      const jenisBelanja = String(
        item.jenisBelanja || ""
      ).trim();

      const totalPagu = simbokNumber(item.totalPagu);

      // Abaikan komponen yang tidak memiliki nama atau nilai pagu.
      if (!namaRekening || !jenisBelanja || totalPagu <= 0) return;

      const kelompokKey = `${kodeRekening}||${namaRekening}`;

      if (!kelompokMap.has(kelompokKey)) {
        kelompokMap.set(kelompokKey, {
          kode: kodeRekening,
          nama: namaRekening,
          totalPagu: 0,
          rincianMap: new Map()
        });
      }

      const kelompok = kelompokMap.get(kelompokKey);

      kelompok.totalPagu += totalPagu;

      // Gabungkan jenis belanja yang sama dalam satu kelompok.
      if (!kelompok.rincianMap.has(jenisBelanja)) {
        kelompok.rincianMap.set(jenisBelanja, {
          nama: jenisBelanja,
          totalPagu: 0
        });
      }

      kelompok.rincianMap.get(jenisBelanja).totalPagu += totalPagu;
    });
  });

  // Ubah hasil pengelompokan menjadi array dan urutkan pagu terbesar.
  const kelompokList = Array.from(kelompokMap.values())
    .map(kelompok => ({
      ...kelompok,
      rincian: Array.from(kelompok.rincianMap.values())
        .sort((a, b) => b.totalPagu - a.totalPagu)
    }))
    .sort((a, b) => b.totalPagu - a.totalPagu);

  // Hitung total seluruh kelompok rekening.
  const totalPagu = kelompokList.reduce(
    (total, kelompok) => total + kelompok.totalPagu,
    0
  );

  // Tampilkan kondisi kosong jika belum ada data.
  if (!kelompokList.length || totalPagu <= 0) {
    container.innerHTML = `
      <div class="simbok-dashboard-empty">
        Belum ada komponen belanja untuk tahun ${tahun}.
      </div>
    `;
    return;
  }

  // Siapkan diagram donat berdasarkan kelompok rekening.
  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  // Siapkan segmen donut dengan animasi pembentukan.
  const donutSegments = kelompokList.map((kelompok, index) => {
    const percentage = kelompok.totalPagu / totalPagu * 100;
    const segmentLength = circumference * percentage / 100;
    const offset = accumulated;

    accumulated += segmentLength;

    return `
      <circle
        cx="110"
        cy="110"
        r="${radius}"
        fill="none"
        stroke="url(#simbokComponentGradient${index % colors.length})"
        stroke-width="29"
        stroke-dasharray="0 ${circumference}"
        stroke-dashoffset="${-offset}"
        transform="rotate(-90 110 110)"
        stroke-linecap="butt"
      >
        <animate
          attributeName="stroke-dasharray"
          from="0 ${circumference}"
          to="${segmentLength} ${circumference - segmentLength}"
          dur="0.9s"
          begin="${index * 100}ms"
          fill="freeze"
        />
      </circle>
    `;
  }).join("");

  // Buat legenda kelompok rekening di bawah diagram.
  const legendItems = kelompokList.map((kelompok, index) => {
    const percentage = kelompok.totalPagu / totalPagu * 100;

    return `
      <div class="simbok-dashboard-component-legend-item">
        <span
          class="simbok-dashboard-component-dot"
          style="background:linear-gradient(
            135deg,
            ${colors[index % colors.length].light},
            ${colors[index % colors.length].mid},
            ${colors[index % colors.length].dark}
          )"
        ></span>

        <div>
          <strong>${simbokEscape(kelompok.nama)}</strong>
          <span>
            ${simbokCurrency(kelompok.totalPagu)}
            <small>${percentage.toLocaleString("id-ID", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 2
            })}%</small>
          </span>
        </div>
      </div>
    `;
  }).join("");
  
  // Siapkan seluruh rincian jenis belanja untuk isi modal.
  const modalDetailGroups = kelompokList.map((kelompok, index) => {
    const rincianRows = kelompok.rincian.map(item => `
      <div class="simbok-dashboard-component-detail-row">
        <span>${simbokEscape(item.nama)}</span>
        <strong>${simbokCurrency(item.totalPagu)}</strong>
      </div>
    `).join("");

    return `
      <div class="simbok-dashboard-component-group">

        <div class="simbok-dashboard-component-group-title">
          <span
            class="simbok-dashboard-component-group-marker"
            style="background:linear-gradient(
              135deg,
              ${colors[index % colors.length].light},
              ${colors[index % colors.length].mid},
              ${colors[index % colors.length].dark}
            )"
          ></span>

          <strong>${simbokEscape(kelompok.nama)}</strong>
          <small>${kelompok.rincian.length} jenis</small>
        </div>

        <div class="simbok-dashboard-component-detail-list">
          ${rincianRows}
        </div>

        <div class="simbok-dashboard-component-subtotal">
          <span>Subtotal kelompok</span>
          <strong>${simbokCurrency(kelompok.totalPagu)}</strong>
        </div>

      </div>
    `;
  }).join("");

  // Hitung jumlah seluruh jenis belanja.
  const totalJenisBelanja = kelompokList.reduce(
    (total, kelompok) => total + kelompok.rincian.length,
    0
  );

  // Tampilkan diagram di atas, kemudian legenda dan rincian di bawahnya.
  container.innerHTML = `
    <div class="simbok-dashboard-component-visual">

      <div class="simbok-dashboard-component-donut">
        <svg
          viewBox="0 0 220 220"
          role="img"
          aria-label="Komposisi komponen belanja tahun ${tahun}"
        >
          <defs>
            ${donutGradients}
          </defs>
          <circle
            cx="110"
            cy="110"
            r="${radius}"
            fill="none"
            stroke="#edf1f7"
            stroke-width="25"
          />

          ${donutSegments}

          <text
            x="110"
            y="101"
            text-anchor="middle"
            class="simbok-dashboard-donut-label"
          >
            TOTAL PAGU
          </text>

          <text
            x="110"
            y="122"
            text-anchor="middle"
            class="simbok-dashboard-donut-total"
          >
            ${kelompokList.length} Kelompok
          </text>
        </svg>
      </div>

      <div class="simbok-dashboard-component-legend">
        ${legendItems}
      </div>

    </div>
    
    <!-- Tombol untuk membuka rincian jenis belanja. -->
    <button
      type="button"
      class="simbok-dashboard-component-detail-trigger"
      data-simbok-component-detail-open
    >
      <span>
        <strong>Rincian Jenis Belanja</strong>
        <small>${totalJenisBelanja} jenis belanja</small>
      </span>

      <span class="simbok-dashboard-component-detail-action">
        Lihat Detail
        <span aria-hidden="true">›</span>
      </span>
    </button>

    <div class="simbok-dashboard-donut-footer">
      <span>Total seluruh komponen belanja</span>
      <strong>${simbokCurrency(totalPagu)}</strong>
    </div>

    <!-- Modal rincian seluruh jenis belanja. -->
    <div
      class="simbok-dashboard-component-modal"
      data-simbok-component-detail-modal
      hidden
    >
      <div class="simbok-dashboard-component-modal-panel">

        <div class="simbok-dashboard-component-modal-header">
          <div>
            <span>DETAIL ANGGARAN</span>
            <h3>Rincian Komponen Belanja</h3>
            <p>Tahun Anggaran ${tahun}</p>
          </div>

          <button
            type="button"
            class="simbok-dashboard-component-modal-close"
            data-simbok-component-detail-close
            aria-label="Tutup modal"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18"></path>
              <path d="m6 6 12 12"></path>
            </svg>
          </button>
        </div>

        <div class="simbok-dashboard-component-modal-body">
          ${modalDetailGroups}
        </div>

        <div class="simbok-dashboard-component-modal-footer">
          <span>Total seluruh komponen belanja</span>
          <strong>${simbokCurrency(totalPagu)}</strong>
        </div>

      </div>
    </div>

  `;

  // Aktifkan tombol Detail dan kontrol modal.
  simbokDashboardBindKomponenDetail();
}


/* ======================================================
   SIMBOK DASHBOARD — ANALISIS ANGGARAN
   Grafik Pagu, Rencana, Realisasi, dan Sisa Pagu.
====================================================== */
function simbokDashboardRenderAnalisisAnggaran(
  tahun,
  totalPagu,
  totalRencana
) {
  // Ambil elemen grafik pada Dashboard.
  const container = document.getElementById(
    "simbokDashboardBudgetAnalysis"
  );

  if (!container) return;

  // Realisasi sementara Rp0 sampai modul Realisasi tersedia.
  const totalRealisasi = 0;

  // Sisa Pagu dihitung dari Pagu dikurangi Realisasi.
  const sisaPagu = Math.max(0, totalPagu - totalRealisasi);

  // Siapkan data grafik.
  const data = [
    { label: "Pagu", nilai: totalPagu, warna: "#2878e8" },
    { label: "Rencana", nilai: totalRencana, warna: "#8b5cf6" },
    { label: "Realisasi", nilai: totalRealisasi, warna: "#10a879" },
    { label: "Sisa Pagu", nilai: sisaPagu, warna: "#f59e0b" }
  ];

  // Tentukan skala maksimum grafik.
  const nilaiMaksimal = Math.max(
    ...data.map(item => item.nilai),
    1
  );

  // Ukuran grafik dibuat lebih ringkas agar tinggi card seimbang.
  const chartWidth = 520;
  const chartHeight = 300;
  const chartTop = 30;
  const chartBottom = 255;
  const chartArea = chartBottom - chartTop;

  // Buat garis bantu grafik.
  const gridLines = [0, 25, 50, 75, 100].map(percent => {
    const y = chartBottom - (chartArea * percent / 100);

    return `
      <line
        x1="48"
        y1="${y}"
        x2="505"
        y2="${y}"
        stroke="#e9eef5"
        stroke-width="1"
        stroke-dasharray="4 4"
      />
    `;
  }).join("");

  // Buat empat batang grafik.
  const bars = data.map((item, index) => {
    const barWidth = 64;
    const gap = 48;
    const x = 55 + index * (barWidth + gap);

    const tinggi = item.nilai > 0
      ? Math.max(3, item.nilai / nilaiMaksimal * chartArea)
      : 0;

    const y = chartBottom - tinggi;

    return `
      <g>
        <rect
          x="${x}"
          y="${y}"
          width="${barWidth}"
          height="${tinggi}"
          rx="7"
          fill="${item.warna}"
        />

        <text
          x="${x + barWidth / 2}"
          y="${Math.max(20, y - 9)}"
          text-anchor="middle"
          fill="#263b59"
          font-size="12"
          font-weight="800"
        >
          ${item.nilai > 0
            ? simbokCurrency(item.nilai)
            : "Rp0"}
        </text>

        <text
          x="${x + barWidth / 2}"
          y="${chartBottom + 23}"
          text-anchor="middle"
          fill="#52647d"
          font-size="11"
          font-weight="700"
        >
          ${item.label}
        </text>
      </g>
    `;
  }).join("");
  
  // Hitung persentase rencana terhadap pagu.
  const capaianRencana = totalPagu > 0
    ? totalRencana / totalPagu * 100
    : 0;

  // Hitung sisa anggaran setelah realisasi.
  const persentaseRealisasi = totalPagu > 0
    ? totalRealisasi / totalPagu * 100
    : 0;

  // Susun narasi analisis anggaran secara otomatis.
  const analisis = totalPagu <= 0
    ? "Belum terdapat data pagu anggaran pada tahun ini."
    : totalRencana > 0
      ? `Rencana bulanan sebesar ${simbokCurrency(totalRencana)} atau ${capaianRencana.toFixed(2)}% dari total pagu. Realisasi anggaran belum tersedia. Sisa pagu saat ini ${simbokCurrency(sisaPagu)}.`
      : "Belum terdapat rencana bulanan pada tahun anggaran ini. Realisasi anggaran belum tersedia.";
  
  // Tampilkan grafik saja tanpa narasi analisis berulang.
  container.innerHTML = `
    <div style="width:100%;overflow:hidden;">
      <svg
        viewBox="0 0 ${chartWidth} ${chartHeight}"
        width="100%"
        role="img"
        aria-label="Grafik Analisis Anggaran tahun ${tahun}"
        style="display:block;width:100%;height:300px;"
      >
        ${gridLines}
        ${bars}
      </svg>
    </div>
  `;

}


/* ======================================================
   SIMBOK DASHBOARD — KONTROL MODAL KOMPONEN BELANJA
====================================================== */

// Membuka atau menutup modal rincian komponen belanja.
function simbokDashboardToggleKomponenDetail(buka) {
  const modal = document.querySelector(
    "[data-simbok-component-detail-modal]"
  );

  if (!modal) return;

  // Tampilkan atau sembunyikan modal.
  modal.hidden = !buka;

  // Kunci scroll halaman ketika modal terbuka.
  document.body.classList.toggle(
    "simbok-dashboard-modal-open",
    buka
  );
}


// Memasang event tombol Detail dan tombol Tutup.
function simbokDashboardBindKomponenDetail() {
  const container = document.getElementById(
    "simbokDashboardKomponenBelanjaComposition"
  );

  // Hindari pemasangan event listener berulang.
  if (!container || container.dataset.modalBound === "true") {
    return;
  }

  container.dataset.modalBound = "true";

  // Gunakan event delegation untuk tombol di dalam card.
  container.addEventListener("click", function(event) {
    const openButton = event.target.closest(
      "[data-simbok-component-detail-open]"
    );

    const closeButton = event.target.closest(
      "[data-simbok-component-detail-close]"
    );

    const modal = event.target.closest(
      "[data-simbok-component-detail-modal]"
    );

    // Klik tombol Lihat Detail.
    if (openButton) {
      simbokDashboardToggleKomponenDetail(true);
      return;
    }

    // Klik tombol tutup atau area luar modal.
    if (closeButton || (modal && event.target === modal)) {
      simbokDashboardToggleKomponenDetail(false);
    }
  });

  // Tutup modal menggunakan tombol Escape.
  document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") {
      simbokDashboardToggleKomponenDetail(false);
    }
  });
}


/* ======================================================
   SIMBOK DASHBOARD — RINGKASAN UMUM
   Mengambil pagu Master dan total rencana dari data POA.
====================================================== */
async function simbokDashboardRenderRingkasanUmum() {

  // Ambil tahun anggaran yang sedang dipilih pada Dashboard.
  const tahun = Number(
    document.getElementById("simbokDashboardYear")?.value ||
    document.getElementById("simbokPlanYearMaster")?.value ||
    2027
  );

  // Tampilkan tahun anggaran aktif pada header Dashboard.
  const yearElement = document.getElementById(
    "simbokDashboardYear"
  );

  // Pastikan dropdown menampilkan tahun yang sedang dihitung.
  if (yearElement) {
    yearElement.value = String(tahun);
  }

  // Ambil Master sesuai tahun anggaran.
  const dataMaster = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === tahun
  );

  // Hitung total pagu.
  const totalPagu = dataMaster.reduce(
    (total, master) => total + simbokNumber(master.totalPagu),
    0
  );

  // Pastikan data POA sudah tersedia.
  if (!simbokPoaLoaded) {
    await simbokLoadPoa();
  }

  // Hitung total rencana POA Januari sampai Desember.
  const totalRencana = dataMaster.reduce((grandTotal, master) => {
    const totalMaster = SIMBOK_RPD_MONTHS.reduce(
      (totalBulan, namaBulan, index) => {
        const poa = simbokGetPoa(master, index + 1);

        return totalBulan + simbokNumber(poa?.totalRencana);
      },
      0
    );

    return grandTotal + totalMaster;
  }, 0);

  // Tampilkan Total Pagu.
  const paguElement = document.getElementById(
    "simbokDashboardTotalPagu"
  );

  if (paguElement) {
    paguElement.textContent = simbokCurrency(totalPagu);
  }

  // Tampilkan Total Rencana Bulanan.
  const rencanaElement = document.getElementById(
    "simbokDashboardTotalRencana"
  );

  if (rencanaElement) {
    rencanaElement.textContent = simbokCurrency(totalRencana);
  }

  // Catat waktu terakhir Dashboard berhasil diperbarui.
  const updateElement = document.getElementById(
    "simbokDashboardLastUpdate"
  );

  if (updateElement) {
    const now = new Date();

    const updateTime = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(now);

    updateElement.textContent = `Update: ${updateTime}`;
  }

  // Tampilkan diagram Komposisi Anggaran berdasarkan Menu.
  simbokDashboardRenderKomposisiMenu(tahun);

  // Tampilkan jumlah Rincian Menu per Menu.
  simbokDashboardRenderRincianMenu();

  // Tampilkan komposisi Komponen Belanja.
  simbokDashboardRenderKomponenBelanja(tahun);

  // Tampilkan grafik Analisis Anggaran.
  simbokDashboardRenderAnalisisAnggaran(
    tahun,
    totalPagu,
    totalRencana
  );
}


/* ======================================================
   SIMBOK DASHBOARD — RINGKASAN RPD
   Menggunakan rumus dan cache yang sama dengan tab RPD.
====================================================== */
async function simbokDashboardRenderRingkasanRPD() {

  // Pastikan data RPD tersedia dari cache atau Firestore.
  if (!simbokRPDLoaded) {
    await simbokLoadRPD();
  }

  // Gunakan tahun yang sama dengan tab Rencana Penggunaan Dana.
  const tahun = Number(
    document.getElementById("simbokPlanYearRpd")?.value ||
    document.getElementById("simbokPlanYearMaster")?.value ||
    2027
  );

  // Ambil seluruh Master pada tahun anggaran terpilih.
  const yearMasters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === tahun
  );

  // Hitung Total Pagu.
  const totalPagu = yearMasters.reduce(
    (total, master) =>
      total + Number(master.totalPagu || 0),
    0
  );

  // Gunakan fungsi perhitungan RPD yang sudah dipakai tab RPD.
  const totalRPD = simbokGetRingkasanRPD(tahun);

  // Hitung persentase capaian dan sisa pagu.
  const persentase = totalPagu > 0
    ? (totalRPD / totalPagu) * 100
    : 0;

  const sisaPagu = totalPagu - totalRPD;

  // Tampilkan Total Pagu.
  const paguElement = document.getElementById(
    "simbokDashboardRpdPagu"
  );

  if (paguElement) {
    paguElement.textContent = simbokCurrency(totalPagu);
  }

  // Tampilkan Total RPD.
  const totalElement = document.getElementById(
    "simbokDashboardRpdTotal"
  );

  if (totalElement) {
    totalElement.textContent = simbokCurrency(totalRPD);
  }

  // Tampilkan Capaian RPD.
  const percentElement = document.getElementById(
    "simbokDashboardRpdPercent"
  );

  if (percentElement) {
    // Format persentase tanpa angka desimal yang tidak diperlukan.
    percentElement.textContent =
      `${persentase.toLocaleString("id-ID", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
      })}%`;
  }

  // Tampilkan Sisa Pagu.
  const remainingElement = document.getElementById(
    "simbokDashboardRpdRemaining"
  );

  if (remainingElement) {
    remainingElement.textContent = simbokCurrency(sisaPagu);
  }

  // Render grafik RPD bulanan dan persentase kumulatif.
  simbokDashboardRenderRPDChart(tahun, totalPagu);

  // Render rekap total RPD berdasarkan tiga tahap.
  simbokDashboardRenderRPDStage(tahun, totalRPD, totalPagu);

  // Render grafik RPD berdasarkan kelompok Menu.
  simbokDashboardRenderRPDMenuChart(tahun, totalRPD);

  // Render grafik kebutuhan petugas per bulan.
  simbokDashboardRenderPetugasChart(tahun);

  // Render grafik, tabel, dan ringkasan setelah data RPD siap.
  await simbokDashboardRenderPetugasChart(tahun);
}



/* ======================================================
   DASHBOARD — HITUNG KEBUTUHAN PETUGAS RPD PER BULAN
   Mengikuti rumus yang digunakan pada dokumen cetak RPD.
====================================================== */
function simbokDashboardGetKebutuhanPetugas(tahun) {

  // Siapkan hasil perhitungan Januari sampai Desember.
  const hasil = Object.fromEntries(
    SIMBOK_RPD_MONTHS.map(bulan => [bulan, 0])
  );

  // Ambil seluruh dokumen RPD pada tahun terpilih.
  const dataTahunan = simbokRPDData.filter(rpd =>
    Number(rpd.tahunAnggaran) === Number(tahun)
  );

  // Proses setiap dokumen RPD berdasarkan Master Detail Menu.
  dataTahunan.forEach(rpd => {

    // Cari Master yang sesuai dengan dokumen RPD.
    const master = simbokMasters.find(item =>
      Number(item.tahunAnggaran) === Number(tahun) &&
      String(item.kodeDetailMenu) === String(rpd.kodeDetailMenu)
    );

    if (!master) return;

    // Pastikan komponen RPD tersedia.
    const components = Array.isArray(rpd.komponenRPD)
      ? rpd.komponenRPD
      : [];

    // Gabungkan nama kegiatan untuk pemeriksaan khusus.
    const namaKegiatan = [
      master.namaDetailMenu,
      master.namaMenu,
      master.namaRincianMenu
    ].filter(Boolean).join(" ").toUpperCase();

    // Hitung kebutuhan petugas setiap bulan.
    SIMBOK_RPD_MONTHS.forEach(month => {

      // Hanya komponen yang digunakan yang dihitung.
      const activeComponents = components.filter(component =>
        component.bulan?.[month]?.digunakan === true
      );

      if (!activeComponents.length) return;

      // Kondisi khusus Lokakarya Mini Lintas Klaster
      // dan Lintas Sektor: kebutuhan tetap 7 petugas.
      if (
        namaKegiatan.includes(
          "LOKAKARYA MINI LINTAS KLASTER DAN LINTAS SEKTOR"
        )
      ) {
        hasil[month] += 7;
        return;
      }

      // Ambil nama jenis belanja dalam huruf kapital.
      const getName = component =>
        String(component.jenisBelanja || "").toUpperCase();

      // Prioritas pertama: Transport Petugas.
      const transportPetugas = activeComponents.filter(component =>
        getName(component).includes("TRANSPORT PETUGAS")
      );

      if (transportPetugas.length > 0) {

        hasil[month] += transportPetugas.reduce(
          (total, component) => {
            const data = component.bulan[month];

            return total +
              Number(component.jumlahOrang || 0) *
              Number(data.jumlahLokasi || 0) *
              Number(data.frekuensi || 0);
          },
          0
        );

        return;
      }

      // Jika tidak ada Transport Petugas,
      // gunakan Transport Peserta sebagai pembanding.
      const transportPeserta = activeComponents.find(component =>
        getName(component).includes("TRANSPORT PESERTA")
      );

      // Prioritaskan Mamin. Jika tidak ada, gunakan Snack.
      const konsumsi =
        activeComponents.find(component =>
          getName(component).includes("MAMIN")
        ) ||
        activeComponents.find(component =>
          getName(component).includes("SNACK")
        );

      if (!transportPeserta || !konsumsi) return;

      // Hitung selisih jumlah orang.
      const selisihOrang = Math.max(
        0,
        Number(konsumsi.jumlahOrang || 0) -
        Number(transportPeserta.jumlahOrang || 0)
      );

      const dataKonsumsi = konsumsi.bulan[month];

      // Tambahkan kebutuhan petugas bulan tersebut.
      hasil[month] +=
        selisihOrang *
        Number(dataKonsumsi.jumlahLokasi || 0) *
        Number(dataKonsumsi.frekuensi || 0);

    });
  });

  return hasil;
}


/* ======================================================
   DASHBOARD — DATA PETUGAS EFEKTIF
   Penyimpanan terpisah berdasarkan tahun anggaran.
====================================================== */

// Memuat seluruh pengaturan Petugas Efektif dari Firestore.
async function simbokLoadPetugasEfektif(forceRefresh = false) {

  // Gunakan cache jika sudah pernah dimuat.
  if (simbokPetugasEfektifLoaded && !forceRefresh) {
    return simbokPetugasEfektifData;
  }

  // Hindari pembacaan Firestore bersamaan.
  if (simbokPetugasEfektifLoadPromise) {
    return simbokPetugasEfektifLoadPromise;
  }

  simbokPetugasEfektifLoadPromise = (async () => {
    try {
      const records = await simbokGetCollection(
        "simbok_kapasitas_petugas"
      );

      // Susun data berdasarkan tahun anggaran.
      simbokPetugasEfektifData = {};

      records.forEach(item => {
        const tahun = Number(item.tahunAnggaran);

        if (!tahun) return;

        simbokPetugasEfektifData[tahun] = {
          ...item,
          tahunAnggaran: tahun,
          dataBulanan: item.dataBulanan || {}
        };
      });

      simbokPetugasEfektifLoaded = true;

      return simbokPetugasEfektifData;

    } catch (error) {
      simbokPetugasEfektifLoaded = false;
      console.error(
        "Gagal memuat Petugas Efektif:",
        error
      );
      throw error;

    } finally {
      simbokPetugasEfektifLoadPromise = null;
    }
  })();

  return simbokPetugasEfektifLoadPromise;
}


// Menyimpan pengaturan Petugas Efektif untuk satu tahun.
async function simbokSavePetugasEfektif(tahun, dataBulanan) {

  const year = Number(tahun);

  if (!Number.isInteger(year) || year < 2027) {
    throw new Error("Tahun anggaran tidak valid.");
  }

  // ID dokumen dibuat tetap agar tidak terjadi duplikasi.
  const documentId = `PETUGAS_EFEKTIF_${year}`;

  const payload = {
    tahunAnggaran: year,
    dataBulanan,
    updatedAt: serverTimestamp()
  };

  // Simpan ke collection khusus Petugas Efektif.
  await setDoc(
    doc(
      collection(
        smartofficeFirestore,
        "simbok_kapasitas_petugas"
      ),
      documentId
    ),
    payload,
    { merge: true }
  );

  // Perbarui cache hanya untuk tahun yang disimpan.
  simbokPetugasEfektifData[year] = {
    ...simbokPetugasEfektifData[year],
    ...payload,
    tahunAnggaran: year,
    dataBulanan
  };

  simbokPetugasEfektifLoaded = true;

  return true;
}


// Mengambil data Petugas dan Hari untuk satu bulan.
function simbokDashboardGetPetugasBulan(tahun, bulan) {

  const dataTahun =
    simbokPetugasEfektifData[Number(tahun)];

  const dataBulan = dataTahun?.dataBulanan?.[bulan] || {};

  return {
    petugas: Math.max(0, Number(dataBulan.petugas || 0)),
    hari: Math.max(0, Number(dataBulan.hari || 0))
  };
}


// Menghitung kapasitas, selisih, dan status setiap bulan.
function simbokDashboardGetKapasitasPetugas(tahun) {

  const kebutuhan =
    simbokDashboardGetKebutuhanPetugas(tahun);

  return SIMBOK_RPD_MONTHS.map(bulan => {

    const data = simbokDashboardGetPetugasBulan(
      tahun,
      bulan
    );

    // Kapasitas dihitung dari Petugas dikali Hari Efektif.
    const kapasitas = data.petugas * data.hari;

    const jumlahKebutuhan = Number(kebutuhan[bulan] || 0);

    // Selisih positif berarti kapasitas mencukupi.
    const selisih = kapasitas - jumlahKebutuhan;

    let status = "Belum Diatur";

    if (data.petugas > 0 && data.hari > 0) {
      status = selisih < 0
        ? "Kurang"
        : selisih > 0
          ? "Lebih"
          : "Cukup";
    }

    return {
      bulan,
      kebutuhan: jumlahKebutuhan,
      petugas: data.petugas,
      hari: data.hari,
      kapasitas,
      selisih,
      status
    };
  });
}



/* ======================================================
   DASHBOARD — RENDER ANALISIS KEBUTUHAN DAN KAPASITAS
   Grafik, tabel bulanan, dan ringkasan analisis petugas.
====================================================== */
async function simbokDashboardRenderPetugasChart(tahun) {

  // Pastikan data Petugas Efektif sudah dimuat sebelum dihitung.
  try {
    await simbokLoadPetugasEfektif();
  } catch (error) {
    console.error("Gagal memuat data Petugas Efektif:", error);
    return;
  }

  // Ambil elemen HTML berdasarkan ID yang sudah tersedia.
  const chartContainer = document.getElementById(
    "simbokDashboardStaffComparisonChart"
  );

  const tableBody = document.getElementById(
    "simbokDashboardStaffTableBody"
  );

  const annualNeedElement = document.getElementById(
    "simbokDashboardStaffAnnualNeed"
  );

  const shortageElement = document.getElementById(
    "simbokDashboardStaffShortageMonths"
  );

  const sufficientElement = document.getElementById(
    "simbokDashboardStaffSufficientMonths"
  );

  // Elemen jumlah bulan yang belum diatur.
  const unconfiguredElement = document.getElementById(
    "simbokDashboardStaffUnconfiguredMonths"
  );

  // Elemen total kapasitas petugas selama setahun.
  const totalCapacityElement = document.getElementById(
    "simbokDashboardStaffTotalCapacity"
  );

  const analysisNoteElement = document.getElementById(
    "simbokDashboardStaffAnalysisNote"
  );

  // Elemen untuk menampilkan evaluasi kapasitas petugas.
  const evaluationElement = document.getElementById(
    "simbokDashboardStaffEvaluation"
  );

  // Ambil hasil perhitungan kapasitas seluruh bulan.
  const data = simbokDashboardGetKapasitasPetugas(tahun);

  // Format angka tanpa desimal.
  const formatAngka = angka =>
    Number(angka || 0).toLocaleString("id-ID", {
      maximumFractionDigits: 0
    });

  // Format nama bulan agar lebih ringkas pada grafik.
  const namaBulanPendek = bulan => bulan.substring(0, 3);

  // Hitung total kebutuhan selama satu tahun.
  const totalKebutuhan = data.reduce(
    (total, item) => total + item.kebutuhan,
    0
  );

  // Hitung jumlah bulan dengan kapasitas kurang.
  const bulanKurang = data.filter(
    item => item.status === "Kurang"
  ).length;

  // Hitung jumlah bulan dengan kapasitas cukup atau lebih.
  const bulanCukup = data.filter(
    item => item.status === "Cukup" || item.status === "Lebih"
  ).length;

  // Hitung bulan yang belum diatur.
  const bulanBelumDiatur = data.filter(
    item => item.status === "Belum Diatur"
  ).length;

  // ======================================================
  // EVALUASI OTOMATIS KAPASITAS PETUGAS
  // ======================================================
  if (evaluationElement) {

    let evaluasi = {
      status: "is-incomplete",
      judul: "Pengaturan Belum Lengkap",
      pesan: "Masih ada bulan yang belum memiliki pengaturan Petugas dan Hari Efektif.",
      icon: `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9"></circle>
          <path d="M12 7v5"></path>
          <path d="M12 16h.01"></path>
        </svg>
      `
    };

    // Prioritas pertama: terdapat bulan yang kekurangan kapasitas.
    if (bulanKurang > 0) {
      evaluasi = {
        status: "is-warning",
        judul: "Perlu Perhatian",
        pesan: `Terdapat ${bulanKurang} bulan dengan kapasitas petugas yang belum mencukupi. Perlu penyesuaian jumlah petugas atau hari kerja efektif.`,
        icon: `
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10.3 3.9 2.5 17.4a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"></path>
            <path d="M12 9v4"></path>
            <path d="M12 17h.01"></path>
          </svg>
        `
      };

    // Jika tidak ada kekurangan tetapi masih ada bulan belum diatur.
    } else if (bulanBelumDiatur > 0) {
      evaluasi = {
        status: "is-incomplete",
        judul: "Perlu Melengkapi Pengaturan",
        pesan: `Belum ada kekurangan pada bulan yang sudah diatur. Namun, masih terdapat ${bulanBelumDiatur} bulan yang belum dikonfigurasi sehingga evaluasi tahunan belum lengkap.`,
        icon: `
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M12 7v5"></path>
            <path d="M12 16h.01"></path>
          </svg>
        `
      };

    // Jika seluruh bulan sudah diatur dan tidak ada kekurangan.
    } else {
      evaluasi = {
        status: "is-safe",
        judul: "Kapasitas Petugas Aman",
        pesan: "Seluruh bulan telah memiliki pengaturan Petugas dan Hari Efektif. Kapasitas petugas telah mencukupi kebutuhan tahunan.",
        icon: `
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="m8 12 2.5 2.5L16 9"></path>
          </svg>
        `
      };
    }

    // Tampilkan hasil evaluasi sesuai kondisi kapasitas.
    evaluationElement.innerHTML = `
      <div class="simbok-staff-evaluation-icon">
        ${evaluasi.icon}
      </div>

      <div class="simbok-staff-evaluation-content">
        <strong>${evaluasi.judul}</strong>
        <p>${evaluasi.pesan}</p>
      </div>
    `;

    // Terapkan warna berdasarkan status evaluasi.
    evaluationElement.className =
      `simbok-staff-evaluation ${evaluasi.status}`;
  }

  // Hitung total kapasitas dari seluruh bulan yang sudah diatur.
  const totalKapasitas = data.reduce(
    (total, item) =>
      total + (
        item.status !== "Belum Diatur"
          ? Number(item.kapasitas || 0)
          : 0
      ),
    0
  );

  /* ==========================================
     1. RENDER TABEL REKAP BULANAN
  ========================================== */
  if (tableBody) {

    tableBody.innerHTML = data.map(item => {

      // Tentukan kelas status untuk tampilan badge.
      const statusClass = {
        "Kurang": "status-danger",
        "Cukup": "status-success",
        "Lebih": "status-info",
        "Belum Diatur": "status-muted"
      }[item.status] || "status-muted";

      // Tampilkan tanda plus untuk selisih positif.
      const selisihText = item.selisih > 0
        ? `+${formatAngka(item.selisih)}`
        : formatAngka(item.selisih);

      return `
        <tr>
          <td>${simbokEscape(item.bulan)}</td>
          <td>${formatAngka(item.kebutuhan)}</td>
          <td>${formatAngka(item.petugas)}</td>
          <td>${formatAngka(item.hari)}</td>
          <td>${formatAngka(item.kapasitas)}</td>
          <td>${selisihText}</td>
          <td>
            <span class="simbok-staff-status ${statusClass}">
              ${simbokEscape(item.status)}
            </span>
          </td>
        </tr>
      `;
    }).join("");
  }

  /* ==========================================
     2. RENDER RINGKASAN ANALISIS
  ========================================== */
  if (annualNeedElement) {
    annualNeedElement.textContent = formatAngka(totalKebutuhan);
  }

  if (shortageElement) {
    shortageElement.textContent = `${bulanKurang} bulan`;
  }

  if (sufficientElement) {
    sufficientElement.textContent = `${bulanCukup} bulan`;
  }

  // Tampilkan jumlah bulan yang belum diatur.
  if (unconfiguredElement) {
    unconfiguredElement.textContent = `${bulanBelumDiatur} bulan`;
  }

  // Tampilkan total kapasitas petugas selama setahun.
  if (totalCapacityElement) {
    totalCapacityElement.textContent = formatAngka(totalKapasitas);
  }

  // Buat catatan analisis secara otomatis.
  if (analysisNoteElement) {

    let catatan = "";

    if (bulanBelumDiatur === 12) {

      catatan =
        "Pengaturan Petugas Efektif belum tersedia. " +
        "Silakan atur jumlah petugas dan hari kerja efektif setiap bulan.";

    } else if (bulanKurang > 0) {

      catatan =
        `Terdapat ${bulanKurang} bulan dengan kapasitas petugas yang ` +
        `belum mencukupi kebutuhan. `;

      if (bulanCukup > 0) {
        catatan +=
          `${bulanCukup} bulan lainnya memiliki kapasitas yang mencukupi. `;
      }

      if (bulanBelumDiatur > 0) {
        catatan +=
          `${bulanBelumDiatur} bulan belum memiliki pengaturan Petugas Efektif.`;
      } else {
        catatan +=
          "Perlu dilakukan evaluasi dan penyesuaian distribusi petugas.";
      }

    } else if (bulanBelumDiatur > 0) {

      catatan =
        `Belum ditemukan kekurangan pada bulan yang sudah diatur. ` +
        `Namun, masih terdapat ${bulanBelumDiatur} bulan yang belum memiliki ` +
        "pengaturan Petugas Efektif.";

    } else {

      catatan =
        "Kapasitas petugas telah mencukupi seluruh kebutuhan bulanan. " +
        "Distribusi petugas dapat dipertahankan dengan tetap memperhatikan " +
        "kesesuaian pelaksanaan kegiatan.";
    }

    analysisNoteElement.textContent = catatan;
  }

  /* ==========================================
     3. RENDER GRAFIK PERBANDINGAN
  ========================================== */
  if (chartContainer) {

    // Tentukan skala berdasarkan nilai terbesar.
    const nilaiMaksimum = Math.max(
      ...data.map(item =>
        Math.max(item.kebutuhan, item.kapasitas)
      ),
      1
    );

    // Ukuran area grafik SVG.
    const lebar = 900;
    const tinggi = 300;
    const kiri = 48;
    const kanan = 18;
    const atas = 25;
    const bawah = 48;

    const areaLebar = lebar - kiri - kanan;
    const areaTinggi = tinggi - atas - bawah;
    const jarak = areaLebar / 12;
    const lebarBatang = Math.min(15, jarak * 0.28);

    // Buat garis bantu horizontal dan label sumbu vertikal.
    const garisBantu = [0, 0.25, 0.5, 0.75, 1].map(persen => {

      const y = atas + areaTinggi - (persen * areaTinggi);
      const nilai = nilaiMaksimum * persen;

      return `
        <line
          x1="${kiri}"
          y1="${y}"
          x2="${lebar - kanan}"
          y2="${y}"
          stroke="currentColor"
          opacity="0.12"
          stroke-dasharray="4 4"
        />

        <text
          x="${kiri - 8}"
          y="${y + 4}"
          text-anchor="end"
          font-size="10"
          fill="currentColor"
          opacity="0.7"
        >${formatAngka(nilai)}</text>
      `;
    }).join("");
    
    // Buat dua batang untuk setiap bulan beserta angka di atasnya.
    const batang = data.map((item, index) => {

      const tengah = kiri + (index * jarak) + (jarak / 2);

      const tinggiKebutuhan =
        (item.kebutuhan / nilaiMaksimum) * areaTinggi;

      const tinggiKapasitas =
        (item.kapasitas / nilaiMaksimum) * areaTinggi;

      const xKebutuhan = tengah - lebarBatang - 1;
      const xKapasitas = tengah + 1;

      const yKebutuhan =
        atas + areaTinggi - tinggiKebutuhan;

      const yKapasitas =
        atas + areaTinggi - tinggiKapasitas;

      // Posisi angka sedikit di atas masing-masing batang.
      const labelKebutuhanY = Math.max(12, yKebutuhan - 7);
      const labelKapasitasY = Math.max(12, yKapasitas - 7);

      return `
        <!-- Batang kebutuhan petugas. -->
        <rect
          x="${xKebutuhan}"
          y="${yKebutuhan}"
          width="${lebarBatang}"
          height="${tinggiKebutuhan}"
          rx="3"
          fill="#3B82F6"
        >
          <title>
            ${item.bulan} - Kebutuhan: ${formatAngka(item.kebutuhan)}
          </title>
        </rect>

        <!-- Angka kebutuhan di atas batang biru. -->
        ${item.kebutuhan > 0 ? `
          <text
            x="${xKebutuhan + lebarBatang / 2}"
            y="${labelKebutuhanY}"
            text-anchor="middle"
            font-size="10"
            font-weight="600"
            fill="#3B82F6"
          >${formatAngka(item.kebutuhan)}</text>
        ` : ""}

        <!-- Batang kapasitas petugas. -->
        <rect
          x="${xKapasitas}"
          y="${yKapasitas}"
          width="${lebarBatang}"
          height="${tinggiKapasitas}"
          rx="3"
          fill="#10B981"
        >
          <title>
            ${item.bulan} - Kapasitas: ${formatAngka(item.kapasitas)}
          </title>
        </rect>

        <!-- Angka kapasitas di atas batang hijau. -->
        ${item.kapasitas > 0 ? `
          <text
            x="${xKapasitas + lebarBatang / 2}"
            y="${labelKapasitasY}"
            text-anchor="middle"
            font-size="10"
            font-weight="600"
            fill="#059669"
          >${formatAngka(item.kapasitas)}</text>
        ` : ""}

        <!-- Label bulan. -->
        <text
          x="${tengah}"
          y="${tinggi - 20}"
          text-anchor="middle"
          font-size="10"
          fill="currentColor"
        >${namaBulanPendek(item.bulan)}</text>
      `;
    }).join("");

    // Tampilkan grafik dan legenda.
    chartContainer.innerHTML = `
      <div style="width:100%; overflow-x:auto;">

        <svg
          viewBox="0 0 ${lebar} ${tinggi}"
          width="100%"
          role="img"
          aria-label="Grafik perbandingan kebutuhan dan kapasitas petugas per bulan"
          style="min-width:620px; display:block;"
        >

          ${garisBantu}
          ${batang}

        </svg>

        <div style="
          display:flex;
          justify-content:center;
          flex-wrap:wrap;
          gap:20px;
          padding:8px 0 2px;
          font-size:12px;
        ">
          <span style="display:flex; align-items:center; gap:7px;">
            <span style="
              width:10px;
              height:10px;
              border-radius:3px;
              background:#3B82F6;
            "></span>
            Kebutuhan
          </span>

          <span style="display:flex; align-items:center; gap:7px;">
            <span style="
              width:10px;
              height:10px;
              border-radius:3px;
              background:#10B981;
            "></span>
            Kapasitas
          </span>
        </div>

      </div>
    `;
  }
}


/* ======================================================
   DASHBOARD — MODAL ATUR PETUGAS EFEKTIF
====================================================== */

// Membuat 12 kartu input Petugas dan Hari.
function simbokDashboardRenderStaffInputs(tahun) {
  const container = document.getElementById(
    "simbokStaffMonthInputs"
  );

  if (!container) return;

  container.innerHTML = SIMBOK_RPD_MONTHS.map(bulan => {
    const data = simbokDashboardGetPetugasBulan(tahun, bulan);

    return `
      <div class="simbok-staff-month-item">
        <h4>${simbokEscape(bulan)}</h4>

        <label>
          Petugas Efektif
          <input
            type="number"
            min="0"
            step="1"
            name="petugas_${simbokEscape(bulan)}"
            value="${data.petugas}"
            required
          >
        </label>

        <label>
          Hari Kerja Efektif
          <input
            type="number"
            min="0"
            max="31"
            step="1"
            name="hari_${simbokEscape(bulan)}"
            value="${data.hari}"
            required
          >
        </label>
      </div>
    `;
  }).join("");
}


// Mengisi dropdown tahun dan mempertahankan tahun yang sedang dipilih.
function simbokDashboardPopulateStaffYears(selectedYear) {
  const select = document.getElementById("simbokStaffYearSelect");
  if (!select) return;

  // Sediakan pilihan tahun anggaran mulai 2027.
  const startYear = 2027;
  const endYear = Math.max(2035, Number(selectedYear) || startYear);

  const years = [];
  for (let year = startYear; year <= endYear; year++) {
    years.push(year);
  }

  select.innerHTML = years.map(year => `
    <option value="${year}">${year}</option>
  `).join("");

  select.value = String(selectedYear);
}


// Membuka modal dan menampilkan data sesuai tahun Dashboard.
async function simbokDashboardOpenStaffModal() {

  // Pengamanan: hanya SUPERADMIN boleh membuka modal.
  if (!simbokCanManageAll()) return;

  const modal = document.getElementById("simbokStaffModal");
  if (!modal) return;

  const tahun = Number(
    document.getElementById("simbokDashboardYear")?.value ||
    2027
  );

  try {
    // Pastikan data pengaturan tersedia.
    await simbokLoadPetugasEfektif();

    // Isi pilihan tahun dan tampilkan data sesuai tahun terpilih.
    simbokDashboardPopulateStaffYears(tahun);
    simbokDashboardRenderStaffInputs(tahun);

    modal.hidden = false;
    document.body.classList.add("simbok-modal-open");

  } catch (error) {
    console.error("Gagal membuka pengaturan petugas:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Memuat Data",
      message: "Data Petugas Efektif tidak dapat dimuat."
    });
  }
}


// Menutup modal pengaturan Petugas Efektif.
function simbokDashboardCloseStaffModal() {
  const modal = document.getElementById("simbokStaffModal");

  if (!modal) return;

  modal.hidden = true;
  document.body.classList.remove("simbok-modal-open");
}


// Mengumpulkan dan menyimpan pengaturan 12 bulan.
async function simbokDashboardSubmitStaffForm(event) {

  // Pengamanan: hanya SUPERADMIN boleh menyimpan pengaturan.
  if (!simbokCanManageAll()) {
    event.preventDefault();
    return;
  }

  event.preventDefault();

  const form = event.currentTarget;
  const saveButton = document.getElementById(
    "simbokStaffSaveButton"
  );

  if (saveButton?.disabled) return;

  // Ambil tahun anggaran dari dropdown modal.
  const tahun = Number(
    document.getElementById("simbokStaffYearSelect").value
  );

  // Kumpulkan nilai Petugas dan Hari dari setiap bulan.
  const dataBulanan = {};

  SIMBOK_RPD_MONTHS.forEach(bulan => {
    const petugas = Number(
      form.elements[`petugas_${bulan}`]?.value
    );

    const hari = Number(
      form.elements[`hari_${bulan}`]?.value
    );

    dataBulanan[bulan] = {
      petugas,
      hari
    };
  });

  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  // Nonaktifkan tombol selama proses penyimpanan.
  if (saveButton) {
    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan...";
  }

  try {
    await simbokSavePetugasEfektif(tahun, dataBulanan);

    simbokDashboardCloseStaffModal();

    // Perbarui tampilan analisis setelah penyimpanan berhasil.
    simbokDashboardRenderPetugasChart(tahun);

    await simbokShowFeedbackModal({
      type: "success",
      title: "Berhasil",
      message: "Pengaturan Petugas Efektif berhasil disimpan."
    });

  } catch (error) {
    console.error("Gagal menyimpan Petugas Efektif:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Menyimpan",
      message: "Pengaturan Petugas Efektif gagal disimpan."
    });

  } finally {
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = "Simpan Pengaturan";
    }
  }
}



/* ======================================================
   DASHBOARD — REKAP TOTAL RPD PER TAHAP
   Tahap 1: Januari–April
   Tahap 2: Mei–Agustus
   Tahap 3: September–Desember
====================================================== */
function simbokDashboardRenderRPDStage(tahun, totalRPD, totalPagu) {
  const container = document.getElementById(
    "simbokDashboardRpdStage"
  );

  if (!container) return;

  // Pembagian alokasi pagu untuk setiap salur.
  const tahapan = [
    {
      nomor: 1,
      nama: "Salur 1",
      periode: "Januari – April",
      keterangan: "Alokasi 30% dari pagu",
      bulanMulai: 1,
      bulanSelesai: 4,
      alokasi: 30,
      warna: "#2878e8",
      latar: "#eaf2ff"
    },
    {
      nomor: 2,
      nama: "Salur 2",
      periode: "Mei – Agustus",
      keterangan: "Alokasi 40% dari pagu",
      bulanMulai: 5,
      bulanSelesai: 8,
      alokasi: 40,
      warna: "#10a879",
      latar: "#e8f8f0"
    },
    {
      nomor: 3,
      nama: "Salur 3",
      periode: "September – Desember",
      keterangan: "Alokasi 30% dari pagu",
      bulanMulai: 9,
      bulanSelesai: 12,
      alokasi: 30,
      warna: "#8b5cf6",
      latar: "#f3edff"
    }
  ];

  // Hitung total RPD untuk setiap tahap.
  const dataTahapan = tahapan.map(tahap => {
    let total = 0;

    for (
      let bulan = tahap.bulanMulai;
      bulan <= tahap.bulanSelesai;
      bulan++
    ) {
      total += simbokGetRingkasanRPD(tahun, bulan);
    }

    // Hitung persentase penyerapan terhadap alokasi salur.
    const alokasiNominal = totalPagu * (tahap.alokasi / 100);

    const persentase = alokasiNominal > 0
      ? (total / alokasiNominal) * 100
      : 0;

    return {
      ...tahap,
      total,
      persentase
    };
  });

  // Format persentase maksimal dua desimal tanpa nol tambahan.
  const formatPersentase = angka =>
    angka.toLocaleString("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  
  // ======================================================
  // ANALISIS PENCAPAIAN TARGET SALUR 3
  // Target kumulatif RPD sebesar 35% dari total pagu.
  // ======================================================
  const targetSalur3 = 35;
  let akumulasiRPD = 0;
  let bulanTargetTercapai = null;

  // Periksa akumulasi RPD mulai Januari sampai Desember.
  SIMBOK_RPD_MONTHS.forEach((namaBulan, index) => {
    const totalBulan = simbokGetRingkasanRPD(
      tahun,
      index + 1
    );

    akumulasiRPD += totalBulan;

    const capaianKumulatif = totalPagu > 0
      ? (akumulasiRPD / totalPagu) * 100
      : 0;

    // Catat bulan pertama ketika target 35% tercapai.
    if (
      bulanTargetTercapai === null &&
      capaianKumulatif >= targetSalur3
    ) {
      bulanTargetTercapai = namaBulan;
    }
  });

  // Capaian kumulatif sampai bulan terakhir yang memiliki RPD.
  const bulanTerakhirTerisi = SIMBOK_RPD_MONTHS
    .map((namaBulan, index) => ({
      namaBulan,
      nomor: index + 1,
      total: simbokGetRingkasanRPD(tahun, index + 1)
    }))
    .filter(item => item.total > 0)
    .reduce(
      (terakhir, item) =>
        item.nomor > terakhir ? item.nomor : terakhir,
      0
    );

  const capaianSaatIni = totalPagu > 0
    ? (
        SIMBOK_RPD_MONTHS
          .slice(0, bulanTerakhirTerisi)
          .reduce(
            (total, namaBulan, index) =>
              total + simbokGetRingkasanRPD(tahun, index + 1),
            0
          ) / totalPagu
      ) * 100
    : 0;

  const sisaTarget = Math.max(
    0,
    targetSalur3 - capaianSaatIni
  );

  // Buat kartu rekap setiap tahap.
  const rows = dataTahapan.map(tahap => `
    <div style="
      display:flex;
      align-items:center;
      /* Kartu salur dibuat lebih ringkas. */
      gap:9px;
      padding:8px 10px;
      border:1px solid #e5ebf3;
      border-radius:10px;
      background:#ffffff;
      margin-bottom:5px;
    ">

      <!-- Nomor tahap dengan warna identitas. -->
      <div style="
        width:30px;
        height:30px;
        min-width:30px;
        display:flex;
        align-items:center;
        justify-content:center;
        border-radius:11px;
        background:${tahap.latar};
        color:${tahap.warna};
        font-size:13px;
        font-weight:800;
      ">
        ${tahap.nomor}
      </div>

      <!-- Nama tahap dan periode. -->
      <div style="
        flex:1;
        min-width:0;
      ">
        <div style="
          color:#233b5b;
          font-size:12px;
          font-weight:800;
          margin-bottom:2px;
        ">
          ${tahap.nama} (${tahap.periode})
        </div>

        <div style="
          color:#718096;
          font-size:10px;
        ">
          ${tahap.keterangan}
        </div>
      </div>

      <!-- Nominal RPD tahap. -->
      <div style="
        color:#243b5b;
        font-size:12px;
        font-weight:800;
        white-space:nowrap;
      ">
        ${simbokCurrency(tahap.total)}
      </div>

      <!-- Persentase kontribusi. -->
      <div style="
        min-width:55px;
        text-align:center;
        padding:5px 7px;
        border-radius:20px;
        background:${tahap.latar};
        color:${tahap.warna};
        font-size:11px;
        font-weight:800;
      ">
        ${formatPersentase(tahap.persentase)}%
      </div>
    </div>
  `).join("");

  // Tampilkan rekap tahap dan total tahunan.
  container.innerHTML = `
    <div style="padding:2px 0;">

      ${rows}        
      
      <!-- ANALISIS PENCAPAIAN TARGET SALUR 3 -->
      <div style="
        margin-top:6px;
        padding:10px;
        border:1px solid #dce7f5;
        border-radius:10px;
        background:linear-gradient(120deg,#f4f8ff,#ffffff);
      ">

        <div style="
          display:flex;
          align-items:center;
          gap:8px;
          margin-bottom:12px;
        ">
          <div style="
            width:30px;
            height:30px;
            display:flex;
            align-items:center;
            justify-content:center;
            border-radius:9px;
            background:#e6efff;
            color:#2878e8;
            font-size:16px;
          ">
            <!-- Ikon analisis grafik dalam SVG inline. -->
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#2878e8"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 3v18h18"/>
              <path d="m19 9-5 5-4-4-5 5"/>
            </svg>
          </div>

          <div>
            <div style="
              color:#233b5b;
              font-size:12px;
              font-weight:800;
            ">
              Analisis Pencapaian Target Salur 3
            </div>
            <div style="
              color:#8190a5;
              font-size:10px;
            ">
              Target kumulatif RPD sebesar 35% dari pagu
            </div>
          </div>
        </div>

        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:10px;
          margin-bottom:7px;
        ">
          <span style="font-size:11px;color:#718096;">
            Capaian kumulatif saat ini
          </span>

          <strong style="
            color:#2878e8;
            font-size:15px;
          ">
            ${formatPersentase(capaianSaatIni)}%
          </strong>
        </div>

        <div style="
          height:9px;
          background:#e8eef7;
          border-radius:20px;
          overflow:hidden;
        ">
          <div style="
            width:${Math.min(capaianSaatIni / targetSalur3 * 100, 100)}%;
            height:100%;
            background:#2878e8;
            border-radius:20px;
          "></div>
        </div>

        <div style="
          display:flex;
          justify-content:space-between;
          margin-top:5px;
          color:#8190a5;
          font-size:10px;
        ">
          <span>0%</span>
          <span>Target 35%</span>
        </div>

        <div style="
          margin-top:12px;
          padding:12px;
          border-radius:10px;
          background:${bulanTargetTercapai ? "#ECFDF3" : "#FEF2F2"};
          border:1px solid ${bulanTargetTercapai ? "#A7F3D0" : "#FECACA"};
          border-left:4px solid ${bulanTargetTercapai ? "#059669" : "#DC2626"};
        ">
          <div style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            gap:8px;
            margin-bottom:7px;
          ">
            <strong style="
              font-size:11px;
              color:${bulanTargetTercapai ? "#047857" : "#B91C1C"};
            ">
              Hasil Analisis
            </strong>

            <span style="
              padding:4px 8px;
              border-radius:20px;
              background:${bulanTargetTercapai ? "#D1FAE5" : "#FEE2E2"};
              color:${bulanTargetTercapai ? "#047857" : "#B91C1C"};
              font-size:9px;
              font-weight:800;
              white-space:nowrap;
            ">
              ${bulanTargetTercapai ? "✓ TERCAPAI" : "⚠ BELUM TERCAPAI"}
            </span>
          </div>

          <div style="
            color:${bulanTargetTercapai ? "#047857" : "#B91C1C"};
            font-size:13px;
            font-weight:800;
          ">
            ${bulanTargetTercapai
              ? `Target 35% tercapai pada bulan ${bulanTargetTercapai}.`
              : "Target 35% belum tercapai."}
          </div>

          <div style="
            color:${bulanTargetTercapai ? "#166534" : "#991B1B"};
            font-size:11px;
            margin-top:5px;
            line-height:1.5;
          ">
            ${bulanTargetTercapai
              ? `Target kumulatif telah tercapai pada ${bulanTargetTercapai}.`
              : `Masih diperlukan ${formatPersentase(sisaTarget)}% lagi untuk mencapai target Salur 3.`}
          </div>
        </div>
      </div>
    </div>
  `;
}


/* ======================================================
   DASHBOARD — GRAFIK RPD PER MENU
   Mengelompokkan total RPD berdasarkan Menu Master.
====================================================== */
function simbokDashboardRenderRPDMenuChart(tahun, totalRPD) {
  const container = document.getElementById(
    "simbokDashboardRpdMenuChart"
  );

  if (!container) return;

  // Ambil Master pada tahun anggaran terpilih.
  const masters = simbokMasters.filter(master =>
    Number(master.tahunAnggaran) === Number(tahun)
  );

  // Kelompokkan RPD berdasarkan kode Menu.
  const menuMap = new Map();

  masters.forEach(master => {
    const kode = String(master.kodeMenu || "").trim();
    const nama = String(master.namaMenu || "").trim();

    if (!kode) return;

    if (!menuMap.has(kode)) {
      // Simpan total pagu dan RPD untuk masing-masing Menu.
      menuMap.set(kode, {
        kode,
        nama: nama || "Menu tanpa nama",
        total: 0,
        totalPagu: 0
      });
    }

    // Akumulasi pagu seluruh Detail Menu dalam kelompok Menu.
    menuMap.get(kode).totalPagu +=
      simbokNumber(master.totalPagu);

    // Cari dokumen RPD milik Detail Menu.
    const rpdId = simbokGetRPDDocumentId(master);

    const rpd = simbokRPDData.find(item =>
      item.id === rpdId
    );

    // Tambahkan total RPD Detail Menu ke kelompok Menu.
    if (rpd) {
      menuMap.get(kode).total +=
        simbokCalculateTotalRPD(rpd);
    }
  });

  // Tampilkan seluruh Menu, termasuk yang belum memiliki RPD.
  // Urutkan berdasarkan RPD terbesar, kemudian kode Menu.
  const daftarMenu = Array.from(menuMap.values())
    .sort((a, b) =>
      b.total - a.total ||
      a.kode.localeCompare(b.kode, "id")
    );

  // Tampilkan kondisi kosong.
  if (!daftarMenu.length) {
    container.innerHTML = `
      <div class="simbok-dashboard-empty">
        Belum ada data RPD per Menu untuk tahun ${tahun}.
      </div>
    `;
    return;
  }

  // Tentukan nilai tertinggi untuk panjang batang.
  const nilaiMaksimum = Math.max(
    ...daftarMenu.map(menu => menu.total),
    1
  );

  // Warna batang dibuat bergantian secara lembut.
  const warnaBatang = [
    "#2878e8",
    "#5996ef",
    "#10a879",
    "#8b5cf6",
    "#f59e0b",
    "#06a6b8",
    "#6476d9",
    "#ec6288"
  ];

  // Format persentase maksimal dua desimal tanpa nol tambahan.
  const formatPersentase = angka =>
    angka.toLocaleString("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });

  // Buat baris grafik horizontal.
  const rows = daftarMenu.map((menu, index) => {
    // Hitung capaian RPD terhadap pagu Menu masing-masing.
    const persentase = menu.totalPagu > 0
      ? (menu.total / menu.totalPagu) * 100
      : 0;

    // Batang menunjukkan persentase capaian terhadap pagu.
    // Maksimal panjang visual 100%, tetapi angka persentase
    // tetap menunjukkan nilai sebenarnya.
    const lebarBatang = Math.min(persentase, 100);

    const warna = warnaBatang[index % warnaBatang.length];

    return `
      <div style="
        padding:10px 0;
        border-bottom:1px solid #edf1f6;
      ">

        <!-- Nama Menu, nominal, dan persentase. -->
        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:10px;
          margin-bottom:7px;
        ">

          <div style="
            display:flex;
            align-items:center;
            gap:8px;
            min-width:0;
            flex:1;
          ">
            <span style="
              width:7px;
              height:7px;
              min-width:7px;
              border-radius:50%;
              background:${warna};
            "></span>

            <div style="min-width:0;">
              <strong style="
                display:block;
                color:#334967;
                font-size:12px;
                font-weight:700;
                overflow-wrap:anywhere;
              ">
                ${simbokEscape(menu.nama)}
              </strong>

              <!-- Informasi pagu masing-masing Menu. -->
              <span style="
                display:block;
                color:#8190a5;
                font-size:10px;
                margin-top:3px;
              ">
                Pagu: ${simbokCurrency(menu.totalPagu)}
              </span>
            </div>
          </div>

          <div style="
            display:flex;
            align-items:center;
            justify-content:flex-end;
            gap:7px;
            flex-shrink:0;
          ">
            <strong style="
              color:#233b5b;
              font-size:12px;
              font-weight:800;
              white-space:nowrap;
            ">
              ${simbokCurrency(menu.total)}
            </strong>

            <span style="
              min-width:48px;
              text-align:center;
              padding:4px 6px;
              border-radius:20px;
              background:${warna}16;
              color:${warna};
              font-size:10px;
              font-weight:800;
            ">
              ${formatPersentase(persentase)}%
            </span>
          </div>
        </div>

        <!-- Batang horizontal proporsional. -->
        <div style="
          width:100%;
          height:9px;
          overflow:hidden;
          border-radius:20px;
          background:#edf2f8;
        ">
          <div style="
            width:${lebarBatang}%;
            height:100%;
            border-radius:20px;
            background:linear-gradient(
              90deg,
              ${warna},
              ${warna}cc
            );
            transition:width .3s ease;
          "></div>
        </div>

      </div>
    `;
  }).join("");

  // Tampilkan grafik dan total keseluruhan.
  container.innerHTML = `
    <div style="padding:2px 0;">

      ${rows}

      <!-- Ringkasan total seluruh Menu. -->
      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:10px;
        padding:12px 2px 3px;
      ">
        <span style="
          color:#718096;
          font-size:11px;
          font-weight:600;
        ">
          Total RPD seluruh Menu
        </span>

        <strong style="
          color:#1e3a5f;
          font-size:13px;
          font-weight:900;
          white-space:nowrap;
        ">
          ${simbokCurrency(totalRPD)}
        </strong>
      </div>

    </div>
  `;
}








/* ================================================================================================
   SIMBOK — INISIALISASI DAN PENGELOLAAN HALAMAN
================================================================================================ */


/* ============================================================
   SIMBOK — INISIALISASI MODUL PERENCANAAN
   Mengatur seluruh event listener Master, RPD, POA,
   Rekap Rencana, dan pengaturan Petugas Efektif.
============================================================ */
function simbokInitPlanning() {
  const form = document.getElementById("simbokMasterForm");
  if (!form || form.dataset.initialized === "true") return;

  form.dataset.initialized = "true";


  /* ============================================================
     1. REFRESH APLIKASI
  ============================================================ */

  const refreshButton = document.getElementById(
    "smartofficeRefreshButton"
  );

  simbokAddHandler(
    refreshButton,
    "click",
    () => {
      if (!refreshButton || refreshButton.disabled) return;

      refreshButton.disabled = true;
      window.location.reload();
    }
  );


  /* ============================================================
     2. MODAL MASTER BOK
     - Buka modal
     - Tutup modal
     - Tambah komponen
     - Simpan Master
  ============================================================ */

  const openButton = document.getElementById("simbokOpenMasterModal");

  if (openButton) {
    openButton.hidden = !simbokIsSuperAdmin();
    simbokAddHandler(
      openButton,
      "click",
      () => simbokOpenMasterModal()
    );
  }

  // Tutup modal melalui tombol X.
  simbokAddHandler(
    document.getElementById("simbokCloseMasterModal"),
    "click",
    simbokCloseMasterModal
  );

  // Tutup modal melalui tombol Batal.
  simbokAddHandler(
    document.getElementById("simbokCancelMasterModal"),
    "click",
    simbokCloseMasterModal
  );

  // Tutup modal ketika backdrop diklik.
  simbokAddHandler(
    document.getElementById("simbokMasterModal"),
    "click",
    event => {
      if (event.target.id === "simbokMasterModal") {
        simbokCloseMasterModal();
      }
    }
  );

  // Tutup modal menggunakan tombol Escape.
  simbokAddHandler(document, "keydown", event => {
    const modal = document.getElementById("simbokMasterModal");

    if (event.key === "Escape" && modal && !modal.hidden) {
      simbokCloseMasterModal();
    }
  });

  // Siapkan filter tahun dan referensi Master.
  simbokPopulateMasterYearFilter();
  simbokPopulateReferences();

  // Sinkronkan tahun Dashboard dengan tahun Master saat awal.
  const dashboardYear = document.getElementById("simbokDashboardYear");
  const masterYear = document.getElementById("simbokPlanYearMaster");

  if (dashboardYear && masterYear) {
    dashboardYear.innerHTML = masterYear.innerHTML;
    dashboardYear.value = masterYear.value;
  }

  // Perubahan Pemegang Program.
  simbokAddHandler(
    document.getElementById("simbokMasterPemegang"),
    "change",
    simbokUpdatePegawaiTerpilih
  );

  // Perubahan Detail Menu.
  simbokAddHandler(
    document.getElementById("simbokMasterDetailMenu"),
    "change",
    simbokUpdateDetailMenuSnapshot
  );

  // Tambah komponen belanja.
  simbokAddHandler(
    document.getElementById("simbokAddKomponen"),
    "click",
    () => {
      if (simbokIsSuperAdmin()) simbokAddKomponenRow();
    }
  );

  // Simpan Master.
  simbokAddHandler(form, "submit", simbokSaveMaster);


  /* ============================================================
     3. DAFTAR MASTER BOK
     - Detail
     - Edit
     - Hapus
     - Pencarian dan filter
  ============================================================ */

  simbokAddHandler(
    document.getElementById("simbokMasterTableWrap"),
    "click",
    event => {
      const view = event.target.closest("[data-master-view]");
      const edit = event.target.closest("[data-master-edit]");
      const remove = event.target.closest("[data-master-delete]");

      if (view) {
        simbokViewMaster(Number(view.dataset.masterView));
        return;
      }

      if (edit) {
        simbokEditMaster(Number(edit.dataset.masterEdit));
        return;
      }

      if (remove) {
        simbokDeleteMaster(Number(remove.dataset.masterDelete));
        return;
      }
    }
  );

  // Pencarian Master.
  simbokAddHandler(
    document.getElementById("simbokMasterSearch"),
    "input",
    simbokRenderMasters
  );

  // Filter Menu Master.
  simbokAddHandler(
    document.getElementById("simbokMasterMenuFilter"),
    "change",
    simbokRenderMasters
  );

  // Reset filter Master.
  simbokAddHandler(
    document.getElementById("simbokMasterResetFilter"),
    "click",
    simbokRenderMasters
  );


  /* ============================================================
     4. FILTER TAHUN DAN BULAN REKAP RENCANA
     - Sinkronisasi tahun ketiga subtab
     - Filter bulan Rekap Rencana
  ============================================================ */

  // Sinkronisasi tahun Master, Rencana Bulanan, dan Rekap Rencana.
  [
    "simbokPlanYearMaster",
    "simbokPlanYearMonthly",
    "simbokPlanYearRecap"
  ].forEach(id => {
    simbokAddHandler(
      document.getElementById(id),
      "change",
      event => {
        let year = Number(event.target.value);

        if (!Number.isInteger(year) || year < 2027) year = 2027;
        if (year > 2100) year = 2100;

        [
          "simbokPlanYearMaster",
          "simbokPlanYearMonthly",
          "simbokPlanYearRecap"
        ].forEach(otherId => {
          const select = document.getElementById(otherId);
          if (select) select.value = String(year);
        });

        simbokRenderMasters();
        simbokDashboardRenderRingkasanUmum();

        // Perbarui Rekap Rencana sesuai tahun yang dipilih.
        simbokRenderBudgetRecap();
      }
    );
  });

  // Perubahan bulan pada Rekap Rencana.
  simbokAddHandler(
    document.getElementById("simbokPlanMonthRecap"),
    "change",
    () => {
      simbokRenderBudgetRecap();
    }
  );

  // Perubahan jenis rekap.
  simbokAddHandler(
    document.getElementById("simbokPlanRecapType"),
    "change",
    event => {
      const select = event.target;
      const title = document.getElementById("simbokRecapTableTitle");

      const titles = {
        menu: "Rekap Rencana Menu",
        rincian: "Rekap Rencana Rincian Menu",
        detail: "Rekap Rencana Detail Menu",
        rekeningKegiatan: "Rekap Rencana Kode Rekening Kegiatan",
        rekeningBelanja: "Rekap Rencana Kode Rekening Belanja",
        jumlahKegiatan: "Rekap Jumlah Kegiatan"
      };

      if (title) {
        title.textContent =
          titles[select.value] || "Rekap Rencana";
      }

      // Render ulang berdasarkan jenis rekap terpilih.
      simbokRenderBudgetRecap();
    }
  );

  // Tampilan tabel bulanan.
  simbokAddHandler(
    document.getElementById("simbokRecapTableView"),
    "click",
    () => simbokSetRecapView("table")
  );

  // Tampilan Card.
  simbokAddHandler(
    document.getElementById("simbokRecapCardView"),
    "click",
    () => simbokSetRecapView("card")
  );

  // Pastikan tampilan awal menggunakan tabel bulanan.
  simbokSetRecapView("table");

  /* ============================================================
     5. FILTER TAHUN DASHBOARD
     Sinkronkan tahun Dashboard dengan seluruh tab perencanaan.
  ============================================================ */

  simbokAddHandler(
    document.getElementById("simbokDashboardYear"),
    "change",
    event => {
      const tahun = Number(event.target.value);

      [
        "simbokPlanYearMaster",
        "simbokPlanYearMonthly",
        "simbokPlanYearRecap"
      ].forEach(id => {
        const select = document.getElementById(id);
        if (select) select.value = String(tahun);
      });

      simbokRenderMasters();
      simbokDashboardRenderRingkasanUmum();
      simbokDashboardRenderRingkasanRPD();

      // Perbarui Rekap Rencana sesuai tahun Dashboard.
      simbokRenderBudgetRecap();
    }
  );


  /* ============================================================
     6. NAVIGASI SUBTAB PERENCANAAN
     - Master
     - RPD
     - Rencana Bulanan
     - Rekap Rencana
  ============================================================ */

  const planTabs = Array.from(
    document.querySelectorAll("[data-plan-tab]")
  );

  const planViews = Array.from(
    document.querySelectorAll("[data-plan-view]")
  );

  planTabs.forEach(tab => {
    simbokAddHandler(tab, "click", () => {
      simbokActivatePlanTab(tab, planTabs, planViews);

      if (tab.dataset.planTab === "rpd") {
        simbokRenderRPD();
      }
    });
  });


  /* ============================================================
     7. MODAL MATERI RPD
  ============================================================ */

  // Buka Materi RPD.
  simbokAddHandler(
    document.getElementById("simbokRpdMaterialButton"),
    "click",
    simbokOpenRPDMaterials
  );

  // Tutup melalui tombol X.
  simbokAddHandler(
    document.getElementById("simbokRpdMaterialClose"),
    "click",
    simbokCloseRPDMaterials
  );

  // Tutup melalui backdrop.
  simbokAddHandler(
    document.getElementById("simbokRpdMaterialModal"),
    "click",
    event => {
      if (event.target.id === "simbokRpdMaterialModal") {
        simbokCloseRPDMaterials();
      }
    }
  );

  // Buka materi melalui tombol Lihat.
  simbokAddHandler(
    document.getElementById("simbokRpdMaterialList"),
    "click",
    event => {
      const button = event.target.closest("[data-rpd-material-view]");

      if (!button || button.disabled) return;

      simbokOpenRPDMaterial(button.dataset.rpdMaterialView);
    }
  );

  // Tutup modal Materi menggunakan Escape.
  simbokAddHandler(document, "keydown", event => {
    const modal = document.getElementById("simbokRpdMaterialModal");

    if (event.key === "Escape" && modal && !modal.hidden) {
      simbokCloseRPDMaterials();
    }
  });


  /* ============================================================
     8. DAFTAR RPD
     - Pencarian
     - Filter
     - Refresh
     - Detail dan Edit
  ============================================================ */

  simbokAddHandler(
    document.getElementById("simbokRpdSearch"),
    "input",
    simbokRenderRPD
  );

  simbokAddHandler(
    document.getElementById("simbokRpdMenuFilter"),
    "change",
    () => simbokRenderRPD()
  );

  simbokAddHandler(
    document.getElementById("simbokPlanYearRpd"),
    "change",
    simbokRenderRPD
  );

  // Refresh daftar RPD dari Firestore.
  simbokAddHandler(
    document.getElementById("simbokRpdResetFilter"),
    "click",
    async event => {
      const button = event.currentTarget;

      if (button.disabled) return;

      button.disabled = true;

      try {
        await Promise.all([
          simbokLoadMasters(true),
          simbokLoadRPD(true)
        ]);

        await simbokRenderRPD();
        simbokDashboardRenderRingkasanRPD();

      } catch (error) {
        console.error(
          "[simBOK] Gagal refresh daftar RPD:",
          error
        );

        simbokShowFeedback(
          "Gagal memperbarui data RPD. Periksa koneksi dan izin Firestore.",
          "error"
        );

      } finally {
        button.disabled = false;
      }
    }
  );

  // Aksi Edit dan Lihat Detail RPD.
  simbokAddHandler(
    document.getElementById("simbokRpdCardList"),
    "click",
    event => {
      const edit = event.target.closest("[data-rpd-edit]");
      const view = event.target.closest("[data-rpd-view]");

      if (!edit && !view) return;

      const rpdId = edit?.dataset.rpdEdit || view?.dataset.rpdView;

      const master = simbokMasters.find(item =>
        simbokGetRPDDocumentId(item) === rpdId
      );

      if (!master) {
        console.warn("Data Master untuk RPD tidak ditemukan.");
        return;
      }

      if (edit) {
        if (!simbokCanManageRPD(master)) return;

        simbokOpenRPDModal(master, false);
        return;
      }

      if (view) {
        simbokOpenRPDModal(master, true);
      }
    }
  );


  /* ============================================================
     9. MODAL RPD
     - Buka dan tutup modal
     - Simpan RPD
     - Cetak RPD
  ============================================================ */

  simbokAddHandler(
    document.getElementById("simbokCloseRpdModal"),
    "click",
    simbokCloseRPDModal
  );

  simbokAddHandler(
    document.getElementById("simbokCancelRpdModal"),
    "click",
    simbokCloseRPDModal
  );

  simbokAddHandler(
    document.getElementById("simbokRpdModal"),
    "click",
    event => {
      if (event.target.id === "simbokRpdModal") {
        simbokCloseRPDModal();
      }
    }
  );

  simbokAddHandler(
    document.getElementById("simbokRpdForm"),
    "submit",
    simbokSaveRPD
  );

  simbokAddHandler(
    document.getElementById("simbokPrintRpd"),
    "click",
    simbokPrintRPD
  );

  // Tombol notifikasi.
  simbokAddHandler(
    document.getElementById("simbokFeedbackButton"),
    "click",
    simbokCloseFeedback
  );


  /* ============================================================
     10. KUNCI / BUKA KUNCI BULAN RPD
     Khusus SUPERADMIN.
  ============================================================ */

  // Buka modal pengaturan kunci bulan.
  simbokAddHandler(
    document.getElementById("simbokOpenRpdLockModal"),
    "click",
    async () => {
      if (!simbokIsSuperAdmin()) {
        await simbokShowFeedbackModal({
          type: "error",
          title: "Akses Ditolak",
          message: "Hanya SUPERADMIN yang dapat mengelola kunci bulan."
        });
        return;
      }

      if (!simbokGetActiveRPDRecord()) {
        await simbokShowFeedbackModal({
          type: "error",
          title: "RPD Belum Tersimpan",
          message: "Simpan RPD terlebih dahulu."
        });
        return;
      }

      const modal = document.getElementById("simbokRpdLockModal");
      const action = document.getElementById("simbokRpdLockAction");

      if (!modal || !action) return;

      action.value = "lock";
      simbokRenderRPDLockChoices();
      modal.hidden = false;
    }
  );

  // Tutup modal kunci RPD.
  function simbokCloseRPDLockModal() {
    const modal = document.getElementById("simbokRpdLockModal");
    if (modal) modal.hidden = true;
  }

  simbokAddHandler(
    document.getElementById("simbokCloseRpdLockModal"),
    "click",
    simbokCloseRPDLockModal
  );

  simbokAddHandler(
    document.getElementById("simbokCancelRpdLock"),
    "click",
    simbokCloseRPDLockModal
  );

  simbokAddHandler(
    document.getElementById("simbokRpdLockModal"),
    "click",
    event => {
      if (event.target.id === "simbokRpdLockModal") {
        simbokCloseRPDLockModal();
      }
    }
  );

  // Render pilihan bulan sesuai tindakan Kunci/Buka Kunci.
  function simbokRenderRPDLockChoices() {
    const list = document.getElementById("simbokRpdLockMonthList");
    const action = document.getElementById("simbokRpdLockAction");
    const info = document.getElementById("simbokRpdLockInfo");

    if (!list || !action) return;

    const rpd = simbokGetActiveRPDRecord();
    if (!rpd) return;

    const isLocking = action.value === "lock";

    list.innerHTML = SIMBOK_RPD_MONTHS.map((month, index) => {
      const locked = rpd.statusBulan?.[month]?.locked === true;
      const available = isLocking ? !locked : locked;

      return `
        <label class="simbok-rpd-lock-month ${!available ? "is-disabled" : ""}">
          <input
            type="checkbox"
            value="${month}"
            data-rpd-lock-month
            ${available ? "" : "disabled"}
          >

          <span class="simbok-rpd-lock-month-number">
            ${String(index + 1).padStart(2, "0")}
          </span>

          <span class="simbok-rpd-lock-month-name">
            <strong>${month}</strong>
            <small>${locked ? "Terkunci" : "Terbuka"}</small>
          </span>

          <span class="simbok-rpd-lock-status ${locked ? "is-locked" : "is-open"}">
            ${locked ? "Terkunci" : "Terbuka"}
          </span>
        </label>
      `;
    }).join("");

    if (info) {
      info.textContent = isLocking
        ? "Centang bulan yang akan dikunci. Data anggaran tetap tersimpan."
        : "Centang bulan yang akan dibuka kembali agar dapat diedit.";
    }

    simbokUpdateRPDLockCount();
  }

  // Ganti tampilan checklist ketika tindakan berubah.
  simbokAddHandler(
    document.getElementById("simbokRpdLockAction"),
    "change",
    simbokRenderRPDLockChoices
  );

  // Hitung jumlah bulan yang dipilih.
  function simbokUpdateRPDLockCount() {
    const list = document.getElementById("simbokRpdLockMonthList");
    const count = document.getElementById("simbokRpdLockCount");
    const confirmButton = document.getElementById("simbokConfirmRpdLock");

    if (!list) return;

    const selected = list.querySelectorAll(
      "[data-rpd-lock-month]:checked"
    ).length;

    const available = list.querySelectorAll(
      "[data-rpd-lock-month]:not(:disabled)"
    ).length;

    if (count) {
      count.textContent = `${selected} dari ${available} bulan dipilih`;
    }

    if (confirmButton) {
      confirmButton.disabled = selected === 0;
    }
  }

  // Perubahan checklist bulan.
  simbokAddHandler(
    document.getElementById("simbokRpdLockMonthList"),
    "change",
    simbokUpdateRPDLockCount
  );

  // Pilih semua atau batalkan semua bulan yang tersedia.
  simbokAddHandler(
    document.getElementById("simbokRpdLockSelectAll"),
    "click",
    () => {
      const list = document.getElementById("simbokRpdLockMonthList");
      if (!list) return;

      const availableMonths = Array.from(
        list.querySelectorAll("[data-rpd-lock-month]:not(:disabled)")
      );

      if (!availableMonths.length) return;

      const allSelected = availableMonths.every(input => input.checked);

      availableMonths.forEach(input => {
        input.checked = !allSelected;
      });

      simbokUpdateRPDLockCount();
    }
  );

  // Simpan perubahan status kunci bulan ke Firestore.
  simbokAddHandler(
    document.getElementById("simbokConfirmRpdLock"),
    "click",
    async event => {
      const button = event.currentTarget;

      if (!simbokIsSuperAdmin()) {
        simbokShowFeedback(
          "Akses hanya untuk SUPERADMIN.",
          "warning"
        );
        return;
      }

      const list = document.getElementById("simbokRpdLockMonthList");

      const months = Array.from(
        list?.querySelectorAll("[data-rpd-lock-month]:checked") || []
      ).map(input => input.value);

      if (!months.length) {
        simbokShowFeedback("Pilih minimal satu bulan.", "warning");
        return;
      }

      const isLocking =
        document.getElementById("simbokRpdLockAction").value === "lock";

      button.disabled = true;
      button.textContent = "Memproses...";

      try {
        const success = await simbokSetRPDMonthLock(
          months,
          isLocking
        );

        if (success === true) {
          simbokCloseRPDLockModal();

          simbokShowFeedback(
            isLocking
              ? `${months.length} bulan berhasil dikunci. Seluruh data anggaran tetap tersimpan.`
              : `${months.length} bulan berhasil dibuka kuncinya. Komponen dan anggaran dapat diedit kembali.`,
            "success",
            isLocking
              ? "Bulan Berhasil Dikunci"
              : "Kunci Bulan Berhasil Dibuka"
          );
        }

      } finally {
        button.disabled = false;
        button.textContent = isLocking
          ? "Konfirmasi Kunci"
          : "Konfirmasi Buka Kunci";
      }
    }
  );


  /* ============================================================
     11. PANEL RPD BULANAN
     - Buka/tutup panel bulan
     - Pilih komponen
     - Ubah jumlah lokasi, frekuensi, dan harga
  ============================================================ */

  // Buka atau tutup panel bulan.
  simbokAddHandler(
    document.getElementById("simbokRpdMonthlyList"),
    "click",
    event => {
      const button = event.target.closest("[data-rpd-month-toggle]");
      if (!button) return;

      const month = button.dataset.rpdMonthToggle;

      simbokRpdOpenMonth =
        simbokRpdOpenMonth === month ? "" : month;

      simbokRenderRPDMonthlyList();

      if (simbokRpdOpenMonth === month) {
        requestAnimationFrame(() => {
          const target = document.querySelector(
            `[data-rpd-month-toggle="${month}"]`
          );

          target?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        });
      }
    }
  );

  // Pilih atau batalkan komponen pada bulan tertentu.
  simbokAddHandler(
    document.getElementById("simbokRpdMonthlyList"),
    "change",
    event => {
      const checkbox = event.target.closest("[data-rpd-month-component]");
      if (!checkbox) return;

      const key = checkbox.dataset.rpdMonthComponent;
      const month = checkbox.dataset.rpdMonthName;

      const component = simbokRpdDraftComponents.find(item =>
        String(item.key) === String(key)
      );

      if (!component) return;

      const data = component.bulan[month];

      if (!data || simbokIsRPDMonthLocked(month)) {
        checkbox.checked = data?.digunakan === true;
        return;
      }

      data.digunakan = checkbox.checked;

      simbokRenderRPDMonthlyList();
      simbokUpdateRPDSummary();
    }
  );

  // Perubahan jumlah lokasi, frekuensi, dan harga satuan.
  simbokAddHandler(
    document.getElementById("simbokRpdMonthlyList"),
    "input",
    event => {
      const input = event.target.closest("[data-rpd-field]");
      if (!input) return;

      const component = simbokRpdDraftComponents.find(item =>
        String(item.key) === String(input.dataset.rpdKey)
      );

      if (!component) return;

      const month = input.dataset.rpdMonth;
      const field = input.dataset.rpdField;
      const data = component.bulan[month];

      if (!data || simbokIsRPDMonthLocked(month)) return;

      if (!["jumlahLokasi", "frekuensi", "hargaSatuan"].includes(field)) {
        return;
      }

      data[field] = Math.max(0, Number(input.value || 0));

      simbokUpdateRPDSummary();

      const total = simbokCalculateRPDMonthComponent(
        component,
        month
      );

      const detail = input.closest(".simbok-rpd-month-detail-card");

      const totalAjuan = detail?.querySelector(
        '[data-rpd-field="totalAnggaran"]'
      );

      if (totalAjuan) {
        totalAjuan.textContent = simbokCurrency(total);
      }
    }
  );


  /* ============================================================
     12. KUNCI / BUKA KUNCI BULAN POA
     Khusus SUPERADMIN dan terpisah dari kunci RPD.
  ============================================================ */

  // Buka modal pengaturan kunci bulan POA.
  simbokAddHandler(
    document.getElementById("simbokPoaOpenLockModal"),
    "click",
    async () => {
      if (!simbokIsSuperAdmin()) {
        simbokShowFeedback(
          "Hanya SUPERADMIN yang dapat mengelola kunci bulan POA.",
          "warning"
        );
        return;
      }

      const modal = document.getElementById("simbokPoaLockModal");
      const yearSelect = document.getElementById("simbokPlanYearMonthly");
      const year = Number(yearSelect?.value || new Date().getFullYear());

      if (!modal) return;

      modal.dataset.year = String(year);
      modal.hidden = false;

      try {
        await simbokLoadPoaLock(true);
        simbokRenderPoaLockChoices();

      } catch (error) {
        console.error("Gagal memuat status kunci POA:", error);

        simbokShowFeedback(
          "Gagal memuat status kunci bulan POA.",
          "error"
        );
      }
    }
  );

  // Tutup modal kunci POA.
  simbokAddHandler(
    document.getElementById("simbokClosePoaLockModal"),
    "click",
    () => simbokClosePoaLockModal()
  );

  simbokAddHandler(
    document.getElementById("simbokCancelPoaLock"),
    "click",
    () => simbokClosePoaLockModal()
  );

  simbokAddHandler(
    document.getElementById("simbokPoaLockModal"),
    "click",
    event => {
      if (event.target?.id === "simbokPoaLockModal") {
        simbokClosePoaLockModal();
      }
    }
  );

  // Perubahan tindakan Kunci/Buka Kunci.
  simbokAddHandler(
    document.getElementById("simbokPoaLockAction"),
    "change",
    () => simbokRenderPoaLockChoices()
  );

  // Perubahan checklist bulan POA.
  simbokAddHandler(
    document.getElementById("simbokPoaLockMonthList"),
    "change",
    () => simbokUpdatePoaLockCount()
  );

  // Pilih atau batalkan semua bulan POA.
  simbokAddHandler(
    document.getElementById("simbokPoaLockSelectAll"),
    "click",
    () => {
      const list = document.getElementById("simbokPoaLockMonthList");
      if (!list) return;

      const checkboxes = [
        ...list.querySelectorAll("[data-poa-lock-month]:not(:disabled)")
      ];

      const allChecked =
        checkboxes.length > 0 &&
        checkboxes.every(checkbox => checkbox.checked);

      checkboxes.forEach(checkbox => {
        checkbox.checked = !allChecked;
      });

      simbokUpdatePoaLockCount();
    }
  );

  // Simpan status kunci bulan POA.
  simbokAddHandler(
    document.getElementById("simbokConfirmPoaLock"),
    "click",
    async () => {
      const modal = document.getElementById("simbokPoaLockModal");
      const action = document.getElementById("simbokPoaLockAction");
      const list = document.getElementById("simbokPoaLockMonthList");
      const confirmButton = document.getElementById("simbokConfirmPoaLock");

      if (!modal || !action || !list) return;

      const year = Number(modal.dataset.year || 0);
      const locked = action.value === "lock";

      const selectedMonths = [
        ...list.querySelectorAll("[data-poa-lock-month]:checked")
      ].map(checkbox => checkbox.value);

      if (!selectedMonths.length) {
        simbokShowFeedback("Pilih minimal satu bulan.", "warning");
        return;
      }

      if (confirmButton) confirmButton.disabled = true;

      try {
        const success = await simbokSetPoaMonthLock(
          selectedMonths,
          locked,
          year
        );

        if (success) {
          simbokShowFeedback(
            locked
              ? "Bulan POA berhasil dikunci."
              : "Kunci bulan POA berhasil dibuka.",
            "success"
          );

          await simbokLoadPoaLock(true);
          simbokRenderPoaLockChoices();
        }

      } catch (error) {
        console.error("Gagal memperbarui kunci POA:", error);

      } finally {
        simbokUpdatePoaLockCount();
      }
    }
  );

  // Tombol pengaturan kunci POA hanya untuk SUPERADMIN.
  const poaLockButton = document.getElementById("simbokPoaOpenLockModal");

  if (poaLockButton) {
    poaLockButton.hidden = !simbokIsSuperAdmin();
  }


  /* ============================================================
     13. DAFTAR RENCANA BULANAN / POA
     - Filter
     - Pencarian
     - Dropdown Detail Menu
     - Refresh
     - Cetak POA
  ============================================================ */

  // Isi filter Menu dan Rincian Menu.
  simbokPopulatePoaMenuFilter();

  // Isi pilihan Detail Menu.
  simbokRenderPoaDetailOptions();

  // Pencarian POA.
  simbokAddHandler(
    document.getElementById("simbokPoaSearch"),
    "input",
    simbokRenderPoaCards
  );

  // Filter bulan POA.
  simbokAddHandler(
    document.getElementById("simbokPoaMonthFilter"),
    "change",
    () => {
      simbokPoaSelectedDetails.clear();
      simbokRenderPoaDetailOptions();
      simbokRenderPoaCards();
    }
  );

  // Filter tahun POA.
  simbokAddHandler(
    document.getElementById("simbokPlanYearMonthly"),
    "change",
    () => {
      simbokPoaSelectedDetails.clear();
      simbokRenderPoaDetailOptions();
      simbokRenderPoaCards();
    }
  );

  // Filter Menu POA.
  simbokAddHandler(
    document.getElementById("simbokPoaMenuFilter"),
    "change",
    () => {
      simbokPoaSelectedDetails.clear();
      simbokPopulatePoaRincianFilter();
      simbokRenderPoaDetailOptions();
      simbokRenderPoaCards();
    }
  );

  // Filter Rincian Menu POA.
  simbokAddHandler(
    document.getElementById("simbokPoaRincianFilter"),
    "change",
    () => {
      simbokPoaSelectedDetails.clear();
      simbokRenderPoaDetailOptions();
      simbokRenderPoaCards();
    }
  );

  // Aktifkan interaksi dropdown Rincian Menu.
  simbokBindPoaRincianCustomEvents();
  simbokRenderPoaRincianCustomOptions();

  // Buka dropdown Detail Menu.
  simbokAddHandler(
    document.getElementById("simbokPoaDetailTrigger"),
    "click",
    () => {
      const dropdown = document.getElementById("simbokPoaDetailDropdown");
      const trigger = document.getElementById("simbokPoaDetailTrigger");

      if (!dropdown || !trigger) return;

      dropdown.hidden = !dropdown.hidden;
      trigger.setAttribute("aria-expanded", String(!dropdown.hidden));
    }
  );

  // Tutup dropdown ketika klik di luar.
  simbokAddHandler(document, "click", event => {
    const trigger = document.getElementById("simbokPoaDetailTrigger");
    const dropdown = document.getElementById("simbokPoaDetailDropdown");

    if (!trigger || !dropdown || dropdown.hidden) return;

    const container = trigger.closest(".simbok-poa-detail-filter");

    if (container && !container.contains(event.target)) {
      dropdown.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  });

  // Pencarian Detail Menu.
  simbokAddHandler(
    document.getElementById("simbokPoaDetailSearch"),
    "input",
    simbokRenderPoaDetailOptions
  );

  // Pilih atau batalkan Detail Menu.
  simbokAddHandler(
    document.getElementById("simbokPoaDetailOptions"),
    "change",
    event => {
      const checkbox = event.target.closest("[data-poa-detail-option]");
      if (!checkbox) return;

      const key = String(checkbox.value);

      if (checkbox.checked) {
        simbokPoaSelectedDetails.add(key);
      } else {
        simbokPoaSelectedDetails.delete(key);
      }

      simbokUpdatePoaDetailSelectedLabel();
      simbokRenderPoaCards();
    }
  );

  // Pilih semua Detail Menu yang sedang tampil.
  simbokAddHandler(
    document.getElementById("simbokPoaDetailSelectAll"),
    "change",
    event => {
      document.querySelectorAll("[data-poa-detail-option]").forEach(item => {
        item.checked = event.target.checked;

        if (item.checked) {
          simbokPoaSelectedDetails.add(String(item.value));
        } else {
          simbokPoaSelectedDetails.delete(String(item.value));
        }
      });

      simbokUpdatePoaDetailSelectedLabel();
      simbokRenderPoaCards();
    }
  );

  // Reset pilihan Detail Menu.
  simbokAddHandler(
    document.getElementById("simbokPoaDetailClear"),
    "click",
    () => {
      simbokPoaSelectedDetails.clear();
      simbokRenderPoaDetailOptions();
      simbokRenderPoaCards();
    }
  );

  // Refresh data POA.
  simbokAddHandler(
    document.getElementById("simbokPoaRefresh"),
    "click",
    async () => {
      simbokPoaLoaded = false;
      simbokPoaLoadPromise = null;

      await simbokLoadPoa(true);
      await simbokRenderPoaCards();
    }
  );

  // Aktifkan tombol cetak jika bulan sudah dipilih.
  simbokAddHandler(
    document.getElementById("simbokPoaMonthFilter"),
    "change",
    event => {
      const button = document.getElementById("simbokPoaPrintButton");
      if (!button) return;

      button.disabled = !event.target.value;
      button.title = event.target.value
        ? "Cetak POA bulan terpilih"
        : "Pilih bulan terlebih dahulu";
    }
  );

  // Cetak POA.
  simbokAddHandler(
    document.getElementById("simbokPoaPrintButton"),
    "click",
    simbokPrintPoa
  );


  /* ============================================================
     14. MODAL POA
     - Tambah
     - Edit
     - Lihat Detail
     - Hapus
     - Simpan
  ============================================================ */

  // Buka modal tambah POA.
  simbokAddHandler(
    document.getElementById("simbokPoaAddButton"),
    "click",
    () => {
      console.log("TES: TOMBOL ADD POA DIKLIK");
      simbokOpenPoaAddModal();
    }
  );

  // Pasang event pemilih Detail Menu satu kali.
  simbokBindPoaDetailPickerEvents();

  // Aksi Edit, Lihat Detail, dan Hapus pada kartu POA.
  simbokAddHandler(
    document.getElementById("simbokPoaCardList"),
    "click",
    event => {
      const deleteButton = event.target.closest("[data-poa-delete]");

      // Hapus POA.
      if (deleteButton) {
        const firestoreId = deleteButton.dataset.poaDelete;

        if (!firestoreId || deleteButton.disabled) return;

        simbokDeletePoaCard(firestoreId, deleteButton);
        return;
      }

      // Edit atau lihat detail POA.
      const button = event.target.closest("[data-poa-open]");
      if (!button) return;

      const master = simbokMasters.find(item =>
        String(item.firestoreId) === String(button.dataset.poaOpen)
      );

      if (!master) return;

      const month = Number(button.dataset.poaMonth || 0);
      const mode = button.dataset.poaMode || "edit";

      simbokOpenPoaModal(master, month, mode);
    }
  );

  // Tutup modal POA.
  simbokAddHandler(
    document.getElementById("simbokClosePoaModal"),
    "click",
    simbokClosePoaModal
  );

  simbokAddHandler(
    document.getElementById("simbokCancelPoaModal"),
    "click",
    simbokClosePoaModal
  );

  simbokAddHandler(
    document.getElementById("simbokPoaModal"),
    "click",
    event => {
      if (event.target.id === "simbokPoaModal") {
        simbokClosePoaModal();
      }
    }
  );

  // Tutup modal POA menggunakan Escape.
  simbokAddHandler(document, "keydown", event => {
    const modal = document.getElementById("simbokPoaModal");

    if (event.key === "Escape" && modal && !modal.hidden) {
      simbokClosePoaModal();
    }
  });

  // Perubahan bulan pada modal POA.
  simbokAddHandler(
    document.getElementById("simbokPoaModalMonth"),
    "change",
    event => {
      const month = Number(event.target.value);

      if (month >= 1 && month <= 12) {
        simbokLoadPoaModalMonth(month);
      }
    }
  );

  // Perubahan input komponen POA.
  simbokAddHandler(
    document.getElementById("simbokPoaComponentList"),
    "input",
    simbokHandlePoaComponentChange
  );

  // Tambah komponen POA secara manual.
  simbokAddHandler(
    document.getElementById("simbokPoaAddComponent"),
    "click",
    simbokAddManualPoaComponent
  );

  // Perubahan pilihan komponen POA.
  simbokAddHandler(
    document.getElementById("simbokPoaComponentList"),
    "change",
    simbokHandlePoaComponentChange
  );

  // Simpan POA.
  simbokAddHandler(
    document.getElementById("simbokPoaForm"),
    "submit",
    simbokSavePoa
  );


  /* ============================================================
     15. RENDER AWAL DATA PERENCANAAN DAN DASHBOARD
  ============================================================ */

  simbokRenderMasters();

  // Tampilkan Rekap Rencana sesuai tahun dan bulan terpilih.
  simbokRenderBudgetRecap();

  // Ringkasan umum Dashboard.
  simbokDashboardRenderRingkasanUmum();

  // Ringkasan RPD Dashboard.
  simbokDashboardRenderRingkasanRPD();

  // Kartu Rencana Bulanan.
  simbokRenderPoaCards();


  /* ============================================================
     16. PENGATURAN PETUGAS EFEKTIF
     - Hak akses
     - Buka/tutup modal
     - Simpan pengaturan
     - Ganti tahun
  ============================================================ */

  // Tombol hanya terlihat oleh SUPERADMIN dan PENGELOLA.
  const staffButton = document.getElementById(
    "simbokDashboardSetStaffButton"
  );

  if (staffButton) {
    const bolehAturPetugas = simbokCanManageAll();

    staffButton.style.display = bolehAturPetugas ? "" : "none";

    if (bolehAturPetugas) {
      simbokAddHandler(
        staffButton,
        "click",
        simbokDashboardOpenStaffModal
      );
    }
  }

  // Tutup modal melalui tombol X.
  simbokAddHandler(
    document.getElementById("simbokStaffModalClose"),
    "click",
    simbokDashboardCloseStaffModal
  );

  // Tutup modal melalui tombol Batal.
  simbokAddHandler(
    document.getElementById("simbokStaffModalCancel"),
    "click",
    simbokDashboardCloseStaffModal
  );

  // Tutup modal melalui backdrop.
  simbokAddHandler(
    document.getElementById("simbokStaffModal"),
    "click",
    event => {
      if (event.target.id === "simbokStaffModal") {
        simbokDashboardCloseStaffModal();
      }
    }
  );

  // Simpan pengaturan Petugas Efektif.
  simbokAddHandler(
    document.getElementById("simbokStaffForm"),
    "submit",
    simbokDashboardSubmitStaffForm
  );

  // Perubahan tahun pengaturan Petugas Efektif.
  simbokAddHandler(
    document.getElementById("simbokStaffYearSelect"),
    "change",
    event => {
      simbokDashboardRenderStaffInputs(Number(event.target.value));
    }
  );
}


/* Memuat halaman utama modul simBOK. */
export async function smartofficeLoadPage() {
  smartofficeDestroyPage();

  const pageLogo = document.getElementById("simbokPageLogo");
  if (pageLogo) pageLogo.src = logoSimbok;

  const tabs = Array.from(document.querySelectorAll(".smartoffice-tab-wrapper [data-simbok-tab]"));
  const panels = Array.from(document.querySelectorAll("[data-simbok-panel]"));
  if (!tabs.length) return;

  tabs.forEach((tab, index) => {
    simbokAddHandler(tab, "click", () => simbokActivateTab(tab, tabs, panels));
    simbokAddHandler(tab, "keydown", event => {
      let nextIndex = index;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else return;
      event.preventDefault();
      simbokActivateTab(tabs[nextIndex], tabs, panels, true);
    });
  });

  const initialTab = tabs.find(tab => tab.classList.contains("active")) || tabs[0];
  simbokActivateTab(initialTab, tabs, panels);

  try {
    await simbokLoadReferences();
    await simbokLoadMasters();

    simbokInitPlanning();

    // Kembalikan posisi halaman ke paling atas saat simBOK dibuka.
    window.scrollTo(0, 0);

  } catch (error) {
    console.error("[simBOK] Gagal memuat master Firestore:", error);

    await simbokShowFeedbackModal({
      type: "error",
      title: "Gagal Memuat Data",
      message:
        "Data master simBOK gagal dimuat dari Firestore. " +
        "Periksa koneksi dan izin akses."
    });
  }
}

/* Membersihkan event listener dan state saat meninggalkan halaman. */
export function smartofficeDestroyPage() {
  simbokHandlers.forEach(([element, eventName, handler]) => {
    element.removeEventListener(eventName, handler);
  });

  simbokHandlers = [];

  const form = document.getElementById("simbokMasterForm");
  if (form) delete form.dataset.initialized;

  document.body.classList.remove("simbok-modal-open");
}




































