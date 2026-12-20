
/* ======================================================
   IMPORT
====================================================== */
// Mengambil fungsi API dari folder core.
import {
    smartofficeApi
} from "../../core/api.js";

// CORE
import {
    smartofficeCheckSession,
    smartofficeGetSession,
    smartofficeLogout
} from "../../core/session.js";

// COMPONENT
import {
    smartofficeRenderMobileNavbar
} from "../../components/navbar/navbar.js";

import {
    smartofficeShowToast
} from "../../components/toast/toast.js";

// SERVICE DATA PAJAK
import {
    smartofficePajakGetMasterBank,
    smartofficePajakGetMasterPenyedia,
    smartofficePajakGetDataPajak,
    smartofficePajakTambahPenyedia,
    smartofficePajakEditPenyedia,
    smartofficePajakUploadDokumenPenyedia,
    smartofficePajakUpdateStatusPenyedia
} from "../../services/data-pajak.service.js";


/* ======================================================
   DATA PAJAK LIFECYCLE
====================================================== */

// Penanda instance halaman Data Pajak.
let smartofficeDataPajakPageInstance = 0;

/* ======================================================
   GLOBAL STATE TAB DATA PAJAK
====================================================== */
let dataPajakTabHandlers = [];

// Menyimpan seluruh event listener modal Penyedia.
let dataPajakModalHandlers = [];

// Menyimpan data master penyedia yang sudah dimuat.
let dataPajakMasterPenyedia = [];

// Mode modal: tambah atau edit penyedia.
let dataPajakModeModal = "tambah";

// Menyimpan ID penyedia yang sedang diedit.
let dataPajakEditingId = "";

// Menyimpan ID penyedia yang sedang dikonfirmasi untuk dinonaktifkan.
let dataPajakHapusIdAktif = "";

// Menyimpan status tujuan saat konfirmasi perubahan status.
let dataPajakHapusStatusTujuan = "NONAKTIF";

// Penanda agar data tidak dimuat berulang kali.
let dataPajakPenyediaSudahDimuat = false;

// Menyimpan event pencarian dan filter penyedia.
let dataPajakPenyediaHandlers = [];

/* ======================================================
   GLOBAL STATE PENCATATAN PAJAK
====================================================== */

// Menyimpan seluruh data pencatatan pajak.
let dataPajakDaftarData = [];

// Penanda bahwa data pencatatan sudah berhasil dimuat.
let dataPajakSudahDimuat = false;

// Mencegah request pemuatan data berjalan bersamaan.
let dataPajakLoadingPromise = null;

// Menyimpan event listener pencarian dan filter.
let dataPajakFilterHandlers = [];

// Menyimpan event listener modal Pencatatan Pajak.
let dataPajakModalPencatatanHandlers = [];


/* ======================================================
   LOAD PAGE DATA PAJAK
====================================================== */
export async function smartofficeLoadPage() {

    // Membuat instance halaman baru.
    smartofficeDataPajakPageInstance++;

    /* ==================================================
       CHECK LOGIN
    ================================================== */
    if (!smartofficeCheckSession()) {
        return;
    }

    /* ==================================================
       GET SESSION
    ================================================== */
    const sessionData = smartofficeGetSession();

    if (!sessionData) {
        await smartofficeLogout();
        return;
    }

    /* ==================================================
       MOBILE NAVBAR
    ================================================== */
    smartofficeRenderMobileNavbar(
        sessionData.role,
        "data-pajak"
    );
    
    // Inisialisasi navigasi tab Data Pajak.
    dataPajakInitTabs();

    // Muat master bank satu kali melalui cache.
    await dataPajakLoadMasterBank();

    // Inisialisasi modal Tambah Penyedia.
    dataPajakInitModalPenyedia();

    // Inisialisasi modal Tambah Pencatatan Pajak.
    dataPajakInitModalPencatatan();

    console.log("DATA PAJAK: Halaman berhasil dibuka.");
}


/* ======================================================
   LOAD MASTER BANK
   Mengisi dropdown bank dari service dan cache.
====================================================== */
async function dataPajakLoadMasterBank() {

    const select = document.getElementById(
        "dataPajakNamaBank"
    );

    if (!select) return;

    try {

        // Ambil data bank melalui service.
        // Jika cache sudah tersedia, tidak ada request GAS baru.
        const banks = await smartofficePajakGetMasterBank();

        // Siapkan opsi awal.
        select.innerHTML = `
            <option value="">Pilih bank</option>
        `;

        // Isi pilihan bank secara dinamis.
        banks.forEach(function(bank) {

            const option = document.createElement("option");

            // Simpan nama bank sebagai value agar sesuai
            // dengan kolom NAMA_BANK pada MASTER_PENYEDIA.
            option.value = bank.NAMA_BANK || "";

            // Kode bank tetap ditampilkan, termasuk angka nol di depan.
            option.textContent =
                `${bank.KODE_BANK} - ${bank.NAMA_BANK}`;

            select.appendChild(option);

        });

        console.log(
            "DATA PAJAK: Master bank berhasil dimuat.",
            banks.length
        );

    } catch (error) {

        console.error(
            "DATA PAJAK LOAD MASTER BANK:",
            error
        );

        select.innerHTML = `
            <option value="">Gagal memuat bank</option>
        `;

    }
}


/* ======================================================
   LOAD MASTER PENYEDIA
   Mengambil data dari Spreadsheet melalui GAS.
====================================================== */
async function dataPajakLoadMasterPenyedia(forceReload = false) {

    const container = document.getElementById(
        "dataPajakDaftarPenyedia"
    );

    if (!container) return;

    // Gunakan data yang sudah dimuat jika tidak diminta refresh.
    if (dataPajakPenyediaSudahDimuat && !forceReload) {
        dataPajakRenderMasterPenyedia();
        return;
    }

    // Tampilkan loading khusus saat mengambil data penyedia.
    container.innerHTML = `
        <div class="data-pajak-loading-state">
            <div class="data-pajak-loading-icon">
                <svg viewBox="0 0 50 50" aria-hidden="true">
                    <circle
                        class="data-pajak-loading-track"
                        cx="25"
                        cy="25"
                        r="20"
                    />
                    <path
                        class="data-pajak-loading-arc"
                        d="M25 5 A20 20 0 0 1 45 25"
                    />
                </svg>
            </div>

            <strong>Memuat Data Penyedia</strong>
            <span>Mohon tunggu, sedang mengambil data...</span>
        </div>
    `;

    try {

        // Ambil seluruh data penyedia melalui service.
        const data = await smartofficePajakGetMasterPenyedia();

        dataPajakMasterPenyedia = Array.isArray(data)
            ? data
            : [];

        dataPajakPenyediaSudahDimuat = true;

        // Tampilkan statistik dan daftar card.
        dataPajakRenderMasterPenyedia();

        // Pasang event pencarian dan filter.
        dataPajakInitFilterPenyedia();

        console.log(
            "DATA PAJAK: Master penyedia berhasil dimuat.",
            dataPajakMasterPenyedia.length
        );

    } catch (error) {

        console.error(
            "DATA PAJAK LOAD MASTER PENYEDIA:",
            error
        );

        container.innerHTML = `
            <div class="data-pajak-load-error">
                <strong>Gagal memuat data penyedia</strong>
                <span>${dataPajakEscapeHtml(error.message)}</span>
                <button
                    type="button"
                    class="data-pajak-secondary-button"
                    id="dataPajakMuatUlangPenyedia"
                >
                    Coba Lagi
                </button>
            </div>
        `;

        document
            .getElementById("dataPajakMuatUlangPenyedia")
            ?.addEventListener("click", function() {
                dataPajakLoadMasterPenyedia(true);
            });

    }

}


/* ======================================================
   RENDER MASTER PENYEDIA
   Memperbarui statistik dan daftar card penyedia.
====================================================== */
function dataPajakRenderMasterPenyedia() {

    const container = document.getElementById(
        "dataPajakDaftarPenyedia"
    );

    if (!container) return;

    const total = dataPajakMasterPenyedia.length;

    const aktif = dataPajakMasterPenyedia.filter(function(item) {
        return String(item.STATUS_AKTIF || "")
            .trim().toUpperCase() === "AKTIF";
    }).length;

    const nonaktif = dataPajakMasterPenyedia.filter(function(item) {
        return String(item.STATUS_AKTIF || "")
            .trim().toUpperCase() === "NONAKTIF";
    }).length;

    const inaproc = dataPajakMasterPenyedia.filter(function(item) {
        return String(item.TERDAFTAR_INAPROC || "")
            .trim().toUpperCase() === "YA";
    }).length;

    // Perbarui empat kartu statistik.
    document.getElementById("dataPajakTotalPenyedia").textContent = total;
    document.getElementById("dataPajakPenyediaAktif").textContent = aktif;
    document.getElementById("dataPajakPenyediaNonaktif").textContent = nonaktif;
    document.getElementById("dataPajakPenyediaInaproc").textContent = inaproc;
    document.getElementById("dataPajakTotalDataList").textContent = total;

    // Tampilkan data sesuai pencarian dan filter saat ini.
    dataPajakTampilkanHasilFilter();

}


/* ======================================================
   TAMPILKAN HASIL FILTER
   Menampilkan card penyedia dengan desain premium.
====================================================== */
function dataPajakTampilkanHasilFilter() {

    const container = document.getElementById(
        "dataPajakDaftarPenyedia"
    );

    const inputCari = document.getElementById(
        "dataPajakCariPenyedia"
    );

    const filterStatus = document.getElementById(
        "dataPajakFilterStatus"
    );

    if (!container) return;

    const keyword = String(inputCari?.value || "")
        .trim()
        .toLowerCase();

    const status = String(filterStatus?.value || "")
        .trim()
        .toUpperCase();

    // Filter data penyedia berdasarkan pencarian dan status.
    const hasil = dataPajakMasterPenyedia.filter(function(item) {

        const teksCari = [
            item.NAMA_PENYEDIA,
            item.NPWP,
            item.NIK,
            item.NOMOR_TELEPON,
            item.NAMA_BANK,
            item.NOMOR_REKENING
        ].join(" ").toLowerCase();

        const cocokKeyword = teksCari.includes(keyword);

        const cocokStatus = !status ||
            String(item.STATUS_AKTIF || "")
                .trim()
                .toUpperCase() === status;

        return cocokKeyword && cocokStatus;

    });

    // Tampilkan kondisi data kosong.
    if (hasil.length === 0) {

        container.innerHTML = `
            <div class="data-pajak-empty-state">
                <strong>
                    ${dataPajakMasterPenyedia.length === 0
                        ? "Belum ada data penyedia"
                        : "Data penyedia tidak ditemukan"}
                </strong>

                <span>
                    ${dataPajakMasterPenyedia.length === 0
                        ? "Tambahkan penyedia untuk mulai mengelola data perpajakan."
                        : "Coba ubah kata pencarian atau filter status."}
                </span>
            </div>
        `;

        return;
    }

    // Render seluruh card penyedia.
    container.innerHTML = hasil.map(function(item) {

        const nama = dataPajakEscapeHtml(
            item.NAMA_PENYEDIA || "-"
        );

        const jenis = dataPajakEscapeHtml(
            item.JENIS_PENYEDIA || "-"
        );

        const namaPemilik = dataPajakEscapeHtml(
            item.NAMA_PEMILIK || "-"
        );

        const npwp = dataPajakEscapeHtml(
            item.NPWP || "-"
        );

        const nik = dataPajakEscapeHtml(
            item.NIK || "-"
        );

        const telepon = dataPajakEscapeHtml(
            item.NOMOR_TELEPON || "-"
        );

        const bank = dataPajakEscapeHtml(
            item.NAMA_BANK || "-"
        );

        const rekening = dataPajakEscapeHtml(
            item.NOMOR_REKENING || "-"
        );

        const idPenyedia = dataPajakEscapeHtml(
            item.ID_PENYEDIA || ""
        );

        // Status aktif penyedia.
        const statusAktif = String(item.STATUS_AKTIF || "")
            .trim()
            .toUpperCase();

        const statusClass = statusAktif === "AKTIF"
            ? "active"
            : "inactive";

        const statusLabel = statusAktif === "AKTIF"
            ? "Aktif"
            : "Nonaktif";

        // Status INAPROC.
        const terdaftarInaproc =
            String(item.TERDAFTAR_INAPROC || "")
                .trim()
                .toUpperCase() === "YA";

        const inaprocClass = terdaftarInaproc
            ? "inaproc"
            : "not-inaproc";

        const inaprocLabel = terdaftarInaproc
            ? "INAPROC"
            : "Belum INAPROC";

        // Inisial nama penyedia untuk avatar.
        const inisial = nama !== "-"
            ? nama.charAt(0).toUpperCase()
            : "P";

        return `
            <article
                class="data-pajak-provider-card"
                data-id-penyedia="${idPenyedia}"
            >

                <!-- HEADER IDENTITAS DAN AKSI -->
                <div class="data-pajak-provider-top">

                    <div class="data-pajak-provider-avatar">
                        ${inisial}
                    </div>

                    <div class="data-pajak-provider-identity">

                        <strong class="data-pajak-provider-name">
                            ${nama}
                        </strong>

                        <span class="data-pajak-provider-type">
                            ${jenis}
                        </span>

                        ${String(item.JENIS_PENYEDIA || "").trim().toUpperCase() === "BADAN USAHA"
                            ? `
                                <span class="data-pajak-provider-owner">
                                    Pemilik: ${namaPemilik}
                                </span>
                            `
                            : ""
                        }

                    </div>

                    <!-- TOMBOL AKSI -->
                    <div class="data-pajak-provider-actions">

                        <button
                            type="button"
                            title="Lihat detail"
                            aria-label="Lihat detail penyedia"
                            data-provider-action="view"
                            data-id-penyedia="${idPenyedia}"
                        >
                            <svg viewBox="0 0 24 24">
                                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/>
                                <circle cx="12" cy="12" r="3"/>
                            </svg>
                        </button>

                        <button
                            type="button"
                            title="Edit penyedia"
                            aria-label="Edit penyedia"
                            data-provider-action="edit"
                            data-id-penyedia="${idPenyedia}"
                        >
                            <svg viewBox="0 0 24 24">
                                <path d="M12 20h9"/>
                                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4z"/>
                            </svg>
                        </button>

                        ${
                            statusAktif === "AKTIF"
                                ? `
                                    <button
                                        type="button"
                                        title="Nonaktifkan penyedia"
                                        aria-label="Nonaktifkan penyedia"
                                        data-provider-action="delete"
                                        data-id-penyedia="${idPenyedia}"
                                    >
                                        <svg viewBox="0 0 24 24">
                                            <path d="M3 6h18"/>
                                            <path d="M8 6V4h8v2"/>
                                            <path d="m19 6-1 14H6L5 6"/>
                                            <path d="M10 11v5M14 11v5"/>
                                        </svg>
                                    </button>
                                `
                                : `
                                    <button
                                        type="button"
                                        title="Aktifkan kembali"
                                        aria-label="Aktifkan kembali penyedia"
                                        data-provider-action="activate"
                                        data-id-penyedia="${idPenyedia}"
                                    >
                                        <svg viewBox="0 0 24 24">
                                            <path d="M20 7v5h-5"/>
                                            <path d="M4.93 4.93A9 9 0 1 1 3 12"/>
                                            <path d="M4 7V3"/>
                                        </svg>
                                    </button>
                                `
                        }

                    </div>
                </div>

                <!-- INFORMASI IDENTITAS -->
                <div class="data-pajak-provider-info">

                    <div class="data-pajak-provider-info-item">
                        <span class="data-pajak-provider-info-label">
                            <svg viewBox="0 0 24 24">
                                <rect x="4" y="3" width="16" height="18" rx="2"/>
                                <path d="M8 7h8M8 11h2M14 11h2M8 15h2M14 15h2"/>
                            </svg>
                            NPWP
                        </span>

                        <strong>${npwp}</strong>
                    </div>

                    <div class="data-pajak-provider-info-item">
                        <span class="data-pajak-provider-info-label">
                            <svg viewBox="0 0 24 24">
                                <circle cx="12" cy="8" r="4"/>
                                <path d="M4 21v-2a8 8 0 0 1 16 0v2"/>
                            </svg>
                            NIK
                        </span>

                        <strong>${nik}</strong>
                    </div>

                    <div class="data-pajak-provider-info-item">
                        <span class="data-pajak-provider-info-label">
                            <svg viewBox="0 0 24 24">
                                <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.4 2.8a2 2 0 0 1-.6 1.7L7.5 9.6a16 16 0 0 0 6 6l1.4-1.4a2 2 0 0 1 1.7-.6l2.8.4a2 2 0 0 1 1.6 1.9z"/>
                            </svg>
                            Telepon
                        </span>

                        <strong>${telepon}</strong>
                    </div>

                </div>

                <!-- INFORMASI REKENING DAN STATUS -->
                <div class="data-pajak-provider-bottom">

                    <div class="data-pajak-provider-bank">

                        <div class="data-pajak-provider-bank-item">
                            <svg viewBox="0 0 24 24">
                                <path d="M3 10h18M5 10v9M9 10v9M15 10v9M19 10v9M3 21h18M2 10 12 3l10 7"/>
                            </svg>

                            <div>
                                <span>Bank</span>
                                <strong>${bank}</strong>
                            </div>
                        </div>

                        <div class="data-pajak-provider-bank-item">
                            <svg viewBox="0 0 24 24">
                                <rect x="2" y="5" width="20" height="14" rx="2"/>
                                <path d="M2 10h20"/>
                            </svg>

                            <div>
                                <span>Rekening</span>
                                <strong>${rekening}</strong>
                            </div>
                        </div>

                    </div>

                    <div class="data-pajak-provider-badges">

                        <span class="data-pajak-provider-badge ${statusClass}">
                            <span class="data-pajak-provider-badge-dot"></span>
                            ${statusLabel}
                        </span>

                        <span class="data-pajak-provider-badge ${inaprocClass}">
                            <span class="data-pajak-provider-badge-dot"></span>
                            ${inaprocLabel}
                        </span>

                    </div>

                </div>

            </article>
        `;

    }).join("");
}


/* ======================================================
   INIT FILTER PENYEDIA
   Mengatur pencarian dan filter status.
====================================================== */
function dataPajakInitFilterPenyedia() {

    // Bersihkan listener sebelumnya agar tidak menumpuk.
    dataPajakDestroyFilterPenyedia();

    const inputCari = document.getElementById(
        "dataPajakCariPenyedia"
    );

    const filterStatus = document.getElementById(
        "dataPajakFilterStatus"
    );

    const container = document.getElementById(
        "dataPajakDaftarPenyedia"
    );

    if (inputCari) {
        const handlerCari = function() {
            dataPajakTampilkanHasilFilter();
        };

        inputCari.addEventListener("input", handlerCari);

        dataPajakPenyediaHandlers.push({
            element: inputCari,
            eventName: "input",
            handler: handlerCari
        });
    }

    if (filterStatus) {
        const handlerStatus = function() {
            dataPajakTampilkanHasilFilter();
        };

        filterStatus.addEventListener("change", handlerStatus);

        dataPajakPenyediaHandlers.push({
            element: filterStatus,
            eventName: "change",
            handler: handlerStatus
        });
    }   
}


/* ======================================================
   DESTROY FILTER PENYEDIA
====================================================== */
function dataPajakDestroyFilterPenyedia() {

    dataPajakPenyediaHandlers.forEach(function(item) {

        item.element.removeEventListener(
            item.eventName,
            item.handler
        );

    });

    dataPajakPenyediaHandlers = [];
}


/* ======================================================
   ESCAPE HTML
   Mencegah karakter data tampil sebagai markup HTML.
====================================================== */
function dataPajakEscapeHtml(value) {

    return String(value ?? "").replace(/[&<>"']/g, function(char) {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[char];

    });
}


/* ======================================================
   INIT TAB DATA PAJAK
   Mengatur navigasi tab dan panel konten.
====================================================== */
function dataPajakInitTabs() {

    // Mengambil seluruh tombol tab.
    const tabs = document.querySelectorAll(
        "[data-pajak-tab]"
    );

    // Mengambil seluruh panel konten.
    const panels = document.querySelectorAll(
        "[data-pajak-panel]"
    );

    // Membersihkan listener sebelumnya.
    dataPajakDestroyTabs();

    // Fungsi untuk mengaktifkan tab dan panel.
    function activateTab(tabName) {

        // Mengatur status tombol navigasi.
        tabs.forEach(function(tab) {

            const isActive =
                tab.dataset.pajakTab === tabName;

            tab.classList.toggle("active", isActive);

            tab.setAttribute(
                "aria-selected",
                String(isActive)
            );

            if (isActive) {
                tab.removeAttribute("tabindex");
            } else {
                tab.setAttribute("tabindex", "-1");
            }

        });

        // Mengatur visibilitas panel konten.
        panels.forEach(function(panel) {

            const isActive =
                panel.dataset.pajakPanel === tabName;

            panel.classList.toggle("active", isActive);
            panel.hidden = !isActive;

        });

        console.log(
            "DATA PAJAK TAB AKTIF:",
            tabName
        );
    }

    // Memasang event klik pada setiap tab.
    tabs.forEach(function(tab) {

        const handler = function() {

            const tabName = tab.dataset.pajakTab;

            activateTab(tabName);

            // Muat data ketika tab Penyedia dibuka.
            if (tabName === "penyedia") {
                dataPajakLoadMasterPenyedia();
            }

            // Muat data ketika tab Pencatatan Pajak dibuka.
            if (tabName === "pencatatan") {
                dataPajakLoadPencatatan();
            }

        };

        tab.addEventListener("click", handler);

        // Simpan listener untuk cleanup.
        dataPajakTabHandlers.push({
            element: tab,
            handler: handler
        });

    });

    // Mengaktifkan tab default sesuai class HTML.
    const activeTab = document.querySelector(
        "[data-pajak-tab].active"
    );

    if (activeTab) {
        activateTab(activeTab.dataset.pajakTab);
    }

    // Jika halaman dibuka dengan tab Penyedia aktif.
    if (activeTab?.dataset.pajakTab === "penyedia") {
        dataPajakLoadMasterPenyedia();
    }
}


/* ======================================================
   RENDER DATA PENCATATAN PAJAK
   Menampilkan hasil pembacaan DATA_PAJAK.
====================================================== */
function dataPajakRenderPencatatan() {

    const container = document.getElementById(
        "dataPajakDaftarPencatatan"
    );

    const infoJumlah = document.getElementById(
        "dataPajakJumlahHasil"
    );

    if (!container) return;

    const data = Array.isArray(dataPajakDaftarData)
        ? dataPajakDaftarData
        : [];

    // Perbarui informasi jumlah data.
    if (infoJumlah) {
        infoJumlah.textContent =
            `${data.length} data pencatatan ditemukan`;
    }

    // Jika belum ada data.
    if (data.length === 0) {

        container.innerHTML = `
            <div class="catat-pajak-empty-state">
                <div class="catat-pajak-empty-icon">
                    <svg viewBox="0 0 24 24">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <path d="M14 2v6h6M8 13h8M8 17h5"/>
                    </svg>
                </div>
                <strong>Belum Ada Pencatatan Pajak</strong>
                <span>
                    Data pencatatan pajak akan muncul di sini
                    setelah ditambahkan.
                </span>
            </div>
        `;

        return;
    }

    // Untuk sementara tampilkan jumlah data yang berhasil dibaca.
    // Tampilan card lengkap kita buat pada tahap berikutnya.
    container.innerHTML = `
        <div class="catat-pajak-empty-state">
            <strong>Data berhasil dimuat</strong>
            <span>
                ${data.length} data pencatatan pajak berhasil dibaca.
                Tampilan daftar sedang disiapkan.
            </span>
        </div>
    `;
}



/* ======================================================
   DESTROY TAB DATA PAJAK
====================================================== */
function dataPajakDestroyTabs() {

    dataPajakTabHandlers.forEach(function(item) {

        item.element.removeEventListener(
            "click",
            item.handler
        );

    });

    dataPajakTabHandlers = [];
}


/* ======================================================
   UPDATE NAMA PEMILIK
   Perorangan mengikuti Nama Penyedia secara otomatis.
   Badan Usaha tetap dapat mengisi Nama Pemilik manual.
====================================================== */
function dataPajakUpdateNamaPemilik() {

    const jenis = document.getElementById(
        "dataPajakJenisPenyedia"
    );

    const namaPenyedia = document.getElementById(
        "dataPajakNamaPenyedia"
    );

    const namaPemilik = document.getElementById(
        "dataPajakNamaPemilik"
    );

    if (!jenis || !namaPenyedia || !namaPemilik) return;

    if (jenis.value === "PERORANGAN") {

        namaPemilik.value = namaPenyedia.value;
        namaPemilik.readOnly = true;

    } else {

        namaPemilik.readOnly = false;

        // Kosongkan nama pemilik jika berpindah ke Badan Usaha.
        namaPemilik.value = "";
    }
}


/* ======================================================
   BUKA MODAL EDIT PENYEDIA
   Mengisi form berdasarkan data card yang dipilih.
====================================================== */
function dataPajakBukaEditPenyedia(idPenyedia) {

    // Cari data penyedia berdasarkan ID.
    const item = dataPajakMasterPenyedia.find(function(data) {
        return String(data.ID_PENYEDIA) === String(idPenyedia);
    });

    if (!item) {
        smartofficeShowToast(
            "Data penyedia tidak ditemukan.",
            "error"
        );
        return;
    }

    const modal = document.getElementById(
        "dataPajakModalPenyedia"
    );

    const form = document.getElementById(
        "dataPajakFormPenyedia"
    );

    if (!modal || !form) return;

    // Tandai modal sedang dalam mode edit.
    dataPajakModeModal = "edit";
    dataPajakEditingId = item.ID_PENYEDIA;

    // Isi seluruh field form berdasarkan data lama.
    Object.keys(item).forEach(function(key) {

        const field = form.elements.namedItem(key);

        if (!field || field.type === "file") return;

        field.value = item[key] ?? "";

    });

    // Atur Nama Pemilik sesuai jenis penyedia.
    const jenis = document.getElementById(
        "dataPajakJenisPenyedia"
    );

    const namaPemilik = document.getElementById(
        "dataPajakNamaPemilik"
    );

    if (jenis && namaPemilik) {

        if (jenis.value === "PERORANGAN") {
            namaPemilik.value = item.NAMA_PENYEDIA || "";
            namaPemilik.readOnly = true;
        } else {
            namaPemilik.value = item.NAMA_PEMILIK || "";
            namaPemilik.readOnly = false;
        }

    }

    // Perbarui tampilan INAPROC.
    dataPajakUpdateInaprocField();

    // Ubah judul dan tombol modal.
    document.getElementById(
        "dataPajakModalTitle"
    ).textContent = "Edit Penyedia";

    document.getElementById(
        "dataPajakSimpanPenyedia"
    ).textContent = "Simpan Perubahan";

    // Buka modal.
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";

}


/* ======================================================
   INIT MODAL TAMBAH PENYEDIA
   Mengatur modal, INAPROC, dan pemilihan dokumen.
====================================================== */
function dataPajakInitModalPenyedia() {

    // Bersihkan listener lama sebelum memasang ulang.
    dataPajakDestroyModalPenyedia();

    const modal = document.getElementById(
        "dataPajakModalPenyedia"
    );

    const form = document.getElementById(
        "dataPajakFormPenyedia"
    );

    if (!modal || !form) return;

    // Helper untuk memasang listener sekaligus menyimpannya.
    function addModalListener(element, eventName, handler) {

        if (!element) return;

        element.addEventListener(eventName, handler);

        dataPajakModalHandlers.push({
            element: element,
            eventName: eventName,
            handler: handler
        });

    }

    // Membuka modal.
    function openModal() {

        modal.hidden = false;
        modal.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";

        const inputNama = document.getElementById(
            "dataPajakNamaPenyedia"
        );

        if (inputNama) {
            setTimeout(function() {
                inputNama.focus();
            }, 100);
        }
    }

    // Menutup modal dan mengembalikan tampilan awal.
    function closeModal() {

        // Lepaskan fokus dari elemen di dalam modal sebelum modal disembunyikan.
        if (modal.contains(document.activeElement)) {
            document.activeElement.blur();
        }

        // Sembunyikan modal.
        modal.setAttribute("aria-hidden", "true");
        modal.hidden = true;
        document.body.style.overflow = "";

        form.reset();

        dataPajakUpdateInaprocField();
        dataPajakResetNamaFile();
    }

    // Tombol tambah pada header dan empty state.
    addModalListener(
        document.getElementById("dataPajakTambahPenyedia"),
        "click",
        openModal
    );

    addModalListener(
        document.getElementById("dataPajakTambahPenyediaEmpty"),
        "click",
        openModal
    );

    // Menangani tombol aksi Edit dan Hapus pada kartu penyedia.
    const daftarPenyedia = document.getElementById(
        "dataPajakDaftarPenyedia"
    );

    addModalListener(
        daftarPenyedia,
        "click",
        function(event) {

            const button = event.target.closest(
                "[data-provider-action]"
            );

            if (!button || !daftarPenyedia.contains(button)) return;

            const action = button.dataset.providerAction;
            const idPenyedia = button.dataset.idPenyedia;

            if (!idPenyedia) return;

            // Jalankan fungsi Edit yang sudah tersedia.
            if (action === "edit") {
                dataPajakBukaEditPenyedia(idPenyedia);
                return;
            }

            // Konfirmasi untuk menonaktifkan penyedia.
            if (action === "delete") {
                dataPajakBukaModalHapusPenyedia(
                    idPenyedia,
                    "NONAKTIF"
                );
                return;
            }

            // Konfirmasi untuk mengaktifkan kembali penyedia.
            if (action === "activate") {
                dataPajakBukaModalHapusPenyedia(
                    idPenyedia,
                    "AKTIF"
                );
                return;
            }
        }
    );

    // Tombol tutup dan batal.
    addModalListener(
        document.getElementById("dataPajakTutupModal"),
        "click",
        closeModal
    );

    addModalListener(
        document.getElementById("dataPajakBatalPenyedia"),
        "click",
        closeModal
    );

    // Klik area gelap di luar modal.
    addModalListener(
        modal.querySelector("[data-modal-close]"),
        "click",
        closeModal
    );

    // Tutup modal dengan tombol Escape.
    addModalListener(
        document,
        "keydown",
        function(event) {

            if (
                event.key === "Escape" &&
                !modal.hidden
            ) {
                closeModal();
            }
        }
    );

    // Perubahan status INAPROC.
    addModalListener(
        document.getElementById("dataPajakTerdaftarInaproc"),
        "change",
        dataPajakUpdateInaprocField
    );  
    
    // Perbarui Nama Pemilik ketika jenis penyedia berubah.
    addModalListener(
        document.getElementById("dataPajakJenisPenyedia"),
        "change",
        dataPajakUpdateNamaPemilik
    );

    // Sinkronkan Nama Pemilik ketika Nama Penyedia diketik.
    addModalListener(
        document.getElementById("dataPajakNamaPenyedia"),
        "input",
        function() {

            const jenis = document.getElementById(
                "dataPajakJenisPenyedia"
            );

            if (jenis?.value === "PERORANGAN") {
                dataPajakUpdateNamaPemilik();
            }

        }
    );
    
    // Daftar input dokumen dan label nama file.
    const uploadFields = [
        {
            input: "dataPajakUploadNpwp",
            label: "dataPajakNamaFileNpwp",
            empty: "Pilih file NPWP"
        },
        {
            input: "dataPajakUploadKtp",
            label: "dataPajakNamaFileKtp",
            empty: "Pilih file KTP"
        },
        {
            input: "dataPajakUploadRekening",
            label: "dataPajakNamaFileRekening",
            empty: "Pilih buku rekening"
        },
        {
            input: "dataPajakUploadLainnya",
            label: "dataPajakNamaFileLainnya",
            empty: "Pilih dokumen lainnya"
        }
    ];

    // Validasi format, ukuran, dan nama file.
    uploadFields.forEach(function(item) {

        const input = document.getElementById(item.input);
        const label = document.getElementById(item.label);

        if (!input || !label) return;

        addModalListener(input, "change", function() {

            input.setCustomValidity("");

            const file = input.files?.[0];

            if (!file) {
                label.textContent = item.empty;
                return;
            }

            const validExtensions = ["pdf", "jpg", "jpeg", "png"];
            const validMimeTypes = [
                "application/pdf",
                "image/jpeg",
                "image/png"
            ];

            const extension = file.name.split(".").pop().toLowerCase();

            if (
                !validExtensions.includes(extension) ||
                !validMimeTypes.includes(file.type)
            ) {
                input.value = "";
                input.setCustomValidity(
                    "Format file harus PDF, JPG, atau PNG."
                );
                label.textContent = "Format file tidak sesuai";
                input.reportValidity();
                return;
            }

            if (file.size > 2 * 1024 * 1024) {
                input.value = "";
                input.setCustomValidity(
                    "Ukuran file maksimal 2 MB."
                );
                label.textContent = "Ukuran file melebihi 2 MB";
                input.reportValidity();
                return;
            }

            label.textContent =
                file.name + " (" +
                (file.size / 1024).toFixed(0) +
                " KB)";
        });
    });

    // Tombol Simpan berada di luar form.
    const btnSimpan = document.getElementById(
        "dataPajakSimpanPenyedia"
    );

    if (btnSimpan) {

        // Aktifkan tombol setelah event handler siap.
        btnSimpan.disabled = false;
        btnSimpan.removeAttribute("title");

        addModalListener(
            btnSimpan,
            "click",
            function() {
                form.requestSubmit();
            }
        );
    }

    // Proses submit form penyedia.
    addModalListener(
        form,
        "submit",
        async function(event) {

            event.preventDefault();

            await dataPajakProsesSimpanPenyedia();
        }
    );

    // Modal konfirmasi nonaktifkan penyedia.
    const modalHapus = document.getElementById(
        "dataPajakModalHapusPenyedia"
    );

    // Tombol Batal.
    addModalListener(
        document.getElementById("dataPajakBatalHapus"),
        "click",
        dataPajakTutupModalHapusPenyedia
    );

    // Klik backdrop untuk membatalkan.
    addModalListener(
        modalHapus?.querySelector("[data-delete-close]"),
        "click",
        dataPajakTutupModalHapusPenyedia
    );

    // Tombol konfirmasi Nonaktifkan.
    addModalListener(
        document.getElementById("dataPajakKonfirmasiHapus"),
        "click",
        dataPajakProsesNonaktifkanPenyedia
    );

    // Pastikan kondisi awal field INAPROC benar.
    dataPajakUpdateInaprocField();
}




/* ======================================================
   BUKA MODAL KONFIRMASI STATUS PENYEDIA
   Mendukung Nonaktifkan dan Aktifkan kembali.
====================================================== */
function dataPajakBukaModalHapusPenyedia(
    idPenyedia,
    statusTujuan = "NONAKTIF"
) {

    const item = dataPajakMasterPenyedia.find(
        data => String(data.ID_PENYEDIA) === String(idPenyedia)
    );

    if (!item) {
        smartofficeShowToast(
            "Data penyedia tidak ditemukan.",
            "error"
        );
        return;
    }

    dataPajakHapusIdAktif = String(item.ID_PENYEDIA);
    dataPajakHapusStatusTujuan = statusTujuan;

    const modal = document.getElementById(
        "dataPajakModalHapusPenyedia"
    );

    const nama = document.getElementById(
        "dataPajakHapusNama"
    );

    const jenis = document.getElementById(
        "dataPajakHapusJenis"
    );

    const avatar = document.getElementById(
        "dataPajakHapusAvatar"
    );

    const title = document.getElementById(
        "dataPajakHapusTitle"
    );

    const deskripsi = document.getElementById(
        "dataPajakHapusDeskripsi"
    );

    const tombolKonfirmasi = document.getElementById(
        "dataPajakKonfirmasiHapus"
    );

    if (!modal || !tombolKonfirmasi) return;

    const akanAktif = statusTujuan === "AKTIF";

    // Sesuaikan judul dan keterangan modal.
    title.textContent = akanAktif
        ? "Aktifkan Kembali Penyedia?"
        : "Nonaktifkan Penyedia?";

    deskripsi.textContent = akanAktif
        ? "Penyedia berikut akan diaktifkan kembali dan dapat digunakan dalam pencatatan pajak."
        : "Penyedia berikut akan dinonaktifkan dari daftar penyedia aktif.";

    tombolKonfirmasi.textContent = akanAktif
        ? "Aktifkan Kembali"
        : "Nonaktifkan";

    tombolKonfirmasi.classList.toggle(
        "is-activate",
        akanAktif
    );

    // Tampilkan identitas penyedia.
    nama.textContent = item.NAMA_PENYEDIA || "-";
    jenis.textContent = item.JENIS_PENYEDIA || "-";

    avatar.textContent = String(
        item.NAMA_PENYEDIA || "P"
    ).trim().charAt(0).toUpperCase();

    // Tampilkan modal.
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";

    document.getElementById(
        "dataPajakBatalHapus"
    )?.focus();
}



/* ======================================================
   TUTUP MODAL NONAKTIFKAN PENYEDIA
====================================================== */
function dataPajakTutupModalHapusPenyedia() {

    const modal = document.getElementById(
        "dataPajakModalHapusPenyedia"
    );

    if (!modal) return;

    // Lepaskan fokus sebelum modal disembunyikan.
    if (modal.contains(document.activeElement)) {
        document.activeElement.blur();
    }

    modal.setAttribute("aria-hidden", "true");
    modal.hidden = true;

    dataPajakHapusIdAktif = "";

    document.body.style.overflow = "";
}


/* ======================================================
   PROSES UPDATE STATUS PENYEDIA
   Mengaktifkan atau menonaktifkan melalui GAS.
====================================================== */
async function dataPajakProsesNonaktifkanPenyedia() {

    const idPenyedia = dataPajakHapusIdAktif;
    const statusTujuan = dataPajakHapusStatusTujuan;

    const btn = document.getElementById(
        "dataPajakKonfirmasiHapus"
    );

    if (!idPenyedia || !btn || btn.disabled) return;

    const teksAwal = btn.innerHTML;

    btn.disabled = true;
    btn.innerHTML = `
        <span class="data-pajak-button-spinner"></span>
        <span>Memproses...</span>
    `;

    try {

        // Kirim perubahan status ke GAS.
        await smartofficePajakUpdateStatusPenyedia({
            ID_PENYEDIA: idPenyedia,
            STATUS_AKTIF: statusTujuan,
            UPDATED_BY: "SYSTEM"
        });

        // Tutup modal setelah backend berhasil.
        dataPajakTutupModalHapusPenyedia();

        // Muat ulang daftar dan statistik penyedia.
        await dataPajakLoadMasterPenyedia(true);

        smartofficeShowToast(
            statusTujuan === "AKTIF"
                ? "Penyedia berhasil diaktifkan kembali."
                : "Penyedia berhasil dinonaktifkan.",
            "success"
        );

    } catch (error) {

        console.error(
            "DATA PAJAK UPDATE STATUS PENYEDIA:",
            error
        );

        smartofficeShowToast(
            "Gagal memperbarui status penyedia: " + error.message,
            "error"
        );

    } finally {

        btn.disabled = false;
        btn.innerHTML = teksAwal;

    }
}


/* ======================================================
   TOGGLE FIELD ID INAPROC
   Mengatur tampilan, warna, placeholder, dan validasi.
====================================================== */
function dataPajakUpdateInaprocField() {

    const select = document.getElementById(
        "dataPajakTerdaftarInaproc"
    );

    const group = document.getElementById(
        "dataPajakGroupIdInaproc"
    );

    const input = document.getElementById(
        "dataPajakIdInaproc"
    );

    if (!select || !group || !input) return;

    const isRegistered = select.value === "YA";

    // Simpan placeholder awal agar bisa dipulihkan.
    if (!input.dataset.originalPlaceholder) {
        input.dataset.originalPlaceholder =
            input.placeholder || "Masukkan ID INAPROC";
    }

    // Tampilkan atau sembunyikan field.
    group.hidden = !isRegistered;

    // Atur status aktif dan wajib diisi.
    input.disabled = !isRegistered;
    input.required = isRegistered;

    // Placeholder hanya muncul saat memilih Ya.
    input.placeholder = isRegistered
        ? input.dataset.originalPlaceholder
        : "";

    // Kosongkan nilai ketika memilih Tidak.
    if (!isRegistered) {
        input.value = "";
    }
}


/* ======================================================
   PROSES SIMPAN PENYEDIA
   Menyimpan data penyedia, kemudian upload dokumen.
====================================================== */
async function dataPajakProsesSimpanPenyedia() {

    const form = document.getElementById(
        "dataPajakFormPenyedia"
    );

    const btnSimpan = document.getElementById(
        "dataPajakSimpanPenyedia"
    );

    if (!form || !btnSimpan) return;

    // Mencegah penyimpanan berulang.
    if (btnSimpan.disabled) return;

    // Simpan tampilan tombol awal untuk dipulihkan nanti.
    const teksTombolAwal = btnSimpan.innerHTML;

    // Nonaktifkan tombol selama proses berjalan.
    btnSimpan.disabled = true;

    // Tampilkan spinner dan tulisan proses.
    btnSimpan.innerHTML = `
        <span class="data-pajak-button-spinner"></span>
        <span>Menyimpan...</span>
    `;

    // Penanda apakah data utama sudah berhasil disimpan.
    let dataTersimpan = false;

    try {

        // Mengambil seluruh data form berdasarkan atribut name.
        const formData = new FormData(form);

        const payload = {};

        formData.forEach(function(value, key) {
            payload[key] = String(value).trim();
        });

        // Pastikan ID INAPROC kosong jika memilih Tidak.
        if (payload.TERDAFTAR_INAPROC !== "YA") {
            payload.ID_INAPROC = "";
        }

        // Simpan data utama penyedia ke Spreadsheet.
        const result = await smartofficePajakTambahPenyedia(
            payload
        );

        const idPenyedia = result.idPenyedia;

        if (!idPenyedia) {
            throw new Error(
                "Penyedia tersimpan tetapi ID penyedia tidak ditemukan."
            );
        }

        dataTersimpan = true;

        // Daftar dokumen yang akan diunggah.
        const dokumen = [
            {
                id: "dataPajakUploadNpwp",
                jenis: "NPWP"
            },
            {
                id: "dataPajakUploadKtp",
                jenis: "KTP"
            },
            {
                id: "dataPajakUploadRekening",
                jenis: "BUKU_REKENING"
            },
            {
                id: "dataPajakUploadLainnya",
                jenis: "DOKUMEN_LAINNYA"
            }
        ];

        // Upload dokumen yang dipilih satu per satu.
        for (const item of dokumen) {

            const input = document.getElementById(item.id);
            const file = input?.files?.[0];

            if (!file) continue;

            // Perbarui informasi proses upload.
            btnSimpan.innerHTML = `
                <span class="data-pajak-button-spinner"></span>
                <span>Mengunggah ${item.jenis}...</span>
            `;

            // Mengubah file menjadi Data URL Base64.
            const base64 = await dataPajakFileToBase64(file);

            await smartofficePajakUploadDokumenPenyedia({
                ID_PENYEDIA: idPenyedia,
                JENIS_DOKUMEN: item.jenis,
                NAMA_FILE: file.name,
                MIME_TYPE: file.type,
                BASE64: base64
            });

        }

        console.log(
            "DATA PAJAK: Penyedia berhasil disimpan.",
            idPenyedia
        );

        // Perbarui daftar dan statistik setelah penyimpanan berhasil.
        await dataPajakLoadMasterPenyedia(true);

        // Tampilkan notifikasi berhasil menggunakan toast global.
        smartofficeShowToast(
            "Data penyedia berhasil disimpan.",
            "success"
        );

        // Tutup modal setelah seluruh proses berhasil.
        const modal = document.getElementById(
            "dataPajakModalPenyedia"
        );

        if (modal) {
            modal.hidden = true;
            modal.setAttribute("aria-hidden", "true");
        }

        document.body.style.overflow = "";

        form.reset();

        dataPajakUpdateInaprocField();
        dataPajakResetNamaFile();

    } catch (error) {

        console.error(
            "DATA PAJAK SIMPAN PENYEDIA:",
            error
        );

        // Jika data utama sudah tersimpan tetapi upload gagal.
        if (dataTersimpan) {

            smartofficeShowToast(
                "Data penyedia tersimpan, tetapi upload dokumen gagal. " +
                error.message,
                "error"
            );

        } else {

            // Jika penyimpanan data utama gagal.
            smartofficeShowToast(
                "Gagal menyimpan penyedia: " + error.message,
                "error"
            );

        }

    } finally {

        // Aktifkan kembali tombol dan pulihkan tampilan awal.
        btnSimpan.disabled = false;
        btnSimpan.innerHTML = teksTombolAwal;

    }
}


/* ======================================================
   KONVERSI FILE KE BASE64
   Digunakan untuk mengirim dokumen ke GAS.
====================================================== */
function dataPajakFileToBase64(file) {

    return new Promise(function(resolve, reject) {

        const reader = new FileReader();

        reader.onload = function() {
            resolve(reader.result);
        };

        reader.onerror = function() {
            reject(
                new Error("Gagal membaca file " + file.name)
            );
        };

        reader.readAsDataURL(file);

    });
}


/* ======================================================
   RESET NAMA FILE DAN VALIDASI UPLOAD
====================================================== */
function dataPajakResetNamaFile() {

    const fileFields = [
        {
            input: "dataPajakUploadNpwp",
            label: "dataPajakNamaFileNpwp",
            empty: "Pilih file NPWP"
        },
        {
            input: "dataPajakUploadKtp",
            label: "dataPajakNamaFileKtp",
            empty: "Pilih file KTP"
        },
        {
            input: "dataPajakUploadRekening",
            label: "dataPajakNamaFileRekening",
            empty: "Pilih buku rekening"
        },
        {
            input: "dataPajakUploadLainnya",
            label: "dataPajakNamaFileLainnya",
            empty: "Pilih dokumen lainnya"
        }
    ];

    fileFields.forEach(function(item) {

        const input = document.getElementById(item.input);
        const label = document.getElementById(item.label);

        if (input) {
            input.value = "";
            input.setCustomValidity("");
        }

        if (label) {
            label.textContent = item.empty;
        }

    });
}


/* ======================================================
   DESTROY MODAL PENYEDIA
   Mencegah event listener menumpuk saat halaman dibuka ulang.
====================================================== */
function dataPajakDestroyModalPenyedia() {

    dataPajakModalHandlers.forEach(function(item) {

        item.element.removeEventListener(
            item.eventName,
            item.handler
        );

    });

    dataPajakModalHandlers = [];
}


/* ======================================================
   PANEL PENCATATAN PAJAK
====================================================== */
/* ======================================================
   LOAD DATA PENCATATAN PAJAK
   Mengambil data melalui service GAS.
====================================================== */
async function dataPajakLoadPencatatan(forceReload = false) {

    const container = document.getElementById(
        "dataPajakDaftarPencatatan"
    );

    const infoJumlah = document.getElementById(
        "dataPajakJumlahHasil"
    );

    if (!container) return;

    // Gunakan data sebelumnya jika sudah pernah dimuat.
    if (dataPajakSudahDimuat && !forceReload) {
        dataPajakRenderPencatatan();
        return;
    }

    // Hindari request ganda.
    if (dataPajakLoadingPromise) {
        return dataPajakLoadingPromise;
    }

    // Tampilkan loading.
    container.innerHTML = `
        <div class="catat-pajak-loading-state">
            <span class="catat-pajak-loading-spinner"></span>
            <span>Memuat data pencatatan pajak...</span>
        </div>
    `;

    if (infoJumlah) {
        infoJumlah.textContent = "Memuat data pencatatan...";
    }

    dataPajakLoadingPromise = (async function() {

        try {

            // Ambil data dari Spreadsheet melalui GAS.
            const data = await smartofficePajakGetDataPajak();

            dataPajakDaftarData = Array.isArray(data)
                ? data
                : [];

            dataPajakSudahDimuat = true;

            // Render statistik dan daftar.
            dataPajakRenderPencatatan();

            console.log(
                "DATA PAJAK: Pencatatan berhasil dimuat.",
                dataPajakDaftarData.length
            );

        } catch (error) {

            console.error(
                "DATA PAJAK LOAD PENCATATAN:",
                error
            );

            // Tampilkan pesan error, jangan biarkan spinner berputar.
            container.innerHTML = `
                <div class="catat-pajak-loading-state">
                    <span>
                        Gagal memuat data pencatatan pajak.
                        ${dataPajakEscapeHtml(error.message)}
                    </span>
                    <button
                        type="button"
                        class="catat-pajak-primary-button"
                        id="dataPajakMuatUlangPencatatan"
                    >
                        Coba Lagi
                    </button>
                </div>
            `;

            if (infoJumlah) {
                infoJumlah.textContent = "Gagal memuat data.";
            }

            document
                .getElementById("dataPajakMuatUlangPencatatan")
                ?.addEventListener("click", function() {
                    dataPajakLoadPencatatan(true);
                });

        } finally {

            // Pastikan status loading selalu dilepas.
            dataPajakLoadingPromise = null;

        }

    })();

    return dataPajakLoadingPromise;
}


/* ======================================================
   INFORMASI UMUM FORM PENCATATAN PAJAK
   - Tahun Anggaran diisi dari Frontend
   - Jenis Pajak menggunakan daftar statis Frontend
====================================================== */
function dataPajakLoadInformasiUmum() {
  const tahunSelect = document.getElementById('dataPajakTahunAnggaran');
  const jenisPajakSelect = document.getElementById('dataPajakJenisPajak');

  // Isi pilihan Tahun Anggaran
  if (tahunSelect && tahunSelect.options.length <= 1) {
    const tahunSekarang = new Date().getFullYear();

    tahunSelect.innerHTML = '<option value="">Pilih Tahun Anggaran</option>';

    for (let tahun = tahunSekarang; tahun <= tahunSekarang + 5; tahun++) {
      tahunSelect.add(new Option(tahun, tahun));
    }
  }

  // Daftar Jenis Pajak statis dari Frontend
  const daftarJenisPajak = [
    { kode: 'PPH4_2', nama: 'PPh Final Pasal 4 Ayat 2' },
    { kode: 'PPH21', nama: 'PPh Pasal 21' },
    { kode: 'PPH22', nama: 'PPh Pasal 22' },
    { kode: 'PPH23', nama: 'PPh Pasal 23' },
    { kode: 'PPN', nama: 'Pajak Pertambahan Nilai' },
    { kode: 'PAJAK_DAERAH', nama: 'Pajak Daerah' }
  ];

  if (jenisPajakSelect) {
    jenisPajakSelect.innerHTML = '<option value="">Pilih Jenis Pajak</option>';

    daftarJenisPajak.forEach(item => {
      jenisPajakSelect.add(
        new Option(item.nama, item.kode)
      );
    });
  }

  // Otomatis mengisi Tahun Pajak dari Tanggal Transaksi Pajak
    const tanggalTransaksi = document.getElementById('dataPajakTanggalTransaksi');
    const tahunPajak = document.getElementById('dataPajakTahunPajak');

    if (tanggalTransaksi && tahunPajak) {
    // Ambil tahun setiap kali tanggal transaksi berubah
    tanggalTransaksi.addEventListener('change', () => {
        tahunPajak.value = tanggalTransaksi.value
        ? tanggalTransaksi.value.substring(0, 4)
        : '';
    });
    }
}


/* ======================================================
   RENDER DROPDOWN PENYEDIA
   Menampilkan semua penyedia aktif dan mendukung pencarian.
====================================================== */
function dataPajakRenderDropdownPenyedia(keyword = "") {

    const container = document.getElementById(
        "dataPajakPilihanPenyedia"
    );

    if (!container) return;

    const cari = String(keyword).trim().toLowerCase();

    // Ambil seluruh penyedia aktif.
    const daftar = dataPajakMasterPenyedia.filter(function(item) {
        return String(item.STATUS_AKTIF || "")
            .trim()
            .toUpperCase() === "AKTIF";
    });

    // Saring berdasarkan nama penyedia.
    const hasil = daftar.filter(function(item) {
        return String(item.NAMA_PENYEDIA || "")
            .toLowerCase()
            .includes(cari);
    });

    if (hasil.length === 0) {
        container.innerHTML = `
            <div class="catat-pajak-select-empty">
                Penyedia tidak ditemukan.
            </div>
        `;
        return;
    }

    // Tampilkan seluruh hasil pencarian.
    container.innerHTML = hasil.map(function(item) {

        const nama = dataPajakEscapeHtml(
            item.NAMA_PENYEDIA || "-"
        );

        const jenis = dataPajakEscapeHtml(
            item.JENIS_PENYEDIA || "-"
        );

        const id = dataPajakEscapeHtml(
            item.ID_PENYEDIA || ""
        );

        return `
            <button
                type="button"
                class="catat-pajak-select-option"
                data-id-penyedia="${id}"
            >
                <span class="catat-pajak-option-name">
                    ${nama}
                </span>
                <small>${jenis}</small>
            </button>
        `;

    }).join("");
}


/* ======================================================
   PILIH PENYEDIA UNTUK PENCATATAN PAJAK
   Mengisi identitas penyedia ke preview form.
====================================================== */
function dataPajakPilihPenyedia(idPenyedia) {

    // Cari data penyedia berdasarkan ID.
    const item = dataPajakMasterPenyedia.find(function(data) {
        return String(data.ID_PENYEDIA) === String(idPenyedia);
    });

    if (!item) return;

    // Simpan ID penyedia pada hidden input.
    const inputId = document.getElementById(
        "dataPajakIdPenyedia"
    );

    if (inputId) {
        inputId.value = item.ID_PENYEDIA || "";
    }

    // Perbarui label tombol dropdown.
    const label = document.getElementById(
        "dataPajakLabelPenyedia"
    );

    if (label) {
        label.textContent = item.NAMA_PENYEDIA || "Pilih penyedia";
    }

    // Isi identitas penyedia.
    const previewFields = {
        dataPajakPreviewIdPenyedia: item.ID_PENYEDIA,
        dataPajakPreviewNamaPenyedia: item.NAMA_PENYEDIA,
        dataPajakPreviewNamaPemilik: item.NAMA_PEMILIK,
        dataPajakPreviewNpwp: item.NPWP,
        dataPajakPreviewNik: item.NIK,
        dataPajakPreviewAlamat: item.ALAMAT
    };

    // Tampilkan setiap nilai ke elemen preview.
    Object.entries(previewFields).forEach(function([id, value]) {

        const element = document.getElementById(id);

        if (element) {
            element.textContent = value || "-";
        }

    });

    // Gabungkan informasi rekening.
    const rekening = [
        item.NAMA_BANK,
        item.NOMOR_REKENING,
        item.NAMA_REKENING
    ].filter(Boolean).join(" · ");

    const previewRekening = document.getElementById(
        "dataPajakPreviewRekening"
    );

    if (previewRekening) {
        previewRekening.textContent = rekening || "-";
    }

    // Tampilkan kotak identitas penyedia.
    const preview = document.getElementById(
        "dataPajakInfoPenyediaTerpilih"
    );

    if (preview) {
        preview.hidden = false;
    }

    // Tutup dropdown setelah penyedia dipilih.
    const panel = document.getElementById(
        "dataPajakPanelPenyediaDropdown"
    );

    const trigger = document.getElementById(
        "dataPajakTriggerPenyedia"
    );

    if (panel) {
        panel.hidden = true;
    }

    if (trigger) {
        trigger.setAttribute("aria-expanded", "false");
    }

    // Perbarui tarif berdasarkan NPWP penyedia terpilih.
    dataPajakAturTarifPajak();
}


/* ======================================================
   ATUR TARIF PAJAK
   Tarif ditentukan berdasarkan jenis pajak dan NPWP penyedia.
====================================================== */
function dataPajakAturTarifPajak(resetTarifManual = false) {

    const jenisPajak = document.getElementById(
        "dataPajakJenisPajak"
    );

    const inputTarif = document.getElementById(
        "dataPajakTarif"
    );

    const inputIdPenyedia = document.getElementById(
        "dataPajakIdPenyedia"
    );

    if (!jenisPajak || !inputTarif) return;

    const kodePajak = jenisPajak.value;

    // Cari penyedia yang sedang dipilih.
    const penyedia = dataPajakMasterPenyedia.find(function(item) {
        return String(item.ID_PENYEDIA) ===
            String(inputIdPenyedia?.value || "");
    });

    // Periksa apakah penyedia memiliki NPWP.
    const npwp = String(penyedia?.NPWP || "").trim();

    const memilikiNpwp = npwp !== "" && npwp !== "-";

    let tarif = null;

    // Tentukan tarif berdasarkan jenis pajak.
    switch (kodePajak) {

        case "PPH22":
            tarif = memilikiNpwp ? 1.5 : 3;
            break;

        case "PPH23":
            tarif = memilikiNpwp ? 2 : 4;
            break;

        case "PAJAK_DAERAH":
            tarif = 10;
            break;

        default:
            // Tarif PPh 4 ayat 2, PPh 21, dan PPN
            // tetap diisi manual.
            if (resetTarifManual) {
                inputTarif.value = "";
            }
            return;
    }

    // Masukkan tarif otomatis.
    inputTarif.value = tarif;
}


/* ======================================================
   FORMAT ANGKA RUPIAH
   Tampilan: 2.000.000
   Nilai numerik: 2000000
====================================================== */

// Mengambil angka murni dari input berformat rupiah.
function dataPajakAmbilAngka(nilai) {
    return Number(String(nilai || "").replace(/\D/g, "")) || 0;
}

// Mengubah angka menjadi format ribuan Indonesia.
function dataPajakFormatRupiah(nilai) {
    const angka = dataPajakAmbilAngka(nilai);

    return angka.toLocaleString("id-ID");
}

// Memformat input sambil mempertahankan posisi kursor.
function dataPajakFormatInputRupiah(input) {
    if (!input) return;

    const posisi = input.selectionStart ?? input.value.length;
    const jumlahDigitSebelum = input.value
        .slice(0, posisi)
        .replace(/\D/g, "").length;

    const angka = input.value.replace(/\D/g, "");

    input.value = angka
        ? Number(angka).toLocaleString("id-ID")
        : "";

    let posisiBaru = 0;
    let jumlahDigit = 0;

    while (
        posisiBaru < input.value.length &&
        jumlahDigit < jumlahDigitSebelum
    ) {
        if (/\d/.test(input.value[posisiBaru])) {
            jumlahDigit++;
        }

        posisiBaru++;
    }

    input.setSelectionRange(posisiBaru, posisiBaru);
}


/* ======================================================
   HITUNG NOMINAL PAJAK
   Nominal Pajak = DPP x Tarif Pajak / 100.
====================================================== */
function dataPajakHitungNominalPajak() {

    const inputDpp = document.getElementById(
        "dataPajakDpp"
    );

    const inputTarif = document.getElementById(
        "dataPajakTarif"
    );

    const inputNominal = document.getElementById(
        "dataPajakNominalPajak"
    );

    if (!inputDpp || !inputTarif || !inputNominal) return;

    const dpp = dataPajakAmbilAngka(inputDpp.value);
    const tarif = Number(inputTarif.value);

    if (
        !inputDpp.value ||
        !inputTarif.value ||
        !Number.isFinite(tarif)
    ) {
        inputNominal.value = "";
        return;
    }

    // Hitung nominal pajak.
    const nominal = Math.round(dpp * tarif / 100);

    // Tampilkan nominal dengan pemisah ribuan.
    inputNominal.value = nominal.toLocaleString("id-ID");
}


/* ======================================================
   INIT MODAL PENCATATAN PAJAK
   Mengatur buka, tutup, dan backdrop modal.
====================================================== */
function dataPajakInitModalPencatatan() {

    // Bersihkan listener lama agar tidak terpasang ganda.
    dataPajakDestroyModalPencatatan();

    const modal = document.getElementById(
        "dataPajakModalPencatatan"
    );

    const tombolTambah = document.getElementById(
        "dataPajakTambahPencatatan"
    );

    if (!modal || !tombolTambah) {
        console.warn("Modal Pencatatan Pajak tidak ditemukan.");
        return;
    }

    // Helper untuk memasang dan menyimpan listener.
    function addListener(element, eventName, handler) {

        if (!element) return;

        element.addEventListener(eventName, handler);

        dataPajakModalPencatatanHandlers.push({
            element: element,
            eventName: eventName,
            handler: handler
        });
    }

    // Buka modal pencatatan pajak
    const openModal = async () => {

        // Tampilkan modal terlebih dahulu.
        modal.hidden = false;
        modal.setAttribute("aria-hidden", "false");

        // Muat informasi umum seperti tahun anggaran.
        await dataPajakLoadInformasiUmum();

        // Pastikan master penyedia sudah tersedia.
        if (!dataPajakPenyediaSudahDimuat) {
            await dataPajakLoadMasterPenyedia();
        }

        // Render seluruh penyedia aktif ke dropdown.
        dataPajakRenderDropdownPenyedia("");

        // Fokus ke Tahun Anggaran.
        document.getElementById("dataPajakTahunAnggaran")?.focus();
    };

    // Menutup modal.
    function closeModal() {

        modal.hidden = true;
        modal.setAttribute("aria-hidden", "true");

        document.body.style.overflow = "";
    }

    // Tombol Tambah Pencatatan.
    addListener(
        tombolTambah,
        "click",
        openModal
    );

    // Tombol silang.
    addListener(
        document.getElementById(
            "dataPajakTutupModalPencatatan"
        ),
        "click",
        closeModal
    );

    // Tombol Batal.
    addListener(
        document.getElementById(
            "dataPajakBatalPencatatan"
        ),
        "click",
        closeModal
    );

    // Klik backdrop untuk menutup modal.
    addListener(
        modal.querySelector("[data-catat-modal-close]"),
        "click",
        closeModal
    );

    // Tombol Escape untuk menutup modal.
    addListener(
        document,
        "keydown",
        function(event) {

            if (
                event.key === "Escape" &&
                !modal.hidden
            ) {
                closeModal();
            }
        }
    );

    // ==================================================
    // EVENT SEARCHABLE DROPDOWN PENYEDIA
    // ==================================================
    const triggerPenyedia = document.getElementById(
        "dataPajakTriggerPenyedia"
    );

    const panelPenyedia = document.getElementById(
        "dataPajakPanelPenyediaDropdown"
    );

    const cariPenyedia = document.getElementById(
        "dataPajakCariPenyediaTransaksi"
    );

    const pilihanPenyedia = document.getElementById(
        "dataPajakPilihanPenyedia"
    );

    // Buka dan tutup dropdown.
    addListener(triggerPenyedia, "click", function() {

        const akanDibuka = panelPenyedia.hidden;

        panelPenyedia.hidden = !akanDibuka;

        triggerPenyedia.setAttribute(
            "aria-expanded",
            String(akanDibuka)
        );

        if (akanDibuka) {

            // Tampilkan semua penyedia saat pertama dibuka.
            cariPenyedia.value = "";

            dataPajakRenderDropdownPenyedia("");

            cariPenyedia.focus();
        }
    });

    // Pencarian nama penyedia.
    addListener(cariPenyedia, "input", function() {
        dataPajakRenderDropdownPenyedia(this.value);
    });

    // Pilih penyedia dari daftar.
    addListener(pilihanPenyedia, "click", function(event) {

        const tombol = event.target.closest(
            "[data-id-penyedia]"
        );

        if (!tombol) return;

        dataPajakPilihPenyedia(
            tombol.dataset.idPenyedia
        );
    });

    // Perbarui tarif ketika jenis pajak berubah.
    addListener(
        document.getElementById("dataPajakJenisPajak"),
        "change",
        function() {
            dataPajakAturTarifPajak(true);
        }
    );

    // Format Nilai Transaksi dan salin nilainya ke DPP.
    addListener(
        document.getElementById("dataPajakNilaiTransaksi"),
        "input",
        function() {

            const nilaiTransaksi = document.getElementById(
                "dataPajakNilaiTransaksi"
            );

            const dpp = document.getElementById(
                "dataPajakDpp"
            );

            if (!nilaiTransaksi || !dpp) return;

            // Format tampilan Nilai Transaksi.
            dataPajakFormatInputRupiah(nilaiTransaksi);

            // Salin angka murni ke DPP, lalu format tampilannya.
            const angka = nilaiTransaksi.value.replace(/\D/g, "");

            dpp.value = angka
                ? Number(angka).toLocaleString("id-ID")
                : "";

            dataPajakHitungNominalPajak();
        }
    );

    // Format DPP jika diedit secara manual.
    addListener(
        document.getElementById("dataPajakDpp"),
        "input",
        function() {

            const dpp = document.getElementById("dataPajakDpp");

            dataPajakFormatInputRupiah(dpp);
            dataPajakHitungNominalPajak();
        }
    );

    // Hitung ulang ketika tarif berubah.
    addListener(
        document.getElementById("dataPajakTarif"),
        "input",
        dataPajakHitungNominalPajak
    );
}


/* ======================================================
   DESTROY MODAL PENCATATAN PAJAK
   Membersihkan seluruh event listener modal.
====================================================== */
function dataPajakDestroyModalPencatatan() {

    dataPajakModalPencatatanHandlers.forEach(function(item) {

        item.element.removeEventListener(
            item.eventName,
            item.handler
        );

    });

    dataPajakModalPencatatanHandlers = [];

}




/* ======================================================
   DESTROY PAGE
====================================================== */
export async function smartofficeDestroyPage() {

    // Membatalkan instance halaman sebelumnya.
    smartofficeDataPajakPageInstance++;

    // Membersihkan seluruh event listener tab.
    dataPajakDestroyTabs();

    // Membersihkan listener modal Penyedia.
    dataPajakDestroyModalPenyedia();

    // Bersihkan listener pencarian dan filter penyedia.
    dataPajakDestroyFilterPenyedia();

    // Bersihkan listener modal Pencatatan Pajak.
    dataPajakDestroyModalPencatatan();

    console.log("DATA PAJAK: Halaman ditutup.");
}
