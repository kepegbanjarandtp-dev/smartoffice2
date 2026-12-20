
/* ======================================================
   SMART OFFICE DATA PAJAK SERVICE
====================================================== */
import {
    smartofficeApi
} from "../core/api.js";

/* ======================================================
   CACHE MASTER BANK
   Menyimpan data bank dan request yang sedang berjalan.
====================================================== */
let smartofficePajakMasterBankCache = null;
let smartofficePajakMasterBankPromise = null;


/* =================================================================================
   MASTER DATA
================================================================================= */

/* ======================================================
   GET MASTER BANK
   Menggunakan cache agar tidak berulang kali memanggil GAS.
====================================================== */
export async function smartofficePajakGetMasterBank() {

    // Jika cache sudah tersedia, langsung gunakan.
    if (smartofficePajakMasterBankCache !== null) {
        return smartofficePajakMasterBankCache;
    }

    // Jika permintaan sedang berjalan, gunakan request yang sama.
    if (smartofficePajakMasterBankPromise) {
        return smartofficePajakMasterBankPromise;
    }

    try {

        smartofficePajakMasterBankPromise = (async function() {

            const response = await smartofficeApi(
                "smartofficePajakGetMasterBank"
            );

            if (!response.success) {
                throw new Error(
                    response.message ||
                    "Gagal memuat master bank."
                );
            }

            // Hanya menyimpan bank dengan status AKTIF.
            const data = Array.isArray(response.data)
                ? response.data.filter(function(item) {
                    return String(item.STATUS_AKTIF || "")
                        .trim()
                        .toUpperCase() === "AKTIF";
                })
                : [];

            // Simpan hasil ke cache.
            smartofficePajakMasterBankCache = data;

            return data;

        })();

        return await smartofficePajakMasterBankPromise;

    } finally {

        // Request selesai; cache tetap tersimpan jika berhasil.
        smartofficePajakMasterBankPromise = null;

    }
}


/* ======================================================
   GET MASTER PENYEDIA
   Mengambil seluruh data penyedia
====================================================== */
export async function smartofficePajakGetMasterPenyedia() {

    const response = await smartofficeApi(
        "smartofficePajakGetMasterPenyedia"
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal memuat data penyedia."
        );
    }

    return response.data || [];
}


/* ======================================================
   GET DATA PENCATATAN PAJAK
   Mengambil seluruh catatan pajak dari GAS.
====================================================== */
export async function smartofficePajakGetDataPajak() {

    const response = await smartofficeApi(
        "smartofficePajakGetDataPajak"
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal memuat data pencatatan pajak."
        );
    }

    return Array.isArray(response.data)
        ? response.data
        : [];
}


/* ======================================================
   GET MASTER JENIS PAJAK
   Mengambil daftar jenis pajak
====================================================== */
export async function smartofficePajakGetMasterJenisPajak() {

    const response = await smartofficeApi(
        "smartofficePajakGetMasterJenisPajak"
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal memuat master jenis pajak."
        );
    }

    return response.data || [];
}


/* =================================================================================
   MASTER PENYEDIA
================================================================================= */

/* ======================================================
   TAMBAH PENYEDIA
   Mengirim data penyedia ke GAS
====================================================== */
export async function smartofficePajakTambahPenyedia(payload) {

    const response = await smartofficeApi(
        "smartofficePajakTambahPenyedia",
        payload
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal menyimpan data penyedia."
        );
    }

    return response;
}


/* ======================================================
   EDIT PENYEDIA
   Memperbarui data penyedia
====================================================== */
export async function smartofficePajakEditPenyedia(payload) {

    const response = await smartofficeApi(
        "smartofficePajakEditPenyedia",
        payload
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal memperbarui data penyedia."
        );
    }

    return response;
}


/* ======================================================
   UPDATE STATUS PENYEDIA
   Mengubah status AKTIF atau NONAKTIF melalui GAS.
====================================================== */
export async function smartofficePajakUpdateStatusPenyedia(payload) {

    const response = await smartofficeApi(
        "smartofficePajakUpdateStatusPenyedia",
        payload
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal memperbarui status penyedia."
        );
    }

    return response;
}


/* ======================================================
   UPLOAD DOKUMEN PENYEDIA
   Mengirim satu dokumen ke GAS untuk disimpan ke Drive.
====================================================== */
export async function smartofficePajakUploadDokumenPenyedia(payload) {

    const response = await smartofficeApi(
        "smartofficePajakUploadDokumenPenyedia",
        payload
    );

    if (!response.success) {
        throw new Error(
            response.message ||
            "Gagal mengunggah dokumen penyedia."
        );
    }

    return response;
}
