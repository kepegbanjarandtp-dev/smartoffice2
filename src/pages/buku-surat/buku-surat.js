/* ======================================================
   IMPORT
====================================================== */

// --- CORE ---
import { smartofficeCheckSession, smartofficeGetSession, smartofficeLogout } from "../../core/session.js";
import { smartofficeNavigate } from "../../core/router.js";
import {
    smartofficeApi
} from "../../core/api.js";

// --- COMPONENT ---
import { smartofficeShowToast } from "../../components/toast/toast.js";
import { smartofficeRenderMobileNavbar } from "../../components/navbar/navbar.js";
import { smartofficeOpenPreviewDokumen, smartofficeClosePreviewDokumen, smartofficeZoomIn, smartofficeZoomOut } from "../../components/preview/preview.js";

// --- LOADING ---
import { smartofficeShowGlobalLoading, smartofficeHideGlobalLoading, smartofficeShowLoading } from "../../components/loading/loading.js";

// --- SERVICE ---
import {
    smartofficeGetInitBukuSurat,
    smartofficeGetAllSuratMasuk,
    smartofficeBukaLockSuratMasuk,
    smartofficeGetMasterSurat,
    smartofficePreviewNomorAgendaMasuk,
    smartofficeSaveSuratMasuk,
    smartofficeDeleteSuratMasuk,
    smartofficeGetAllSuratKeluar,
    smartofficeSaveSuratKeluar,
    smartofficeBukaLockSuratKeluar
} from "../../services/buku-surat.service.js";

import {
    smartofficeGetMasterSuratFirestore,
    smartofficeGetSuratMasukFirestore,
    smartofficeGetSuratKeluarFirestore,
    smartofficeWatchSubmitSuratKeluarFirestore,
    smartofficeSaveSuratTugasFirestore
} from "../../services/buku-surat-firestore.service.js";

// --- UTILS ---
import { smartofficeConvertFileToBase64 } from "../../utils/file.js";
import { smartofficeGetDriveFileId } from "../../utils/drive.js";
import {
    smartofficeGenerateLaporanSuratMasuk,
    smartofficeGenerateLaporanSuratKeluar
} from "../../utils/print.js";

// Mengambil data seluruh pegawai dari Firestore untuk form Surat Tugas.
import {
    smartofficeGetKapusFromFirestore,
    smartofficeGetAllPegawaiFromFirestore
} from "../../services/pegawai-firestore.service.js";



/* ======================================================
   GLOBAL STATE SURAT MASUK
====================================================== */
let suratMasukAllData = [];
let suratMasukViewData = [];
let suratMasukLoaded = false;
let isSubmittingMasuk = false;

let smartofficeBukuSuratTabMasukHandler = null;
let smartofficeBukuSuratTabKeluarHandler = null;
let smartofficeBukuSuratRefreshHandler = null;
let smartofficeBukuSuratTambahHandler = null;
let smartofficeSuratMasukEditRowIndex = null;
let smartofficeDeleteSuratMasukRowIndex = null;

let smartofficeBukuSuratTanggalHandler = null;
let smartofficeBukuSuratBulanHandler = null;
let smartofficeBukuSuratSearchHandler = null;
let smartofficeBukuSuratResetMasukHandler = null;
let smartofficeSuratMasukPrintHandler = null;

let smartofficeSuratMasukDisposisiSelected = [];
let smartofficeSuratMasukPrintInProgress = false;


/* =====================================================
   GLOBAL STATE SURAT KELUAR
===================================================== */
let suratKeluarAllData = [];
let suratKeluarViewData = [];

let suratKeluarLoaded = false;

let masterSurat = {};

let smartofficeSuratKeluarTujuanSelected = [];
let smartofficeSuratKeluarTujuanOutsideClickHandler = null;
let smartofficeSuratKeluarTujuanTimer = null;

let isSubmitting = false;

let smartofficeSuratKeluarTanggalHandler = null;
let smartofficeSuratKeluarBulanHandler = null;
let smartofficeSuratKeluarSearchHandler = null;
let smartofficeSuratKeluarStatusHandler = null;
let smartofficeSuratKeluarKlasifikasiOutsideClickHandler = null;
let smartofficeSuratKeluarResetHandler = null;
let smartofficeSuratKeluarPrintHandler = null;

/* =====================================================
   GLOBAL STATE KODE SURAT
===================================================== */
let smartofficeBukuSuratTabKodeHandler = null;
let smartofficeKodeSuratSearchHandler = null;
let smartofficeBukuSuratSwipeCleanup = null;

/* ======================================================
   BUKU SURAT LIFECYCLE
====================================================== */
let smartofficeBukuSuratPageInstance = 0;

let smartofficeBukuSuratDisposisiTimer = null;
let smartofficeBukuSuratInlineTimer = null;
let smartofficeBukuSuratDisposisiOutsideClickHandler = null;

/* ======================================================
   GLOBAL STATE SURAT TUGAS
====================================================== */

// Menyimpan data pegawai setelah pertama kali dimuat.
let smartofficeSuratTugasPegawaiData = null;

// Menyimpan referensi Surat Keluar yang sedang diproses.
let smartofficeSuratTugasReferensi = null;

// Menyimpan daftar pegawai yang dipilih untuk Surat Tugas.
let smartofficeSuratTugasPegawaiSelected = [];

// Mencegah penyimpanan Surat Tugas berulang.
let smartofficeSuratTugasIsSubmitting = false;

// Menyimpan handler tombol Surat Tugas untuk kebutuhan cleanup.
let smartofficeSuratTugasClickHandler = null;

// Mencegah proses pembukaan modal Surat Tugas berjalan bersamaan.
let smartofficeSuratTugasOpenPromise = null;


/* ============================================================================
   LIFECYCLE
============================================================================ */

/* ======================================================
   LOAD PAGE BUKU SURAT
====================================================== */
export async function smartofficeLoadPage(){

    /* ==================================================
       NEW PAGE INSTANCE
    ================================================== */
    smartofficeBukuSuratPageInstance++;

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    /* ==================================================
       CHECK LOGIN
    ================================================== */
    if(
        !smartofficeCheckSession()
    ){
        return;
    }

    /* ==================================================
       GET SESSION
    ================================================== */
    const sessionData =
        smartofficeGetSession();

    if(
        !sessionData
    ){
        await smartofficeLogout();
        return;
    }

    /* ==================================================
       MOBILE NAVBAR
    ================================================== */
    smartofficeRenderMobileNavbar(
        sessionData.role,
        "buku-surat"
    );

    /* ==================================================
       INIT TAB
    ================================================== */
    smartofficeInitBukuSuratTab();

    // Inisialisasi tombol Surat Tugas.
    smartofficeInitSuratTugasButton();

    /* =========================
       INIT SWIPE TAB
    ========================= */
    smartofficeInitBukuSuratTabSwipe();

    /* ==================================================
       INIT KODE SURAT SEARCH
       HANYA INIT EVENT
       BELUM LOAD DATA
    ================================================== */
    smartofficeInitKodeSuratSearch();

    /* ==================================================
       INIT REFRESH
    ================================================== */
    smartofficeInitBukuSuratRefreshButton();

    /* ==================================================
       INIT AKSES SURAT MASUK
    ================================================== */
    smartofficeInitAksesSuratMasuk();

    /* ==================================================
    LOAD MASTER KODE SURAT
    DIBUTUHKAN UNTUK:
    - TAMBAH SURAT MASUK
    - TAMBAH SURAT KELUAR
    - UBAH SURAT KELUAR
    ================================================== */
    await loadMaster(
        null,
        pageInstance
    );

    /* ==================================================
    CEK HALAMAN
    ================================================== */
    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        return;
    }

    /* ==================================================
    LOAD DEFAULT
    HANYA SURAT MASUK
    ================================================== */
    await smartofficeLoadDataSuratMasuk(
        pageInstance
    );

    /* ==================================================
    CEK HALAMAN
    ================================================== */
    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        return;
    }

    /* ==================================================
    SURAT KELUAR
    TIDAK LOAD DI AWAL
    LOAD SAAT TAB DIKLIK
    ================================================== */
}


/* ======================================================
   DESTROY PAGE
====================================================== */
export async function smartofficeDestroyPage(){

    /* ==================================================
       INVALIDATE PAGE
    ================================================== */
    smartofficeBukuSuratPageInstance++;

    /* ==================================================
       CLEAR TIMER DISPOSISI
    ================================================== */
    if(
        smartofficeBukuSuratDisposisiTimer
    ){
        clearTimeout(
            smartofficeBukuSuratDisposisiTimer
        );

        smartofficeBukuSuratDisposisiTimer =
            null;
    }

    /* ==================================================
       CLEAR SWIPE TAB
    ================================================== */
    if(
        typeof smartofficeBukuSuratSwipeCleanup ===
        "function"
    ){
        smartofficeBukuSuratSwipeCleanup();

        smartofficeBukuSuratSwipeCleanup =
            null;
    }

    /* ==================================================
       CLEAR TIMER INLINE
    ================================================== */
    if(
        smartofficeBukuSuratInlineTimer
    ){
        clearTimeout(
            smartofficeBukuSuratInlineTimer
        );

        smartofficeBukuSuratInlineTimer =
            null;
    }

    /* ==================================================
       CLEAR DISPOSISI DROPDOWN
    ================================================== */
    if(
        smartofficeBukuSuratDisposisiOutsideClickHandler
    ){
        document.removeEventListener(
            "click",
            smartofficeBukuSuratDisposisiOutsideClickHandler
        );

        smartofficeBukuSuratDisposisiOutsideClickHandler =
            null;
    }

    const tabSuratMasuk =
        document.getElementById(
            "smartofficeTabSuratMasuk"
        );

    const tabSuratKeluar =
        document.getElementById(
            "smartofficeTabSuratKeluar"
        );

    const tabKodeSurat =
        document.getElementById(
            "smartofficeTabKodeSurat"
        );

    const refreshButton =
        document.getElementById(
            "smartofficeBukuSuratRefreshButton"
        );

    /* ==================================================
       FILTER SURAT MASUK
    ================================================== */
    const tanggal =
        document.getElementById(
            "smartofficeSuratMasukFilterTanggal"
        );

    const bulan =
        document.getElementById(
            "smartofficeSuratMasukFilterBulan"
        );

    const search =
        document.getElementById(
            "smartofficeSuratMasukFilterSearch"
        );

    /* ==================================================
       FILTER SURAT KELUAR
    ================================================== */
    const tanggalKeluar =
        document.getElementById(
            "smartofficeSuratKeluarFilterTanggal"
        );

    const bulanKeluar =
        document.getElementById(
            "smartofficeSuratKeluarFilterBulan"
        );

    const searchKeluar =
        document.getElementById(
            "smartofficeSuratKeluarFilterSearch"
        );

    const statusKeluar =
        document.getElementById(
            "smartofficeSuratKeluarFilterStatus"
        );

    const printSuratMasukButton =
        document.getElementById(
            "smartofficeSuratMasukPrintButton"
        );

    const printSuratKeluarButton =
        document.getElementById(
            "smartofficeSuratKeluarPrintButton"
        );

    /* ==================================================
       REMOVE TAB
    ================================================== */
    if(
        tabSuratMasuk &&
        smartofficeBukuSuratTabMasukHandler
    ){
        tabSuratMasuk.removeEventListener(
            "click",
            smartofficeBukuSuratTabMasukHandler
        );
    }

    if(
        tabSuratKeluar &&
        smartofficeBukuSuratTabKeluarHandler
    ){
        tabSuratKeluar.removeEventListener(
            "click",
            smartofficeBukuSuratTabKeluarHandler
        );
    }

    if(
        tabKodeSurat &&
        smartofficeBukuSuratTabKodeHandler
    ){
        tabKodeSurat.removeEventListener(
            "click",
            smartofficeBukuSuratTabKodeHandler
        );
    }

    /* ==================================================
       REMOVE REFRESH
    ================================================== */
    if(
        refreshButton &&
        smartofficeBukuSuratRefreshHandler
    ){
        refreshButton.removeEventListener(
            "click",
            smartofficeBukuSuratRefreshHandler
        );
    }

    /* ==================================================
       REMOVE TOMBOL TAMBAH
    ================================================== */
    const tambahButton =
        document.getElementById(
            "smartofficeSuratMasukTambahButton"
        );
    if(
        tambahButton &&
        smartofficeBukuSuratTambahHandler
    ){
        tambahButton.removeEventListener(
            "click",
            smartofficeBukuSuratTambahHandler
        );
    }

    /* ==================================================
       REMOVE FILTER SURAT MASUK
    ================================================== */
    if(
        tanggal &&
        smartofficeBukuSuratTanggalHandler
    ){
        tanggal.removeEventListener(
            "change",
            smartofficeBukuSuratTanggalHandler
        );
    }

    if(
        bulan &&
        smartofficeBukuSuratBulanHandler
    ){
        bulan.removeEventListener(
            "change",
            smartofficeBukuSuratBulanHandler
        );
    }

    if(
        search &&
        smartofficeBukuSuratSearchHandler
    ){
        search.removeEventListener(
            "input",
            smartofficeBukuSuratSearchHandler
        );
    }

    /* ==================================================
       REMOVE PRINT SURAT MASUK
    ================================================== */
    if(
        printSuratMasukButton &&
        smartofficeSuratMasukPrintHandler
    ){
        printSuratMasukButton.removeEventListener(
            "click",
            smartofficeSuratMasukPrintHandler
        );
    }

    /* ==================================================
       REMOVE FILTER SURAT KELUAR
    ================================================== */
    if(
        tanggalKeluar &&
        smartofficeSuratKeluarTanggalHandler
    ){
        tanggalKeluar.removeEventListener(
            "change",
            smartofficeSuratKeluarTanggalHandler
        );
    }

    if(
        bulanKeluar &&
        smartofficeSuratKeluarBulanHandler
    ){
        bulanKeluar.removeEventListener(
            "change",
            smartofficeSuratKeluarBulanHandler
        );
    }

    if(
        searchKeluar &&
        smartofficeSuratKeluarSearchHandler
    ){
        searchKeluar.removeEventListener(
            "input",
            smartofficeSuratKeluarSearchHandler
        );
    }

    if(
        statusKeluar &&
        smartofficeSuratKeluarStatusHandler
    ){
        statusKeluar.removeEventListener(
            "change",
            smartofficeSuratKeluarStatusHandler
        );
    }

    /* ==================================================
       REMOVE KLASIFIKASI OUTSIDE CLICK
    ================================================== */
    if(
        smartofficeSuratKeluarKlasifikasiOutsideClickHandler
    ){

        document.removeEventListener(
            "click",
            smartofficeSuratKeluarKlasifikasiOutsideClickHandler
        );
    }

    /* ==================================================
       REMOVE PRINT SURAT KELUAR
    ================================================== */
    if(
        printSuratKeluarButton &&
        smartofficeSuratKeluarPrintHandler
    ){
        printSuratKeluarButton.removeEventListener(
            "click",
            smartofficeSuratKeluarPrintHandler
        );
    }

    /* ==================================================
       RESET HANDLER SURAT MASUK
    ================================================== */
    smartofficeBukuSuratTabMasukHandler =
        null;
    smartofficeBukuSuratTabKeluarHandler =
        null;
    smartofficeBukuSuratRefreshHandler =
        null;
    smartofficeBukuSuratTanggalHandler =
        null;
    smartofficeBukuSuratBulanHandler =
        null;
    smartofficeBukuSuratSearchHandler =
        null;
    smartofficeBukuSuratTambahHandler =
        null;
    smartofficeSuratMasukPrintHandler =
        null;
    
    /* ==================================================
       RESET HANDLER SURAT KELUAR
    ================================================== */
    smartofficeSuratKeluarTanggalHandler =
        null;
    smartofficeSuratKeluarBulanHandler =
        null;
    smartofficeSuratKeluarSearchHandler =
        null;
    smartofficeSuratKeluarStatusHandler =
        null;
    smartofficeSuratKeluarKlasifikasiOutsideClickHandler =
        null;
    smartofficeSuratKeluarPrintHandler =
        null;

    /* ==================================================
       RESET HANDLER KODE SURAT
    ================================================== */
    smartofficeBukuSuratTabKodeHandler = null;

    /* ==================================================
       CLOSE MODAL DELETE SURAT MASUK
    ================================================== */
    const deleteSuratMasukModal =
        document.getElementById(
            "smartofficeSuratMasukDeleteModal"
        );

    if(deleteSuratMasukModal){
        deleteSuratMasukModal.classList.remove(
            "is-visible"
        );
    }

    smartofficeDeleteSuratMasukRowIndex =
        null;

    /* ==================================================
       CLOSE MODAL BUKA LOCK SURAT MASUK
    ================================================== */
    const lockSuratMasukModal =
        document.getElementById(
            "smartofficeSuratMasukLockModal"
        );

    if(lockSuratMasukModal){
        lockSuratMasukModal.classList.remove(
            "is-visible"
        );
    }

    /* ==================================================
       CLOSE MODAL FORM SURAT MASUK
    ================================================== */
    const formSuratMasukModal =
        document.getElementById(
            "smartofficeSuratMasukFormModal"
        );

    if(formSuratMasukModal){
        formSuratMasukModal.style.display =
            "none";
    }

    /* ==================================================
       CLOSE MODAL FORM SURAT KELUAR
    ================================================== */
    const formSuratKeluarModal =
        document.getElementById(
            "smartofficeSuratKeluarFormModal"
        );

    if(formSuratKeluarModal){
        formSuratKeluarModal.classList.remove(
            "show"
        );
    }

    /* ==================================================
       CLOSE MODAL BUKA LOCK SURAT KELUAR
    ================================================== */
    const lockSuratKeluarModal =
        document.getElementById(
            "smartofficeSuratKeluarLockModal"
        );

    if(lockSuratKeluarModal){
        lockSuratKeluarModal.classList.remove(
            "is-visible"
        );
    }

    /* ==================================================
       CLEANUP EVENT SURAT TUGAS
    ================================================== */

    const suratKeluarList = document.getElementById(
        "smartofficeSuratKeluarList"
    );

    // Lepas listener tombol Surat Tugas saat halaman ditinggalkan.
    if(suratKeluarList && smartofficeSuratTugasClickHandler){
        suratKeluarList.removeEventListener(
            "click",
            smartofficeSuratTugasClickHandler
        );
    }

    smartofficeSuratTugasClickHandler = null;

    // Lepaskan pengunci pembukaan modal saat halaman dihancurkan.
    smartofficeSuratTugasOpenPromise = null;

    // Tutup modal Surat Tugas jika halaman dihancurkan.
    const modalSuratTugas = document.getElementById(
        "smartofficeSuratTugasFormModal"
    );

    if(modalSuratTugas){
        modalSuratTugas.classList.remove("show");
    }

    /* ==================================================
       RESET DATA SURAT MASUK
    ================================================== */
    suratMasukAllData = [];
    suratMasukViewData = [];
    suratMasukLoaded = false;

    /* ==================================================
       RESET DATA SURAT KELUAR
    ================================================== */
    suratKeluarAllData = [];
    suratKeluarViewData = [];
    suratKeluarLoaded = false;

    /* ==================================================
       RESET MASTER
    ================================================== */
    masterSurat = {};
}


/* ======================================================
   INIT TAB BUKU SURAT
====================================================== */
function smartofficeInitBukuSuratTab(){

    const tabSuratMasuk =
        document.getElementById(
            "smartofficeTabSuratMasuk"
        );

    const tabSuratKeluar =
        document.getElementById(
            "smartofficeTabSuratKeluar"
        );

    const tabKodeSurat =
        document.getElementById(
            "smartofficeTabKodeSurat"
        );

    const suratMasukContent =
        document.getElementById(
            "smartofficeSuratMasukContent"
        );

    const suratKeluarContent =
        document.getElementById(
            "smartofficeSuratKeluarContent"
        );

    const kodeSuratContent =
        document.getElementById(
            "smartofficeKodeSuratContent"
        );

    /* ==================================================
       SURAT MASUK
    ================================================== */
    if(tabSuratMasuk){
        smartofficeBukuSuratTabMasukHandler =
            function(){
                tabSuratMasuk.classList.add(
                    "active"
                );

                if(tabSuratKeluar){
                    tabSuratKeluar.classList.remove(
                        "active"
                    );
                }

                if(tabKodeSurat){
                    tabKodeSurat.classList.remove(
                        "active"
                    );
                }

                if(suratMasukContent){
                    suratMasukContent.style.display =
                        "";
                }

                if(suratKeluarContent){
                    suratKeluarContent.style.display =
                        "none";
                }

                if(kodeSuratContent){
                    kodeSuratContent.style.display =
                        "none";
                }
            };

        tabSuratMasuk.addEventListener(
            "click",
            smartofficeBukuSuratTabMasukHandler
        );
    }

    /* ==================================================
       SURAT KELUAR
    ================================================== */
    if(tabSuratKeluar){
        smartofficeBukuSuratTabKeluarHandler =
            async function(){
                tabSuratKeluar.classList.add(
                    "active"
                );

                if(tabSuratMasuk){
                    tabSuratMasuk.classList.remove(
                        "active"
                    );
                }

                if(tabKodeSurat){
                    tabKodeSurat.classList.remove(
                        "active"
                    );
                }

                if(suratKeluarContent){
                    suratKeluarContent.style.display =
                        "";
                }

                if(suratMasukContent){
                    suratMasukContent.style.display =
                        "none";
                }

                if(kodeSuratContent){
                    kodeSuratContent.style.display =
                        "none";
                }

                /* =========================================
                LOAD SURAT KELUAR HANYA SAAT DIBUKA
                ========================================= */
                if(
                    !suratKeluarLoaded
                ){
                    const pageInstance =
                        smartofficeBukuSuratPageInstance;

                    await loadDataSuratKeluar(
                        pageInstance
                    );
                }
            };

        tabSuratKeluar.addEventListener(
            "click",
            smartofficeBukuSuratTabKeluarHandler
        );
    }

    /* ==================================================
       KODE SURAT
    ================================================== */
    if(tabKodeSurat){
        smartofficeBukuSuratTabKodeHandler =
            async function(){

                /* =========================================
                AKTIFKAN TAB
                ========================================= */
                tabKodeSurat.classList.add(
                    "active"
                );

                if(tabSuratMasuk){
                    tabSuratMasuk.classList.remove(
                        "active"
                    );
                }

                if(tabSuratKeluar){
                    tabSuratKeluar.classList.remove(
                        "active"
                    );
                }

                /* =========================================
                TAMPILKAN CONTENT
                ========================================= */
                if(kodeSuratContent){
                    kodeSuratContent.style.display =
                        "";
                }

                if(suratMasukContent){
                    suratMasukContent.style.display =
                        "none";
                }

                if(suratKeluarContent){
                    suratKeluarContent.style.display =
                        "none";
                }
               
                /* =========================================
                LOAD MASTER FIRESTORE
                ========================================= */
                const pageInstance =
                    smartofficeBukuSuratPageInstance;

                await loadMaster(
                    null,
                    pageInstance
                );

                smartofficeRenderKodeSurat();
            };

        tabKodeSurat.addEventListener(
            "click",
            smartofficeBukuSuratTabKodeHandler
        );
    }
}



/* ======================================================
   SWIPE TAB BUKU SURAT
   Swipe kiri  → tab berikutnya
   Swipe kanan → tab sebelumnya
====================================================== */
function smartofficeInitBukuSuratTabSwipe(){

    /* ==================================================
       JIKA SUDAH TERPASANG
       LEPAS DULU
    ================================================== */
    if(
        typeof smartofficeBukuSuratSwipeCleanup ===
        "function"
    ){
        smartofficeBukuSuratSwipeCleanup();
        smartofficeBukuSuratSwipeCleanup = null;
    }

    const tabSuratMasuk =
        document.getElementById(
            "smartofficeTabSuratMasuk"
        );

    const tabSuratKeluar =
        document.getElementById(
            "smartofficeTabSuratKeluar"
        );

    const tabKodeSurat =
        document.getElementById(
            "smartofficeTabKodeSurat"
        );

    const suratMasukContent =
        document.getElementById(
            "smartofficeSuratMasukContent"
        );

    const suratKeluarContent =
        document.getElementById(
            "smartofficeSuratKeluarContent"
        );

    const kodeSuratContent =
        document.getElementById(
            "smartofficeKodeSuratContent"
        );
    if(
        !tabSuratMasuk ||
        !tabSuratKeluar ||
        !tabKodeSurat ||
        !suratMasukContent ||
        !suratKeluarContent ||
        !kodeSuratContent
    ){
        return;
    }

    let touchStartX = 0;
    let touchStartY = 0;

    const MIN_SWIPE_DISTANCE = 60;

    function handleTouchStart(event){
        const touch =
            event.changedTouches?.[0];
        if(!touch){
            return;
        }

        touchStartX =
            touch.clientX;

        touchStartY =
            touch.clientY;
    }

    function handleTouchEnd(event){
        const touch =
            event.changedTouches?.[0];

        if(!touch){
            return;
        }

        const touchEndX =
            touch.clientX;

        const touchEndY =
            touch.clientY;

        const deltaX =
            touchEndX - touchStartX;

        const deltaY =
            touchEndY - touchStartY;

        /* =========================
           ABAIKAN SWIPE VERTIKAL
        ========================= */
        if(
            Math.abs(deltaY) >
            Math.abs(deltaX)
        ){
            return;
        }

        /* =========================
           SWIPE TERLALU PENDEK
        ========================= */
        if(
            Math.abs(deltaX) <
            MIN_SWIPE_DISTANCE
        ){
            return;
        }

        /* ==================================================
           SWIPE KIRI
        ================================================== */
        if(deltaX < 0){

            /* SURAT MASUK → SURAT KELUAR */
            if(
                tabSuratMasuk.classList.contains(
                    "active"
                )
            ){
                tabSuratKeluar.click();
                return;
            }

            /* SURAT KELUAR → KODE SURAT */
            if(
                tabSuratKeluar.classList.contains(
                    "active"
                )
            ){
                tabKodeSurat.click();
                return;
            }

            return;
        }

        /* ==================================================
           SWIPE KANAN
        ================================================== */
        if(deltaX > 0){

            /* KODE SURAT → SURAT KELUAR */
            if(
                tabKodeSurat.classList.contains(
                    "active"
                )
            ){
                tabSuratKeluar.click();
                return;
            }

            /* SURAT KELUAR → SURAT MASUK */
            if(
                tabSuratKeluar.classList.contains(
                    "active"
                )
            ){
                tabSuratMasuk.click();
                return;
            }

            return;
        }
    }

    /* ==================================================
       PASANG LISTENER
    ================================================== */
    suratMasukContent.addEventListener(
        "touchstart",
        handleTouchStart,
        { passive:true }
    );

    suratMasukContent.addEventListener(
        "touchend",
        handleTouchEnd,
        { passive:true }
    );

    suratKeluarContent.addEventListener(
        "touchstart",
        handleTouchStart,
        { passive:true }
    );

    suratKeluarContent.addEventListener(
        "touchend",
        handleTouchEnd,
        { passive:true }
    );

    kodeSuratContent.addEventListener(
        "touchstart",
        handleTouchStart,
        { passive:true }
    );

    kodeSuratContent.addEventListener(
        "touchend",
        handleTouchEnd,
        { passive:true }
    );

    /* ==================================================
       SIMPAN CLEANUP FUNCTION
    ================================================== */
    smartofficeBukuSuratSwipeCleanup =
        function(){
            suratMasukContent.removeEventListener(
                "touchstart",
                handleTouchStart
            );

            suratMasukContent.removeEventListener(
                "touchend",
                handleTouchEnd
            );

            suratKeluarContent.removeEventListener(
                "touchstart",
                handleTouchStart
            );

            suratKeluarContent.removeEventListener(
                "touchend",
                handleTouchEnd
            );

            kodeSuratContent.removeEventListener(
                "touchstart",
                handleTouchStart
            );

            kodeSuratContent.removeEventListener(
                "touchend",
                handleTouchEnd
            );
        };
}



/* ============================================================================
   SURAT MASUK
============================================================================ */

/* ======================================================
   LOAD DATA SURAT MASUK
====================================================== */
async function smartofficeLoadDataSuratMasuk(
    pageInstance =
        smartofficeBukuSuratPageInstance
){
    try{
        /* =========================
           SIMPAN FILTER AKTIF
        ========================= */
        const bulanFilter =
            document.getElementById(
                "smartofficeSuratMasukFilterBulan"
            );

        const filterBulanAktif =
            bulanFilter?.value || "";

        /* =========================
           LOADING CARD CONTENT
        ========================= */
        const container =
            document.getElementById(
                "smartofficeSuratMasukList"
            );

        if(container){
            container.innerHTML = `
                <div class="
                    smartoffice-loading
                ">
                    <div class="
                        smartoffice-loading-spinner
                    "></div>

                    <div class="
                        smartoffice-loading-text
                    ">
                        Memuat data Surat Masuk...
                    </div>
                </div>
            `;
        }

        /* =========================
           QUERY FIRESTORE
           PAKAI FILTER AKTIF
        ========================= */
        let bulan;
        let tahun;

        if(filterBulanAktif){
            const parts =
                filterBulanAktif.split("-");

            tahun =
                Number(parts[0]);

            bulan =
                Number(parts[1]);
        }
        else{
            const sekarang =
                new Date();

            bulan =
                sekarang.getMonth() + 1;

            tahun =
                sekarang.getFullYear();
        }

        const res =
            await smartofficeGetSuratMasukFirestore(
                bulan,
                tahun
            );

        /* =========================
           CEK STALE
        ========================= */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        suratMasukAllData =
            res || [];

        suratMasukViewData =
            [
                ...suratMasukAllData
            ];

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* =========================
           RESET VIEW STATE
        ========================= */
        resetSuratMasukViewState();

        /* =========================
           INIT FILTER
        ========================= */
        initFilterSuratMasuk();

        /* =========================
           INIT BULAN
        ========================= */
        initBulanAgendaMasuk();

        /* ==================================================
           KEMBALIKAN FILTER BULAN/YANG SEDANG AKTIF
           AGAR TIDAK KEMBALI KE BULAN BERJALAN
        ================================================== */
        if(filterBulanAktif){
            const bulanFilterSetelahInit =
                document.getElementById(
                    "smartofficeSuratMasukFilterBulan"
                );

            if(bulanFilterSetelahInit){
                bulanFilterSetelahInit.value =
                    filterBulanAktif;
            }
        }

        /* =========================
           RENDER HASIL
        ========================= */
        applyFilterMasuk();

        suratMasukLoaded =
            true;
    }
    catch(error){
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Load Data Surat Masuk Error:",
            error
        );

        smartofficeShowToast(
            "Gagal memuat data Surat Masuk",
            "error"
        );
    }
}


/* ======================================================
   AKSES SURAT MASUK
====================================================== */
function smartofficeInitAksesSuratMasuk(){

    const sessionData =
        smartofficeGetSession();

    const role =
        String(
            sessionData?.role || ""
        )
        .trim()
        .toUpperCase();

    const canManage =
        [
            "ADMIN",
            "PJ",
            "KAPUS",
            "SUPERADMIN",
            "ADUM"
        ].includes(
            role
        );

    /* ==================================================
       TOMBOL TAMBAH
    ================================================== */   
    const tambahButton =
        document.getElementById(
            "smartofficeSuratMasukTambahButton"
        );
    if(
        tambahButton
    ){
        tambahButton.style.display =
            canManage
                ? ""
                : "none";

        /* HINDARI EVENT DOBEL */
        if(
            tambahButton
        ){
            tambahButton.style.display =
                canManage
                    ? ""
                    : "none";

            /* REMOVE HANDLER LAMA JIKA ADA */
            if(
                smartofficeBukuSuratTambahHandler
            ){
                tambahButton.removeEventListener(
                    "click",
                    smartofficeBukuSuratTambahHandler
                );
            }

            /* BUAT HANDLER BARU */
            smartofficeBukuSuratTambahHandler =
                function(){
                    smartofficeRenderFormSuratMasuk();

                    const modal =
                        document.getElementById(
                            "smartofficeSuratMasukFormModal"
                        );

                    if(modal){
                        modal.style.display =
                            "flex";
                    }
                };

            tambahButton.addEventListener(
                "click",
                smartofficeBukuSuratTambahHandler
            );
        }
    }
}


/* ======================================================
   RESET VIEW STATE SURAT MASUK
====================================================== */
function resetSuratMasukViewState(){

    /* RESET TANGGAL */
    const tanggal =
        document.getElementById(
            "smartofficeSuratMasukFilterTanggal"
        );
    if(
        tanggal
    ){
        tanggal.value = "";
    }

    /* RESET SEARCH */
    const search =
        document.getElementById(
            "smartofficeSuratMasukFilterSearch"
        );
    if(
        search
    ){
        search.value = "";
    }

    /* RESET DATA VIEW */
    suratMasukViewData =
        [
            ...suratMasukAllData
        ];
}


/* ======================================================
   INIT REFRESH BUTTON BUKU SURAT
====================================================== */
function smartofficeInitBukuSuratRefreshButton(){

    const button =
        document.getElementById(
            "smartofficeBukuSuratRefreshButton"
        );
    if(
        !button ||
        smartofficeBukuSuratRefreshHandler
    ){
        return;
    }

    smartofficeBukuSuratRefreshHandler =
        async function(){
            if(button.disabled){
                return;
            }

            const pageInstance =
                smartofficeBukuSuratPageInstance;

            button.disabled = true;

            try{
                const tabSuratMasuk =
                    document.getElementById(
                        "smartofficeTabSuratMasuk"
                    );

                const tabSuratKeluar =
                    document.getElementById(
                        "smartofficeTabSuratKeluar"
                    );

                if(
                    tabSuratMasuk &&
                    tabSuratMasuk.classList.contains("active")
                ){
                    await smartofficeLoadDataSuratMasuk(
                        pageInstance
                    );
                }
                else if(
                    tabSuratKeluar &&
                    tabSuratKeluar.classList.contains("active")
                ){

                    const tanggal =
                        document.getElementById(
                            "smartofficeSuratKeluarFilterTanggal"
                        );

                    const bulan =
                        document.getElementById(
                            "smartofficeSuratKeluarFilterBulan"
                        );

                    const search =
                        document.getElementById(
                            "smartofficeSuratKeluarFilterSearch"
                        );

                    const status =
                        document.getElementById(
                            "smartofficeSuratKeluarFilterStatus"
                        );

                    /*RESET KE TANGGAL HARI INI
                    if(tanggal){

                        const sekarang = new Date();

                        const yyyy =
                            sekarang.getFullYear();

                        const mm =
                            String(
                                sekarang.getMonth() + 1
                            ).padStart(2, "0");

                        const dd =
                            String(
                                sekarang.getDate()
                            ).padStart(2, "0");

                        tanggal.value =
                            `${yyyy}-${mm}-${dd}`;
                    }

                    // CLEAR FILTER LAIN
                    if(bulan) bulan.value = "";
                    if(search) search.value = "";
                    if(status) status.value = "";*/

                    await loadDataSuratKeluar(
                        pageInstance
                    );
                }
            }
            catch(error){
                if(
                    pageInstance !==
                    smartofficeBukuSuratPageInstance
                ){
                    return;
                }

                console.error(
                    "Refresh Buku Surat Error:",
                    error
                );

                smartofficeShowToast(
                    error.message ||
                    "Gagal memperbarui Buku Surat.",
                    "error"
                );
            }
            finally{
                if(
                    pageInstance ===
                    smartofficeBukuSuratPageInstance
                ){
                    button.disabled = false;
                }
            }
        };

    button.addEventListener(
        "click",
        smartofficeBukuSuratRefreshHandler
    );
}


/* ======================================================
   FILTER UTAMA SURAT MASUK
====================================================== */
function applyFilterMasuk(){

    const tanggal =
        document.getElementById(
            "smartofficeSuratMasukFilterTanggal"
        )?.value;

    const search =
        document.getElementById(
            "smartofficeSuratMasukFilterSearch"
        )?.value
            .toLowerCase()
            .trim();

    const bulan =
        document.getElementById(
            "smartofficeSuratMasukFilterBulan"
        )?.value;

    suratMasukViewData =
        suratMasukAllData.filter(
            r => {

                /* =========================
                   FILTER BULAN
                ========================== */
                if(
                    bulan
                ){
                    if(
                        !r.tglTerima
                    ){
                        return false;
                    }

                    const d =
                        new Date(
                            parseTanggalMasuk(
                                r.tglTerima
                            )
                        );
                    if(
                        isNaN(d)
                    ){
                        return false;
                    }

                    const key =
                        `${d.getFullYear()}-${String(
                            d.getMonth() + 1
                        ).padStart(2, "0")}`;

                    if(
                        key !== bulan
                    ){
                        return false;
                    }
                }

                /* =========================
                   FILTER TANGGAL
                ========================== */
                if(
                    tanggal
                ){
                    const d =
                        new Date(
                            parseTanggalMasuk(
                                r.tglTerima
                            )
                        );

                    const target =
                        new Date(
                            tanggal
                        );
                    if(
                        isNaN(d) ||
                        d.toDateString()
                            !== target.toDateString()
                    ){
                        return false;
                    }
                }

                /* =========================
                   SEARCH
                ========================== */
                if(
                    search &&
                    !`${r.nomorSurat || ""} ${
                        r.pengirim || ""
                    } ${
                        r.perihal || ""
                    }`
                        .toLowerCase()
                        .includes(search)
                ){
                    return false;
                }

                return true;
            }
        );

    smartofficeRenderSuratMasuk(
        suratMasukViewData
    );
}


/* ======================================================
   INIT FILTER SURAT MASUK
====================================================== */
function initFilterSuratMasuk(){

    const tanggal =
        document.getElementById(
            "smartofficeSuratMasukFilterTanggal"
        );

    const search =
        document.getElementById(
            "smartofficeSuratMasukFilterSearch"
        );

    const bulan =
        document.getElementById(
            "smartofficeSuratMasukFilterBulan"
        );

    /* ==================================================
       DEFAULT BULAN SAAT HALAMAN DIBUKA
    ================================================== */
    if(tanggal){
        tanggal.value = "";
    }

    if(bulan && !bulan.value){
        const today =
            new Date();

        bulan.value =
            `${today.getFullYear()}-${
                String(
                    today.getMonth() + 1
                ).padStart(2, "0")
            }`;
    }

    /* ==================================================
       EVENT TANGGAL
    ================================================== */
    if(tanggal){
        smartofficeBukuSuratTanggalHandler =
            function(){
                if(bulan){
                    bulan.value =
                        "";
                }

                applyFilterMasuk();
            };

        tanggal.addEventListener(
            "change",
            smartofficeBukuSuratTanggalHandler
        );
    }

    /* ==================================================
       EVENT BULAN
    ================================================== */
    if(bulan){
        smartofficeBukuSuratBulanHandler =
            async function(){
                if(!bulan.value){
                    return;
                }

                if(tanggal){
                    tanggal.value = "";
                }

                /* =========================
                PARSE VALUE BULAN
                FORMAT: yyyy-MM
                ========================= */
                const parts =
                    bulan.value.split("-");

                const tahun =
                    Number(parts[0]);

                const bulanNumber =
                    Number(parts[1]);

                if(
                    !tahun ||
                    !bulanNumber
                ){
                    console.error(
                        "Format bulan tidak valid:",
                        bulan.value
                    );
                    return;
                }

                try{
                    const container =
                        document.getElementById(
                            "smartofficeSuratMasukList"
                        );
                    if(container){
                        container.innerHTML = `
                            <div class="
                                smartoffice-loading
                            ">
                                <div class="
                                    smartoffice-loading-spinner
                                "></div>

                                <div class="
                                    smartoffice-loading-text
                                ">
                                    Memuat data Surat Masuk...
                                </div>
                            </div>
                        `;
                    }

                    console.log(
                        "QUERY SURAT MASUK:",
                        bulanNumber,
                        tahun
                    );

                    const res =
                        await smartofficeGetSuratMasukFirestore(
                            bulanNumber,
                            tahun
                        );

                    suratMasukAllData =
                        Array.isArray(res)
                            ? res
                            : [];

                    suratMasukViewData =
                        [
                            ...suratMasukAllData
                        ];
                    applyFilterMasuk();
                }
                catch(error){
                    console.error(
                        "Load Surat Masuk Firestore Error:",
                        error
                    );

                    smartofficeShowToast(
                        "Gagal memuat data Surat Masuk",
                        "error"
                    );
                }
            };

        bulan.addEventListener(
            "change",
            smartofficeBukuSuratBulanHandler
        );
    }

    /* ==================================================
       EVENT SEARCH
    ================================================== */
    if(search){
        smartofficeBukuSuratSearchHandler =
            function(){
                applyFilterMasuk();
            };

        search.addEventListener(
            "input",
            smartofficeBukuSuratSearchHandler
        );
    }

    /* ==================================================
       EVENT RESET
    ================================================== */
    const resetButton =
        document.getElementById(
            "smartofficeSuratMasukResetButton"
        );

    if(resetButton){

        if(
            smartofficeBukuSuratResetMasukHandler
        ){
            resetButton.removeEventListener(
                "click",
                smartofficeBukuSuratResetMasukHandler
            );
        }

        smartofficeBukuSuratResetMasukHandler =
            async function(){

                const tanggal =
                    document.getElementById(
                        "smartofficeSuratMasukFilterTanggal"
                    );

                const bulan =
                    document.getElementById(
                        "smartofficeSuratMasukFilterBulan"
                    );

                const search =
                    document.getElementById(
                        "smartofficeSuratMasukFilterSearch"
                    );

                if(tanggal){
                    tanggal.value = "";
                }

                if(search){
                    search.value = "";
                }

                const today = new Date();

                if(bulan){
                    bulan.value =
                        `${today.getFullYear()}-${
                            String(
                                today.getMonth() + 1
                            ).padStart(2, "0")
                        }`;
                }

                await smartofficeLoadDataSuratMasuk(
                    smartofficeBukuSuratPageInstance
                );
            };

        resetButton.addEventListener(
            "click",
            smartofficeBukuSuratResetMasukHandler
        );

        /* ==================================================
        EVENT PRINT
        ================================================== */
        const printButton =
            document.getElementById(
                "smartofficeSuratMasukPrintButton"
            );
        if(printButton){
            smartofficeSuratMasukPrintHandler =
                function(){
                    smartofficePrintSuratMasuk();
                };

            printButton.addEventListener(
                "click",
                smartofficeSuratMasukPrintHandler
            );
        }
    }
}


/* ======================================================
   INIT DROPDOWN BULAN AGENDA SURAT MASUK
   DEFAULT = BULAN BERJALAN
====================================================== */
function initBulanAgendaMasuk(){

    const select =
        document.getElementById(
            "smartofficeSuratMasukFilterBulan"
        );

    if(!select){
        return;
    }

    const today =
        new Date();

    const tahun =
        today.getFullYear();

    const bulanSekarang =
        today.getMonth() + 1;

    select.innerHTML = `
        <option value="">
            Pilih Bulan
        </option>
    `;

    for(
        let bulan = 1;
        bulan <= 12;
        bulan++
    ){

        const option =
            document.createElement(
                "option"
            );

        option.value =
            `${tahun}-${String(
                bulan
            ).padStart(2,"0")}`;

        option.textContent =
            formatBulanIndonesia(
                option.value
            );

        select.appendChild(
            option
        );
    }

    /* =========================
       DEFAULT BULAN BERJALAN
    ========================= */
    select.value =
        `${tahun}-${String(
            bulanSekarang
        ).padStart(2,"0")}`;
}


/* ======================================================
   PRINT SURAT MASUK
====================================================== */
async function smartofficePrintSuratMasuk(){

    if(smartofficeSuratMasukPrintInProgress){
        return;
    }

    smartofficeSuratMasukPrintInProgress = true;

    const data =
        suratMasukViewData || [];

    /* =========================
       VALIDASI DATA
    ========================= */
    if(!data.length){
        smartofficeShowToast(
            "Tidak ada data untuk dicetak.",
            "error"
        );

        return;
    }

    smartofficeShowGlobalLoading(
        "Menyiapkan laporan Surat Masuk..."
    );

    try{
        /* =========================
           GET KAPUS DARI FIRESTORE
        ========================= */
        const response =
            await smartofficeGetKapusFromFirestore();

        if(
            !response ||
            !response.success
        ){
            throw new Error(
                response?.message ||
                "Gagal mengambil data Kepala Puskesmas."
            );
        }

        const kapus =
            response.data || {};

        /* =========================
           PERIODE
        ========================= */
        const tanggal =
            document.getElementById(
                "smartofficeSuratMasukFilterTanggal"
            )?.value || "";

        const bulan =
            document.getElementById(
                "smartofficeSuratMasukFilterBulan"
            )?.value || "";

        let periode =
            "Semua Data";

        if(tanggal){
            periode =
                `Tanggal ${tanggal}`;
        }
        else if(bulan){
            const bulanSelect =
                document.getElementById(
                    "smartofficeSuratMasukFilterBulan"
                );

            periode =
                bulanSelect
                    ?.options[
                        bulanSelect.selectedIndex
                    ]
                    ?.text ||
                bulan;
        }

        /* =========================
           GENERATE LAPORAN
        ========================= */
        const laporanHtml =
            smartofficeGenerateLaporanSuratMasuk(
                data,
                kapus,
                periode
            );

        /* =========================
           OPEN PRINT
        ========================= */
        const win =
            window.open(
                "",
                "_blank"
            );
        if(!win){
            throw new Error(
                "Popup diblokir browser."
            );
        }
        win.document.open();
        win.document.write(
            laporanHtml
        );

        win.document.close();
    }
    catch(error){
        console.error(
            "PRINT SURAT MASUK ERROR:",
            error
        );

        smartofficeShowToast(
            error.message ||
            "Gagal menyiapkan laporan Surat Masuk.",
            "error"
        );

    }
    finally{
        smartofficeHideGlobalLoading();
        smartofficeSuratMasukPrintInProgress = false;
    }
}

/* ======================================================
   PARSE TANGGAL SURAT MASUK
   FORMAT BACKEND: dd-MM-yyyy
====================================================== */
function parseTanggalMasuk(value){
    if(!value){
        return null;
    }

    const parts =
        String(value).split("-");
    if(parts.length !== 3){
        return null;
    }

    const day =
        Number(parts[0]);

    const month =
        Number(parts[1]) - 1;

    const year =
        Number(parts[2]);

    const date =
        new Date(
            year,
            month,
            day
        );
    if(
        isNaN(date.getTime())
    ){
        return null;
    }

    return date;
}


/* ======================================================
   FORMAT BULAN INDONESIA (CLIENT)
   input : "yyyy-MM"
   output: "Januari 2026"
====================================================== */
function formatBulanIndonesia(bulan){
    if(
        !bulan
    ){
        return "";
    }

    const [
        y,
        m
    ] =
        bulan.split("-");

    const d =
        new Date(
            Number(y),
            Number(m) - 1,
            1
        );

    return d.toLocaleString(
        "id-ID",
        {
            month: "long",
            year: "numeric"
        }
    );
}


/* ======================================================
   RENDER SURAT MASUK
   SMART OFFICE — CARD LIST
====================================================== */
function smartofficeRenderSuratMasuk(
    data
){

    /* ==================================================
       CONTAINER
    ================================================== */
    const container =
        document.getElementById(
            "smartofficeSuratMasukList"
        );
    if(
        !container
    ){
        return;
    }

    /* ======================================================
       ROLE USER
    ====================================================== */
    const sessionData =
        smartofficeGetSession();

    const role =
        String(sessionData?.role || "")
            .trim()
            .toUpperCase();

    // Semua role dapat melihat Surat Masuk.
    const canView = true;

    const canManage =
        [
            "ADMIN",
            "PJ",
            "KAPUS",
            "SUPERADMIN",
            "ADUM"
        ].includes(role);       

    /* ==================================================
       EMPTY STATE
    ================================================== */
    if(
        !Array.isArray(data) ||
        data.length === 0
    ){
        container.innerHTML =
        `
        <div
            class="
                smartoffice-suratmasuk-empty
            "
        >
            <div
                class="
                    smartoffice-suratmasuk-empty-icon
                "
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <rect
                        x="3"
                        y="5"
                        width="18"
                        height="14"
                        rx="2"
                    />

                    <polyline
                        points="
                            3 7
                            12 13
                            21 7
                        "
                    />
                </svg>
            </div>

            <strong>
                Tidak ada surat masuk
            </strong>

            <span>
                Belum terdapat surat masuk
                yang sesuai dengan filter.
            </span>
        </div>
        `;

        return;
    }

    /* ==================================================
       HTML
    ================================================== */
    let html = "";

    /* ==================================================
       LOOP DATA
    ================================================== */
    data.forEach(
        function(item){

            /* ==========================================
               STATUS
            ========================================== */
            const status =
                item.status ||
                "DRAFT";

            let statusClass =
                "draft";

            let statusText =
                "Draft";
            if(
                status === "LOCK"
            ){
                statusClass =
                    "locked";

                statusText =
                    "Terkunci";
            }

            /* ======================================================
               ACTION
            ====================================================== */
            let actionHtml = "";

            /* FILE */
            if(
                canView &&
                item.file
            ){
                actionHtml += `
                    <button
                        type="button"
                        class="
                            smartoffice-suratmasuk-action
                        "
                        onclick="
                            smartofficeOpenPreviewDokumen(
                                '${smartofficeGetDriveFileId(item.file)}',
                                'Surat Masuk'
                            )
                        "
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <path
                                d="
                                    M3 6
                                    a2 2 0 0 1 2-2
                                    h5
                                    l2 2
                                    h7
                                    a2 2 0 0 1 2 2
                                    v10
                                    a2 2 0 0 1-2 2
                                    H5
                                    a2 2 0 0 1-2-2
                                    Z
                                "
                            />

                            <path
                                d="
                                    M3 10
                                    h18
                                "
                            />
                        </svg>

                        <span>
                            Lihat Surat
                        </span>
                    </button>
                `;
            }

            /* EDIT DRAFT */
            if(
                canManage &&
                status !== "LOCK"
            ){
                actionHtml += `
                    <button
                        type="button"
                        class="
                            smartoffice-suratmasuk-action
                            edit
                        "
                        onclick="
                            openEditModalMasuk(
                                ${item.rowIndex}
                            )
                        "
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <path
                                d="
                                    M14 2H6
                                    a2 2 0 0 0-2 2v16
                                    a2 2 0 0 0 2 2h12
                                    a2 2 0 0 0 2-2V8z
                                "
                            />

                            <polyline
                                points="
                                    14 2
                                    14 8
                                    20 8
                                "
                            />

                            <path
                                d="
                                    M12 18h-1l-1-1
                                    6-6 2 2-6 6z
                                "
                            />
                        </svg>

                        <span>
                            Ubah Isi Penomoran
                        </span>
                    </button>
                `;
            }

            /* BUKA LOCK */
            if(
                ["ADMIN", "SUPERADMIN"].includes(role) &&
                status === "LOCK"
            ){
                actionHtml += `
                    <button
                        type="button"
                        class="
                            smartoffice-suratmasuk-action
                            unlock
                        "
                        onclick="
                            smartofficeBukaLockSuratMasukUI(
                                ${item.rowIndex}
                            )
                        "
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <rect
                                x="5"
                                y="11"
                                width="14"
                                height="10"
                                rx="2"
                            />

                            <path
                                d="
                                    M8 11V7
                                    a4 4 0 0 1 8 0
                                    v1
                                "
                            />
                        </svg>

                        <span>
                            Buka Lock
                        </span>
                    </button>
                `;
            }

            /* DELETE SURAT MASUK */
            if(
                ["ADMIN", "SUPERADMIN"].includes(role)
            ){
                actionHtml += `
                    <button
                        type="button"
                        class="
                            smartoffice-suratmasuk-action
                            delete
                        "
                        onclick="
                            smartofficeDeleteSuratMasukUI(
                                ${item.rowIndex}
                            )
                        "
                        title="Hapus Surat"
                        aria-label="Hapus Surat"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <polyline
                                points="3 6 5 6 21 6"
                            ></polyline>

                            <path
                                d="
                                    M8 6V4
                                    a1 1 0 0 1 1-1
                                    h6
                                    a1 1 0 0 1 1 1
                                    v2
                                "
                            ></path>

                            <path
                                d="
                                    M19 6v14
                                    a1 1 0 0 1-1 1
                                    H6
                                    a1 1 0 0 1-1-1
                                    V6
                                "
                            ></path>

                            <line
                                x1="10"
                                y1="11"
                                x2="10"
                                y2="17"
                            ></line>

                            <line
                                x1="14"
                                y1="11"
                                x2="14"
                                y2="17"
                            ></line>
                        </svg>
                    </button>
                `;
            }

            /* ==========================================
               RENDER CARD
            ========================================== */
            html +=
            `
            <article
                class="
                    smartoffice-suratmasuk-card
                    ${statusClass}
                "
            >

                <!-- ==================================
                    TOP
                ================================== -->
                <div
                    class="
                        smartoffice-suratmasuk-top
                    "
                >
                    <!-- ICON -->
                    <div
                        class="
                            smartoffice-suratmasuk-icon
                        "
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <rect
                                x="3"
                                y="5"
                                width="18"
                                height="14"
                                rx="2"
                            />

                            <polyline
                                points="
                                    3 7
                                    12 13
                                    21 7
                                "
                            />
                        </svg>
                    </div>

                    <!-- DOCUMENT -->
                    <div
                        class="
                            smartoffice-suratmasuk-document
                        "
                    >
                        <!-- NOMOR AGENDA -->
                        <strong
                            class="
                                smartoffice-suratmasuk-name
                            "
                        >
                            ${item.nomorAgenda || "-"}
                        </strong>

                        <!-- TANGGAL TERIMA -->
                        <span
                            class="
                                smartoffice-suratmasuk-file
                            "
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <rect
                                    x="3"
                                    y="4"
                                    width="18"
                                    height="17"
                                    rx="2"
                                />

                                <line
                                    x1="8"
                                    y1="2"
                                    x2="8"
                                    y2="6"
                                />

                                <line
                                    x1="16"
                                    y1="2"
                                    x2="16"
                                    y2="6"
                                />

                                <line
                                    x1="3"
                                    y1="10"
                                    x2="21"
                                    y2="10"
                                />
                            </svg>
                            ${item.tglTerima || "-"}
                        </span>
                    </div>

                    <!-- STATUS -->
                    <div
                        class="
                            smartoffice-suratmasuk-status
                            ${statusClass}
                        "
                    >
                        <div
                            class="
                                smartoffice-suratmasuk-status-title
                            "
                        >
                            <span
                                class="
                                    smartoffice-suratmasuk-status-dot
                                "
                            ></span>

                            <strong>
                                ${statusText}
                            </strong>
                        </div>
                    </div>
                </div>

                <!-- ==================================
                    INFORMATION
                ================================== -->
                <div
                    class="
                        smartoffice-suratmasuk-information
                    "
                >                                  
                    <!-- NOMOR SURAT -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Nomor Surat
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                            "
                        >
                            ${item.nomorSurat || "-"}
                        </strong>
                    </div>

                    <!-- TANGGAL SURAT -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Tanggal Surat
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                            "
                        >
                            ${item.tglSurat || "-"}
                        </strong>
                    </div>

                    <!-- PENGIRIM -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Pengirim
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                            "
                        >
                            ${item.pengirim || "-"}
                        </strong>
                    </div>

                    <!-- SIFAT -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Sifat Surat
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                            "
                        >
                            ${item.sifat || "-"}
                        </strong>
                    </div>

                    <!-- PERIHAL -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                            full
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Perihal
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                                note
                            "
                        >
                            ${item.perihal || "-"}
                        </strong>
                    </div>

                    <!-- DISPOSISI -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                            smartoffice-suratmasuk-disposisi
                            full
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Disposisi
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                                note
                            "
                        >
                            ${
                                item.disposisi
                                    ? String(item.disposisi)
                                        .split(";")
                                        .map(nama => nama.trim())
                                        .filter(Boolean)
                                        .join(" · ")
                                    : "-"
                            }
                        </strong>
                    </div>

                    <!-- CATATAN DISPOSISI -->
                    <div
                        class="
                            smartoffice-suratmasuk-meta
                            smartoffice-suratmasuk-catatan-disposisi
                            full
                        "
                    >
                        <span
                            class="
                                smartoffice-suratmasuk-meta-label
                            "
                        >
                            Catatan Disposisi
                        </span>

                        <strong
                            class="
                                smartoffice-suratmasuk-meta-value
                                note
                            "
                        >
                            ${item.catatanDisposisi || "-"}
                        </strong>
                    </div>
                </div>

                <!-- ==================================
                    ACTION
                ================================== -->
                ${
                    actionHtml
                    ?
                    `
                    <div
                        class="
                            smartoffice-suratmasuk-actions
                        "
                    >
                        ${actionHtml}
                    </div>
                    `
                    :
                    ""
                }
            </article>
            `;
        }
    );

    /* ==================================================
       RENDER LIST
    ================================================== */
    container.innerHTML =
    `
    <div
        class="
            smartoffice-suratmasuk-list
        "
    >
        ${html}
    </div>
    `;
}


/* ======================================================
   BUKA LOCK SURAT MASUK
====================================================== */
async function smartofficeBukaLockSuratMasukUI(
    rowIndex
){
    const sessionData =
        smartofficeGetSession();
    if(!sessionData){
        smartofficeShowToast(
            "Session pengguna tidak ditemukan.",
            "error"
        );

        return;
    }

    /* ==================================================
       SIMPAN FILTER AKTIF
    ================================================== */
    const filterTanggal =
        document.getElementById(
            "smartofficeSuratMasukFilterTanggal"
        )?.value || "";

    const filterSearch =
        document.getElementById(
            "smartofficeSuratMasukFilterSearch"
        )?.value || "";

    const filterBulan =
        document.getElementById(
            "smartofficeSuratMasukFilterBulan"
        )?.value || "";

    /* ==================================================
       BUKA MODAL KONFIRMASI
    ================================================== */
    smartofficeOpenBukaLockSuratMasukModal(
        rowIndex,
        filterTanggal,
        filterSearch,
        filterBulan,
        sessionData
    );
}


/* ======================================================
   MODAL KONFIRMASI BUKA LOCK
====================================================== */
function smartofficeOpenBukaLockSuratMasukModal(
    rowIndex,
    filterTanggal,
    filterSearch,
    filterBulan,
    sessionData
){
    const modal =
        document.getElementById(
            "smartofficeSuratMasukLockModal"
        );
    if(!modal){
        return;
    }

    modal.dataset.rowIndex =
        rowIndex;

    modal.dataset.filterTanggal =
        filterTanggal;

    modal.dataset.filterSearch =
        filterSearch;

    modal.dataset.filterBulan =
        filterBulan;

    modal.dataset.nip =
        sessionData.nip || "";

    modal.dataset.role =
        sessionData.role || "";

    modal.classList.add(
        "is-visible"
    );
}


/* ======================================================
   TUTUP MODAL
====================================================== */
function smartofficeCloseBukaLockSuratMasukModal(){
    const modal =
        document.getElementById(
            "smartofficeSuratMasukLockModal"
        );
    if(modal){
        modal.classList.remove(
            "is-visible"
        );
    }
}


/* ======================================================
   KONFIRMASI BUKA LOCK SURAT MASUK
   LIFECYCLE SAFE
====================================================== */
async function smartofficeConfirmBukaLockSuratMasuk(){

    const modal =
        document.getElementById(
            "smartofficeSuratMasukLockModal"
        );
    if(!modal){
        return;
    }

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    const rowIndex =
        Number(
            modal.dataset.rowIndex
        );

    const filterTanggal =
        modal.dataset.filterTanggal || "";

    const filterSearch =
        modal.dataset.filterSearch || "";

    const filterBulan =
        modal.dataset.filterBulan || "";

    const nip =
        modal.dataset.nip || "";

    const role =
        modal.dataset.role || "";

    smartofficeCloseBukaLockSuratMasukModal();
    smartofficeShowGlobalLoading(
        "Membuka lock Surat Masuk..."
    );

    try{
        await smartofficeBukaLockSuratMasuk(
            rowIndex,
            nip,
            role
        );

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        await smartofficeLoadDataSuratMasuk(
            pageInstance
        );

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        const tanggal =
            document.getElementById(
                "smartofficeSuratMasukFilterTanggal"
            );

        const search =
            document.getElementById(
                "smartofficeSuratMasukFilterSearch"
            );

        const bulan =
            document.getElementById(
                "smartofficeSuratMasukFilterBulan"
            );

        if(tanggal){
            tanggal.value =
                filterTanggal;
        }

        if(search){
            search.value =
                filterSearch;
        }

        if(bulan){
            bulan.value =
                filterBulan;
        }

        applyFilterMasuk();
        smartofficeShowToast(
            "Surat Masuk berhasil dibuka menjadi DRAFT.",
            "success"
        );
    }
    catch(error){
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Buka Lock Surat Masuk Error:",
            error
        );

        smartofficeShowToast(
            error.message ||
            "Gagal membuka lock Surat Masuk.",
            "error"
        );
    }
    finally{
        smartofficeHideGlobalLoading();
    }
}


/* ======================================================
   TUTUP FORM SURAT MASUK
====================================================== */
function smartofficeCloseFormSuratMasuk(){
    const modal =
        document.getElementById(
            "smartofficeSuratMasukFormModal"
        );
    if(modal){
        modal.style.display =
            "none";
    }
}


/* ======================================================
   RENDER FORM SURAT MASUK
====================================================== */
async function smartofficeRenderFormSuratMasuk(
    data = null
){
    const body =
        document.getElementById(
            "smartofficeSuratMasukFormBody"
        );
    if(!body){
        return;
    }

    const isEdit =
        !!data;

    const title =
        document.querySelector(
            ".smartoffice-suratmasuk-form-title"
        );
    if(title){
        title.textContent =
            isEdit
                ? "Edit Surat Masuk"
                : "Tambah Surat Masuk";
    }

    /* ===============================
       ROW INDEX EDIT
    =============================== */
    smartofficeSuratMasukEditRowIndex =
        data?.rowIndex || null;

    /* ==================================================
       CLOSE MODAL
    ================================================== */
    const closeButton =
        document.getElementById(
            "smartofficeSuratMasukFormClose"
        );
    if(closeButton){
        closeButton.onclick =
            function(){
                smartofficeCloseFormSuratMasuk();
            };
    }

    /* ===============================
       FORMAT TANGGAL INPUT DATE
    =============================== */
    const tanggalTerima =
        parseTanggalMasuk(
            data?.tglTerima
        );

    const tanggalSurat =
        parseTanggalMasuk(
            data?.tglSurat
        );

    const tglTerimaInput =
        tanggalTerima
            ? [
                tanggalTerima.getFullYear(),
                String(
                    tanggalTerima.getMonth() + 1
                ).padStart(2, "0"),
                String(
                    tanggalTerima.getDate()
                ).padStart(2, "0")
            ].join("-")
            : "";

    const tglSuratInput =
        tanggalSurat
            ? [
                tanggalSurat.getFullYear(),
                String(
                    tanggalSurat.getMonth() + 1
                ).padStart(2, "0"),
                String(
                    tanggalSurat.getDate()
                ).padStart(2, "0")
            ].join("-")
            : "";

    body.innerHTML = `
        <form
            id="smartofficeSuratMasukForm"
            class="smartoffice-suratmasuk-form"
        >
            <input
                type="hidden"
                id="rowIndexMasuk"
                value=""
            >

            <!-- ROW 1 -->
            <div
                class="smartoffice-suratmasuk-form-group"
            >
                <label>
                    Nomor Agenda
                </label>

                <input
                    type="text"
                    id="smartofficeSuratMasukNomorAgenda"
                    readonly
                    placeholder="Otomatis"
                    value="${data?.nomorAgenda || ""}"
                >
            </div>

            <div
                class="smartoffice-suratmasuk-form-group"
            >
                <label>
                    Tanggal Terima
                </label>

                <input
                    type="date"
                    id="smartofficeSuratMasukTglTerima"
                    value="${tglTerimaInput || ""}"
                    required
                >
            </div>

            <!-- ROW 2 -->
            <div
                class="smartoffice-suratmasuk-form-group"
            >
                <label>
                    Nomor Surat
                </label>

                <input
                    type="text"
                    id="smartofficeSuratMasukNomorSurat"
                    value="${data?.nomorSurat || ""}"
                    required
                >
            </div>

            <div
                class="smartoffice-suratmasuk-form-group"
            >
                <label>
                    Tanggal Surat
                </label>

                <input
                    type="date"
                    id="smartofficeSuratMasukTglSurat"
                    value="${tglSuratInput || ""}"
                    required
                >
            </div>

            <!-- PENGIRIM -->
            <div
                class="
                    smartoffice-suratmasuk-form-group
                    sender
                "
            >
                <label>
                    Pengirim
                </label>

                <input
                    type="text"
                    id="smartofficeSuratMasukPengirim"
                    value="${data?.pengirim || ""}"
                    required
                >
            </div>

            <!-- ROW -->
            <div
                class="
                    smartoffice-suratmasuk-form-group
                    sifat
                "
            >
                <label>
                    Sifat Surat
                </label>

                <select
                    id="smartofficeSuratMasukSifat"
                    required
                >
                    <option value="">
                        Pilih Sifat Surat
                    </option>

                    <option
                        value="Segera"
                        ${
                            data?.sifat === "Segera"
                                ? "selected"
                                : ""
                        }
                    >
                        Segera
                    </option>

                    <option
                        value="Penting"
                        ${
                            data?.sifat === "Penting"
                                ? "selected"
                                : ""
                        }
                    >
                        Penting
                    </option>

                    <option
                        value="Biasa"
                        ${
                            data?.sifat === "Biasa"
                                ? "selected"
                                : ""
                        }
                    >
                        Biasa
                    </option>
                </select>
            </div>
            
            <!-- PERIHAL -->
            <div
                class="
                    smartoffice-suratmasuk-form-group
                    full
                "
            >
                <label>
                    Perihal
                </label>

                <textarea
                    id="smartofficeSuratMasukPerihal"
                    rows="3"
                    required
                >${data?.perihal || ""}</textarea>
            </div>

            <!-- DISPOSISI -->
            <div
                class="
                    smartoffice-suratmasuk-form-group
                    full
                "
            >
                <label>
                    Disposisi Ke
                </label>

                <div
                    id="smartofficeSuratMasukDisposisi"
                    class="smartoffice-disposisi-select"
                >
                    <!-- SELECTED -->
                    <div
                        class="smartoffice-disposisi-selected"
                        tabindex="0"
                    >
                        <div
                            class="smartoffice-disposisi-values"
                        >
                            <span
                                class="smartoffice-disposisi-placeholder"
                            >
                                Pilih Disposisi
                            </span>
                        </div>

                        <svg
                            class="smartoffice-disposisi-arrow"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <path d="m6 9 6 6 6-6"/>
                        </svg>
                    </div>

                    <!-- DROPDOWN -->
                    <div
                        class="smartoffice-disposisi-dropdown"
                    >
                        <!-- SEARCH -->
                        <div
                            class="smartoffice-disposisi-search"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <circle
                                    cx="11"
                                    cy="11"
                                    r="7"
                                />

                                <path
                                    d="m20 20-4-4"
                                />
                            </svg>

                            <input
                                type="text"
                                class="smartoffice-disposisi-search-input"
                                placeholder="Cari nama..."
                                autocomplete="off"
                            >
                        </div>

                        <!-- OPTIONS -->
                        <div
                            class="smartoffice-disposisi-options"
                        ></div>
                    </div>
                </div>
            </div>

            <!-- CATATAN DISPOSISI -->
            <div
                class="
                    smartoffice-suratmasuk-form-group
                    full
                "
            >
                <label>
                    Catatan Disposisi
                </label>

                <div
                    id="smartofficeSuratMasukCatatanDisposisiDropdown"
                    class="smartoffice-catatan-disposisi-select"
                >

                    <!-- SELECTED -->
                    <div
                        class="smartoffice-catatan-disposisi-selected"
                        tabindex="0"
                    >
                        <div
                            class="smartoffice-catatan-disposisi-values"
                        >
                            <span
                                class="smartoffice-catatan-disposisi-placeholder"
                            >
                                Pilih Catatan Disposisi
                            </span>
                        </div>

                        <svg
                            class="smartoffice-catatan-disposisi-arrow"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <path d="m6 9 6 6 6-6"/>
                        </svg>
                    </div>

                    <!-- DROPDOWN -->
                    <div
                        class="smartoffice-catatan-disposisi-dropdown"
                    >

                        <div
                            class="smartoffice-catatan-disposisi-options"
                        >

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Wakili / Hadiri / Terima / Laporkan Hasilnya"
                            >
                                Wakili / Hadiri / Terima / Laporkan Hasilnya
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Agendakan / Persiapkan / Koordinasikan"
                            >
                                Agendakan / Persiapkan / Koordinasikan
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Selesaikan sesuai ketentuan / Peraturan yang berlaku"
                            >
                                Selesaikan sesuai ketentuan / Peraturan yang berlaku
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Pelajari / Telaah / Sarannya"
                            >
                                Pelajari / Telaah / Sarannya
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Untuk ditindaklanjuti / Dipedoman / Dipantau Pelaksanaannya"
                            >
                                Untuk ditindaklanjuti / Dipedoman / Dipantau Pelaksanaannya
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Untuk dijawab / Dicatat / File"
                            >
                                Untuk dijawab / Dicatat / File
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Siapkan pointer / bahan"
                            >
                                Siapkan pointer / bahan
                            </div>

                            <div
                                class="smartoffice-catatan-disposisi-option"
                                data-value="Untuk bahan rapat / bahan lebih lanjut"
                            >
                                Untuk bahan rapat / bahan lebih lanjut
                            </div>

                        </div>

                    </div>
                </div>

                <!-- VALUE ASLI UNTUK SUBMIT -->
                <input
                    type="hidden"
                    id="smartofficeSuratMasukCatatanDisposisi"
                    value="${data?.catatanDisposisi || ""}"
                >
            </div>

            <!-- ==================================================
               UPLOAD DOKUMEN
               MAKSIMAL 2 MB
               FILE SAAT INI HANYA SAAT EDIT
            ================================================== -->
            <div
                class="
                    smartoffice-suratmasuk-form-group
                    full
                "
            >
                <label>
                    Upload Dokumen
                </label>

                <div
                    class="smartoffice-suratmasuk-upload"
                    id="smartofficeSuratMasukUpload"
                >
                    <!-- ===============================
                        AREA PILIH FILE
                    ================================ -->
                    <label
                        class="
                            smartoffice-suratmasuk-upload-box
                        "
                    >
                        <input
                            type="file"
                            id="smartofficeSuratMasukFile"
                            class="
                                smartoffice-suratmasuk-upload-input
                            "
                            accept=".pdf,.doc,.docx"
                        >

                        <div
                            class="
                                smartoffice-suratmasuk-upload-content
                            "
                        >
                            <div
                                class="
                                    smartoffice-suratmasuk-upload-icon
                                "
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path
                                        d="M12 16V4"
                                    />

                                    <path
                                        d="M7 9l5-5 5 5"
                                    />

                                    <path
                                        d="M5 20h14"
                                    />
                                </svg>
                            </div>

                            <span
                                class="
                                    smartoffice-suratmasuk-upload-title
                                "
                            >
                                Pilih dokumen
                            </span>

                            <span
                                class="
                                    smartoffice-suratmasuk-upload-info
                                "
                            >
                                PDF, DOC, DOCX • Maks. 2 MB
                            </span>
                        </div>
                    </label>

                    <!-- ===============================
                        FILE TERPILIH
                        AKAN DIISI OLEH JS
                    ================================ -->
                    <div
                        id="smartofficeSuratMasukUploadSelected"
                        class="
                            smartoffice-suratmasuk-upload-selected
                        "
                        style="display:none;"
                    >
                        <div
                            class="
                                smartoffice-suratmasuk-upload-file-icon
                            "
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <path
                                    d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
                                />

                                <polyline
                                    points="14 2 14 8 20 8"
                                />
                            </svg>
                        </div>

                        <div
                            class="
                                smartoffice-suratmasuk-upload-file-info
                            "
                        >
                            <span
                                id="smartofficeSuratMasukUploadFileName"
                                class="
                                    smartoffice-suratmasuk-upload-file-name
                                "
                            ></span>

                            <span
                                id="smartofficeSuratMasukUploadFileSize"
                                class="
                                    smartoffice-suratmasuk-upload-file-size
                                "
                            ></span>
                        </div>

                        <button
                            type="button"
                            id="smartofficeSuratMasukUploadRemove"
                            class="
                                smartoffice-suratmasuk-upload-remove
                            "
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <path
                                    d="M18 6L6 18"
                                />

                                <path
                                    d="M6 6l12 12"
                                />
                            </svg>
                        </button>
                    </div>                  
                </div>
            </div>

            <!-- ACTION -->
            <div
                class="
                    smartoffice-suratmasuk-form-actions
                "
            >
                <button
                    type="button"
                    id="smartofficeSuratMasukFormCancel"
                    class="
                        smartoffice-suratmasuk-form-button
                        cancel
                    "
                >
                    Batal
                </button>

                <button
                    type="submit"
                    id="smartofficeSuratMasukFormSubmit"
                    class="
                        smartoffice-suratmasuk-form-button
                        save
                    "
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    >
                        <path
                            d="
                                M19 21H5
                                a2 2 0 0 1-2-2V5
                                a2 2 0 0 1 2-2h11
                                l5 5v11
                                a2 2 0 0 1-2 2z
                            "
                        />

                        <polyline
                            points="17 21 17 13 7 13 7 21"
                        />

                        <polyline
                            points="7 3 7 8 15 8"
                        />
                    </svg>

                    <span>
                        ${
                            isEdit
                                ? "Simpan Perubahan"
                                : "Simpan"
                        }
                    </span>
                </button>
            </div>
        </form>
    `;

    /* ==================================================
       LOAD DISPOSISI
    ================================================== */
    renderDisposisiDropdown(
        data
    );

    renderCatatanDisposisiDropdown(
        data
    );

    /* ==================================================
    LOAD NOMOR AGENDA
    ================================================== */
    if(!isEdit){
        try{
            const nomorAgenda =
                await smartofficePreviewNomorAgendaMasuk();

            const input =
                document.getElementById(
                    "smartofficeSuratMasukNomorAgenda"
                );
            if(input){
                input.value =
                    nomorAgenda || "";
            }
        }
        catch(error){
            console.error(
                "Preview Nomor Agenda Error:",
                error
            );
        }
    }

    /* ==================================================
       INIT UPLOAD DOKUMEN
    ================================================== */
    smartofficeInitUploadSuratMasuk();

    /* ==================================================
       TOMBOL BATAL
    ================================================== */
    const cancelButton =
        document.getElementById(
            "smartofficeSuratMasukFormCancel"
        );
    if(cancelButton){
        cancelButton.addEventListener(
            "click",
            smartofficeCloseFormSuratMasuk
        );
    }

    /* ==================================================
       SUBMIT FORM
    ================================================== */
    const form =
        document.getElementById(
            "smartofficeSuratMasukForm"
        );
    if(
        form &&
        !form.dataset.submitReady
    ){
        form.addEventListener(
            "submit",
            function(event){
                event.preventDefault();
                smartofficeSubmitSuratMasuk();
            }
        );

        form.dataset.submitReady =
            "1";
    }
}


/* =====================================================
   DISPOSISI SURAT MASUK
   CUSTOM MULTI SELECT
===================================================== */
async function renderDisposisiDropdown(
    data = null,
    pageInstance = smartofficeBukuSuratPageInstance
){

    if(
        pageInstance !== smartofficeBukuSuratPageInstance
    ){
        return;
    }

    const container =
        document.getElementById(
            "smartofficeSuratMasukDisposisi"
        );

    /* ==================================================
       VALIDASI CONTAINER
    ================================================== */
    if(!container){
        return;
    }

    /* ==================================================
       CEGAH KLIK DALAM DROPDOWN MENUTUP DROPDOWN
    ================================================== */
    if(
        !container.dataset.clickReady
    ){
        container.addEventListener(
            "click",
            function(event){
                event.stopPropagation();
            }
        );

        container.dataset.clickReady = "1";
    }

    const values =
        container.querySelector(
            ".smartoffice-disposisi-values"
        );

    const options =
        container.querySelector(
            ".smartoffice-disposisi-options"
        );

    const selectedArea =
        container.querySelector(
            ".smartoffice-disposisi-selected"
        );

    const searchInput =
        container.querySelector(
            ".smartoffice-disposisi-search-input"
        );
    if(
        !values ||
        !options ||
        !selectedArea
    ){
        return;
    }

    /* ==================================================
       RESTORE DATA EDIT
    ================================================== */
    smartofficeSuratMasukDisposisiSelected =
        data?.disposisi
            ? String(data.disposisi)
                .split(";")
                .map(
                    item =>
                        item.trim()
                )
                .filter(Boolean)
            : [];

    /* ==================================================
       LOADING
    ================================================== */
    options.innerHTML = `
        <div
            class="smartoffice-disposisi-empty"
        >
            Memuat daftar disposisi...
        </div>
    `;

    try{
        const result =
            await smartofficeGetMasterSuratFirestore();
        if(
            pageInstance !== smartofficeBukuSuratPageInstance
        ){
            return;
        }

        const tujuan =
            Array.isArray(
                result?.tujuan
            )
                ? result.tujuan
                : [];

        /* ==================================================
           RENDER OPTIONS
        ================================================== */
        function renderOptions(
            keyword = ""
        ){
            const search =
                String(
                    keyword || ""
                )
                    .trim()
                    .toLowerCase();

            const filtered =
                tujuan.filter(
                    nama =>
                        String(
                            nama || ""
                        )
                            .toLowerCase()
                            .includes(
                                search
                            )
                );
            if(
                !filtered.length
            ){
                options.innerHTML = `
                    <div
                        class="
                            smartoffice-disposisi-empty
                        "
                    >
                        Tidak ada nama ditemukan
                    </div>
                `;

                return;
            }

            options.innerHTML =
                filtered.map(
                    nama => {
                        const value =
                            String(
                                nama || ""
                            ).trim();

                        const selected =
                            smartofficeSuratMasukDisposisiSelected
                                .includes(
                                    value
                                );

                        return `
                            <div
                                class="
                                    smartoffice-disposisi-option
                                    ${selected ? "selected" : ""}
                                "
                                data-value="${value.replace(/"/g, "&quot;")}"
                            >
                                <span
                                    class="
                                        smartoffice-disposisi-check
                                    "
                                >
                                    ${
                                        selected
                                            ? `
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="2.5"
                                                    stroke-linecap="round"
                                                    stroke-linejoin="round"
                                                >
                                                    <polyline
                                                        points="20 6 9 17 4 12"
                                                    />
                                                </svg>
                                            `
                                            : ""
                                    }
                                </span>

                                <span
                                    class="
                                        smartoffice-disposisi-option-name
                                    "
                                >
                                    ${value}
                                </span>
                            </div>
                        `;
                    }
                )
                .join("");

            /* ==================================================
               CLICK OPTION
            ================================================== */
            options
                .querySelectorAll(
                    ".smartoffice-disposisi-option"
                )
                .forEach(
                    option => {
                        option.addEventListener(
                            "click",
                            function(){
                                const value =
                                    this.dataset.value;

                                const index =
                                    smartofficeSuratMasukDisposisiSelected
                                        .indexOf(
                                            value
                                        );
                                if(
                                    index === -1
                                ){
                                    smartofficeSuratMasukDisposisiSelected
                                        .push(
                                            value
                                        );
                                }
                                else{
                                    smartofficeSuratMasukDisposisiSelected
                                        .splice(
                                            index,
                                            1
                                        );
                                }

                                renderSelected();
                                renderOptions(
                                    searchInput?.value || ""
                                );
                            }
                        );
                    }
                );
        }

        /* ==================================================
           RENDER SELECTED CHIP
        ================================================== */
        function renderSelected(){
            values.innerHTML = "";
            if(
                !smartofficeSuratMasukDisposisiSelected.length
            ){
                values.innerHTML = `
                    <span
                        class="
                            smartoffice-disposisi-placeholder
                        "
                    >
                        Pilih Disposisi
                    </span>
                `;

                return;
            }

            smartofficeSuratMasukDisposisiSelected
                .forEach(
                    value => {
                        const chip =
                            document.createElement(
                                "span"
                            );

                        chip.className =
                            "smartoffice-disposisi-chip";

                        chip.innerHTML = `
                            <span>
                                ${value}
                            </span>

                            <button
                                type="button"
                                class="
                                    smartoffice-disposisi-chip-remove
                                "
                                aria-label="Hapus ${value}"
                            >
                                ×
                            </button>
                        `;

                        chip
                            .querySelector(
                                ".smartoffice-disposisi-chip-remove"
                            )
                            .addEventListener(
                                "click",
                                function(event){
                                    event.stopPropagation();

                                    const index =
                                        smartofficeSuratMasukDisposisiSelected
                                            .indexOf(
                                                value
                                            );
                                    if(
                                        index !== -1
                                    ){
                                        smartofficeSuratMasukDisposisiSelected
                                            .splice(
                                                index,
                                                1
                                            );
                                    }

                                    renderSelected();
                                    renderOptions(
                                        searchInput?.value || ""
                                    );
                                }
                            );

                        values.appendChild(
                            chip
                        );
                    }
                );
        }

        /* ==================================================
           OUTSIDE CLICK
        ================================================== */
        if(
            smartofficeBukuSuratDisposisiOutsideClickHandler
        ){
            document.removeEventListener(
                "click",
                smartofficeBukuSuratDisposisiOutsideClickHandler
            );
        }

        smartofficeBukuSuratDisposisiOutsideClickHandler =
            function(){
                container.classList.remove(
                    "open"
                );
                container.classList.remove(
                    "drop-up"
                );
            };

        document.addEventListener(
            "click",
            smartofficeBukuSuratDisposisiOutsideClickHandler
        );

        /* ==================================================
           OPEN / CLOSE DROPDOWN
        ================================================== */
        selectedArea.addEventListener(
            "click",
            function(event){
                event.stopPropagation();

                const isOpen =
                    container.classList.contains(
                        "open"
                    );

                /* ==========================================
                   TUTUP
                ========================================== */
                if(isOpen){
                    container.classList.remove(
                        "open"
                    );

                    container.classList.remove(
                        "drop-up"
                    );

                    return;
                }

                /* ==========================================
                   BUKA
                ========================================== */
                container.classList.add(
                    "open"
                );

                /* ==========================================
                   CEK RUANG DI BAWAH
                ========================================== */
                if(
                    smartofficeBukuSuratDisposisiTimer
                ){
                    clearTimeout(
                        smartofficeBukuSuratDisposisiTimer
                    );
                }

                smartofficeBukuSuratDisposisiTimer =
                    setTimeout(
                        function(){
                            smartofficeBukuSuratDisposisiTimer = null;

                            if(
                                pageInstance !==
                                smartofficeBukuSuratPageInstance
                            ){
                                return;
                            }

                            const rect =
                                container.getBoundingClientRect();

                            const dropdown =
                                container.querySelector(
                                    ".smartoffice-disposisi-dropdown"
                                );

                            if(!dropdown){
                                return;
                            }

                            const dropdownHeight =
                                Math.min(
                                    dropdown.scrollHeight,
                                    270
                                );

                            const spaceBelow =
                                window.innerHeight -
                                rect.bottom;

                            const spaceAbove =
                                rect.top;

                            /* ======================================
                               JIKA BAWAH TIDAK CUKUP
                               BUKA KE ATAS
                            ====================================== */
                            if(
                                spaceBelow <
                                    dropdownHeight
                                &&
                                spaceAbove >
                                    spaceBelow
                            ){
                                container.classList.add(
                                    "drop-up"
                                );
                            }
                            else{
                                container.classList.remove(
                                    "drop-up"
                                );
                            }

                            searchInput?.focus();
                        },
                        0
                    );
            }
        );

        /* ==================================================
           SEARCH
        ================================================== */
        if(
            searchInput
        ){
            searchInput.addEventListener(
                "input",
                function(){

                    renderOptions(
                        this.value
                    );
                }
            );
        }

        /* ==================================================
           FIRST RENDER
        ================================================== */
        renderSelected();
        renderOptions();
    }
    catch(error){
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Render Disposisi Error:",
            error
        );

        options.innerHTML = `
            <div
                class="
                    smartoffice-disposisi-empty
                "
            >
                Gagal memuat disposisi
            </div>
        `;
    }
}


/* =====================================================
   CATATAN DISPOSISI SURAT MASUK
   CUSTOM MULTI SELECT
===================================================== */
function renderCatatanDisposisiDropdown(
    data = null,
    pageInstance = smartofficeBukuSuratPageInstance
){
    if(
        pageInstance !== smartofficeBukuSuratPageInstance
    ){
        return;
    }

    const container =
        document.getElementById(
            "smartofficeSuratMasukCatatanDisposisiDropdown"
        );
    if(!container){
        return;
    }

    const selectedArea =
        container.querySelector(
            ".smartoffice-catatan-disposisi-selected"
        );

    const values =
        container.querySelector(
            ".smartoffice-catatan-disposisi-values"
        );

    const options =
        container.querySelectorAll(
            ".smartoffice-catatan-disposisi-option"
        );

    const hiddenInput =
        document.getElementById(
            "smartofficeSuratMasukCatatanDisposisi"
        );

    if(
        !selectedArea ||
        !values ||
        !hiddenInput
    ){
        return;
    }

    /* ==================================================
       RESTORE DATA EDIT
    ================================================== */
    let selectedValues = String(
        data?.catatanDisposisi ||
        hiddenInput.value ||
        ""
    )
        .split(";")
        .map(value => value.trim())
        .filter(Boolean);

    /* ==================================================
       RENDER SELECTED
    ================================================== */
    function renderSelected(){

        values.innerHTML = "";

        /* ==============================================
           TIDAK ADA PILIHAN
        ============================================== */
        if(!selectedValues.length){
            values.innerHTML = `
                <span
                    class="smartoffice-catatan-disposisi-placeholder"
                >
                    Pilih Catatan Disposisi
                </span>
            `;

            hiddenInput.value = "";
            options.forEach(option => {

                option.classList.remove(
                    "selected"
                );
            });

            return;
        }

        /* ==============================================
           RENDER PILIHAN
        ============================================== */
        selectedValues.forEach(value => {
            const selectedOption =
                Array.from(options)
                    .find(
                        option =>
                            option.dataset.value === value
                    );

            const displayValue =
                selectedOption
                    ? selectedOption.textContent.trim()
                    : value;

            /* ==========================================
               CHIP / ITEM TERPILIH
            ========================================== */
            const item =
                document.createElement("span");

            item.className =
                "smartoffice-catatan-disposisi-value";

            /* ==========================================
               TEXT
            ========================================== */
            const text =
                document.createElement("span");

            text.textContent =
                displayValue;

            /* ==========================================
               BUTTON HAPUS
            ========================================== */
            const remove =
                document.createElement("button");

            remove.type = "button";
            remove.className =
                "smartoffice-catatan-disposisi-remove";
            remove.innerHTML = "×";
            remove.title =
                "Hapus pilihan";
            remove.addEventListener(
                "click",
                function(event){
                    event.preventDefault();
                    event.stopPropagation();
                    selectedValues =
                        selectedValues.filter(
                            itemValue =>
                                itemValue !== value
                        );

                    renderSelected();
                }
            );

            item.appendChild(text);
            item.appendChild(remove);
            values.appendChild(item);
        });

        /* ==============================================
           UPDATE HIDDEN INPUT
        ============================================== */
        hiddenInput.value =
            selectedValues.join(";");

        /* ==============================================
           UPDATE STATUS OPTION
        ============================================== */
        options.forEach(option => {
            option.classList.toggle(
                "selected",
                selectedValues.includes(
                    option.dataset.value
                )
            );
        });
    }

    /* ==================================================
       CLICK OPTION
    ================================================== */
    options.forEach(option => {
        option.addEventListener(
            "click",
            function(event){
                event.stopPropagation();

                const value =
                    String(
                        this.dataset.value || ""
                    ).trim();
                if(!value){
                    return;
                }

                /* ======================================
                   JIKA SUDAH DIPILIH
                   → HAPUS
                ====================================== */
                if(
                    selectedValues.includes(value)
                ){
                    selectedValues =
                        selectedValues.filter(
                            item =>
                                item !== value
                        );
                }

                /* ======================================
                   JIKA BELUM DIPILIH
                   → TAMBAH
                ====================================== */
                else{
                    selectedValues.push(
                        value
                    );
                }

                renderSelected();

                /* ======================================
                   JANGAN TUTUP DROPDOWN
                   KARENA MULTI SELECT
                ====================================== */
                container.classList.add(
                    "open"
                );
            }
        );
    });

    /* ==================================================
       OUTSIDE CLICK
    ================================================== */
    if(
        window.smartofficeCatatanDisposisiOutsideClickHandler
    ){
        document.removeEventListener(
            "click",
            window.smartofficeCatatanDisposisiOutsideClickHandler
        );
    }

    window.smartofficeCatatanDisposisiOutsideClickHandler =
        function(){
            container.classList.remove(
                "open"
            );

            container.classList.remove(
                "drop-up"
            );
        };

    document.addEventListener(
        "click",
        window.smartofficeCatatanDisposisiOutsideClickHandler
    );

    /* ==================================================
       CEGAH KLIK DALAM DROPDOWN
    ================================================== */
    if(
        !container.dataset.clickReady
    ){
        container.addEventListener(
            "click",
            function(event){
                event.stopPropagation();
            }
        );

        container.dataset.clickReady =
            "1";
    }

    /* ==================================================
       OPEN / CLOSE
    ================================================== */
    selectedArea.addEventListener(
        "click",
        function(event){
            event.stopPropagation();

            const isOpen =
                container.classList.contains(
                    "open"
                );

            /* ==========================================
               TUTUP
            ========================================== */
            if(isOpen){
                container.classList.remove(
                    "open"
                );

                container.classList.remove(
                    "drop-up"
                );

                return;
            }

            /* ==========================================
               BUKA
            ========================================== */
            container.classList.add(
                "open"
            );

            /* ==========================================
               CEK RUANG
            ========================================== */
            requestAnimationFrame(
                function(){
                    if(
                        pageInstance !==
                        smartofficeBukuSuratPageInstance
                    ){
                        return;
                    }

                    const rect =
                        container.getBoundingClientRect();

                    const dropdown =
                        container.querySelector(
                            ".smartoffice-catatan-disposisi-dropdown"
                        );
                    if(!dropdown){
                        return;
                    }

                    const dropdownHeight =
                        Math.min(
                            dropdown.scrollHeight,
                            320
                        );

                    const spaceBelow =
                        window.innerHeight -
                        rect.bottom;

                    const spaceAbove =
                        rect.top;
                    if(
                        spaceBelow <
                            dropdownHeight
                        &&
                        spaceAbove >
                            spaceBelow
                    ){
                        container.classList.add(
                            "drop-up"
                        );
                    }
                    else{
                        container.classList.remove(
                            "drop-up"
                        );
                    }
                }
            );
        }
    );

    /* ==================================================
       FIRST RENDER
    ================================================== */
    renderSelected();
}


/* ======================================================
   INIT UPLOAD SURAT MASUK
   MAKSIMAL 2 MB
====================================================== */
function smartofficeInitUploadSuratMasuk(){
    const input =
        document.getElementById(
            "smartofficeSuratMasukFile"
        );

    const selected =
        document.getElementById(
            "smartofficeSuratMasukUploadSelected"
        );

    const fileName =
        document.getElementById(
            "smartofficeSuratMasukUploadFileName"
        );

    const fileSize =
        document.getElementById(
            "smartofficeSuratMasukUploadFileSize"
        );

    const removeButton =
        document.getElementById(
            "smartofficeSuratMasukUploadRemove"
        );
    if(
        !input ||
        !selected ||
        !fileName ||
        !fileSize ||
        !removeButton
    ){
        return;
    }

    /* ==================================================
       PILIH FILE
    ================================================== */
    input.addEventListener(
        "change",
        function(){
            const file =
                this.files?.[0];
            if(!file){
                return;
            }

            /* MAKSIMAL 2 MB */
            const maxSize =
                2 * 1024 * 1024;
            if(
                file.size >
                maxSize
            ){
                smartofficeShowToast(
                    "Ukuran dokumen maksimal 2 MB",
                    "error"
                );

                this.value = "";
                selected.style.display =
                    "none";

                return;
            }

            /* NAMA FILE */
            fileName.textContent =
                file.name;

            /* UKURAN FILE */
            fileSize.textContent =
                smartofficeFormatFileSize(
                    file.size
                );

            selected.style.display =
                "flex";
        }
    );

    /* ==================================================
       HAPUS FILE TERPILIH
    ================================================== */
    removeButton.addEventListener(
        "click",
        function(){
            input.value = "";
            selected.style.display =
                "none";
        }
    );
}


/* ======================================================
   FORMAT UKURAN FILE
====================================================== */
function smartofficeFormatFileSize(
    bytes
){
    if(
        bytes < 1024
    ){
        return `${bytes} B`;
    }

    if(
        bytes < 1024 * 1024
    ){
        return (
            bytes / 1024
        ).toFixed(1)
        + " KB";
    }

    return (
        bytes /
        (1024 * 1024)
    ).toFixed(1)
    + " MB";
}


/* ======================================================
   VALIDASI SURAT MASUK
====================================================== */
function smartofficeValidateSuratMasuk(){
    const fields = [
        {
            id: "smartofficeSuratMasukTglTerima",
            label: "Tanggal Terima"
        },
        {
            id: "smartofficeSuratMasukNomorSurat",
            label: "Nomor Surat"
        },
        {
            id: "smartofficeSuratMasukTglSurat",
            label: "Tanggal Surat"
        },
        {
            id: "smartofficeSuratMasukPengirim",
            label: "Pengirim"
        },
        {
            id: "smartofficeSuratMasukPerihal",
            label: "Perihal"
        },
        {
            id: "smartofficeSuratMasukSifat",
            label: "Sifat Surat"
        }
    ];

    const errors = [];
    fields.forEach(
        field => {
            const element =
                document.getElementById(
                    field.id
                );

            if(!element){
                return;
            }

            element.classList.remove(
                "smartoffice-input-error"
            );

            if(
                !String(
                    element.value || ""
                ).trim()
            ){
                errors.push(
                    field.label
                );

                element.classList.add(
                    "smartoffice-input-error"
                );
            }
        }
    );

    /* ==================================================
       VALIDASI DISPOSISI
    ================================================== */
    if(
        !smartofficeSuratMasukDisposisiSelected.length
    ){
        errors.push(
            "Disposisi Ke"
        );
    }

    if(
        errors.length
    ){
        if(
            typeof smartofficeShowToast ===
            "function"
        ){
            smartofficeShowToast(
                "Data wajib diisi: " +
                errors.join(", "),
                "error"
            );
        }
        else{
            alert(
                "Data wajib diisi:\n\n" +
                errors.join("\n")
            );
        }

        return false;
    }

    return true;
}


/* ======================================================
   SUBMIT SURAT MASUK
====================================================== */
export async function smartofficeSubmitSuratMasuk(){

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    if(isSubmittingMasuk){
        return;
    }

    /* ==================================================
       VALIDASI
    ================================================== */
    const requiredFields = [
        {
            id: "smartofficeSuratMasukTglTerima",
            label: "Tanggal Terima"
        },
        {
            id: "smartofficeSuratMasukNomorSurat",
            label: "Nomor Surat"
        },
        {
            id: "smartofficeSuratMasukTglSurat",
            label: "Tanggal Surat"
        },
        {
            id: "smartofficeSuratMasukPengirim",
            label: "Pengirim"
        },
        {
            id: "smartofficeSuratMasukSifat",
            label: "Sifat Surat"
        },
        {
            id: "smartofficeSuratMasukPerihal",
            label: "Perihal"
        }
    ];

    const errors = [];

    requiredFields.forEach(
        field => {
            const element =
                document.getElementById(
                    field.id
                );

            if(!element){
                return;
            }

            element.classList.remove(
                "smartoffice-input-error"
            );

            if(
                !String(
                    element.value || ""
                ).trim()
            ){
                errors.push(
                    field.label
                );

                element.classList.add(
                    "smartoffice-input-error"
                );
            }
        }
    );

    /* ==================================================
       VALIDASI DISPOSISI & CATATAN DISPOSISI
    ================================================== */
    const adaDisposisi =
        Array.isArray(
            smartofficeSuratMasukDisposisiSelected
        ) &&
        smartofficeSuratMasukDisposisiSelected.length > 0;

    const catatanDisposisiElement =
        document.getElementById(
            "smartofficeSuratMasukCatatanDisposisi"
        );

    const catatanDisposisi =
        String(
            catatanDisposisiElement?.value || ""
        ).trim();
    /*
       JIKA DISPOSISI DIISI,
       CATATAN DISPOSISI WAJIB DIISI
    */
    if(
        adaDisposisi &&
        !catatanDisposisi
    ){
        errors.push(
            "Catatan Disposisi"
        );

        catatanDisposisiElement?.classList.add(
            "smartoffice-input-error"
        );
    }

    /*
       JIKA TIDAK ADA DISPOSISI,
       CATATAN BOLEH KOSONG
    */

    if(errors.length){
        alert(
            "Data berikut wajib diisi:\n\n" +
            errors.join("\n")
        );

        return;
    }

    /* ==================================================
       LOCK SUBMIT
    ================================================== */
    isSubmittingMasuk = true;

    const submitButton =
        document.getElementById(
            "smartofficeSuratMasukFormSubmit"
        );

    if(submitButton){
        submitButton.disabled =
            true;

        submitButton.dataset.originalText =
            submitButton.innerHTML;

        submitButton.innerHTML = `
            <span class="smartoffice-bukusurat-btn-spinner"></span>
            <span>Menyimpan</span>
        `;
    }

    try{
        /* ==================================================
           DATA FORM
        ================================================== */
        const payload = {

            role: String(
                smartofficeGetSession()?.role || ""
            ).trim().toUpperCase(),

            /* TAMBAH = null
               EDIT = data.rowIndex */
            rowIndex:
                smartofficeSuratMasukEditRowIndex ||
                null,

            tglTerima:
                document.getElementById(
                    "smartofficeSuratMasukTglTerima"
                )?.value || "",

            nomorSurat:
                document.getElementById(
                    "smartofficeSuratMasukNomorSurat"
                )?.value || "",

            tglSurat:
                document.getElementById(
                    "smartofficeSuratMasukTglSurat"
                )?.value || "",

            pengirim:
                document.getElementById(
                    "smartofficeSuratMasukPengirim"
                )?.value || "",

            perihal:
                document.getElementById(
                    "smartofficeSuratMasukPerihal"
                )?.value || "",

            sifat:
                document.getElementById(
                    "smartofficeSuratMasukSifat"
                )?.value || "",

            /* MULTI DISPOSISI
               DISIMPAN DALAM SATU KOLOM */
            disposisi:
                smartofficeSuratMasukDisposisiSelected
                    .join(";"),

            /* CATATAN DISPOSISI
               DISIMPAN DI KOLOM L */
            catatanDisposisi:
                document.getElementById(
                    "smartofficeSuratMasukCatatanDisposisi"
                )?.value || ""
        };

        /* ==================================================
           FILE
        ================================================== */
        const fileInput =
            document.getElementById(
                "smartofficeSuratMasukFile"
            );

        const file =
            fileInput?.files?.[0];
        if(file){
            /* MAX 2 MB */
            if(
                file.size >
                2 * 1024 * 1024
            ){
                throw new Error(
                    "Ukuran dokumen maksimal 2 MB."
                );
            }

            /* FILE → BASE64
               PAKAI UTILS/File.js */
            const base64 =
                await smartofficeConvertFileToBase64(
                    file
                );

            payload.base64 =
                base64;

            payload.fileName =
                file.name;

            payload.fileType =
                file.type;
        }

        /* ==================================================
           KIRIM KE GAS
        ================================================== */
        await smartofficeSaveSuratMasuk(
            payload
        );

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* ==================================================
           BERHASIL
        ================================================== */
        if(
            typeof smartofficeShowToast ===
            "function"
        ){
            smartofficeShowToast(
                "Surat Masuk berhasil disimpan.",
                "success"
            );
        }
        else{
            alert(
                "Surat Masuk berhasil disimpan."
            );
        }

        /* ==================================================
           RESET
        ================================================== */
        smartofficeSuratMasukDisposisiSelected =
            [];

        /*smartofficeSuratMasukEditRowIndex =
            null;*/

        /* ==================================================
           TUTUP MODAL
        ================================================== */
        smartofficeCloseFormSuratMasuk();

        /* ==================================================
           LOAD ULANG
        ================================================== */
        await smartofficeLoadDataSuratMasuk(
            pageInstance
        );
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }
    }
    catch(error){
        console.error(
            "Gagal menyimpan Surat Masuk:",
            error
        );

        if(
            typeof smartofficeShowToast ===
            "function"
        ){
            smartofficeShowToast(
                error.message ||
                "Gagal menyimpan Surat Masuk.",
                "error"
            );
        }
        else{
            alert(
                error.message ||
                "Gagal menyimpan Surat Masuk."
            );
        }
    }
    finally{
        isSubmittingMasuk =
            false;

        if(submitButton){
            submitButton.disabled =
                false;
            if(
                submitButton.dataset.originalText
            ){
                submitButton.innerHTML =
                    submitButton.dataset.originalText;
            }
        }
    }
}


/* =====================================================
   HELPER RESET UI SUBMIT SURAT MASUK
===================================================== */
function resetSubmitMasukUI() {

    isSubmittingMasuk = false;

    document
        .getElementById("btnLoadingMasuk")
        ?.classList.add("hidden");

    document
        .getElementById("btnSimpanMasuk")
        ?.classList.remove("hidden");
}


/* =====================================================
   HELPER PERIODE BULAN
===================================================== */
function smartofficeGetPeriodeLaporan(
    tanggalValue,
    bulanValue
){
    if(bulanValue){
        const parts =
            String(bulanValue).split("-");

        if(parts.length === 2){
            const tahun = parts[0];
            const bulan = Number(parts[1]);

            const namaBulan = [
                "Januari",
                "Februari",
                "Maret",
                "April",
                "Mei",
                "Juni",
                "Juli",
                "Agustus",
                "September",
                "Oktober",
                "November",
                "Desember"
            ];

            if(
                bulan >= 1 &&
                bulan <= 12
            ){
                return `${namaBulan[bulan - 1]} ${tahun}`;
            }
        }
    }

    if(tanggalValue){
        const date =
            new Date(tanggalValue);

        if(!isNaN(date.getTime())){
            const namaBulan = [
                "Januari",
                "Februari",
                "Maret",
                "April",
                "Mei",
                "Juni",
                "Juli",
                "Agustus",
                "September",
                "Oktober",
                "November",
                "Desember"
            ];

            return `${namaBulan[date.getMonth()]} ${date.getFullYear()}`;
        }
    }

    return "";
}


/* ======================================================
   HAPUS SURAT MASUK
   BUKA MODAL KONFIRMASI
====================================================== */
async function smartofficeDeleteSuratMasukUI(rowIndex){

    const sessionData =
        smartofficeGetSession();

    const role =
        String(
            sessionData?.role || ""
        )
        .trim()
        .toUpperCase();

    /* =========================
       VALIDASI ROLE
    ========================= */
    if(!["ADMIN", "SUPERADMIN"].includes(role)){
        smartofficeShowToast(
            "Hanya ADMIN dan SUPERADMIN yang dapat menghapus Surat Masuk.",
            "error"
        );

        return;
    }

    /* =========================
       VALIDASI ROW INDEX
    ========================= */
    if(!rowIndex){
        smartofficeShowToast(
            "Baris Surat Masuk tidak valid.",
            "error"
        );

        return;
    }

    /* =========================
       BUKA MODAL
    ========================= */
    const modal =
        document.getElementById(
            "smartofficeSuratMasukDeleteModal"
        );
    if(!modal){
        return;
    }

    modal.dataset.rowIndex =
        rowIndex;

    modal.classList.add(
        "is-visible"
    );
}


/* ======================================================
   TUTUP MODAL DELETE SURAT MASUK
====================================================== */
function smartofficeCloseDeleteSuratMasukModal(){

    const modal =
        document.getElementById(
            "smartofficeSuratMasukDeleteModal"
        );
    if(modal){
        modal.classList.remove(
            "is-visible"
        );
    }

    smartofficeDeleteSuratMasukRowIndex =
        null;
}


/* ======================================================
   KONFIRMASI HAPUS SURAT MASUK
====================================================== */
async function smartofficeConfirmDeleteSuratMasuk(){

    const modal =
        document.getElementById(
            "smartofficeSuratMasukDeleteModal"
        );
    if(!modal){
        return;
    }

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    const rowIndex =
        Number(
            modal.dataset.rowIndex
        );

    const sessionData =
        smartofficeGetSession();

    const role =
        String(
            sessionData?.role || ""
        )
        .trim()
        .toUpperCase();

    /* =========================
       VALIDASI
    ========================= */
    if(
        !rowIndex ||
        !["ADMIN", "SUPERADMIN"].includes(role)
    ){
        smartofficeCloseDeleteSuratMasukModal();
        return;
    }

    /* =========================
       TUTUP MODAL
    ========================= */
    smartofficeCloseDeleteSuratMasukModal();
    smartofficeShowGlobalLoading(
        "Menghapus Surat Masuk..."
    );

    try{
        /* =========================
           HAPUS KE BACKEND
        ========================= */
        const response =
            await smartofficeDeleteSuratMasuk(
                rowIndex,
                role
            );

        /* =========================
           CEK HALAMAN
        ========================= */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* =========================
           VALIDASI RESPONSE
        ========================= */
        if(
            !response ||
            response.success !== true
        ){
            throw new Error(
                response?.message ||
                "Surat Masuk gagal dihapus."
            );
        }

        /* =========================
           AMBIL ULANG DATA
           AGAR rowIndex TERBARU
        ========================= */
        await smartofficeLoadDataSuratMasuk(
            pageInstance
        );

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        smartofficeShowToast(
            response.message ||
            "Surat Masuk berhasil dihapus.",
            "success"
        );
    }
    catch(error){
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Hapus Surat Masuk Error:",
            error
        );

        if(
            error?.message ===
            "Request dibatalkan."
        ){
            return;
        }

        smartofficeShowToast(
            error?.message ||
            "Gagal menghapus Surat Masuk.",
            "error"
        );
    }
    finally{
        if(
            pageInstance ===
            smartofficeBukuSuratPageInstance
        ){
            smartofficeHideGlobalLoading();
        }
    }
}


/* =====================================================
   HELPER NOTIF SURAT MASUK
===================================================== */
function showInlineSuratMasuk(){

    const el =
        document.getElementById(
            "inlineSuratMasuk"
        );

    if(!el){
        return;
    }

    if(
        smartofficeBukuSuratInlineTimer
    ){
        clearTimeout(
            smartofficeBukuSuratInlineTimer
        );
    }

    el.classList.remove(
        "hidden"
    );

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    smartofficeBukuSuratInlineTimer =
        setTimeout(
            function(){
                smartofficeBukuSuratInlineTimer =
                    null;
                if(
                    pageInstance !==
                    smartofficeBukuSuratPageInstance
                ){
                    return;
                }

                if(
                    !el.isConnected
                ){
                    return;
                }

                el.classList.add(
                    "hidden"
                );
            },
            1500
        );
}

function hideInlineSuratMasuk() {
  document.getElementById("inlineSuratMasuk")
    ?.classList.add("hidden");
}


/* =====================================================
   OPEN EDIT MODAL SURAT MASUK
===================================================== */
export async function openEditModalMasuk(rowIndex) {

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    /* ===============================
       RESET UI
    =============================== */
    hideInlineSuratMasuk();
    resetSubmitMasukUI();

    /* ===============================
       CARI DATA
    =============================== */
    const item =
        suratMasukAllData.find(
            d =>
                String(d.rowIndex) ===
                String(rowIndex)
        );
    if(!item){
        console.error(
            "Data Surat Masuk tidak ditemukan:",
            rowIndex
        );
        smartofficeShowToast(
            "Data Surat Masuk tidak ditemukan",
            "error"
        );

        return;
    }

    /* ===============================
       RENDER FORM MODE EDIT
    =============================== */
    await smartofficeRenderFormSuratMasuk(
        item
    );

    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        return;
    }

    /* ===============================
       BUKA MODAL
    =============================== */
    const modal =
        document.getElementById(
            "smartofficeSuratMasukFormModal"
        );
    if(modal){
        modal.style.display =
            "flex";
    }

    /* ===============================
       RESET FILE INPUT
    =============================== */
    const fileInput =
        document.getElementById(
            "smartofficeSuratMasukFile"
        );
    if(fileInput){
        fileInput.value = "";
    }
}



/* =====================================================================================================
   SURAT KELUAR
===================================================================================================== */
/* =====================================================
   LOAD DATA SURAT KELUAR
===================================================== */
async function loadDataSuratKeluar(
    pageInstance =
        smartofficeBukuSuratPageInstance
){

    const list =
        document.getElementById(
            "smartofficeSuratKeluarList"
        );

    try{
        /* =========================
           CEK HALAMAN
        ========================= */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* =========================
           LOADING
        ========================= */
        if(list){
            list.innerHTML = `
                <div class="smartoffice-loading">
                    <div class="smartoffice-loading-spinner"></div>
                    <div class="smartoffice-loading-text">
                        Memuat data Surat Keluar...
                    </div>
                </div>
            `;
        }

        /* =========================
           INIT FILTER
        ========================= */
        initSuratKeluarFilter();

        /* =========================
           INIT BULAN
        ========================= */
        initBulanSuratKeluar();

        /* =========================
           AMBIL FILTER AKTIF
        ========================= */
        const tanggalInput =
            document.getElementById(
                "smartofficeSuratKeluarFilterTanggal"
            );

        const bulanInput =
            document.getElementById(
                "smartofficeSuratKeluarFilterBulan"
            );

        let res;

        /* =========================
           JIKA BULAN AKTIF
        ========================= */
        if(
            bulanInput &&
            bulanInput.value
        ){

            console.log(
                "QUERY BULAN SURAT KELUAR:",
                bulanInput.value
            );

            res =
                await smartofficeGetSuratKeluarFirestore(
                    bulanInput.value,
                    "bulan"
                );

        }
        /* =========================
           JIKA TANGGAL AKTIF
        ========================= */
        else{

            const tanggal =
                tanggalInput &&
                tanggalInput.value
                    ? tanggalInput.value
                    : new Date()
                        .toISOString()
                        .slice(0,10);

            console.log(
                "QUERY TANGGAL SURAT KELUAR:",
                tanggal
            );

            res =
                await smartofficeGetSuratKeluarFirestore(
                    tanggal
                );
        }

        /* =========================
           CEK STALE
        ========================= */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* =========================
           SIMPAN DATA
        ========================= */
        suratKeluarAllData =
            Array.isArray(res)
                ? res
                : [];

        suratKeluarViewData =
            [
                ...suratKeluarAllData
            ];

        /* =========================
           RESET VIEW
        ========================= */
        resetSuratKeluarViewState();

        /* =========================
           AUTO KODE
        ========================= */
        initAutoKodeSurat();

        /* =========================
           RENDER
        ========================= */
        applyFilterSuratKeluar();

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        suratKeluarLoaded = true;

    }
    catch(error){

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Load Data Surat Keluar Firestore Error:",
            error
        );

        if(list){
            list.innerHTML = `
                <div class="smartoffice-suratkeluar-empty">
                    Gagal memuat data Surat Keluar.
                </div>
            `;
        }

        smartofficeShowToast(
            "Gagal memuat data Surat Keluar",
            "error"
        );
    }
}


/* =====================================================
   MASTER DATA (KODE SURAT, DROPDOWN)
   CACHE PER HALAMAN
===================================================== */
async function loadMaster(
    callback,
    pageInstance =
        smartofficeBukuSuratPageInstance
){

    console.log(
        "LOADMASTER MULAI",
        pageInstance,
        smartofficeBukuSuratPageInstance
    );

    /* ==================================================
       CEK HALAMAN MASIH AKTIF
    ================================================== */
    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        return;
    }

    /* ==================================================
       JIKA MASTER SUDAH ADA
       TIDAK PERLU GET ULANG
    ================================================== */
    if(
        masterSurat &&
        Array.isArray(
            masterSurat.klasifikasi
        )
    ){
        smartofficeRenderMasterSuratKeluar();

        if(
            typeof callback ===
            "function"
        ){
            callback();
        }

        return;
    }

    try{
        /* ==================================================
           GET MASTER DARI FIRESTORE
        ================================================== */
        console.log(
            "LOADMASTER: MULAI QUERY FIRESTORE"
        );

        const res =
            await smartofficeGetMasterSuratFirestore();
            
        console.log(
            "LOADMASTER: HASIL FIRESTORE",
            res
        );

        /* ==================================================
           CEK STALE SETELAH GET
        ================================================== */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* ==================================================
           SIMPAN MASTER
        ================================================== */
        masterSurat =
            res || {};

        /* ==================================================
           BUAT KODE MAP
        ================================================== */
        masterSurat.kodeMap =
            {};

        if(
            Array.isArray(
                masterSurat.klasifikasi
            )
        ){
            masterSurat.klasifikasi.forEach(
                item => {
                    masterSurat.kodeMap[
                        item.klasifikasi
                    ] =
                        item.kode;
                }
            );
        }

        /* ==================================================
           CEK LAGI SEBELUM RENDER
        ================================================== */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* ==================================================
           RENDER MASTER
        ================================================== */
        console.log(
            "LOADMASTER: RENDER KODE SURAT",
            masterSurat
        );
        
        smartofficeRenderMasterSuratKeluar();

        if(
            typeof callback ===
            "function"
        ){
            callback();
        }
    }
    catch(error){
        /* ==================================================
           JANGAN TAMPILKAN ERROR UNTUK HALAMAN STALE
        ================================================== */
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Load Master Surat Error:",
            error
        );

        smartofficeShowToast(
            "Gagal memuat master surat.",
            "error"
        );
    }
}


/* ======================================================
   RESET VIEW STATE SURAT KELUAR
   TIDAK RESET FILTER
====================================================== */
function resetSuratKeluarViewState(){

    /* ==================================================
       RESET DATA VIEW
       FILTER TETAP DIPERTAHANKAN
    ================================================== */
    suratKeluarViewData =
        [
            ...suratKeluarAllData
        ];
}


/* ======================================================
   INIT FILTER SURAT KELUAR
====================================================== */
function initSuratKeluarFilter(){

    const tanggal =
        document.getElementById(
            "smartofficeSuratKeluarFilterTanggal"
        );

    const search =
        document.getElementById(
            "smartofficeSuratKeluarFilterSearch"
        );

    const bulan =
        document.getElementById(
            "smartofficeSuratKeluarFilterBulan"
        );

    const status =
        document.getElementById(
            "smartofficeSuratKeluarFilterStatus"
        );

    /* ==================================================
       DEFAULT TANGGAL HARI INI
       HANYA JIKA MASIH KOSONG
    ================================================== */
    if(
        tanggal &&
        !tanggal.value &&
        (!bulan || !bulan.value)
    ){

        const today =
            new Date();

        tanggal.value =
            `${today.getFullYear()}-${
                String(
                    today.getMonth() + 1
                ).padStart(
                    2,
                    "0"
                )
            }-${
                String(
                    today.getDate()
                ).padStart(
                    2,
                    "0"
                )
            }`;
    }

    /* ==================================================
       EVENT TANGGAL
    ================================================== */
    if(tanggal){

        if(
            smartofficeSuratKeluarTanggalHandler
        ){
            tanggal.removeEventListener(
                "change",
                smartofficeSuratKeluarTanggalHandler
            );
        }

        smartofficeSuratKeluarTanggalHandler =
            async function(){

                if(!tanggal.value){
                    return;
                }

                /* TANGGAL DIPILIH → BULAN KOSONG */
                if(bulan){
                    bulan.value = "";
                }

                try{

                    const res =
                        await smartofficeGetSuratKeluarFirestore(
                            tanggal.value
                        );

                    console.log(
                        "SURAT KELUAR TANGGAL:",
                        tanggal.value
                    );

                    console.log(
                        "DATA FIRESTORE:",
                        res
                    );

                    suratKeluarAllData =
                        Array.isArray(res)
                            ? res
                            : [];

                    suratKeluarViewData =
                        [
                            ...suratKeluarAllData
                        ];

                    applyFilterSuratKeluar();

                }catch(error){

                    console.error(
                        "Gagal memuat Surat Keluar berdasarkan tanggal:",
                        error
                    );

                    smartofficeShowToast(
                        "Gagal memuat Surat Keluar",
                        "error"
                    );
                }
            };

        tanggal.addEventListener(
            "change",
            smartofficeSuratKeluarTanggalHandler
        );
    }

    /* ==================================================
       EVENT BULAN
    ================================================== */
    if(bulan){

        if(
            smartofficeSuratKeluarBulanHandler
        ){
            bulan.removeEventListener(
                "change",
                smartofficeSuratKeluarBulanHandler
            );
        }

        smartofficeSuratKeluarBulanHandler =
            async function(){

                if(!bulan.value){
                    return;
                }

                /* =========================
                BULAN DIPILIH
                ========================= */
                if(tanggal){
                    tanggal.value = "";
                }

                try{

                    const res =
                        await smartofficeGetSuratKeluarFirestore(
                            bulan.value,
                            "bulan"
                        );

                    console.log(
                        "SURAT KELUAR BULAN:",
                        bulan.value
                    );

                    console.log(
                        "DATA FIRESTORE BULAN:",
                        res
                    );

                    suratKeluarAllData =
                        Array.isArray(res)
                            ? res
                            : [];

                    suratKeluarViewData =
                        [
                            ...suratKeluarAllData
                        ];

                    /* =========================
                    RENDER
                    ========================= */
                    applyFilterSuratKeluar();

                }catch(error){

                    console.error(
                        "Gagal memuat Surat Keluar berdasarkan bulan:",
                        error
                    );

                    smartofficeShowToast(
                        "Gagal memuat Surat Keluar",
                        "error"
                    );
                }
            };

        bulan.addEventListener(
            "change",
            smartofficeSuratKeluarBulanHandler
        );
    }

    /* ==================================================
       EVENT SEARCH
    ================================================== */
    if(search){

        if(
            smartofficeSuratKeluarSearchHandler
        ){
            search.removeEventListener(
                "input",
                smartofficeSuratKeluarSearchHandler
            );
        }

        smartofficeSuratKeluarSearchHandler =
            function(){

                applyFilterSuratKeluar();

            };

        search.addEventListener(
            "input",
            smartofficeSuratKeluarSearchHandler
        );
    }

    /* ==================================================
       EVENT STATUS
    ================================================== */
    if(status){

        if(
            smartofficeSuratKeluarStatusHandler
        ){
            status.removeEventListener(
                "change",
                smartofficeSuratKeluarStatusHandler
            );
        }

        smartofficeSuratKeluarStatusHandler =
            function(){

                applyFilterSuratKeluar();

            };

        status.addEventListener(
            "change",
            smartofficeSuratKeluarStatusHandler
        );
    }

    /* ==================================================
       EVENT RESET
    ================================================== */
    const resetButton =
        document.getElementById(
            "smartofficeSuratKeluarResetButton"
        );

    if(resetButton){

        if(
            smartofficeSuratKeluarResetHandler
        ){
            resetButton.removeEventListener(
                "click",
                smartofficeSuratKeluarResetHandler
            );
        }

        smartofficeSuratKeluarResetHandler =
            async function(){

                const today =
                    new Date();

                const tanggalHariIni =
                    `${today.getFullYear()}-${
                        String(
                            today.getMonth() + 1
                        ).padStart(2, "0")
                    }-${
                        String(
                            today.getDate()
                        ).padStart(2, "0")
                    }`;

                if(tanggal){
                    tanggal.value =
                        tanggalHariIni;
                }

                if(bulan){
                    bulan.value = "";
                }

                if(search){
                    search.value = "";
                }

                if(status){
                    status.value = "";
                }

                await loadDataSuratKeluar(
                    smartofficeBukuSuratPageInstance
                );
            };

        resetButton.addEventListener(
            "click",
            smartofficeSuratKeluarResetHandler
        );
    }

    /* ==================================================
       EVENT PRINT
    ================================================== */
    const printButton =
        document.querySelector(
            ".smartoffice-suratkeluar-print-button"
        );

    if (printButton) {
        printButton.addEventListener(
            "click",
            smartofficePrintSuratKeluar
        );
    }
}


/* ======================================================
   INIT DROPDOWN BULAN SURAT KELUAR
   SELALU JANUARI - DESEMBER
====================================================== */
function initBulanSuratKeluar(){

    const select =
        document.getElementById(
            "smartofficeSuratKeluarFilterBulan"
        );

    if(!select){
        return;
    }

    /* ==================================================
       RESET OPTION
    ================================================== */
    select.innerHTML = `
        <option value="">
            Pilih Bulan
        </option>
    `;

    /* ==================================================
       TAHUN AKTIF
    ================================================== */
    const today =
        new Date();

    const tahun =
        today.getFullYear();

    /* ==================================================
       RENDER JANUARI - DESEMBER
    ================================================== */
    for(
        let bulan = 1;
        bulan <= 12;
        bulan++
    ){

        const key =
            `${tahun}-${String(
                bulan
            ).padStart(
                2,
                "0"
            )}`;

        const option =
            document.createElement(
                "option"
            );

        option.value =
            key;

        option.textContent =
            formatBulanIndonesia(
                key
            );

        select.appendChild(
            option
        );
    }
}


/* ======================================================
   INIT AUTO KODE SURAT
   KODE SUDAH DIISI OLEH CUSTOM KLASIFIKASI
====================================================== */
function initAutoKodeSurat(){

    const klasifikasi =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasi"
        );

    const kodeField =
        document.getElementById(
            "smartofficeSuratKeluarKodeSurat"
        );

    if(
        !klasifikasi ||
        !kodeField
    ){
        return;
    }

    const selected =
        String(
            klasifikasi.value || ""
        ).trim();

    if(
        !selected
    ){
        return;
    }

    const kode =
        masterSurat
            ?.kodeMap
            ?.[
                selected
            ] || "";

    if(
        kode &&
        !kodeField.value
    ){
        kodeField.value =
            kode;
    }
}


/* ======================================================
   APPLY FILTER SURAT KELUAR
====================================================== */
function applyFilterSuratKeluar(){

    const search =
        document.getElementById(
            "smartofficeSuratKeluarFilterSearch"
        )?.value
        ?.trim()
        .toLowerCase() || "";

    const bulan =
        document.getElementById(
            "smartofficeSuratKeluarFilterBulan"
        )?.value || "";

    const tanggal =
        document.getElementById(
            "smartofficeSuratKeluarFilterTanggal"
        )?.value || "";

    const status =
        document.getElementById(
            "smartofficeSuratKeluarFilterStatus"
        )?.value || "";

    suratKeluarViewData =
        suratKeluarAllData.filter(item => {

            /* SEARCH */
            if(search){
                const text = `
                    ${item.nomor || ""}
                    ${item.nomorSurat || ""}
                    ${item.tujuan || ""}
                    ${item.perihal || ""}
                `.toLowerCase();

                if(!text.includes(search)){
                    return false;
                }
            }

            /* STATUS */
            if(status){
                const itemStatus =
                    item.status || "DRAFT";

                if(itemStatus !== status){
                    return false;
                }
            }

            /* TANGGAL */
            if(tanggal){
                const [dd,mm,yyyy] =
                    (item.tanggal || "").split("-");

                if(dd && mm && yyyy){
                    const itemTanggal =
                        `${yyyy}-${mm}-${dd}`;

                    if(itemTanggal !== tanggal){
                        return false;
                    }

                }else{
                    return false;
                }
            }

            /* BULAN */
            if(bulan){

                const [dd,mm,yyyy] =
                    (item.tanggal || "").split("-");

                const itemBulan =
                    `${yyyy}-${mm}`;

                if(itemBulan !== bulan){
                    return false;
                }
            }

            return true;
        });

    renderSuratKeluar();
}


/* ======================================================
   RESET FILTER SURAT KELUAR
====================================================== */
async function resetFilterSuratKeluar(){

    const search =
        document.getElementById(
            "smartofficeSuratKeluarFilterSearch"
        );

    const bulan =
        document.getElementById(
            "smartofficeSuratKeluarFilterBulan"
        );

    const tanggal =
        document.getElementById(
            "smartofficeSuratKeluarFilterTanggal"
        );

    const status =
        document.getElementById(
            "smartofficeSuratKeluarFilterStatus"
        );

    /* ==================================================
       RESET SEARCH
    ================================================== */
    if(search){
        search.value = "";
    }

    /* ==================================================
       RESET BULAN
    ================================================== */
    if(bulan){
        bulan.value = "";
    }

    /* ==================================================
       TANGGAL HARI INI
    ================================================== */
    const today =
        new Date();

    const hariIni =
        `${today.getFullYear()}-${
            String(
                today.getMonth() + 1
            ).padStart(
                2,
                "0"
            )
        }-${
            String(
                today.getDate()
            ).padStart(
                2,
                "0"
            )
        }`;

    if(tanggal){
        tanggal.value =
            hariIni;
    }

    /* ==================================================
       RESET STATUS
    ================================================== */
    if(status){
        status.value = "";
    }

    /* ==================================================
       LOAD ULANG FIRESTORE
       HANYA HARI INI
    ================================================== */
    const pageInstance =
        smartofficeBukuSuratPageInstance;

    try{
        const res =
            await smartofficeGetSuratKeluarFirestore(
                hariIni,
                "tanggal"
            );
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        suratKeluarAllData =
            Array.isArray(res)
                ? res
                : [];

        suratKeluarViewData =
            [
                ...suratKeluarAllData
            ];

        applyFilterSuratKeluar();

        suratKeluarLoaded =
            true;

    }catch(error){
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Reset Surat Keluar Error:",
            error
        );

        smartofficeShowToast(
            "Gagal memuat ulang Surat Keluar.",
            "error"
        );
    }
}


/* ======================================================
   RENDER CARD SURAT KELUAR
====================================================== */
function renderSuratKeluar(){

    const list =
        document.getElementById(
            "smartofficeSuratKeluarList"
        );

    if(!list){
        return;
    }

    /* ==================================================
       ROLE LOGIN
    ================================================== */
    const sessionData =
        smartofficeGetSession();

    const currentRole =
        String(
            sessionData?.role || ""
        )
        .trim()
        .toUpperCase();

    const canEdit =
        [
            "ADMIN",
            "PJ",
            "KAPUS",
            "SUPERADMIN",
            "ADUM"
        ].includes(currentRole);

    const canUnlock = [
        "ADMIN",
        "SUPERADMIN"
    ].includes(currentRole);

    // Semua role dapat melihat Surat Keluar.
    const canView = true;

    // Role yang boleh membuat dan mengubah Surat Tugas.
    const canCreateSuratTugas = [
        "PJ",
        "ADMIN",
        "SUPERADMIN",
        "ADUM"
    ].includes(currentRole);

    /* ==================================================
       EMPTY STATE
    ================================================== */
    if(
        !Array.isArray(suratKeluarViewData) ||
        suratKeluarViewData.length === 0
    ){
        list.innerHTML =
        `
        <div
            class="
                smartoffice-suratmasuk-empty
            "
        >
            <div
                class="
                    smartoffice-suratmasuk-empty-icon
                "
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <rect
                        x="3"
                        y="5"
                        width="18"
                        height="14"
                        rx="2"
                    />
                    <polyline
                        points="
                            3 7
                            12 13
                            21 7
                        "
                    />
                </svg>
            </div>

            <strong>
                Tidak ada surat keluar
            </strong>

            <span>
                Belum terdapat surat keluar
                yang sesuai dengan filter.
            </span>
        </div>
        `;

        return;
    }

    /* ==================================================
       RENDER CARD
    ================================================== */
    list.innerHTML =
        suratKeluarViewData.map(item => {

            const status =
                (item.status || "DRAFT")
                    .toUpperCase();

            const isLock =
                status === "LOCK";

            const statusClass =
                isLock
                    ? "smartoffice-suratkeluar-status-lock"
                    : "smartoffice-suratkeluar-status-draft";

            const statusText =
                isLock
                    ? "Terkunci"
                    : "Draft";

            /* ==========================================
               ACTION
            ========================================== */
            let actionButton = "";

            /*
             * DRAFT
             * ------------------------------------------
             * ADMIN
             * PJ
             * KAPUS
             * SUPERADMIN
             * = Ubah Surat
             */
            if(!isLock && canEdit){
                actionButton = `
                    <button
                        type="button"
                        class="
                            smartoffice-suratkeluar-card-action
                            smartoffice-suratkeluar-action-edit
                        "
                        onclick="
                            openEditModalByRowIndex(
                                ${item.rowIndex}
                            )
                        "
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <path d="M12 20h9"/>
                            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>
                        </svg>
                        <span>Ubah Isi Penomoran</span>
                    </button>
                `;
            }

            /*
             * LOCK
             * ------------------------------------------
             * ADMIN dan SUPERADMIN
             * = Buka Lock
             */
            if(isLock && canUnlock){
                actionButton = `
                    <button
                        type="button"
                        class="
                            smartoffice-suratkeluar-card-action
                            smartoffice-suratkeluar-action-lock
                        "
                        onclick="
                            smartofficeBukaLockSuratKeluar(
                                ${item.rowIndex}
                            )
                        "
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        >
                            <rect
                                x="5"
                                y="10"
                                width="14"
                                height="10"
                                rx="2"
                            />
                            <path d="M8 10V7a4 4 0 0 1 8 0v3"/>
                        </svg>
                        <span>Buka Lock</span>
                    </button>
                `;
            }            

            /* ==========================================
               ACTION SURAT TUGAS
               Hanya untuk klasifikasi:
               800.1.11.1 - Surat Perintah Dinas/Surat Tugas
            ========================================== */

            // Normalisasi klasifikasi agar aman terhadap spasi.
            const klasifikasiSurat = String(
                item.klasifikasi || ""
            )
            .trim()
            .replace(/\s+/g, " ");

            // Klasifikasi yang diizinkan untuk Surat Tugas.
            const isKlasifikasiSuratTugas =
                klasifikasiSurat ===
                "800.1.11.1 - Surat Perintah Dinas/Surat Tugas";

            // Surat Tugas yang sudah ada tetap bisa dilihat USER.
            // Surat Tugas baru hanya bisa dibuat oleh role yang berwenang.
            const suratTugasButton =
                canView &&
                isKlasifikasiSuratTugas &&
                (Boolean(item.suratTugas) || canCreateSuratTugas)
                    ? `
                        <button
                            type="button"
                            class="
                                smartoffice-suratkeluar-card-action
                                smartoffice-suratkeluar-action-tugas
                            "
                            data-action="buat-surat-tugas"
                            data-firestore-id="${String(item.firestoreId || "")}"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <path d="M6 2h9l3 3v17H6z"/>
                                <path d="M14 2v4h4"/>
                                <path d="M9 12h6"/>
                                <path d="M9 16h6"/>
                            </svg>

                            <span>
                                ${item.suratTugas ? "Lihat Surat Tugas" : "Buat Surat Tugas"}
                            </span>
                        </button>
                    `
                    : "";

            /*
             * FOOTER
             * ------------------------------------------
             * USER / role lain pada LOCK:
             * hanya Lihat Surat
             */
            // Menentukan layout footer berdasarkan jumlah aksi yang tersedia.
            const hasFooterAction =
                Boolean(actionButton || suratTugasButton);

            const footerClass =
                hasFooterAction
                    ? "smartoffice-suratkeluar-card-footer"
                    : "smartoffice-suratkeluar-card-footer smartoffice-suratkeluar-card-footer-single";

            return `

                <div class="smartoffice-suratkeluar-card">

                    <!-- ==================================
                         HEADER
                    ================================== -->
                    <div class="smartoffice-suratkeluar-card-header">
                        <div class="smartoffice-suratkeluar-card-title-wrap">
                            <div
                                class="smartoffice-suratkeluar-card-icon"
                                style="
                                    color:#2563eb;
                                    background:#eff6ff;
                                "
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path d="M6 2h9l3 3v17H6z"/>
                                    <path d="M14 2v4h4"/>
                                    <path d="M9 11h6"/>
                                    <path d="M9 15h6"/>
                                </svg>
                            </div>

                            <div class="smartoffice-suratkeluar-card-title-content">
                                <div class="smartoffice-suratkeluar-card-number">
                                    ${item.nomorSurat || item.nomor || "-"}
                                </div>

                                <div class="smartoffice-suratkeluar-card-date">
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="1.8"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    >
                                        <rect
                                            x="3"
                                            y="4"
                                            width="18"
                                            height="17"
                                            rx="2"
                                        />
                                        <path d="M16 2v4"/>
                                        <path d="M8 2v4"/>
                                        <path d="M3 10h18"/>
                                        <path d="M8 14h.01"/>
                                        <path d="M12 14h.01"/>
                                        <path d="M16 14h.01"/>
                                    </svg>
                                    ${item.tanggal || "-"}
                                </div>
                            </div>
                        </div>

                        <div class="
                            smartoffice-suratkeluar-card-status
                            ${statusClass}
                        ">
                            <span class="smartoffice-suratkeluar-status-dot"></span>
                            ${statusText}
                        </div>
                    </div>

                    <!-- ==================================
                         INFORMASI SURAT
                    ================================== -->
                    <div class="smartoffice-suratkeluar-card-info">
                        <div class="smartoffice-suratkeluar-card-grid">

                            <!-- TUJUAN -->
                            <div class="smartoffice-suratkeluar-card-row">
                                <div
                                    class="smartoffice-suratkeluar-card-label"
                                    style="display:flex;align-items:center;gap:6px;"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        width="13"
                                        height="13"
                                        fill="none"
                                        stroke="#7c3aed"
                                        stroke-width="1.8"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    >
                                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                                        <circle cx="12" cy="7" r="4"/>
                                    </svg>
                                    TUJUAN/PENERIMA
                                </div>

                                <div class="smartoffice-suratkeluar-card-value">
                                    ${
                                        item.tujuan
                                            ? String(item.tujuan)
                                                .split(";")
                                                .map(nama => nama.trim())
                                                .filter(Boolean)
                                                .map(nama => `
                                                    <span
                                                        style="
                                                            color:#5b21b6;
                                                            font-weight:600;
                                                        "
                                                    >
                                                        ${nama}
                                                    </span>
                                                `)
                                                .join(' <span style="color:#94a3b8;">·</span> ')
                                            : "-"
                                    }
                                </div>
                            </div>

                            <!-- SIFAT -->
                            <div class="smartoffice-suratkeluar-card-row">
                                <div
                                    class="smartoffice-suratkeluar-card-label"
                                    style="display:flex;align-items:center;gap:6px;"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        width="13"
                                        height="13"
                                        fill="none"
                                        stroke="#2563eb"
                                        stroke-width="1.8"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    >
                                        <path d="M6 2h9l3 3v17H6z"/>
                                        <path d="M14 2v4h4"/>
                                        <path d="M9 12h6"/>
                                        <path d="M9 16h4"/>
                                    </svg>
                                    SIFAT SURAT
                                </div>

                                <div class="smartoffice-suratkeluar-card-value">
                                    ${item.sifat || "-"}
                                </div>
                            </div>
                        </div>

                        <!-- KLASIFIKASI -->
                        <div class="smartoffice-suratkeluar-card-full">
                            <div
                                class="smartoffice-suratkeluar-card-label"
                                style="display:flex;align-items:center;gap:6px;"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    width="13"
                                    height="13"
                                    fill="none"
                                    stroke="#16a34a"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path d="M20.59 13.41 11 3.82V3H4v7h.82l9.59 9.59a2 2 0 0 0 2.83 0l3.35-3.35a2 2 0 0 0 0-2.83z"/>
                                    <circle cx="7.5" cy="6.5" r="1"/>
                                </svg>
                                KLASIFIKASI SURAT
                            </div>

                            <div class="smartoffice-suratkeluar-card-value">
                                ${item.klasifikasi || "-"}
                            </div>
                        </div>

                        <!-- PERIHAL -->
                        <div class="smartoffice-suratkeluar-card-perihal">
                            <div
                                class="smartoffice-suratkeluar-card-label"
                                style="display:flex;align-items:center;gap:6px;"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    width="13"
                                    height="13"
                                    fill="none"
                                    stroke="#ea580c"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path d="M6 2h9l3 3v17H6z"/>
                                    <path d="M14 2v4h4"/>
                                    <path d="M9 12h6"/>
                                    <path d="M9 16h6"/>
                                </svg>
                                PERIHAL
                            </div>

                            <div class="smartoffice-suratkeluar-card-value">
                                ${item.perihal || "-"}
                            </div>
                        </div>
                    </div>

                    <!-- ==================================
                         ACTION
                    ================================== -->
                    <div class="${footerClass}">
                        ${
                            canView &&
                            item.file
                            ?
                            `
                            <button
                                type="button"
                                class="
                                    smartoffice-suratkeluar-card-action
                                    smartoffice-suratkeluar-action-view
                                "
                                onclick="
                                    smartofficeOpenPreviewDokumen(
                                        '${smartofficeGetDriveFileId(item.file)}',
                                        'Surat Keluar'
                                    )
                                "
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path d="M4 4h16v16H4z"/>
                                    <path d="M8 8h8"/>
                                    <path d="M8 12h8"/>
                                    <path d="M8 16h5"/>
                                </svg>

                                <span>Lihat Surat</span>
                            </button>
                            `
                            :
                            ""
                        }
                        ${actionButton}

                        ${suratTugasButton}
                    </div>
                </div>
            `;
        }).join("");
}


/* ======================================================
   INIT EVENT TOMBOL SURAT TUGAS
   Dipasang setiap kali halaman Buku Surat dibuka.
====================================================== */
function smartofficeInitSuratTugasButton(){

    const list = document.getElementById(
        "smartofficeSuratKeluarList"
    );

    if(!list){
        return;
    }

    // Lepas listener lama agar tidak terjadi event ganda.
    if(smartofficeSuratTugasClickHandler){
        list.removeEventListener(
            "click",
            smartofficeSuratTugasClickHandler
        );
    }

    // Pasang listener tombol Surat Tugas.
    smartofficeSuratTugasClickHandler = function(event){

        const button = event.target.closest(
            '[data-action="buat-surat-tugas"]'
        );

        if(!button || !list.contains(button)){
            return;
        }

        const firestoreId = button.dataset.firestoreId;

        const item = suratKeluarViewData.find(
            surat => String(surat.firestoreId || "") === firestoreId
        );

        if(!item){
            smartofficeShowToast(
                "Data Surat Keluar tidak ditemukan.",
                "error"
            );
            return;
        }

        smartofficeOpenFormSuratTugas(item);
    };

    list.addEventListener(
        "click",
        smartofficeSuratTugasClickHandler
    );
}


/* ======================================================
   RENDER FORM SURAT KELUAR
====================================================== */
function smartofficeRenderFormSuratKeluar(data = null){

    const body =
        document.getElementById(
            "smartofficeSuratKeluarFormBody"
        );

    if(!body){
        return;
    }

    const isEdit = !!data;

    const tanggalSurat =
        parseTanggalMasuk(
            data?.tanggal
        );

    const tglSuratInput =
        tanggalSurat
            ? [
                tanggalSurat.getFullYear(),
                String(
                    tanggalSurat.getMonth() + 1
                ).padStart(2, "0"),
                String(
                    tanggalSurat.getDate()
                ).padStart(2, "0")
            ].join("-")
            : "";

    body.innerHTML = `
        <form id="smartofficeSuratKeluarForm">

            <!-- ROW INDEX -->
            <input
                type="hidden"
                id="smartofficeSuratKeluarRowIndex"
                value="${data?.rowIndex || ""}"
            >

            <!-- NOMOR & TANGGAL -->
            <div class="smartoffice-suratkeluar-form-grid">
                <div class="smartoffice-suratkeluar-form-group">
                    <label>
                        Nomor Surat
                    </label>

                    <input
                        type="text"
                        id="smartofficeSuratKeluarNomorSurat"
                        value="${data?.nomor || ""}"
                        readonly
                    >
                </div>

                <div class="smartoffice-suratkeluar-form-group">
                    <label>
                        Tanggal Surat
                    </label>

                    <input
                        type="date"
                        id="smartofficeSuratKeluarTglSurat"
                        value="${tglSuratInput}"
                        readonly
                    >
                </div>

                <!-- KLASIFIKASI & KODE SURAT -->
                <div class="smartoffice-suratkeluar-form-classification-row">

                    <!-- KLASIFIKASI -->
                    <div class="smartoffice-suratkeluar-form-group">
                        <label>Klasifikasi Surat</label>
                        <div
                            id="smartofficeSuratKeluarKlasifikasiDropdown"
                            class="smartoffice-suratkeluar-custom-select"
                        >
                            <button
                                type="button"
                                id="smartofficeSuratKeluarKlasifikasiButton"
                                class="smartoffice-suratkeluar-custom-select-button"
                            >
                                <span id="smartofficeSuratKeluarKlasifikasiText">
                                    -- Pilih Klasifikasi --
                                </span>

                                <span class="smartoffice-suratkeluar-custom-select-arrow">
                                    ▾
                                </span>
                            </button>
                            
                            <div
                                id="smartofficeSuratKeluarKlasifikasiOptions"
                                class="smartoffice-suratkeluar-custom-select-options"
                            >
                                <!-- PENCARIAN KODE / NAMA KLASIFIKASI -->
                                <div class="smartoffice-klasifikasi-search">
                                    <input
                                        type="text"
                                        id="smartofficeSuratKeluarKlasifikasiSearch"
                                        placeholder="Cari kode atau klasifikasi..."
                                        autocomplete="off"
                                    >
                                </div>

                                <!-- DAFTAR HASIL KLASIFIKASI -->
                                <div
                                    id="smartofficeSuratKeluarKlasifikasiList"
                                ></div>
                            </div>

                        </div>

                        <input
                            type="hidden"
                            id="smartofficeSuratKeluarKlasifikasi"
                            value="${data?.klasifikasi || ""}"
                        >
                    </div>

                    <!-- KODE SURAT -->
                    <div class="smartoffice-suratkeluar-form-group">
                        <label>Kode Surat</label>
                        <input
                            type="text"
                            id="smartofficeSuratKeluarKodeSurat"
                            value="${data?.kode || ""}"
                            readonly
                        >
                    </div>
                </div>

                <!-- SIFAT -->
                <div class="smartoffice-suratkeluar-form-group">
                    <label>
                        Sifat Surat
                    </label>

                    <select
                        id="smartofficeSuratKeluarSifat"
                    >
                        <option value="">
                            -- Pilih --
                        </option>

                        <option value="Biasa">
                            Biasa
                        </option>

                        <option value="Penting">
                            Penting
                        </option>

                        <option value="Rahasia">
                            Rahasia
                        </option>
                    </select>
                </div>

                <!-- TUJUAN -->
                <div class="smartoffice-suratkeluar-form-group">
                    <label>
                        Tujuan / Penerima
                    </label>

                    <div
                        id="smartofficeSuratKeluarTujuan"
                        class="smartoffice-disposisi-select"
                    >
                        <!-- SELECTED -->
                        <div
                            class="smartoffice-disposisi-selected"
                            tabindex="0"
                        >
                            <div
                                class="smartoffice-disposisi-values"
                            >
                                <span
                                    class="smartoffice-disposisi-placeholder"
                                >
                                    Pilih Tujuan / Penerima
                                </span>
                            </div>

                            <svg
                                class="smartoffice-disposisi-arrow"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <path d="m6 9 6 6 6-6"/>
                            </svg>
                        </div>

                        <!-- DROPDOWN -->
                        <div
                            class="smartoffice-disposisi-dropdown"
                        >
                            <!-- SEARCH -->
                            <div
                                class="smartoffice-disposisi-search"
                            >
                                <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <circle
                                        cx="11"
                                        cy="11"
                                        r="7"
                                    />

                                    <path
                                        d="m20 20-4-4"
                                    />
                                </svg>

                                <input
                                    type="text"
                                    class="smartoffice-disposisi-search-input"
                                    placeholder="Cari nama..."
                                    autocomplete="off"
                                >
                            </div>

                            <!-- OPTIONS -->
                            <div
                                class="smartoffice-disposisi-options"
                            ></div>
                        </div>
                    </div>
                </div>

                <!-- PERIHAL -->
                <div class="smartoffice-suratkeluar-form-group smartoffice-suratkeluar-form-full">
                    <label>
                        Perihal
                    </label>

                    <textarea
                        id="smartofficeSuratKeluarPerihal"
                        rows="3"
                    >${data?.perihal || ""}</textarea>
                </div>

                <!-- PENANDATANGAN -->
                <div class="smartoffice-suratkeluar-form-group">
                    <label>
                        Pejabat Penandatangan
                    </label>

                    <select
                        id="smartofficeSuratKeluarPenandatangan"
                    >
                        <option value="">
                            -- Pilih --
                        </option>
                    </select>
                </div>

                <!-- KETERANGAN -->
                <div class="smartoffice-suratkeluar-form-group">
                    <label>
                        Keterangan
                    </label>

                    <textarea
                        id="smartofficeSuratKeluarKeterangan"
                        rows="2"
                    >${data?.keterangan || ""}</textarea>
                </div>

                <!-- FILE -->
                <div class="smartoffice-suratkeluar-form-group smartoffice-suratkeluar-form-full">
                    <label>Upload File Surat</label>
                    <div
                        id="smartofficeSuratKeluarUploadBox"
                        class="smartoffice-suratkeluar-upload-box"
                    >
                        <input
                            type="file"
                            id="smartofficeSuratKeluarFile"
                            accept=".pdf,.jpg,.jpeg,.png"
                            hidden
                        >

                        <div
                            id="smartofficeSuratKeluarUploadEmpty"
                            class="smartoffice-suratkeluar-upload-empty"
                        >
                            <div class="smartoffice-suratkeluar-upload-icon">
                                <svg viewBox="0 0 24 24">
                                    <path d="M12 16V4"/>
                                    <path d="M7 9l5-5 5 5"/>
                                    <path d="M5 20h14"/>
                                </svg>
                            </div>

                            <div class="smartoffice-suratkeluar-upload-title">
                                Pilih File Surat
                            </div>

                            <div class="smartoffice-suratkeluar-upload-text">
                                PDF, JPG atau PNG · Maksimal 2 MB
                            </div>

                            <button
                                type="button"
                                id="smartofficeSuratKeluarUploadButton"
                                class="smartoffice-suratkeluar-upload-button"
                            >
                                Pilih File
                            </button>
                        </div>

                        <!-- FILE TERPILIH -->
                        <div
                            id="smartofficeSuratKeluarUploadSelected"
                            class="smartoffice-suratkeluar-upload-selected"
                            style="display:none;"
                        >
                            <div class="smartoffice-suratkeluar-file-icon">
                                <svg viewBox="0 0 24 24">
                                    <path d="M6 2h9l3 3v17H6z"/>
                                    <path d="M14 2v4h4"/>
                                    <path d="M9 12h6"/>
                                    <path d="M9 16h5"/>
                                </svg>
                            </div>

                            <div class="smartoffice-suratkeluar-file-info">
                                <div
                                    id="smartofficeSuratKeluarFileName"
                                    class="smartoffice-suratkeluar-file-name"
                                >
                                    -
                                </div>

                                <div
                                    id="smartofficeSuratKeluarFileSize"
                                    class="smartoffice-suratkeluar-file-size"
                                >
                                    -
                                </div>

                            </div>

                            <button
                                type="button"
                                id="smartofficeSuratKeluarFileRemove"
                                class="smartoffice-suratkeluar-file-remove"
                                title="Hapus file"
                            >
                                ×
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- ACTION -->
            <div class="smartoffice-suratkeluar-form-actions">
                <button
                    type="button"
                    class="smartoffice-suratkeluar-form-button reset"
                    onclick="smartofficeResetFormSuratKeluar()"
                >
                    Reset
                </button>
                <button
                    type="button"
                    id="smartofficeSuratKeluarFormCancel"
                    class="smartoffice-suratkeluar-form-button smartoffice-suratkeluar-form-cancel"
                >
                    Batal
                </button>

                <button
                    type="submit"
                    id="smartofficeSuratKeluarFormSubmit"
                    class="smartoffice-suratkeluar-form-button smartoffice-suratkeluar-form-submit"
                >
                    Simpan
                </button>
            </div>
        </form>
    `;

    /* ==================================================
       MASTER DROPDOWN
    ================================================== */
    smartofficeRenderMasterSuratKeluar();
    renderTujuanSuratKeluar(data);

    /* ==================================================
       BATAL
    ================================================== */
    const cancel =
        document.getElementById(
            "smartofficeSuratKeluarFormCancel"
        );

    if(cancel){
        cancel.onclick = function(){
            smartofficeCloseFormSuratKeluar();
        };
    }

    /* ==================================================
       CLOSE MODAL
    ================================================== */
    const closeButton =
        document.getElementById(
            "smartofficeSuratKeluarFormClose"
        );

    if(closeButton){

        closeButton.onclick =
            function(){
                smartofficeCloseFormSuratKeluar();
            };
    }

    /* ==================================================
       SUBMIT
    ================================================== */
    const form =
        document.getElementById(
            "smartofficeSuratKeluarForm"
        );

    if(form){
        form.onsubmit =
            function(event){
                event.preventDefault();
                smartofficeSubmitSuratKeluar(
                    event
                );
            };
    }

    /* ==================================================
       UPLOAD FILE SURAT
    ================================================== */
    const fileInput =
        document.getElementById(
            "smartofficeSuratKeluarFile"
        );

    const uploadButton =
        document.getElementById(
            "smartofficeSuratKeluarUploadButton"
        );

    const uploadEmpty =
        document.getElementById(
            "smartofficeSuratKeluarUploadEmpty"
        );

    const uploadSelected =
        document.getElementById(
            "smartofficeSuratKeluarUploadSelected"
        );

    const fileName =
        document.getElementById(
            "smartofficeSuratKeluarFileName"
        );

    const fileSize =
        document.getElementById(
            "smartofficeSuratKeluarFileSize"
        );

    const fileRemove =
        document.getElementById(
            "smartofficeSuratKeluarFileRemove"
        );

    /* ==================================================
    BUKA FILE PICKER
    ================================================== */
    if(uploadButton && fileInput){
        uploadButton.onclick =
            function(event){
                event.stopPropagation();
                fileInput.click();
            };
    }

    /* ==================================================
    PILIH FILE
    ================================================== */
    if(fileInput){
        fileInput.onchange =
            function(){
                const file =
                    this.files?.[0];

                if(!file){
                    return;
                }

                /* BATAS 2 MB */
                const maxSize =
                    2 * 1024 * 1024;

                if(file.size > maxSize){
                    smartofficeShowToast(
                        "Ukuran file maksimal 2 MB",
                        "error"
                    );

                    this.value = "";

                    return;
                }

                /* FORMAT FILE */
                const allowedTypes = [
                    "application/pdf",
                    "image/jpeg",
                    "image/png"
                ];

                if(
                    !allowedTypes.includes(
                        file.type
                    )
                ){
                    smartofficeShowToast(
                        "Format file harus PDF, JPG atau PNG",
                        "error"
                    );

                    this.value = "";
                    return;
                }

                /* TAMPILKAN FILE */
                if(fileName){
                    fileName.textContent =
                        file.name;
                }

                if(fileSize){
                    fileSize.textContent =
                        formatFileSizeSuratKeluar(
                            file.size
                        );
                }

                if(uploadEmpty){
                    uploadEmpty.style.display =
                        "none";
                }

                if(uploadSelected){
                    uploadSelected.style.display =
                        "flex";
                }
            };
    }

    /* ==================================================
    HAPUS FILE
    ================================================== */
    if(fileRemove){
        fileRemove.onclick =
            function(){
                if(fileInput){
                    fileInput.value = "";
                }

                if(uploadSelected){
                    uploadSelected.style.display =
                        "none";
                }

                if(uploadEmpty){
                    uploadEmpty.style.display =
                        "flex";
                }
            };
    }
}


/* ======================================================
   TUJUAN SURAT KELUAR
   CUSTOM MULTI SELECT
====================================================== */
function renderTujuanSuratKeluar(
    data = null,
    pageInstance = smartofficeBukuSuratPageInstance
){

    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        return;
    }

    const container =
        document.getElementById(
            "smartofficeSuratKeluarTujuan"
        );

    if(!container){
        return;
    }

    /* ==================================================
       CEGAH KLIK DALAM DROPDOWN
    ================================================== */
    if(!container.dataset.clickReady){
        container.addEventListener(
            "click",
            function(event){
                event.stopPropagation();
            }
        );

        container.dataset.clickReady = "1";
    }

    const values =
        container.querySelector(
            ".smartoffice-disposisi-values"
        );

    const options =
        container.querySelector(
            ".smartoffice-disposisi-options"
        );

    const selectedArea =
        container.querySelector(
            ".smartoffice-disposisi-selected"
        );

    const searchInput =
        container.querySelector(
            ".smartoffice-disposisi-search-input"
        );
    if(
        !values ||
        !options ||
        !selectedArea
    ){
        return;
    }

    /* ==================================================
       RESTORE DATA EDIT
    ================================================== */
    smartofficeSuratKeluarTujuanSelected =
        data?.tujuan
            ? String(data.tujuan)
                .split(";")
                .map(
                    item =>
                        item.trim()
                )
                .filter(Boolean)
            : [];

    /* ==================================================
       MASTER TUJUAN
       SUDAH TERSEDIA DARI renderMaster
    ================================================== */
    const tujuan =
        Array.isArray(
            masterSurat?.tujuan
        )
            ? masterSurat.tujuan
            : [];

    /* ==================================================
       RENDER OPTIONS
    ================================================== */
    function renderOptions(
        keyword = ""
    ){

        const search =
            String(
                keyword || ""
            )
                .trim()
                .toLowerCase();

        const filtered =
            tujuan.filter(
                nama =>
                    String(
                        nama || ""
                    )
                        .toLowerCase()
                        .includes(
                            search
                        )
            );
        if(
            !filtered.length
        ){
            options.innerHTML = `
                <div
                    class="
                        smartoffice-disposisi-empty
                    "
                >
                    Tidak ada nama ditemukan
                </div>
            `;

            return;
        }

        options.innerHTML =
            filtered.map(
                nama => {
                    const value =
                        String(
                            nama || ""
                        ).trim();

                    const selected =
                        smartofficeSuratKeluarTujuanSelected
                            .includes(
                                value
                            );

                    return `
                        <div
                            class="
                                smartoffice-disposisi-option
                                ${selected ? "selected" : ""}
                            "
                            data-value="${value.replace(/"/g, "&quot;")}"
                        >

                            <span
                                class="
                                    smartoffice-disposisi-check
                                "
                            >
                                ${
                                    selected
                                        ? `
                                            <svg
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                stroke-width="2.5"
                                                stroke-linecap="round"
                                                stroke-linejoin="round"
                                            >
                                                <polyline
                                                    points="20 6 9 17 4 12"
                                                />
                                            </svg>
                                        `
                                        : ""
                                }
                            </span>

                            <span
                                class="
                                    smartoffice-disposisi-option-name
                                "
                            >
                                ${value}
                            </span>

                        </div>
                    `;
                }
            )
            .join("");

        /* ==================================================
           CLICK OPTION
        ================================================== */
        options
            .querySelectorAll(
                ".smartoffice-disposisi-option"
            )
            .forEach(
                option => {
                    option.addEventListener(
                        "click",
                        function(){
                            const value =
                                this.dataset.value;

                            const index =
                                smartofficeSuratKeluarTujuanSelected
                                    .indexOf(
                                        value
                                    );
                            if(
                                index === -1
                            ){
                                smartofficeSuratKeluarTujuanSelected
                                    .push(
                                        value
                                    );
                            }
                            else{
                                smartofficeSuratKeluarTujuanSelected
                                    .splice(
                                        index,
                                        1
                                    );
                            }

                            renderSelected();
                            renderOptions(
                                searchInput?.value || ""
                            );
                        }
                    );
                }
            );
    }

    /* ==================================================
       RENDER CHIP TERPILIH
    ================================================== */
    function renderSelected(){
        values.innerHTML = "";
        if(
            !smartofficeSuratKeluarTujuanSelected.length
        ){
            values.innerHTML = `
                <span
                    class="
                        smartoffice-disposisi-placeholder
                    "
                >
                    Pilih Tujuan / Penerima
                </span>
            `;

            return;
        }

        smartofficeSuratKeluarTujuanSelected
            .forEach(
                value => {
                    const chip =
                        document.createElement(
                            "span"
                        );

                    chip.className =
                        "smartoffice-disposisi-chip";

                    chip.innerHTML = `
                        <span>
                            ${value}
                        </span>

                        <button
                            type="button"
                            class="
                                smartoffice-disposisi-chip-remove
                            "
                            aria-label="Hapus ${value}"
                        >
                            ×
                        </button>
                    `;
                    chip
                        .querySelector(
                            ".smartoffice-disposisi-chip-remove"
                        )
                        .addEventListener(
                            "click",
                            function(event){
                                event.stopPropagation();
                                const index =
                                    smartofficeSuratKeluarTujuanSelected
                                        .indexOf(
                                            value
                                        );

                                if(
                                    index !== -1
                                ){
                                    smartofficeSuratKeluarTujuanSelected
                                        .splice(
                                            index,
                                            1
                                        );
                                }
                                renderSelected();
                                renderOptions(
                                    searchInput?.value || ""
                                );
                            }
                        );

                    values.appendChild(
                        chip
                    );
                }
            );
    }

    /* ==================================================
       OUTSIDE CLICK
    ================================================== */
    if(
        smartofficeSuratKeluarTujuanOutsideClickHandler
    ){
        document.removeEventListener(
            "click",
            smartofficeSuratKeluarTujuanOutsideClickHandler
        );
    }

    smartofficeSuratKeluarTujuanOutsideClickHandler =
        function(){
            container.classList.remove(
                "open"
            );

            container.classList.remove(
                "drop-up"
            );
        };

    document.addEventListener(
        "click",
        smartofficeSuratKeluarTujuanOutsideClickHandler
    );

    /* ==================================================
       OPEN / CLOSE
    ================================================== */
    selectedArea.addEventListener(
        "click",
        function(){
            const isOpen =
                container.classList.contains(
                    "open"
                );
            if(isOpen){
                container.classList.remove(
                    "open"
                );
                container.classList.remove(
                    "drop-up"
                );

                return;
            }

            container.classList.add(
                "open"
            );

            if(
                smartofficeSuratKeluarTujuanTimer
            ){
                clearTimeout(
                    smartofficeSuratKeluarTujuanTimer
                );
            }

            smartofficeSuratKeluarTujuanTimer =
                setTimeout(
                    function(){
                        smartofficeSuratKeluarTujuanTimer =
                            null;
                        if(
                            pageInstance !==
                            smartofficeBukuSuratPageInstance
                        ){
                            return;
                        }

                        const rect =
                            container.getBoundingClientRect();

                        const dropdown =
                            container.querySelector(
                                ".smartoffice-disposisi-dropdown"
                            );
                        if(!dropdown){
                            return;
                        }

                        const dropdownHeight =
                            Math.min(
                                dropdown.scrollHeight,
                                270
                            );

                        const spaceBelow =
                            window.innerHeight -
                            rect.bottom;

                        const spaceAbove =
                            rect.top;
                        if(
                            spaceBelow <
                                dropdownHeight
                            &&
                            spaceAbove >
                                spaceBelow
                        ){
                            container.classList.add(
                                "drop-up"
                            );
                        }
                        else{
                            container.classList.remove(
                                "drop-up"
                            );
                        }

                        searchInput?.focus();
                    },
                    0
                );
        }
    );

    /* ==================================================
       SEARCH
    ================================================== */
    if(searchInput){

        searchInput.addEventListener(
            "input",
            function(){

                renderOptions(
                    this.value
                );
            }
        );
    }

    /* ==================================================
       FIRST RENDER
    ================================================== */
    renderSelected();
    renderOptions();
}


/* ======================================================
   FORMAT UKURAN FILE SURAT KELUAR
====================================================== */
function formatFileSizeSuratKeluar(bytes){

    if(bytes < 1024){
        return bytes + " B";
    }

    if(bytes < 1024 * 1024){
        return (
            (bytes / 1024).toFixed(1) +
            " KB"
        );
    }

    return (
        (bytes / (1024 * 1024)).toFixed(2) +
        " MB"
    );
}


/* ======================================================
   RESET FORM SURAT KELUAR
   NOMOR & TANGGAL SURAT TETAP
====================================================== */
function smartofficeResetFormSuratKeluar(){

    /* ==================================================
       NOMOR SURAT TETAP
    ================================================== */
    const nomorSurat =
        document.getElementById(
            "smartofficeSuratKeluarNomorSurat"
        );

    const tanggalSurat =
        document.getElementById(
            "smartofficeSuratKeluarTglSurat"
        );

    /* ==================================================
       RESET FIELD FORM
    ================================================== */
    const klasifikasi =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasi"
        );

    const klasifikasiText =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasiText"
        );

    const kodeSurat =
        document.getElementById(
            "smartofficeSuratKeluarKodeSurat"
        );

    const sifat =
        document.getElementById(
            "smartofficeSuratKeluarSifat"
        );

    const tujuan =
        document.getElementById(
            "smartofficeSuratKeluarTujuan"
        );

    const perihal =
        document.getElementById(
            "smartofficeSuratKeluarPerihal"
        );

    const penandatangan =
        document.getElementById(
            "smartofficeSuratKeluarPenandatangan"
        );

    const keterangan =
        document.getElementById(
            "smartofficeSuratKeluarKeterangan"
        );

    /* ==================================================
       KOSONGKAN
    ================================================== */
    if(klasifikasi){
        klasifikasi.value = "";
    }

    if(klasifikasiText){
        klasifikasiText.textContent =
            "-- Pilih Klasifikasi --";
    }

    if(kodeSurat){
        kodeSurat.value = "";
    }

    if(sifat){
        sifat.value = "";
    }

    smartofficeSuratKeluarTujuanSelected = [];

    const tujuanValues =
        document.querySelector(
            "#smartofficeSuratKeluarTujuan .smartoffice-disposisi-values"
        );

    if(tujuanValues){
        tujuanValues.innerHTML = `
            <span class="smartoffice-disposisi-placeholder">
                Pilih Tujuan / Penerima
            </span>
        `;
    }

    if(perihal){
        perihal.value = "";
    }

    if(penandatangan){
        penandatangan.value = "";
    }

    if(keterangan){
        keterangan.value = "";
    }

    /* ==================================================
       RESET FILE
    ================================================== */
    const fileInput =
        document.getElementById(
            "smartofficeSuratKeluarFile"
        );

    const uploadEmpty =
        document.getElementById(
            "smartofficeSuratKeluarUploadEmpty"
        );

    const uploadSelected =
        document.getElementById(
            "smartofficeSuratKeluarUploadSelected"
        );

    if(fileInput){
        fileInput.value = "";
    }

    if(uploadSelected){
        uploadSelected.style.display = "none";
    }

    if(uploadEmpty){
        uploadEmpty.style.display = "flex";
    }

    /* ==================================================
       NOMOR & TANGGAL TETAP
       Tidak perlu diubah
    ================================================== */
    if(nomorSurat){
        nomorSurat.value = nomorSurat.value;
    }

    if(tanggalSurat){
        tanggalSurat.value = tanggalSurat.value;
    }
}




/* ======================================================
   CLOSE FORM SURAT KELUAR
====================================================== */
function smartofficeCloseFormSuratKeluar(){

    /* ==================================================
       CLEANUP TUJUAN
    ================================================== */
    if(
        smartofficeSuratKeluarTujuanOutsideClickHandler
    ){
        document.removeEventListener(
            "click",
            smartofficeSuratKeluarTujuanOutsideClickHandler
        );

        smartofficeSuratKeluarTujuanOutsideClickHandler =
            null;
    }

    if(
        smartofficeSuratKeluarTujuanTimer
    ){
        clearTimeout(
            smartofficeSuratKeluarTujuanTimer
        );

        smartofficeSuratKeluarTujuanTimer =
            null;
    }

    const tujuan =
        document.getElementById(
            "smartofficeSuratKeluarTujuan"
        );
    if(tujuan){
        tujuan.classList.remove("open");
        tujuan.classList.remove("drop-up");
    }

    smartofficeSuratKeluarTujuanSelected = [];

    /* ==================================================
       TUTUP MODAL
    ================================================== */
    const modal =
        document.getElementById(
            "smartofficeSuratKeluarFormModal"
        );
    if(modal){
        modal.classList.remove("show");
    }
}


/* ======================================================
   PRINT SURAT KELUAR
====================================================== */
async function smartofficePrintSuratKeluar(){

    const data =
        suratKeluarViewData || [];

    if(!data.length){
        smartofficeShowToast(
            "Tidak ada data untuk dicetak",
            "error"
        );
        return;
    }

    try{
        /* =========================
           GLOBAL LOADING
        ========================= */
        smartofficeShowGlobalLoading();

        /* =========================
           GET KAPUS DARI FIRESTORE
        ========================= */
        const response =
            await smartofficeGetKapusFromFirestore();

        if(
            !response ||
            !response.success
        ){
            throw new Error(
                response?.message ||
                "Gagal mengambil data Kepala Puskesmas."
            );
        }

        const kapus =
            response.data || {};

        /* =========================
           GENERATE LAPORAN
        ========================= */
        const filterTanggal =
            document.getElementById(
                "smartofficeSuratKeluarFilterTanggal"
            )?.value || "";

        const filterBulan =
            document.getElementById(
                "smartofficeSuratKeluarFilterBulan"
            )?.value || "";

        const periode =
            smartofficeGetPeriodeLaporan(
                filterTanggal,
                filterBulan
            );

        const laporanHtml =
            smartofficeGenerateLaporanSuratKeluar(
                data,
                kapus,
                periode
            );

        /* =========================
           OPEN PRINT
        ========================= */
        const win =
            window.open(
                "",
                "_blank"
            );
        if(!win){
            throw new Error(
                "Popup diblokir browser."
            );
        }

        win.document.open();
        win.document.write(
            laporanHtml
        );

        win.document.close();
    }
    catch(error){
        console.error(
            "PRINT SURAT KELUAR ERROR:",
            error
        );

        smartofficeShowToast(
            error.message ||
            "Gagal menyiapkan laporan",
            "error"
        );
    }
    finally{
        smartofficeHideGlobalLoading();
    }
}


/* ======================================================
   RENDER MASTER SURAT KELUAR
====================================================== */
function smartofficeRenderMasterSuratKeluar(){

    /* ==================================================
       CEK PAGE INSTANCE
    ================================================== */
    const pageInstance =
        smartofficeBukuSuratPageInstance;

    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        return;
    }

    /* ==================================================
       KLASIFIKASI
    ================================================== */
    const klasifikasiOptions =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasiOptions"
        );

    const klasifikasiButton =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasiButton"
        );

    const klasifikasiText =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasiText"
        );

    const klasifikasiHidden =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasi"
        );

    const kodeField =
        document.getElementById(
            "smartofficeSuratKeluarKodeSurat"
        );

    // Elemen pencarian dan daftar klasifikasi
    const klasifikasiSearch =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasiSearch"
        );

    const klasifikasiList =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasiList"
        );
    
    /* ==================================================
    RENDER PILIHAN KLASIFIKASI
    DENGAN PENCARIAN KODE DAN NAMA
    ================================================== */
    function renderPilihanKlasifikasi(keyword = ""){

        if(!klasifikasiList){
            return;
        }

        const search =
            String(keyword || "")
                .trim()
                .toLowerCase();

        const daftar =
            Array.isArray(masterSurat?.klasifikasi)
                ? masterSurat.klasifikasi
                : [];

        // Filter berdasarkan kode atau nama klasifikasi
        const filtered =
            daftar.filter(item => {

                const kode =
                    String(item.kode || "")
                        .toLowerCase();

                const nama =
                    String(item.klasifikasi || "")
                        .toLowerCase();

                return (
                    kode.includes(search) ||
                    nama.includes(search)
                );
            });

        klasifikasiList.innerHTML = "";

        // Tampilkan pesan jika hasil tidak ditemukan
        if(!filtered.length){

            klasifikasiList.innerHTML = `
                <div class="smartoffice-suratkeluar-custom-select-option">
                    Klasifikasi tidak ditemukan
                </div>
            `;

            return;
        }

        filtered.forEach(item => {

            const option =
                document.createElement("div");

            option.className =
                "smartoffice-suratkeluar-custom-select-option";

            // Nama klasifikasi sudah mengandung kode di depannya
            option.textContent =
                item.klasifikasi || "";

            option.dataset.value =
                item.klasifikasi || "";

            option.dataset.kode =
                item.kode || "";

            // Tandai klasifikasi yang sedang dipilih
            if(
                klasifikasiHidden?.value ===
                item.klasifikasi
            ){
                option.classList.add("active");
            }

            // Proses ketika klasifikasi dipilih
            option.onclick = function(){

                const value =
                    this.dataset.value || "";

                const kode =
                    this.dataset.kode || "";

                // Simpan klasifikasi
                if(klasifikasiHidden){
                    klasifikasiHidden.value = value;
                }

                // Tampilkan nama klasifikasi
                if(klasifikasiText){
                    klasifikasiText.textContent =
                        value || "-- Pilih Klasifikasi --";
                }

                // Kode surat tetap terisi otomatis
                if(kodeField){
                    kodeField.value = kode;
                }

                // Tutup dropdown
                klasifikasiOptions.classList.remove("show");

                // Tandai pilihan aktif
                klasifikasiList
                    .querySelectorAll(".active")
                    .forEach(el => {
                        el.classList.remove("active");
                    });

                this.classList.add("active");
            };

            klasifikasiList.appendChild(option);
        });
    }

    // Render awal seluruh klasifikasi
    renderPilihanKlasifikasi();

    // Event pencarian
    if(klasifikasiSearch){

        klasifikasiSearch.oninput = function(){

            renderPilihanKlasifikasi(
                this.value
            );
        };

        // Mencegah klik pada input menutup dropdown
        klasifikasiSearch.onclick = function(event){
            event.stopPropagation();
        };
    }


    /* ==================================================
       BUKA / TUTUP DROPDOWN
    ================================================== */
    if(klasifikasiButton){
        klasifikasiButton.onclick =
            function(event){
                event.stopPropagation();

                if(!klasifikasiOptions){
                    return;
                }
                // Buka / tutup dropdown klasifikasi
                const isOpen =
                    klasifikasiOptions.classList.toggle("show");

                // Saat dibuka, tampilkan kembali seluruh daftar
                if(isOpen){

                    if(klasifikasiSearch){
                        klasifikasiSearch.value = "";
                    }

                    renderPilihanKlasifikasi();

                    klasifikasiSearch?.focus();
                }
            };
    }

    /* ==================================================
       TUTUP DROPDOWN JIKA KLIK DI LUAR
    ================================================== */
    /* HAPUS HANDLER LAMA */
    if(
        smartofficeSuratKeluarKlasifikasiOutsideClickHandler
    ){
        document.removeEventListener(
            "click",
            smartofficeSuratKeluarKlasifikasiOutsideClickHandler
        );
    }

    /* BUAT HANDLER BARU */
    smartofficeSuratKeluarKlasifikasiOutsideClickHandler =
        function(event){

            /* ==============================================
               JIKA SUDAH PINDAH HALAMAN
            ============================================== */
            if(
                pageInstance !==
                smartofficeBukuSuratPageInstance
            ){
                return;
            }

            const dropdown =
                document.getElementById(
                    "smartofficeSuratKeluarKlasifikasiDropdown"
                );

            if(
                dropdown &&
                !dropdown.contains(event.target)
            ){

                const options =
                    document.getElementById(
                        "smartofficeSuratKeluarKlasifikasiOptions"
                    );

                if(options){
                    options.classList.remove(
                        "show"
                    );
                }
            }
        };

    document.addEventListener(
        "click",
        smartofficeSuratKeluarKlasifikasiOutsideClickHandler
    );

    /* ==================================================
       TUJUAN
    ================================================== 
    const tujuan =
        document.getElementById(
            "smartofficeSuratKeluarTujuan"
        );

    if(tujuan){
        tujuan.innerHTML = `
            <option value="">
                -- Pilih --
            </option>
        `;

        if(
            masterSurat &&
            Array.isArray(masterSurat.tujuan)
        ){
            masterSurat.tujuan.forEach(item => {

                const option =
                    document.createElement(
                        "option"
                    );

                option.value =
                    item;

                option.textContent =
                    item;

                tujuan.appendChild(
                    option
                );
            });
        }
    } */

    /* ==================================================
       PENANDATANGAN
    ================================================== */
    const penandatangan =
        document.getElementById(
            "smartofficeSuratKeluarPenandatangan"
        );
    if(penandatangan){
        penandatangan.innerHTML = `
            <option value="">
                -- Pilih --
            </option>
        `;

        if(
            masterSurat &&
            Array.isArray(masterSurat.penandatangan)
        ){
            masterSurat.penandatangan.forEach(item => {
                const option =
                    document.createElement(
                        "option"
                    );

                option.value =
                    item;

                option.textContent =
                    item;

                penandatangan.appendChild(
                    option
                );
            });
        }
    }
}


/* ======================================================
   SET SELECT VALUE
====================================================== */
function smartofficeSetSelectValue(id, value){
    const select =
        document.getElementById(id);
    if(!select || !value){
        return;
    }

    const option =
        Array.from(select.options)
            .find(
                item =>
                    item.value.trim() ===
                    String(value).trim()
            );
    if(option){
        option.selected = true;
    }
}


/* ======================================================
   OPEN EDIT MODAL SURAT KELUAR
   MASTER SIAP SEBELUM FORM DIBUKA
====================================================== */
async function openEditModalByRowIndex(
    rowIndex
){

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    /* ==================================================
       CARI DATA
    ================================================== */
    const item =
        suratKeluarAllData.find(
            data =>
                Number(data.rowIndex) ===
                Number(rowIndex)
        );
    if(!item){
        smartofficeShowToast(
            "Data Surat Keluar tidak ditemukan",
            "error"
        );

        return;
    }

    try{
        /* ==================================================
           RENDER FORM
        ================================================== */
        smartofficeRenderFormSuratKeluar(
            item
        );
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* ==================================================
           ISI NILAI KLASIFIKASI
        ================================================== */
        const klasifikasiHidden =
            document.getElementById(
                "smartofficeSuratKeluarKlasifikasi"
            );

        const klasifikasiText =
            document.getElementById(
                "smartofficeSuratKeluarKlasifikasiText"
            );

        const kodeField =
            document.getElementById(
                "smartofficeSuratKeluarKodeSurat"
            );

        const klasifikasiMaster =
            masterSurat?.klasifikasi?.find(
                option =>
                    String(
                        option.klasifikasi || ""
                    ).trim() ===
                    String(
                        item.klasifikasi || ""
                    ).trim()
            );

        if(klasifikasiHidden){
            klasifikasiHidden.value =
                item.klasifikasi || "";
        }

        if(klasifikasiText){
            klasifikasiText.textContent =
                item.klasifikasi ||
                "-- Pilih Klasifikasi --";
        }

        if(kodeField){
            kodeField.value =
                item.kode ||
                klasifikasiMaster?.kode ||
                "";
        }

        /* ==================================================
           SELECT
        ================================================== */
        smartofficeSetSelectValue(
            "smartofficeSuratKeluarSifat",
            item.sifat
        );

        /* smartofficeSetSelectValue(
            "smartofficeSuratKeluarTujuan",
            item.tujuan
        ); */

        smartofficeSetSelectValue(
            "smartofficeSuratKeluarPenandatangan",
            item.penandatangan
        );

        /* ==================================================
           FIELD TEKS
        ================================================== */
        const perihal =
            document.getElementById(
                "smartofficeSuratKeluarPerihal"
            );

        const keterangan =
            document.getElementById(
                "smartofficeSuratKeluarKeterangan"
            );

        if(perihal){
            perihal.value =
                item.perihal || "";
        }

        if(keterangan){
            keterangan.value =
                item.keterangan || "";
        }

        /* ==================================================
           AUTO KODE
        ================================================== */
        initAutoKodeSurat();

        /* ==================================================
           BUKA MODAL
        ================================================== */
        const modal =
            document.getElementById(
                "smartofficeSuratKeluarFormModal"
            );
        if(modal){
            modal.classList.add("show");
        }
    }
    catch(error){
        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Open Edit Surat Keluar Error:",
            error
        );

        smartofficeShowToast(
            error.message ||
            "Gagal membuka form Surat Keluar.",
            "error"
        );
    }
    finally{
        smartofficeHideGlobalLoading();
    }
}


/* ======================================================
   BUKA LOCK SURAT KELUAR
====================================================== */
async function smartofficeBukaLockSuratKeluarUI(
    rowIndex
){
    const sessionData =
        smartofficeGetSession();
    if(!sessionData){
        smartofficeShowToast(
            "Session pengguna tidak ditemukan.",
            "error"
        );

        return;
    }

    /* ==================================================
       SIMPAN FILTER AKTIF
    ================================================== */
    const filterTanggal =
        document.getElementById(
            "smartofficeSuratKeluarFilterTanggal"
        )?.value || "";

    const filterSearch =
        document.getElementById(
            "smartofficeSuratKeluarFilterSearch"
        )?.value || "";

    const filterBulan =
        document.getElementById(
            "smartofficeSuratKeluarFilterBulan"
        )?.value || "";

    const filterStatus =
        document.getElementById(
            "smartofficeSuratKeluarFilterStatus"
        )?.value || "";

    /* ==================================================
       BUKA MODAL KONFIRMASI
    ================================================== */
    smartofficeOpenBukaLockSuratKeluarModal(
        rowIndex,
        filterTanggal,
        filterSearch,
        filterBulan,
        filterStatus,
        sessionData
    );
}


/* ======================================================
   MODAL KONFIRMASI BUKA LOCK
====================================================== */
function smartofficeOpenBukaLockSuratKeluarModal(
    rowIndex,
    filterTanggal,
    filterSearch,
    filterBulan,
    filterStatus,
    sessionData
){
    const modal =
        document.getElementById(
            "smartofficeSuratKeluarLockModal"
        );
    if(!modal){
        return;
    }

    modal.dataset.rowIndex =
        rowIndex;

    modal.dataset.filterTanggal =
        filterTanggal;

    modal.dataset.filterSearch =
        filterSearch;

    modal.dataset.filterBulan =
        filterBulan;

    modal.dataset.filterStatus =
        filterStatus;

    modal.dataset.nip =
        sessionData.nip || "";

    modal.dataset.role =
        sessionData.role || "";

    modal.classList.add(
        "is-visible"
    );
}


/* ======================================================
   TUTUP MODAL
====================================================== */
function smartofficeCloseBukaLockSuratKeluarModal(){
    const modal =
        document.getElementById(
            "smartofficeSuratKeluarLockModal"
        );
    if(modal){
        modal.classList.remove(
            "is-visible"
        );
    }
}



/* ======================================================
   TUNGGU BUKA LOCK SURAT KELUAR
   GAS SUCCESS ATAU FIRESTORE BERUBAH
====================================================== */
function smartofficeWaitBukaLockSuratKeluar(
    firestoreId,
    rowIndex,
    nip,
    role
){
    // Gunakan ID dokumen Firestore, bukan nomor surat.
    const targetFirestoreId =
        String(firestoreId || "").trim();

    return new Promise((resolve, reject) => {

        if(!targetFirestoreId){
            reject(new Error(
                "ID dokumen Firestore Surat Keluar tidak ditemukan."
            ));
            return;
        }

        let selesai = false;
        let watcher = null;
        let timeoutTimer = null;

        const cleanup = () => {
            if(timeoutTimer){
                clearTimeout(timeoutTimer);
                timeoutTimer = null;
            }

            if(
                watcher &&
                typeof watcher.unsubscribe === "function"
            ){
                watcher.unsubscribe();
                watcher = null;
            }
        };

        const finish = result => {
            if(selesai) return;

            selesai = true;
            cleanup();
            resolve(result);
        };

        /* PASANG WATCHER FIRESTORE SURAT KELUAR */
        try{
            watcher =
                smartofficeWatchSubmitSuratKeluarFirestore(
                    targetFirestoreId,
                    "DRAFT"
                );

            if(!watcher || !watcher.promise){
                throw new Error(
                    "Watcher Firestore Surat Keluar gagal dibuat."
                );
            }
        }catch(error){
            console.error(
                "Gagal memasang watcher Surat Keluar:",
                error
            );

            reject(error);
            return;
        }

        /* CEGAH UNHANDLED REJECTION */
        watcher.promise.catch(() => {});

        /* TIMEOUT KESELURUHAN 40 DETIK */
        timeoutTimer = setTimeout(() => {
            if(selesai) return;

            selesai = true;
            cleanup();

            reject(new Error(
                "Buka Lock belum terkonfirmasi setelah 40 detik. Silakan muat ulang data."
            ));
        }, 40000);

        /* FIRESTORE BERUBAH = BERHASIL */
        watcher.promise
            .then(firestoreResult => {
                finish({
                    success: true,
                    source: "firestore",
                    result: firestoreResult
                });
            })
            .catch(error => {
                console.warn(
                    "WATCH BUKA LOCK SURAT KELUAR ERROR, GAS TETAP DICOBA:",
                    error
                );
            });

        /* TUNGGU WATCHER SIAP, LALU JALANKAN GAS */
        Promise.resolve()
            .then(() => watcher.ready)
            .catch(error => {
                console.warn(
                    "WATCHER BELUM SIAP, GAS TETAP DICOBA:",
                    error
                );
            })
            .then(() => {
                if(selesai) return undefined;

                return smartofficeBukaLockSuratKeluar(
                    rowIndex,
                    nip,
                    role
                );
            })
            .then(response => {
                if(selesai || response === undefined){
                    return;
                }

                /* GAS SUCCESS = BERHASIL */
                finish({
                    success: true,
                    source: "gas",
                    response
                });
            })
            .catch(error => {
                if(selesai) return;

                /* GAS GAGAL: FIRESTORE TETAP DITUNGGU */
                console.warn(
                    "GAS BUKA LOCK ERROR, FIRESTORE MASIH DITUNGGU:",
                    error
                );
            });
    });
}


/* ======================================================
   KONFIRMASI BUKA LOCK SURAT KELUAR
   GAS / FIRESTORE YANG SELESAI DULUAN
====================================================== */
async function smartofficeConfirmBukaLockSuratKeluar(){

    const modal =
        document.getElementById(
            "smartofficeSuratKeluarLockModal"
        );

    if(!modal) return;

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    const rowIndex =
        Number(modal.dataset.rowIndex);

    const filterTanggal =
        modal.dataset.filterTanggal || "";

    const filterSearch =
        modal.dataset.filterSearch || "";

    const filterBulan =
        modal.dataset.filterBulan || "";

    const filterStatus =
        modal.dataset.filterStatus || "";

    const nip =
        modal.dataset.nip || "";

    const role =
        modal.dataset.role || "";

    const targetSurat =
        suratKeluarAllData.find(
            item =>
                String(item?.rowIndex ?? "") ===
                String(rowIndex)
        );

    // Ambil ID dokumen Firestore untuk proses Buka Lock.
    const targetFirestoreId =
        String(targetSurat?.firestoreId || "").trim();

    if(!targetFirestoreId){
        smartofficeShowToast(
            "ID dokumen Firestore Surat Keluar tidak ditemukan. Muat ulang data lalu coba lagi.",
            "error"
        );
        return;
    }

    let bukaLockBerhasil = false;

    smartofficeShowGlobalLoading(
        "Membuka lock Surat Keluar..."
    );

    try{

        console.log(
            "MULAI BUKA LOCK SURAT KELUAR:",
            targetFirestoreId
        );

        /* TUNGGU SUMBER YANG BERHASIL LEBIH DAHULU */
        const result =
            await smartofficeWaitBukaLockSuratKeluar(
                targetFirestoreId,
                rowIndex,
                nip,
                role
            );

        bukaLockBerhasil = true;

        console.log(
            "BUKA LOCK SURAT KELUAR BERHASIL:",
            targetFirestoreId,
            result
        );

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* TUTUP MODAL DAN TOAST LANGSUNG */
        smartofficeCloseBukaLockSuratKeluarModal();

        smartofficeShowToast(
            "Surat Keluar berhasil dibuka menjadi DRAFT.",
            "success"
        );

        /* REFRESH DATA SETELAH TOAST */
        try{

            await loadDataSuratKeluar(pageInstance);

            if(
                pageInstance !==
                smartofficeBukuSuratPageInstance
            ){
                return;
            }

            /* PULIHKAN FILTER */
            const tanggal =
                document.getElementById(
                    "smartofficeSuratKeluarFilterTanggal"
                );

            const search =
                document.getElementById(
                    "smartofficeSuratKeluarFilterSearch"
                );

            const bulan =
                document.getElementById(
                    "smartofficeSuratKeluarFilterBulan"
                );

            const status =
                document.getElementById(
                    "smartofficeSuratKeluarFilterStatus"
                );

            if(tanggal) tanggal.value = filterTanggal;
            if(search) search.value = filterSearch;
            if(bulan) bulan.value = filterBulan;
            if(status) status.value = filterStatus;

            applyFilterSuratKeluar();

        }catch(refreshError){

            console.error(
                "Refresh Surat Keluar gagal setelah buka lock berhasil:",
                refreshError
            );

            smartofficeShowToast(
                "Lock berhasil dibuka, tetapi daftar gagal diperbarui. Silakan tekan Refresh.",
                "warning"
            );
        }

    }catch(error){

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Buka Lock Surat Keluar Error:",
            error
        );

        smartofficeShowToast(
            error?.message ||
            "Gagal membuka lock Surat Keluar.",
            "error"
        );

    }finally{
        smartofficeHideGlobalLoading();
    }
}


/* ==========================================================
   WAIT SUBMIT SURAT KELUAR
   GAS SUKSES ATAU FIRESTORE BERUBAH: YANG DULUAN MENANG
========================================================== */
function smartofficeWaitSubmitSuratKeluar(firestoreId, payload){

    const targetFirestoreId =
        String(firestoreId || "").trim();

    return new Promise((resolve, reject) => {

        if(!targetFirestoreId){
            reject(new Error(
                "ID dokumen Firestore Surat Keluar tidak ditemukan."
            ));
            return;
        }

        let selesai = false;
        let watcher = null;
        let timeoutTimer = null;

        const cleanup = () => {
            if(timeoutTimer){
                clearTimeout(timeoutTimer);
                timeoutTimer = null;
            }

            if(watcher && typeof watcher.unsubscribe === "function"){
                watcher.unsubscribe();
            }
        };

        const finish = result => {
            if(selesai) return;

            selesai = true;
            cleanup();
            resolve(result);
        };

        const runGAS = () => {
            if(selesai) return;

            Promise.resolve()
                .then(() => smartofficeSaveSuratKeluar(payload))
                .then(response => {
                    finish({
                        success: true,
                        source: "gas",
                        response
                    });
                })
                .catch(error => {
                    if(selesai) return;

                    console.warn(
                        "GAS SUBMIT SURAT KELUAR GAGAL, FIRESTORE TETAP DITUNGGU:",
                        error
                    );
                });
        };

        /* WATCHER FIRESTORE */
        try{
            watcher =
                smartofficeWatchSubmitSuratKeluarFirestore(
                    targetFirestoreId
                );

            console.log(
                "[WATCH SUBMIT SURAT KELUAR] WATCHER DIPASANG:",
                targetFirestoreId
            );

            watcher.promise
                .then(firestoreResult => {
                    console.log(
                        "[WATCH SUBMIT SURAT KELUAR] FIRESTORE BERUBAH:",
                        targetFirestoreId,
                        firestoreResult
                    );
                    finish({
                        success: true,
                        source: "firestore",
                        result: firestoreResult
                    });
                })
                .catch(error => {
                    if(selesai) return;

                    console.warn(
                        "[WATCH SUBMIT SURAT KELUAR] WATCHER ERROR:",
                        targetFirestoreId,
                        error
                    );
                });

        }catch(error){
            console.warn(
                "GAGAL MEMASANG WATCHER SURAT KELUAR:",
                error
            );
        }

        /* BATAS TUNGGU 40 DETIK */
        timeoutTimer = setTimeout(() => {
            if(selesai) return;

            selesai = true;
            cleanup();

            reject(new Error(
                "Update Surat Keluar belum terkonfirmasi setelah 40 detik. Silakan muat ulang data."
            ));
        }, 40000);

        /*
         * Tunggu baseline watcher jika siap.
         * Jika watcher.ready gagal, GAS TETAP DIJALANKAN.
         */
        if(watcher && watcher.ready){
            Promise.resolve(watcher.ready)
                .then(runGAS)
                .catch(error => {
                    if(selesai) return;

                    console.warn(
                        "WATCHER READY GAGAL, GAS TETAP DIJALANKAN:",
                        error
                    );

                    runGAS();
                });
        }else{
            runGAS();
        }
    });
}


/* ======================================================
   SUBMIT SURAT KELUAR
====================================================== */
async function smartofficeSubmitSuratKeluar(event){

    event.preventDefault();

    const pageInstance =
        smartofficeBukuSuratPageInstance;

    if(isSubmitting) return;
    isSubmitting = true;

    const rowIndex =
        document.getElementById(
            "smartofficeSuratKeluarRowIndex"
        )?.value || "";

    const kode =
        document.getElementById(
            "smartofficeSuratKeluarKodeSurat"
        )?.value.trim() || "";

    const klasifikasi =
        document.getElementById(
            "smartofficeSuratKeluarKlasifikasi"
        )?.value.trim() || "";

    const sifat =
        document.getElementById(
            "smartofficeSuratKeluarSifat"
        )?.value.trim() || "";

    const tujuan =
        smartofficeSuratKeluarTujuanSelected
            .join(";")
            .trim();

    const perihal =
        document.getElementById(
            "smartofficeSuratKeluarPerihal"
        )?.value.trim() || "";

    const penandatangan =
        document.getElementById(
            "smartofficeSuratKeluarPenandatangan"
        )?.value.trim() || "";

    const keterangan =
        document.getElementById(
            "smartofficeSuratKeluarKeterangan"
        )?.value.trim() || "";

    const fileInput =
        document.getElementById(
            "smartofficeSuratKeluarFile"
        );

    const file =
        fileInput?.files?.[0] || null;

    const submitButton =
        document.getElementById(
            "smartofficeSuratKeluarFormSubmit"
        );

    const cancelButton =
        document.getElementById(
            "smartofficeSuratKeluarFormCancel"
        );

    if(file && file.size > 2 * 1024 * 1024){
        isSubmitting = false;

        smartofficeShowToast(
            "Ukuran file maksimal 2 MB.",
            "error"
        );
        return;
    }

    if(
        pageInstance !==
        smartofficeBukuSuratPageInstance
    ){
        isSubmitting = false;
        return;
    }

    if(submitButton){
        submitButton.disabled = true;

        if(!submitButton.dataset.originalText){
            submitButton.dataset.originalText =
                submitButton.innerHTML;
        }

        submitButton.innerHTML = `
            <span class="smartoffice-bukusurat-btn-spinner"></span>
            <span>Menyimpan</span>
        `;
    }

    if(cancelButton){
        cancelButton.disabled = true;
    }

    const payload = {
        role: String(
            smartofficeGetSession()?.role || ""
        ).trim().toUpperCase(),
        rowIndex,
        kode,
        klasifikasi,
        sifat,
        tujuan,
        perihal,
        penandatangan,
        keterangan
    };

    try{

        /* FILE → BASE64 */
        if(file){
            const base64 = await new Promise(
                (resolve, reject) => {
                    const reader = new FileReader();

                    reader.onload = () => {
                        resolve(
                            String(reader.result).split(",")[1]
                        );
                    };

                    reader.onerror = () => {
                        reject(
                            new Error(
                                "Gagal membaca file yang dipilih."
                            )
                        );
                    };

                    reader.readAsDataURL(file);
                }
            );

            if(
                pageInstance !==
                smartofficeBukuSuratPageInstance
            ){
                return;
            }

            payload.base64 = base64;
            payload.fileName = file.name;
            payload.fileType = file.type;
        }

        /* CARI DOKUMEN EDIT EXISTING */
        const targetSurat =
            suratKeluarAllData.find(
                item =>
                    String(item?.rowIndex ?? "") ===
                    String(rowIndex)
            );

        // Ambil ID dokumen Firestore, bukan nomor surat.
        const targetFirestoreId =
            String(targetSurat?.firestoreId || "").trim();

        if(!targetFirestoreId){
            throw new Error(
                "ID dokumen Firestore Surat Keluar tidak ditemukan. Muat ulang data lalu coba lagi."
            );
        }

        /* TUNGGU GAS SUCCESS ATAU FIRESTORE BERUBAH */
        await smartofficeWaitSubmitSuratKeluar(
            targetFirestoreId,
            payload
        );

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        /* TUTUP FORM DAN TAMPILKAN SUKSES SEGERA */
        smartofficeCloseFormSuratKeluar();

        smartofficeShowToast(
            "Surat Keluar berhasil disimpan.",
            "success"
        );

        /* REFRESH DATA TANPA MEMBATALKAN STATUS SUKSES */
        try{
            await loadDataSuratKeluar(pageInstance);

            if(
                pageInstance !==
                smartofficeBukuSuratPageInstance
            ){
                return;
            }

        }catch(refreshError){
            console.error(
                "Refresh data Surat Keluar gagal setelah penyimpanan berhasil:",
                refreshError
            );

            smartofficeShowToast(
                "Surat berhasil disimpan, tetapi daftar gagal diperbarui. Silakan tekan Refresh.",
                "warning"
            );
        }

    }catch(error){

        if(
            pageInstance !==
            smartofficeBukuSuratPageInstance
        ){
            return;
        }

        console.error(
            "Submit Surat Keluar Error:",
            error
        );

        smartofficeShowToast(
            error?.message ||
            "Gagal menyimpan Surat Keluar.",
            "error"
        );

    }finally{

        isSubmitting = false;

        if(submitButton){
            submitButton.disabled = false;

            if(submitButton.dataset.originalText){
                submitButton.innerHTML =
                    submitButton.dataset.originalText;
            }
        }

        if(cancelButton){
            cancelButton.disabled = false;
        }
    }
}


/* ======================================================
   RENDER KODE SURAT
====================================================== */
function smartofficeRenderKodeSurat(){

    const list =
        document.getElementById(
            "smartofficeKodeSuratList"
        );

    const searchInput =
        document.getElementById(
            "smartofficeKodeSuratSearch"
        );

    if(!list){
        return;
    }

    const keyword =
        String(
            searchInput?.value || ""
        )
        .trim()
        .toLowerCase();

    const data =
        Array.isArray(masterSurat?.klasifikasi)
            ? masterSurat.klasifikasi
            : [];

    /* ==================================================
       BELUM ADA DATA MASTER
    ================================================== */
    if(!data.length){

        list.innerHTML = `
            <div class="smartoffice-kode-surat-empty">
                Data kode surat belum tersedia.
            </div>
        `;

        return;
    }

    /* ==================================================
       FILTER SEARCH
    ================================================== */
    const filteredData =
        data.filter(item => {

            const klasifikasi =
                String(
                    item.klasifikasi || ""
                )
                .toLowerCase();

            const kode =
                String(
                    item.kode || ""
                )
                .toLowerCase();

            return (
                !keyword ||
                klasifikasi.includes(keyword) ||
                kode.includes(keyword)
            );
        });

    /* ==================================================
       TIDAK DITEMUKAN
    ================================================== */
    if(!filteredData.length){

        list.innerHTML = `
            <div class="smartoffice-kode-surat-empty">
                Kode surat tidak ditemukan.
            </div>
        `;

        return;
    }

    /* ==================================================
       RENDER CARD
    ================================================== */
    list.innerHTML =
        filteredData
            .map(item => {

                const kode =
                    String(
                        item.kode || "-"
                    );

                const klasifikasi =
                    String(
                        item.klasifikasi || "-"
                    );

                return `
                    <div class="smartoffice-kode-surat-card">

                        <div class="smartoffice-kode-surat-card-code">
                            ${kode}
                        </div>

                        <div class="smartoffice-kode-surat-card-info">
                            <div class="smartoffice-kode-surat-card-title">
                                ${klasifikasi}
                            </div>
                        </div>

                    </div>
                `;
            })
            .join("");
}


/* ======================================================
   INIT SEARCH KODE SURAT
====================================================== */
function smartofficeInitKodeSuratSearch(){

    const searchInput =
        document.getElementById(
            "smartofficeKodeSuratSearch"
        );

    if(!searchInput){
        return;
    }

    smartofficeKodeSuratSearchHandler =
        function(){

            smartofficeRenderKodeSurat();

        };

    searchInput.addEventListener(
        "input",
        smartofficeKodeSuratSearchHandler
    );
}


/* ======================================================
   PEMBUNGKUS PEMBUKAAN MODAL SURAT TUGAS
   - Mencegah klik berulang menjalankan proses bersamaan.
   - Memastikan promise lama tidak mengganggu halaman baru.
====================================================== */
function smartofficeOpenFormSuratTugas(item){

    // Abaikan klik berikutnya selama proses aktif.
    if(smartofficeSuratTugasOpenPromise){
        return smartofficeSuratTugasOpenPromise;
    }

    // Catat identitas halaman saat proses dimulai.
    const pageInstance = smartofficeBukuSuratPageInstance;

    // Simpan promise yang sedang berjalan.
    const openingPromise = smartofficeOpenFormSuratTugasInternal(
        item,
        pageInstance
    );

    smartofficeSuratTugasOpenPromise = openingPromise;

    // Lepaskan pengunci hanya jika masih milik proses ini.
    openingPromise.finally(() => {
        if(smartofficeSuratTugasOpenPromise === openingPromise){
            smartofficeSuratTugasOpenPromise = null;
        }
    });

    return openingPromise;
}


/* ======================================================
   BUKA FORM SURAT TUGAS
   - Mengisi referensi Surat Keluar.
   - Memuat data pegawai saat modal dibuka.
   - Data pegawai disimpan sementara agar tidak
     membaca Firestore berulang kali.
====================================================== */
async function smartofficeOpenFormSuratTugasInternal(item, pageInstance){

    const modal =
        document.getElementById(
            "smartofficeSuratTugasFormModal"
        );

    const form =
        document.getElementById(
            "smartofficeSuratTugasForm"
        );

    if(!modal || !form || !item){
        return;
    }

    // Hentikan proses jika halaman Buku Surat sudah dihancurkan.
    if(pageInstance !== smartofficeBukuSuratPageInstance){
        return;
    }

    // Cegah USER membuka form pembuatan Surat Tugas secara langsung.
    const sessionData = smartofficeGetSession();

    const role = String(sessionData?.role || "")
        .trim()
        .toUpperCase();

    const canManageSuratTugas = [
        "PJ",
        "ADMIN",
        "SUPERADMIN",
        "ADUM"
    ].includes(role);

    // USER hanya boleh membuka Surat Tugas yang sudah tersimpan.
    if(!item.suratTugas && !canManageSuratTugas){
        smartofficeShowToast(
            "Anda hanya memiliki akses untuk melihat Surat Tugas.",
            "error"
        );
        return;
    }

    // Simpan referensi Surat Keluar yang dipilih.
    smartofficeSuratTugasReferensi = item;

    // Tampilkan tombol cetak hanya jika Surat Tugas sudah tersimpan.
    const tombolCetak = document.getElementById(
        "smartofficeSuratTugasCetak"
    );

    if(tombolCetak){
        tombolCetak.style.display = item.suratTugas
            ? "inline-flex"
            : "none";
    }

    // Isi nomor surat dari data Surat Keluar.
    const nomor =
        document.getElementById(
            "smartofficeSuratTugasNomor"
        );

    if(nomor){
        nomor.value =
            item.nomorSurat ||
            item.nomor ||
            "";
    }

    // Konversi tanggal DD-MM-YYYY menjadi YYYY-MM-DD.
    const tanggalInput =
        document.getElementById(
            "smartofficeSuratTugasTanggalSurat"
        );

    if(tanggalInput){

        const tanggal =
            String(item.tanggal || "").trim();

        const parts =
            tanggal.split("-");

        tanggalInput.value =
            parts.length === 3
                ? `${parts[2]}-${parts[1]}-${parts[0]}`
                : "";
    }  

    // Muat pegawai hanya jika belum pernah dimuat.
    if(
        !Array.isArray(
            smartofficeSuratTugasPegawaiData
        )
    ){
        try{

            smartofficeShowGlobalLoading();

            const result =
                await smartofficeGetAllPegawaiFromFirestore();

            // Jangan lanjutkan jika pengguna sudah berpindah halaman.
            if(pageInstance !== smartofficeBukuSuratPageInstance){
                return;
            }

            if(!result?.success){
                throw new Error(
                    result?.message ||
                    "Gagal memuat data pegawai."
                );
            }

            smartofficeSuratTugasPegawaiData =
                Array.isArray(result.data)
                    ? result.data
                    : [];

        }catch(error){

            console.error(
                "Load Pegawai Surat Tugas Error:",
                error
            );

            smartofficeShowToast(
                "Gagal memuat data pegawai. Silakan coba kembali.",
                "error"
            );

            // Hentikan proses jika data pegawai gagal dimuat.
            return;

        }finally{
            smartofficeHideGlobalLoading();
        }
    }

    // Tampilkan modal setelah data pegawai berhasil dimuat.
    modal.classList.add("show");

    // ==================================================
    // MUAT DATA SURAT TUGAS
    // ==================================================

    // Ambil data Surat Tugas yang sudah tersimpan.
    const dataTugas = item.suratTugas || null;

    // Isi data Surat Tugas.
    // Surat Tugas baru mengambil nilai Untuk dari Perihal Surat Keluar.
    // Mode edit tetap menggunakan nilai Untuk yang tersimpan.
    const fieldSuratTugas = {
        smartofficeSuratTugasDasar: dataTugas?.dasar || "",
        smartofficeSuratTugasTanggalAwal: dataTugas?.tanggalAwal || "",
        smartofficeSuratTugasTanggalAkhir: dataTugas?.tanggalAkhir || "",
        smartofficeSuratTugasTempat: dataTugas?.tempat || "",
        smartofficeSuratTugasUntuk: dataTugas
            ? (dataTugas.untuk || "")
            : (item.perihal || "")
    };

    Object.entries(fieldSuratTugas).forEach(([id, value]) => {
        const field = document.getElementById(id);
        if(field) field.value = value;
    });

    // Tentukan pegawai yang ditampilkan.
    if(dataTugas && Array.isArray(dataTugas.pegawai)){
        // Ambil NIP dari data Surat Tugas tersimpan.
        smartofficeSuratTugasPegawaiSelected =
            dataTugas.pegawai
                .map(item => String(item.nip || ""))
                .filter(Boolean);
    }else{
        // Untuk Surat Tugas baru, ambil pegawai dari tujuan Surat Keluar.
        const namaPenerima = String(item.tujuan || "")
            .split(";")
            .map(nama => nama.trim())
            .filter(Boolean);

        smartofficeSuratTugasPegawaiSelected =
            namaPenerima
                .map(nama => {
                    const ditemukan =
                        smartofficeSuratTugasPegawaiData.find(pegawai => {
                            const namaPegawai = String(
                                pegawai.nama || pegawai.NAMA || ""
                            ).trim().toLowerCase();

                            return namaPegawai === nama.toLowerCase();
                        });

                    return ditemukan ? String(ditemukan.nip || "") : null;
                })
                .filter(Boolean);
    }

    // Hilangkan NIP duplikat.
    smartofficeSuratTugasPegawaiSelected = [
        ...new Set(smartofficeSuratTugasPegawaiSelected)
    ];

    // Tampilkan daftar pegawai.
    smartofficeInitTambahPegawaiSuratTugas();
    smartofficeRenderSuratTugasPegawai();

    // Inisialisasi pilihan penandatangan.
    smartofficeInitPenandatanganSuratTugas();

    // ==================================================
    // PULIHKAN DATA PENANDATANGAN
    // ==================================================
    if(dataTugas?.penandatangan){
        const jenisSelect = document.getElementById(
            "smartofficeSuratTugasJenisPenandatangan"
        );

        const namaSelect = document.getElementById(
            "smartofficeSuratTugasPenandatangan"
        );

        if(jenisSelect && namaSelect){
            jenisSelect.value = dataTugas.penandatangan.jenis || "";

            // Bangun ulang daftar nama sesuai jenis penandatangan.
            jenisSelect.dispatchEvent(new Event("change"));

            // Pulihkan nama penandatangan yang tersimpan.
            namaSelect.value = dataTugas.penandatangan.nip || "";

            // Perbarui pangkat/golongan berdasarkan nama terpilih.
            namaSelect.dispatchEvent(new Event("change"));
        }
    }

    // ==================================================
    // MODE LIHAT / EDIT BERDASARKAN ROLE
    // ==================================================

    // Gunakan pemeriksaan role yang sudah dilakukan di awal fungsi.
    const canEditSuratTugas = canManageSuratTugas;

    // Surat Tugas yang sudah ada hanya bisa diedit
    // oleh role yang memiliki izin.
    const isReadOnly = Boolean(dataTugas) && !canEditSuratTugas;

    // Atur input form.
    form.querySelectorAll("input, textarea, select").forEach(field => {
        field.disabled = isReadOnly;
    });

    // Atur tombol tambah pegawai.
    const tombolTambah = document.getElementById(
        "smartofficeSuratTugasTambahPegawai"
    );

    if(tombolTambah){
        tombolTambah.hidden = isReadOnly;
    }

    // Atur tombol hapus pegawai.
    const daftarPegawai = document.getElementById(
        "smartofficeSuratTugasPegawaiList"
    );

    if(daftarPegawai){
        daftarPegawai.querySelectorAll("button").forEach(button => {
            button.hidden = isReadOnly;
        });
    }

    // Atur tombol simpan.
    const tombolSimpan = document.getElementById(
        "smartofficeSuratTugasSimpan"
    );

    if(tombolSimpan){
        tombolSimpan.hidden = isReadOnly;
    }

    // Ubah judul modal sesuai mode.
    const judulModal = modal.querySelector("h3");

    if(judulModal){
        judulModal.textContent = isReadOnly
            ? "Lihat Surat Tugas"
            : dataTugas
                ? "Edit Surat Tugas"
                : "Buat Surat Tugas";
    }

    // Pasang listener submit satu kali.
    if(!form.dataset.submitReady){
        form.addEventListener("submit", function(event){
            event.preventDefault();
            smartofficeSubmitSuratTugas();
        });

        form.dataset.submitReady = "1";
    }
}

/* ======================================================
   CLOSE FORM SURAT TUGAS
====================================================== */
function smartofficeCloseFormSuratTugas(){

    // Ambil modal Surat Tugas.
    const modal = document.getElementById(
        "smartofficeSuratTugasFormModal"
    );

    // Tutup modal dengan menghapus class show.
    if(modal){
        modal.classList.remove("show");
    }
}

/* ======================================================
   INIT PENANDATANGAN SURAT TUGAS

   - KAPUS hanya menampilkan pegawai role KAPUS.
   - PJ hanya menampilkan pegawai role PJ.
   - Hanya pegawai berstatus AKTIF.
   - Pangkat/Golongan otomatis mengikuti pilihan nama.
   - Menggunakan cache pegawai yang sudah tersedia.
====================================================== */
function smartofficeInitPenandatanganSuratTugas(){

    const jenisSelect = document.getElementById(
        "smartofficeSuratTugasJenisPenandatangan"
    );

    const namaSelect = document.getElementById(
        "smartofficeSuratTugasPenandatangan"
    );

    const pangkatInput = document.getElementById(
        "smartofficeSuratTugasPangkatPenandatangan"
    );

    if(!jenisSelect || !namaSelect || !pangkatInput){
        return;
    }

    // Hindari pemasangan event listener berulang.
    if(jenisSelect.dataset.initialized === "true"){
        return;
    }

    jenisSelect.dataset.initialized = "true";

    // Perubahan jenis penandatangan.
    jenisSelect.addEventListener("change", function(){

        const jenis = String(this.value || "")
            .trim()
            .toUpperCase();

        const pegawai = Array.isArray(
            smartofficeSuratTugasPegawaiData
        )
            ? smartofficeSuratTugasPegawaiData
            : [];

        // Cari pegawai aktif sesuai jenis penandatangan.
        const daftarPenandatangan = pegawai.filter(item => {

            const role = String(item.role || "")
                .trim()
                .toUpperCase();

            const status = String(item.status || "")
                .trim()
                .toUpperCase();

            return role === jenis && status === "AKTIF";
        });

        namaSelect.innerHTML = "";
        pangkatInput.value = "";

        // Jika jenis KAPUS, otomatis pilih Kepala Puskesmas.
        if(jenis === "KAPUS"){

            const kapus = daftarPenandatangan[0];

            if(!kapus){

                namaSelect.innerHTML = `
                    <option value="">Data Kepala Puskesmas tidak ditemukan</option>
                `;

                namaSelect.disabled = true;

                console.table(pegawai.map(item => ({
                    nama: item.nama,
                    nip: item.nip,
                    role: item.role,
                    status: item.status
                })));

                smartofficeShowToast(
                    "Data KAPUS aktif tidak ditemukan. Periksa role dan status pegawai.",
                    "error"
                );

                return;
            }

            // Isi nama KAPUS secara otomatis.
            const option = document.createElement("option");
            option.value = kapus.nip;
            option.textContent = kapus.nama || kapus.NAMA || "";
            option.selected = true;

            namaSelect.appendChild(option);
            namaSelect.disabled = false;

            // Isi pangkat/golongan secara otomatis.
            pangkatInput.value =
                kapus.pangkatGol || kapus.pangkat || "";

            return;
        }

        // Jika PJ, tampilkan daftar PJ aktif untuk dipilih.
        if(jenis === "PJ"){

            namaSelect.innerHTML = `
                <option value="">Pilih nama PJ</option>
            `;

            daftarPenandatangan.forEach(item => {

                const option = document.createElement("option");
                option.value = item.nip;
                option.textContent = item.nama || item.NAMA || "";

                namaSelect.appendChild(option);
            });

            namaSelect.disabled = daftarPenandatangan.length === 0;

            if(!daftarPenandatangan.length){
                smartofficeShowToast(
                    "Data PJ aktif tidak ditemukan.",
                    "error"
                );
            }

            return;
        }

        namaSelect.innerHTML = `
            <option value="">Pilih jenis penandatangan terlebih dahulu</option>
        `;

        namaSelect.disabled = true;
    });

    // Perubahan nama penandatangan.
    namaSelect.addEventListener("change", function(){

        const nip = String(this.value || "");

        const pegawai = Array.isArray(
            smartofficeSuratTugasPegawaiData
        )
            ? smartofficeSuratTugasPegawaiData
            : [];

        const selected = pegawai.find(
            item => String(item.nip || "") === nip
        );

        pangkatInput.value = selected
            ? selected.pangkatGol || selected.pangkat || ""
            : "";
    });
}

/* ======================================================
   RENDER DAN SEARCH PEGAWAI SURAT TUGAS
   - Pencarian nama pegawai.
   - Mencegah pegawai dipilih lebih dari satu kali.
   - Mengisi identitas pegawai secara otomatis.
====================================================== */
function smartofficeRenderSuratTugasPegawai(){

    const container = document.getElementById(
        "smartofficeSuratTugasPegawaiList"
    );

    if(!container) return;

    const pegawai = Array.isArray(smartofficeSuratTugasPegawaiData)
        ? smartofficeSuratTugasPegawaiData
        : [];

    // Mengamankan teks sebelum dimasukkan ke HTML.
    const escapeHtml = function(value){
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    };

    // Render setiap baris pegawai.
    container.innerHTML = smartofficeSuratTugasPegawaiSelected
        .map((nip, index) => {

            const selected = pegawai.find(
                item => String(item.nip || "") === String(nip)
            );

            const nama = selected
                ? selected.nama || selected.NAMA || ""
                : "";

            return `
                <div class="smartoffice-surat-tugas-pegawai-row"
                     data-index="${index}">

                    <!-- BARIS 1: Nomor pegawai dan tombol hapus -->
                    <div class="smartoffice-surat-tugas-pegawai-header">

                        <span class="smartoffice-surat-tugas-pegawai-badge">
                            Pegawai ${index + 1}
                        </span>

                        <button
                            type="button"
                            class="smartoffice-surat-tugas-pegawai-remove"
                            data-index="${index}"
                            aria-label="Hapus pegawai"
                            title="Hapus pegawai"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M3 6h18"/>
                                <path d="M8 6V4h8v2"/>
                                <path d="M19 6l-1 14H6L5 6"/>
                                <path d="M10 11v5"/>
                                <path d="M14 11v5"/>
                            </svg>
                        </button>

                    </div>

                    <!-- BARIS 2 DAN 3: Empat field -->
                    <div class="smartoffice-surat-tugas-pegawai-grid">

                        <!-- Nama pegawai dengan pencarian -->
                        <div class="smartoffice-form-group">

                            <label>Nama Pegawai</label>

                            <div class="smartoffice-surat-tugas-search-wrap">

                                <input
                                    type="text"
                                    class="smartoffice-surat-tugas-pegawai-search"
                                    data-index="${index}"
                                    value="${escapeHtml(nama)}"
                                    placeholder="Ketik nama pegawai..."
                                    autocomplete="off"
                                >

                                <div
                                    class="smartoffice-surat-tugas-search-results"
                                    data-index="${index}"
                                ></div>

                            </div>

                        </div>

                        <!-- NIP -->
                        <div class="smartoffice-form-group">
                            <label>NIP/NRP</label>
                            <input
                                type="text"
                                value="${escapeHtml(selected?.nip || "")}"
                                readonly
                            >
                        </div>

                        <!-- Pangkat/Golongan -->
                        <div class="smartoffice-form-group">
                            <label>Pangkat/Golongan</label>
                            <input
                                type="text"
                                value="${escapeHtml(selected?.pangkatGol || selected?.pangkat || "")}"
                                readonly
                            >
                        </div>

                        <!-- Jabatan -->
                        <div class="smartoffice-form-group">
                            <label>Jabatan</label>
                            <input
                                type="text"
                                value="${escapeHtml(selected?.jabatan || "")}"
                                readonly
                            >
                        </div>

                    </div>

                </div>
            `;
        }).join("");


    /* ==================================================
       PENCARIAN NAMA PEGAWAI
    ================================================== */

    container.querySelectorAll(
        ".smartoffice-surat-tugas-pegawai-search"
    ).forEach(input => {

        input.addEventListener("input", function(){

            const index = Number(this.dataset.index);
            const keyword = this.value.trim().toLowerCase();

            const row = this.closest(
                ".smartoffice-surat-tugas-pegawai-row"
            );

            const resultBox = row.querySelector(
                ".smartoffice-surat-tugas-search-results"
            );

            // Jika nama yang dipilih diubah, kosongkan pilihan sebelumnya.
            const currentNip =
                smartofficeSuratTugasPegawaiSelected[index];

            const currentPegawai = pegawai.find(
                item => String(item.nip || "") === String(currentNip)
            );

            const currentNama = currentPegawai
                ? currentPegawai.nama || currentPegawai.NAMA || ""
                : "";

            if(
                currentNip &&
                keyword !== String(currentNama).toLowerCase()
            ){
                smartofficeSuratTugasPegawaiSelected[index] = "";

                // Kosongkan identitas pegawai sampai pilihan baru dibuat.
                row.querySelectorAll(
                    ".smartoffice-surat-tugas-pegawai-grid input"
                ).forEach(field => {
                    field.value = "";
                });
            }

            // NIP yang sudah dipilih pada baris lain tidak boleh muncul.
            const nipTerpilih = smartofficeSuratTugasPegawaiSelected
                .filter((value, i) => i !== index && value)
                .map(value => String(value));

            // Cari nama berdasarkan kata kunci.
            const hasil = pegawai.filter(item => {

                const namaPegawai = String(
                    item.nama || item.NAMA || ""
                );

                const nipPegawai = String(item.nip || "");

                return (
                    namaPegawai.toLowerCase().includes(keyword) &&
                    !nipTerpilih.includes(nipPegawai)
                );
            });

            if(!keyword){
                resultBox.innerHTML = "";
                resultBox.classList.remove("show");
                return;
            }

            if(!hasil.length){
                resultBox.innerHTML = `
                    <div class="smartoffice-surat-tugas-search-empty">
                        Pegawai tidak ditemukan.
                    </div>
                `;

                resultBox.classList.add("show");
                return;
            }

            resultBox.innerHTML = hasil.map(item => `
                <button
                    type="button"
                    class="smartoffice-surat-tugas-search-option"
                    data-nip="${escapeHtml(item.nip || "")}"
                    data-index="${index}"
                >
                    ${escapeHtml(item.nama || item.NAMA || "Nama tidak tersedia")}
                </button>
            `).join("");

            resultBox.classList.add("show");

            // Event pilih hasil pencarian.
            resultBox.querySelectorAll(
                ".smartoffice-surat-tugas-search-option"
            ).forEach(button => {

                button.addEventListener("click", function(){

                    const selectedNip = this.dataset.nip;

                    // Pastikan NIP belum dipilih pada baris lain.
                    const sudahDipilih =
                        smartofficeSuratTugasPegawaiSelected.some(
                            (value, i) =>
                                i !== index &&
                                String(value) === String(selectedNip)
                        );

                    if(sudahDipilih){
                        smartofficeShowToast(
                            "Pegawai tersebut sudah dipilih.",
                            "error"
                        );
                        return;
                    }

                    smartofficeSuratTugasPegawaiSelected[index] =
                        selectedNip;

                    // Render ulang agar identitas terisi dan daftar diperbarui.
                    smartofficeRenderSuratTugasPegawai();
                });
            });

        });

    });


    /* ==================================================
       TOMBOL HAPUS PEGAWAI
    ================================================== */

    container.querySelectorAll(
        ".smartoffice-surat-tugas-pegawai-remove"
    ).forEach(button => {

        button.addEventListener("click", function(){

            const index = Number(this.dataset.index);

            smartofficeSuratTugasPegawaiSelected.splice(index, 1);

            // Render ulang agar nomor urut dan daftar pencarian diperbarui.
            smartofficeRenderSuratTugasPegawai();
        });

    });

}

/* ======================================================
   INIT TOMBOL TAMBAH PEGAWAI SURAT TUGAS
====================================================== */
function smartofficeInitTambahPegawaiSuratTugas(){

    const button = document.getElementById(
        "smartofficeSuratTugasTambahPegawai"
    );

    if(!button || button.dataset.initialized === "true"){
        return;
    }

    button.dataset.initialized = "true";

    button.addEventListener("click", function(){

        smartofficeSuratTugasPegawaiSelected.push("");

        smartofficeRenderSuratTugasPegawai();
    });
}

/* ======================================================
   MODAL SUKSES SURAT TUGAS
   - Ditampilkan setelah penyimpanan berhasil.
   - Menyediakan tombol cetak dan tutup.
====================================================== */
function smartofficeShowModalSuksesSuratTugas(){

    // Hapus modal lama jika masih ada.
    document.getElementById(
        "smartofficeSuratTugasSuccessModal"
    )?.remove();

    const modal = document.createElement("div");

    modal.id = "smartofficeSuratTugasSuccessModal";

    modal.innerHTML = `
        <div class="smartoffice-st-success-overlay">
            <div class="smartoffice-st-success-card">

                <div class="smartoffice-st-success-icon">
                    <svg viewBox="0 0 24 24"
                        width="38" height="38"
                        fill="none" stroke="currentColor"
                        stroke-width="2">
                        <path d="M5 12l5 5L20 7"/>
                    </svg>
                </div>

                <h3>Surat Tugas Berhasil Dibuat</h3>

                <p>
                    Surat Tugas berhasil disimpan.
                    Silakan cetak dokumen atau tutup pemberitahuan ini.
                </p>

                <div class="smartoffice-st-success-actions">
                    <button type="button"
                        id="smartofficeSuratTugasSuccessClose">
                        Tutup
                    </button>

                    <button type="button"
                        id="smartofficeSuratTugasSuccessPrint">
                        <span>▤</span>
                        Cetak Surat Tugas
                    </button>
                </div>

            </div>
        </div>
    `;

    // Tambahkan modal ke halaman.
    document.body.appendChild(modal);

    // Tutup modal sukses.
    document.getElementById(
        "smartofficeSuratTugasSuccessClose"
    ).addEventListener("click", function(){
        modal.remove();
    });

    // Cetak Surat Tugas yang baru disimpan.
    document.getElementById(
        "smartofficeSuratTugasSuccessPrint"
    ).addEventListener("click", function(){
        smartofficeCetakSuratTugas();
    });
}

/* ======================================================
   REFRESH SURAT KELUAR SETELAH SIMPAN SURAT TUGAS
   - Membaca ulang data Firestore.
   - Mempertahankan filter bulan/tanggal aktif.
   - Memperbarui tampilan card.
====================================================== */
async function smartofficeRefreshSuratKeluarSetelahSimpan(){

    // Ambil filter yang sedang digunakan.
    const bulan = document.getElementById(
        "smartofficeSuratKeluarFilterBulan"
    )?.value || "";

    const tanggal = document.getElementById(
        "smartofficeSuratKeluarFilterTanggal"
    )?.value || "";

    // Ambil ulang data dari Firestore sesuai filter.
    const data = bulan
        ? await smartofficeGetSuratKeluarFirestore(
            bulan,
            "bulan"
        )
        : await smartofficeGetSuratKeluarFirestore(
            tanggal || new Date().toISOString().slice(0, 10)
        );

    // Perbarui data utama dan tampilan.
    suratKeluarAllData = Array.isArray(data) ? data : [];

    suratKeluarViewData = [...suratKeluarAllData];

    // Render ulang card dengan kondisi Surat Tugas terbaru.
    applyFilterSuratKeluar();
}

/* ======================================================
   SIMPAN SURAT TUGAS
   Menyimpan data ke dokumen Surat Keluar terkait.
====================================================== */
async function smartofficeSubmitSuratTugas(){

    if(smartofficeSuratTugasIsSubmitting) return;

    // Pastikan hanya role berwenang yang dapat menyimpan Surat Tugas.
    const sessionData = smartofficeGetSession();

    const role = String(sessionData?.role || "")
        .trim()
        .toUpperCase();

    if(!["PJ", "ADMIN", "SUPERADMIN", "ADUM"].includes(role)){
        smartofficeShowToast(
            "Anda tidak memiliki izin membuat atau mengubah Surat Tugas.",
            "error"
        );
        return;
    }

    const referensi = smartofficeSuratTugasReferensi;

    if(!referensi?.firestoreId){
        smartofficeShowToast("Referensi Surat Keluar tidak ditemukan.", "error");
        return;
    }

    // Ambil data form.
    const dasar = document.getElementById("smartofficeSuratTugasDasar")?.value.trim() || "";
    const tanggalAwal = document.getElementById("smartofficeSuratTugasTanggalAwal")?.value || "";
    const tanggalAkhir = document.getElementById("smartofficeSuratTugasTanggalAkhir")?.value || "";
    const tempat = document.getElementById("smartofficeSuratTugasTempat")?.value.trim() || "";
    const untuk = document.getElementById("smartofficeSuratTugasUntuk")?.value.trim() || "";

    const jenisPenandatangan = document.getElementById("smartofficeSuratTugasJenisPenandatangan")?.value || "";
    const nipPenandatangan = document.getElementById("smartofficeSuratTugasPenandatangan")?.value || "";

    // Validasi tanggal.
    if(!tanggalAwal || !tanggalAkhir || tanggalAkhir < tanggalAwal){
        smartofficeShowToast("Periksa kembali tanggal pelaksanaan tugas.", "error");
        return;
    }

    // Validasi pegawai yang ditugaskan.
    const pegawaiDitugaskan = smartofficeSuratTugasPegawaiSelected
        .filter(Boolean)
        .map(nip => {
            const pegawai = smartofficeSuratTugasPegawaiData.find(
                item => String(item.nip) === String(nip)
            );

            if(!pegawai) return null;

            return {
                nip: pegawai.nip || "",
                nama: pegawai.nama || pegawai.NAMA || "",
                pangkatGol: pegawai.pangkatGol || pegawai.pangkat || "",
                jabatan: pegawai.jabatan || "",

                // Simpan status kepegawaian untuk menentukan label NIP atau NRP.
                statusKepegawaian: pegawai.statusKepegawaian || pegawai.status || ""
            };
        })
        .filter(Boolean);

    if(!pegawaiDitugaskan.length){
        smartofficeShowToast("Pilih minimal satu pegawai.", "error");
        return;
    }

    // Ambil identitas penandatangan dari data pegawai.
    const penandatangan = smartofficeSuratTugasPegawaiData.find(
        item => String(item.nip) === String(nipPenandatangan)
    );

    if(!jenisPenandatangan || !penandatangan){
        smartofficeShowToast("Pilih penandatangan terlebih dahulu.", "error");
        return;
    }

    // Bentuk data Surat Tugas.
    const suratTugas = {
        // Pertahankan ID lama jika sedang mengedit Surat Tugas.
        id: referensi.suratTugas?.id || crypto.randomUUID(),
        dasar,
        tanggalAwal,
        tanggalAkhir,
        tempat,
        untuk,
        pegawai: pegawaiDitugaskan,
        penandatangan: {
            jenis: jenisPenandatangan,
            nama: penandatangan.nama || penandatangan.NAMA || "",
            nip: penandatangan.nip || "",
            pangkatGol: penandatangan.pangkatGol || penandatangan.pangkat || "",
            jabatan: jenisPenandatangan === "KAPUS"
                ? "Kepala Puskesmas"
                : "Penanggung Jawab Klaster Manajemen"
        },
        status: "LOCK",
        linkPdf: "",
        // Pertahankan waktu pembuatan pertama.
        createdAt: referensi.suratTugas?.createdAt || new Date().toISOString(),

        // Catat waktu perubahan terakhir.
        updatedAt: new Date().toISOString()
    };

    try{

        smartofficeSuratTugasIsSubmitting = true;
        smartofficeShowGlobalLoading();

        const result = await smartofficeSaveSuratTugasFirestore(
            referensi.firestoreId,
            suratTugas
        );

        if(!result?.success){
            throw new Error(result?.message || "Gagal menyimpan Surat Tugas.");
        }

        // Perbarui referensi Surat Keluar dengan data terbaru.
        referensi.suratTugas = suratTugas;

        // Perbarui data lokal jika ditemukan.
        const dataLokal = suratKeluarAllData.find(
            item => item.firestoreId === referensi.firestoreId
        );

        if(dataLokal){
            dataLokal.suratTugas = suratTugas;
        }

        // Tutup modal form Surat Tugas.
        smartofficeCloseFormSuratTugas();

        // Tampilkan modal notifikasi sukses.
        smartofficeShowModalSuksesSuratTugas();

        // Muat ulang daftar agar tombol card langsung berubah.
        try{
            await smartofficeRefreshSuratKeluarSetelahSimpan();
        }catch(refreshError){
            console.error(
                "Refresh Surat Keluar setelah simpan Surat Tugas:",
                refreshError
            );
        }

    }catch(error){

        console.error("Simpan Surat Tugas Error:", error);

        smartofficeShowToast(
            error.message || "Gagal menyimpan Surat Tugas.",
            "error"
        );

    }finally{

        smartofficeSuratTugasIsSubmitting = false;
        smartofficeHideGlobalLoading();
    }
}


/* ======================================================
   GENERATE PDF SURAT TUGAS
   - Format A4 portrait.
   - Satu pegawai: satu halaman.
   - Lebih dari satu pegawai: halaman lampiran.
====================================================== */
function smartofficeGeneratePdfSuratTugas(item){

    const tugas = item?.suratTugas;

    if(!tugas){
        throw new Error("Data Surat Tugas belum tersedia.");
    }

    // Mengamankan teks sebelum dimasukkan ke HTML.
    const escapeHtml = value => String(value ?? "")
        .replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    // Format tanggal ISO menjadi tanggal Indonesia.
    const formatTanggal = value => {
        if(!value) return "-";

        const date = new Date(`${value}T00:00:00`);

        if(isNaN(date)) return escapeHtml(value);

        return date.toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    };    

    // Data pegawai yang ditugaskan.
    const pegawai = Array.isArray(tugas.pegawai)
        ? tugas.pegawai
        : [];

    if(!pegawai.length){
        throw new Error("Pegawai yang ditugaskan belum tersedia.");
    }

    // Data penandatangan.
    const penandatangan = tugas.penandatangan || {};

    // Format rentang tanggal tugas.
    const tanggalAwal = formatTanggal(tugas.tanggalAwal);
    const tanggalAkhir = formatTanggal(tugas.tanggalAkhir);

    const rentangTanggal = tanggalAwal === tanggalAkhir
        ? tanggalAwal
        : `${tanggalAwal} s/d ${tanggalAkhir}`;

    // Format tanggal surat.
    const tanggalSurat = formatTanggal(
        item.tanggal?.split("-").reverse().join("-")
    );

    // Konfigurasi kop surat Puskesmas Nambo.
    const logoKabupaten =
        "https://i.ibb.co.com/tMMPJP0T/Kabupaten-Bandung.png";

    const kopSurat = `
        <div class="kop">
            <img src="${logoKabupaten}" class="logo">
            <div class="kop-text">
                <div>PEMERINTAH KABUPATEN BANDUNG</div>
                <strong>DINAS KESEHATAN</strong>
                <strong class="nama-puskesmas">PUSKESMAS NAMBO</strong>
                <small>
                    Jl. Raya Arjasari No.110 Arjasari 40379 Kabupaten Bandung
                    Provinsi Jawa Barat Telp. (022) 5940017
                </small>
                <small>
                    Email: pkmnambo.bandungkab@gmail.com
                    Website: www.pkmnambo.bandungkab.go.id
                </small>
            </div>
        </div>
        <div class="garis-kop"></div>
    `;

    // Identitas pegawai untuk halaman utama.
    const identitasPegawai = pegawai.length === 1
        ? `
            <div class="identitas">
                <div>1. Nama</div>
                <div>: ${escapeHtml(pegawai[0].nama)}</div>

                <div></div>
                <div>Pangkat/Gol</div>
                <div>: ${escapeHtml(pegawai[0].pangkatGol)}</div>

                <div></div>
                <div>NIP</div>
                <div>: ${escapeHtml(pegawai[0].nip)}</div>

                <div></div>
                <div>Jabatan</div>
                <div>: ${escapeHtml(pegawai[0].jabatan)}</div>
            </div>
        `
        : `
            <div class="identitas">
                <div>1. Nama</div><div>: Terlampir</div>
                <div></div><div>Pangkat/Gol</div><div>: Terlampir</div>
                <div></div><div>NIP</div><div>: Terlampir</div>
                <div></div><div>Jabatan</div><div>: Terlampir</div>
            </div>
        `;

    // Halaman utama Surat Tugas.
    const halamanUtama = `
        <section class="halaman">
            ${kopSurat}

            <h3>SURAT TUGAS</h3>
            <div class="nomor">
                NOMOR ${escapeHtml(item.nomorSurat || item.nomor)}
            </div>

            <div class="dasar">
                <span>Dasar</span>
                <span>:</span>
                <span>${escapeHtml(tugas.dasar || "-")}</span>
            </div>

            <div class="perintah">MEMERINTAHKAN :</div>

            <div class="kepada">
                <span>Kepada</span>
                <span>:</span>
                ${identitasPegawai}
            </div>

            <div class="rincian">
                <div>Hari, Tanggal</div>
                <div>:</div>
                <div>${escapeHtml(rentangTanggal)}</div>

                <div>Tempat</div>
                <div>:</div>
                <div>${escapeHtml(
                    pegawai.length > 1 ? "Terlampir" : tugas.tempat
                )}</div>

                <div>Untuk</div>
                <div>:</div>
                <div>${escapeHtml(tugas.untuk)}</div>
            </div>

            <div class="ttd">
                <div>Arjasari, ${escapeHtml(tanggalSurat)}</div>
                <br>
                <div>${
                    penandatangan.jenis === "PJ"
                        ? "a.n. Kepala Puskesmas Nambo,"
                        : "KEPALA PUSKESMAS NAMBO,"
                }</div>

                <div class="ruang-ttd"></div>

                <strong>${escapeHtml(penandatangan.nama)}</strong>
                <div>${escapeHtml(penandatangan.pangkatGol)}</div>
                <div>NIP. ${escapeHtml(penandatangan.nip)}</div>
            </div>
        </section>
    `;

    // Halaman lampiran hanya dibuat jika pegawai lebih dari satu.
    const halamanLampiran = pegawai.length > 1
        ? `
            <section class="halaman lampiran">
                <div class="info-lampiran">
                    Lampiran 1<br>
                    Nomor : ${escapeHtml(item.nomorSurat || item.nomor)}<br>
                    Tanggal : ${escapeHtml(tanggalSurat)}<br>
                    Hal : ${escapeHtml(tugas.untuk)}
                </div>

                <div class="garis-kop"></div>

                <h4>DAFTAR TERLAMPIR</h4>

                <table>
                    <thead>
                        <tr>
                            <th>No.</th>
                            <th>Nama / NIP / Pangkat & Golongan / Jabatan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${pegawai.map((p, index) => `
                            <tr>
                                <td>${index + 1}</td>
                                <td>
                                    <strong>${escapeHtml(p.nama)}</strong><br>
                                    ${escapeHtml(p.nip)}<br>
                                    ${escapeHtml(p.pangkatGol)}<br>
                                    ${escapeHtml(p.jabatan)}
                                </td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </section>
        `
        : "";

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Surat Tugas</title>

            <style>
                *{
                    box-sizing:border-box;
                }

                @page{
                    size:A4 portrait;
                    margin:20mm 20mm 20mm 25mm;
                }

                body{
                    margin:0;
                    font-family:Arial,sans-serif;
                    font-size:11pt;
                    color:#000;
                }

                .halaman{
                    width:100%;
                    min-height:257mm;
                    position:relative;
                    page-break-after:always;
                }

                .halaman:last-child{
                    page-break-after:auto;
                }

                .kop{
                    display:flex;
                    align-items:center;
                    gap:12px;
                    min-height:75px;
                }

                .logo{
                    width:65px;
                    height:auto;
                    object-fit:contain;
                }

                .kop-text{
                    flex:1;
                    text-align:center;
                    display:flex;
                    flex-direction:column;
                    line-height:1.25;
                }

                .kop-text strong{
                    font-size:12pt;
                }

                .kop-text .nama-puskesmas{
                    font-size:14pt;
                }

                .kop-text small{
                    font-size:7pt;
                }

                .garis-kop{
                    border-top:3px double #000;
                    margin-top:5px;
                }

                h3{
                    text-align:center;
                    font-size:12pt;
                    margin:24px 0 4px;
                }

                .nomor{
                    text-align:center;
                    margin-bottom:25px;
                }

                .dasar,
                .kepada,
                .rincian{
                    display:grid;
                    grid-template-columns:85px 12px 1fr;
                    margin-bottom:18px;
                    line-height:1.35;
                }

                .perintah{
                    text-align:center;
                    font-weight:bold;
                    margin:20px 0;
                }

                .identitas{
                    display:grid;
                    grid-template-columns:20px 75px 1fr;
                    line-height:1.35;
                }

                .ttd{
                    width:48%;
                    margin-left:auto;
                    margin-top:38px;
                    line-height:1.4;
                }

                .ruang-ttd{
                    height:65px;
                }

                .lampiran{
                    padding-top:5px;
                }

                .info-lampiran{
                    line-height:1.4;
                    margin-bottom:8px;
                }

                h4{
                    text-align:center;
                    margin:20px 0 14px;
                }

                table{
                    width:100%;
                    border-collapse:collapse;
                    font-size:10pt;
                }

                th,td{
                    border:1px solid #000;
                    padding:4px 7px;
                    vertical-align:top;
                }

                th{
                    text-align:center;
                }

                td:first-child{
                    width:35px;
                    text-align:center;
                }
            </style>
        </head>

        <body>
            ${halamanUtama}
            ${halamanLampiran}

            <script>
                window.addEventListener("load", function(){
                    setTimeout(function(){
                        window.focus();
                        window.print();
                    }, 500);
                });
            <\/script>
        </body>
        </html>
    `;
}


/* ======================================================
   CETAK SURAT TUGAS
   - Menggunakan data Surat Tugas yang tersimpan.
   - Satu pegawai: identitas tampil di halaman utama.
   - Banyak pegawai: identitas ditampilkan pada lampiran.
   - Hasil cetak dapat dicetak atau disimpan sebagai PDF.
====================================================== */
function smartofficeCetakSuratTugas(item = smartofficeSuratTugasReferensi){

    // Pastikan Surat Keluar dan data Surat Tugas tersedia.
    const data = item?.suratTugas;

    if(!item || !data){
        smartofficeShowToast(
            "Data Surat Tugas belum tersedia.",
            "error"
        );
        return;
    }

    // Amankan teks sebelum dimasukkan ke HTML.
    const escapeHTML = value => String(value ?? "-")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    // Format tanggal ISO menjadi tanggal Indonesia.
    const formatTanggal = value => {
        if(!value) return "-";

        const parts = String(value).split("-");

        if(parts.length !== 3) return value;

        const tanggal = new Date(
            Number(parts[0]),
            Number(parts[1]) - 1,
            Number(parts[2])
        );

        return tanggal.toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    };

    // Menampilkan nama hari dan rentang tanggal Surat Tugas.
    const formatHariTanggal = (tanggalAwal, tanggalAkhir) => {
        if (!tanggalAwal) return "-";

        // Mengubah tanggal ISO menjadi tanggal lokal tanpa pergeseran zona waktu.
        const buatTanggal = value => {
            const [tahun, bulan, tanggal] = String(value).split("-").map(Number);
            return new Date(tahun, bulan - 1, tanggal);
        };

        // Mengambil nama hari dan tanggal dalam bahasa Indonesia.
        const formatLengkap = value => {
            const tanggal = buatTanggal(value);

            return tanggal.toLocaleDateString("id-ID", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            });
        };

        // Jika tanggal awal dan akhir sama, tampilkan satu tanggal saja.
        if (!tanggalAkhir || tanggalAwal === tanggalAkhir) {
            const hari = buatTanggal(tanggalAwal).toLocaleDateString("id-ID", {
                weekday: "long"
            });

            const hariKapital = hari.charAt(0).toUpperCase() + hari.slice(1);

            return `${hariKapital}, ${formatTanggal(tanggalAwal)}`;
        }

        // Ambil nama hari awal dan akhir.
        const hariAwal = buatTanggal(tanggalAwal).toLocaleDateString("id-ID", {
            weekday: "long"
        });

        const hariAkhir = buatTanggal(tanggalAkhir).toLocaleDateString("id-ID", {
            weekday: "long"
        });

        // Format tanggal tanpa nama hari.
        const tanggalAwalFormat = formatTanggal(tanggalAwal);
        const tanggalAkhirFormat = formatTanggal(tanggalAkhir);

        // Gabungkan nama hari dan rentang tanggal.
        const hariAwalKapital = hariAwal.charAt(0).toUpperCase() + hariAwal.slice(1);
        const hariAkhirKapital = hariAkhir.charAt(0).toUpperCase() + hariAkhir.slice(1);

        return `${hariAwalKapital} - ${hariAkhirKapital}, ${tanggalAwalFormat} s.d. ${tanggalAkhirFormat}`;
    };

    // Ambil referensi nomor dan tanggal Surat Keluar.
    const nomorSurat =
        item.nomorSurat ||
        item.nomor ||
        "";

    const tanggalSurat =
        document.getElementById(
            "smartofficeSuratTugasTanggalSurat"
        )?.value || "";

    const tanggalCetak = formatTanggal(tanggalSurat);

    // Ambil daftar pegawai yang ditugaskan.
    const pegawai = Array.isArray(data.pegawai)
        ? data.pegawai
        : [];

    if(!pegawai.length){
        smartofficeShowToast(
            "Belum ada pegawai yang ditugaskan.",
            "error"
        );
        return;
    }

    // Debug: melihat nama field status kepegawaian dari data Firestore.
    console.log("DATA PEGAWAI SURAT TUGAS:", pegawai);

    // Lampiran hanya dibuat jika jumlah petugas lebih dari 2 orang.
    const banyakPegawai = pegawai.length > 2;

    // Menampilkan maksimal 2 petugas langsung pada halaman utama.
    // Jika lebih dari 2 petugas, seluruh identitas ditulis Terlampir.
    const identitasUtama = !banyakPegawai
        ? `
            <div class="pegawai-identitas">
                ${pegawai.map((p, index) => `
                    <div class="pegawai-item">
                        <span class="pegawai-nomor">${index + 1}.</span>

                        <div class="pegawai-detail">
                            <div class="pegawai-baris">
                                <span>Nama</span>
                                <b>:</b>
                                <span>${escapeHTML(p.nama)}</span>
                            </div>
                            <div class="pegawai-baris">
                                <span>Pangkat/Gol</span>
                                <b>:</b>
                                <span>${escapeHTML(p.pangkatGol || "-")}</span>
                            </div>
                            <div class="pegawai-baris">
                                <!-- BLUD menggunakan label NRP, selain itu menggunakan NIP. -->
                                <span>${String(p.statusKepegawaian || "").trim().toUpperCase() === "BLUD" ? "NRP" : "NIP"}</span>
                                <b>:</b>
                                <span>${escapeHTML(p.nip || "-")}</span>
                            </div>
                            <div class="pegawai-baris">
                                <span>Jabatan</span>
                                <b>:</b>
                                <span>${escapeHTML(p.jabatan || "-")}</span>
                            </div>
                        </div>
                    </div>
                `).join("")}
            </div>
        `
        : `
            <div class="pegawai-identitas">
                <div class="pegawai-item">
                    <span class="pegawai-nomor">1.</span>

                    <div class="pegawai-detail">
                        <div class="pegawai-baris">
                            <span>Nama</span>
                            <b>:</b>
                            <span>Terlampir</span>
                        </div>
                        <div class="pegawai-baris">
                            <span>Pangkat/Gol</span>
                            <b>:</b>
                            <span>Terlampir</span>
                        </div>
                        <div class="pegawai-baris">
                            <span>${pegawai.every(p => String(p.statusKepegawaian || "").trim().toUpperCase() === "BLUD") ? "NRP" : pegawai.every(p => String(p.statusKepegawaian || "").trim().toUpperCase() !== "BLUD") ? "NIP" : "NIP/NRP"}</span>
                            <b>:</b>
                            <span>Terlampir</span>
                        </div>
                        <div class="pegawai-baris">
                            <span>Jabatan</span>
                            <b>:</b>
                            <span>Terlampir</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

    // Siapkan halaman lampiran jika pegawai lebih dari satu.
    const halamanLampiran = banyakPegawai
        ? `
            <section class="lampiran page-break">
                <div class="lampiran-identitas">
                    <div>Lampiran 1</div>

                    <div class="lampiran-row">
                        <span>Nomor</span>
                        <b>:</b>
                        <span>${escapeHTML(nomorSurat)}</span>
                    </div>

                    <div class="lampiran-row">
                        <span>Tanggal</span>
                        <b>:</b>
                        <span>${escapeHTML(tanggalCetak)}</span>
                    </div>

                    <div class="lampiran-row">
                        <span>Hal</span>
                        <b>:</b>
                        <span>${escapeHTML(data.untuk)}</span>
                    </div>
                </div>

                <div class="lampiran-garis"></div>

                <h3>DAFTAR TERLAMPIR</h3>

                <table class="lampiran-table">
                    <thead>
                        <tr>
                            <th>No.</th>
                            <th>Nama / NIP / Pangkat & Golongan / Jabatan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${pegawai.map((p, index) => `
                            <tr>
                                <td>${index + 1}</td>
                                <td>
                                    <strong>${escapeHTML(p.nama)}</strong><br>
                                    ${escapeHTML(p.nip || "-")}<br>
                                    ${escapeHTML(p.pangkatGol || "-")}<br>
                                    ${escapeHTML(p.jabatan || "-")}
                                </td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </section>
        `
        : "";

    // Tentukan format blok tanda tangan berdasarkan jenis pejabat.
    const penandatangan = data.penandatangan || {};
    const tandaTangan = penandatangan.jenis === "PJ"
        ? `
            a.n. KEPALA PUSKESMAS NAMBO,<br>
            PENANGGUNG JAWAB KLASTER MANAJEMEN
        `
        : `KEPALA PUSKESMAS NAMBO,`;

    // Susun dokumen cetak.
    const html = `
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <title>Surat Tugas ${escapeHTML(nomorSurat)}</title>

            <style>
                /* Seluruh elemen dokumen cetak menggunakan Arial. */
                * {
                    box-sizing: border-box;
                    font-family: Arial, Helvetica, sans-serif !important;
                }

                html,
                body {
                    font-family: Arial, Helvetica, sans-serif !important;
                }

                @page {
                    size: A4 portrait;
                    margin: 6mm 15mm 15mm;
                }

                /* Ukuran dasar seluruh isi Surat Tugas. */
                body {
                    margin: 0;
                    color: #000;
                    font-family: Arial, sans-serif;
                    font-size: 12px;
                    line-height: 1.5;
                }

                .kop {
                    display: flex;
                    align-items: center;
                    gap: 14px;
                    padding-bottom: 8px;
                    position: relative;
                    border-bottom: 1px solid #000;
                }

                /* Garis pertama lebih tebal */
                .kop::after {
                    content: "";
                    position: absolute;
                    left: 0;
                    right: 0;
                    bottom: 2px;
                    border-bottom: 3px solid #000;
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
                    font-size: 9px;
                }

                /* Area isi surat mengikuti ketentuan ruang tepi tata naskah dinas.
                Kop surat tidak ikut terpengaruh oleh pengaturan ini. */
                .isi-surat {
                    margin-left: 15mm;
                    margin-right: 5mm;
                    margin-top: 2em;
                    font-family: Arial, sans-serif;
                    font-size: 12px;
                    line-height: 1.5;
                }

                .judul {
                    margin: 0 0 24px;
                    text-align: center;
                    font-size: 12px;
                }

                /* Judul SURAT TUGAS dibuat tebal tanpa garis bawah. */
                .judul h2 {
                    margin: 0 0 5px;
                    font-size: 14px;
                    font-weight: bold;
                    text-decoration: none;
                }

                .judul p {
                    margin: 0;
                    font-size: 12px; /* Nomor surat */
                }

                .dasar {
                    margin: 0 0 24px;
                    display: grid;
                    grid-template-columns: 85px 25px 1fr;
                    font-size: 12px;
                }

                .dasar span:last-child {
                    text-align: justify;
                    text-justify: inter-word;
                }

                .perintah {
                    margin: 0 0 18px;
                    text-align: center;
                    font-weight: bold;
                    font-size: 12px;
                }

                .isi {
                    display: grid;
                    grid-template-columns: 85px 25px 1fr;
                    column-gap: 0;
                    row-gap: 7px;
                    font-size: 12px;
                }
                    
                /* Memberikan jarak setelah identitas petugas tanpa mengganggu grid. */
                .isi-kepada {
                    padding-bottom: 12px;
                }

                /* Isi Untuk rata kanan-kiri dan baris lanjutan tetap sejajar. */
                .isi-untuk {
                    min-width: 0;
                    text-align: justify;
                    text-justify: inter-word;
                    overflow-wrap: break-word;
                }

                /* Daftar identitas petugas pada halaman utama. */
                .pegawai-identitas {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    font-size: 12px;
                }

                /* Setiap petugas memiliki nomor urut dan identitas sendiri. */
                .pegawai-item {
                    display: grid;
                    grid-template-columns: 20px 1fr;
                    align-items: start;
                }

                /* Susunan Nama, Pangkat, NIP, dan Jabatan. */
                .pegawai-detail {
                    display: flex;
                    flex-direction: column;
                    row-gap: 1px;
                }

                /* Kolom label, titik dua, dan isi identitas. */
                .pegawai-baris {
                    display: grid;
                    grid-template-columns: 90px 12px 1fr;
                }

                .pegawai-baris b {
                    font-weight: normal;
                }

                /* Blok tanda tangan: seluruh teks rata kiri dan sejajar. */
                .tanda-tangan {
                    width: 250px;
                    margin: 38px 0 0 auto;
                    text-align: left;
                    font-size: 12px;
                }

                .tanda-tangan .tanggal {
                    margin-bottom: 10px;
                    text-align: left;
                }

                .tanda-tangan .jabatan {
                    min-height: 62px;
                    text-align: left;
                }

                /* Nama penandatangan dicetak tebal tanpa garis bawah. */
                .tanda-tangan .nama {
                    font-weight: bold;
                    text-decoration: none;
                }

                /* Identitas lampiran dengan posisi titik dua yang sejajar. */
                .lampiran-identitas {
                    font-size: 12px;
                    line-height: 1.4;
                }

                /* Mengatur label, titik dua, dan isi agar sejajar. */
                .lampiran-row {
                    display: grid;
                    grid-template-columns: 48px 8px minmax(0, 1fr);
                    align-items: start;
                }

                /* Menjaga format titik dua tetap normal. */
                .lampiran-row b {
                    font-weight: normal;
                }

                /* Baris kedua teks panjang sejajar dengan awal isi. */
                .lampiran-row span:last-child {
                    min-width: 0;
                    overflow-wrap: break-word;
                }

                .lampiran-garis {
                    position: relative;
                    height: 4px;
                    margin: 8px 0 18px;
                    border-bottom: 1px solid #000;
                }

                .lampiran-garis::after {
                    content: "";
                    position: absolute;
                    left: 0;
                    right: 0;
                    bottom: 2px;
                    border-bottom: 3px solid #000;
                }

                .lampiran h3 {
                    margin: 0 0 12px;
                    text-align: center;
                    font-size: 12px;
                }

                .lampiran-table {
                    width: 100%;
                    border-collapse: collapse;
                    table-layout: fixed;
                }

                .lampiran-table th,
                .lampiran-table td {
                    border: 1px solid #000;
                    padding: 4px 6px;
                    vertical-align: top;
                    text-align: left;
                }

                .lampiran-table th {
                    text-align: center;
                }

                .lampiran-table th:first-child,
                .lampiran-table td:first-child {
                    width: 35px;
                    text-align: center;
                }

                .page-break {
                    break-before: page;
                    page-break-before: always;
                }

                .print-button {
                    display: block;
                    margin: 20px auto;
                    padding: 10px 22px;
                    border: 0;
                    border-radius: 5px;
                    background: #0f766e;
                    color: #fff;
                    cursor: pointer;
                }

                @media print {
                    .print-button {
                        display: none;
                    }

                    /* Perbesar hanya halaman pertama menjadi 120%. */
                    .halaman-utama {
                        zoom: 1.2;
                    }

                    /* Halaman kedua tetap pada ukuran normal. */
                    .lampiran {
                        zoom: 1;
                    }

                    .lampiran-table tr {
                        break-inside: avoid;
                    }
                }
            </style>
        </head>

        <body>
            <section class="halaman-utama">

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
                            Email: pkmnambo.bandungkab@gmail.com 
                            Website: www.pkmnambo.bandungkab.go.id
                        </div>
                    </div>
                </div>

                <!-- Awal area isi utama Surat Tugas -->
                <div class="isi-surat">

                    <div class="judul">
                        <h2>SURAT TUGAS</h2>
                        <p>NOMOR ${escapeHTML(nomorSurat)}</p>
                    </div>

                    <div class="dasar">
                        <span>Dasar</span>
                        <span>:</span>
                        <span>${escapeHTML(data.dasar || "-")}</span>
                    </div>

                    <div class="perintah">MEMERINTAHKAN :</div>

                    <div class="isi">
                        <span>Kepada</span>
                        <span>:</span>
                        <div class="isi-kepada">
                            ${identitasUtama}
                        </div>

                        <span>Hari, Tanggal</span>
                        <span>:</span>
                        <span>
                            ${escapeHTML(formatHariTanggal(
                                data.tanggalAwal,
                                data.tanggalAkhir
                            ))}
                        </span>

                        <span>Tempat</span>
                        <span>:</span>
                        <span>${escapeHTML(data.tempat)}</span>

                        <span>Untuk</span>
                        <span>:</span>
                        <span class="isi-untuk">${escapeHTML(data.untuk)}</span>
                    </div>

                    <div class="tanda-tangan">
                        <div class="tanggal">
                            Arjasari, ${escapeHTML(tanggalCetak)}
                        </div>

                        <div class="jabatan">
                            ${tandaTangan}
                        </div>

                        <br><br>

                        <div class="nama">
                            ${escapeHTML(formatNamaPenandatangan(penandatangan.nama))}
                        </div>
                        <div>
                            ${escapeHTML(penandatangan.pangkatGol || "")}
                        </div>
                        <div>
                            NIP ${escapeHTML(penandatangan.nip || "")}
                        </div>
                    </div>
                </div>
                <!-- Akhir area isi utama Surat Tugas -->
            </section>

            ${halamanLampiran}

            <button class="print-button" onclick="window.print()">
                Cetak / Simpan PDF
            </button>
        </body>
        </html>
    `;

    // Buka dokumen di tab baru dan tampilkan dialog cetak.
    const printWindow = window.open("", "_blank");

    if(!printWindow){
        smartofficeShowToast(
            "Tab cetak diblokir browser. Izinkan pop-up untuk Smart Office.",
            "error"
        );
        return;
    }

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    // Tunggu logo dan dokumen selesai dimuat sebelum dialog cetak.
    printWindow.onload = () => {
        setTimeout(() => {
            printWindow.focus();
            printWindow.print();
        }, 500);
    };
}

// Mengubah nama menjadi kapital tanpa mengubah gelar depan dan belakang.
function formatNamaPenandatangan(nama) {
    const teks = String(nama || "").trim();

    // Pisahkan gelar belakang.
    const bagian = teks.split(",");
    let namaUtama = bagian.shift().trim();
    const gelarBelakang = bagian.join(",").trim();

    // Pertahankan gelar depan seperti dr., Dr., atau Prof.
    const gelarDepan = namaUtama.match(/^(dr\.|drg\.|prof\.)\s*/i);
    const gelar = gelarDepan ? gelarDepan[0].trim() : "";
    const namaOrang = gelar
        ? namaUtama.slice(gelarDepan[0].length).trim()
        : namaUtama;

    return [
        gelar,
        namaOrang.toUpperCase(),
        gelarBelakang
    ].filter(Boolean).join(" ").replace(/\s+,/g, ",");
}



/* ======================================================
   EXPOSE ACTION KE WINDOW
====================================================== */
window.smartofficeBukaLockSuratMasukUI =
    smartofficeBukaLockSuratMasukUI;

window.smartofficeCloseBukaLockSuratMasukModal =
    smartofficeCloseBukaLockSuratMasukModal;

window.smartofficeConfirmBukaLockSuratMasuk =
    smartofficeConfirmBukaLockSuratMasuk;

window.smartofficeCloseFormSuratMasuk =
    smartofficeCloseFormSuratMasuk;

window.openEditModalMasuk =
    openEditModalMasuk;

window.smartofficeDeleteSuratMasukUI =
    smartofficeDeleteSuratMasukUI;

window.smartofficeCloseDeleteSuratMasukModal =
    smartofficeCloseDeleteSuratMasukModal;

window.smartofficeConfirmDeleteSuratMasuk =
    smartofficeConfirmDeleteSuratMasuk;

window.openEditModalByRowIndex =
    openEditModalByRowIndex;

window.smartofficeBukaLockSuratKeluar =
    smartofficeBukaLockSuratKeluarUI;

window.smartofficeOpenBukaLockSuratKeluarModal =
    smartofficeOpenBukaLockSuratKeluarModal;

window.smartofficeCloseBukaLockSuratKeluarModal =
    smartofficeCloseBukaLockSuratKeluarModal;

window.smartofficeConfirmBukaLockSuratKeluar =
    smartofficeConfirmBukaLockSuratKeluar;

window.smartofficeResetFormSuratKeluar =
    smartofficeResetFormSuratKeluar;

// Aksi modal Surat Tugas.
window.smartofficeCloseFormSuratTugas =
    smartofficeCloseFormSuratTugas;

// Ekspos fungsi cetak Surat Tugas agar dapat dipanggil dari HTML.
window.smartofficeCetakSuratTugas =
    smartofficeCetakSuratTugas;
