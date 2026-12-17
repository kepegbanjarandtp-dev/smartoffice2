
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
    smartofficePajakTambahPenyedia,
    smartofficePajakUploadDokumenPenyedia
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
            activateTab(tab.dataset.pajakTab);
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

        modal.hidden = true;
        modal.setAttribute("aria-hidden", "true");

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

    // Pastikan kondisi awal field INAPROC benar.
    dataPajakUpdateInaprocField();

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
   DESTROY PAGE
====================================================== */
export async function smartofficeDestroyPage() {

    // Membatalkan instance halaman sebelumnya.
    smartofficeDataPajakPageInstance++;

    // Membersihkan seluruh event listener tab.
    dataPajakDestroyTabs();

    // Membersihkan listener modal Penyedia.
    dataPajakDestroyModalPenyedia();

    console.log("DATA PAJAK: Halaman ditutup.");

}
