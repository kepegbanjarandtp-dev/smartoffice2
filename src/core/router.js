import {
    smartofficeStorageGet,
    smartofficeStorageRemove
} from "./storage.js";

import {
    smartofficeAbortAllRequests
} from "./api.js";

import {
    smartofficeRenderAppShell,
    smartofficeSetAppShellContent
} from "../components/layout/layout.js";


/* ======================================================
   SMARTOFFICE ROUTER
====================================================== */
let smartofficeCurrentPage =
    null;

let smartofficeCurrentDestroy =
    null;

const smartofficePageCache =
    new Map();

let smartofficeIsNavigating =
    false;


/* ======================================================
   PAGE MODULES
====================================================== */
const smartofficeModules = {

    login: () =>
        import("../pages/login/login.js"),

    dashboard: () =>
        import("../pages/dashboard/dashboard.js"),

    cuti: () =>
        import("../pages/cuti/cuti.js"),

    approval: () =>
        import("../pages/approval/approval.js"),

    "management-cuti": () =>
        import("../pages/management-cuti/management-cuti.js"),

    "verify-cuti": () =>
        import("../pages/verify-cuti/verify-cuti.js"),

    "buku-tamu": () =>
        import("../pages/buku-tamu/buku-tamu.js"),

    "dokumen-saya": () =>
        import("../pages/dokumen-saya/dokumen-saya.js"),

    "arsip-pegawai": () =>
        import("../pages/arsip-pegawai/arsip-pegawai.js"),

    "buku-surat": () =>
        import("../pages/buku-surat/buku-surat.js"),

    "pusat-dokumen": () =>
        import("../pages/pusat-dokumen/penomoran-sk.js"),

    "smartspd-blud": () =>
        import("../pages/smartspd-blud/smartspd-blud.js"),

    "smartspd-bok": () =>
        import("../pages/smartspd-bok/smartspd-bok.js"),

    "pengelolaan-spd": () =>
        import("../pages/pengelolaan-spd/pengelolaan-spd.js"),

    "profil-puskesmas": () =>
        import("../pages/profil-puskesmas/profil-puskesmas.js"),

    simbok: () =>
        import("../pages/simbok/simbok.js"),

    // Modul Data Pajak
    "data-pajak": () =>
        import("../pages/data-pajak/data-pajak.js")
};


/* ======================================================
   INITIALIZE ROUTER
====================================================== */
export async function smartofficeInitializeRouter(){

    console.log(
        "SmartOffice Router Ready"
    );

    /* ==================================================
       VERIFY CUTI
    ================================================== */
    const hash =
        window.location.hash;

    if(
        hash.startsWith(
            "#verify-cuti"
        )
    ){

        const queryString =
            hash.includes("?")
                ? hash.split("?")[1]
                : "";


        const urlParams =
            new URLSearchParams(
                queryString
            );


        const idCuti =
            urlParams.get(
                "idCuti"
            );


        await smartofficeNavigate(
            "verify-cuti",
            {
                idCuti:
                    idCuti || ""
            }
        );

        return;
    }

    /* ==================================================
       RESET SESSION SETIAP REFRESH
    ================================================== */
    smartofficeStorageRemove(
        "smartoffice_session"
    );

    console.log(
        "SmartOffice Session dihapus karena refresh"
    );

    /* ==================================================
       DENGARKAN TOMBOL BACK/FORWARD BROWSER
    ================================================== */
    window.addEventListener(
        "popstate",
        smartofficeHandlePopState
    );

    /* ==================================================
       LANGSUNG KE LOGIN
    ================================================== */
    await smartofficeNavigate(
        "login"
    );
}


/* ======================================================
   HANDLE POPSTATE (TOMBOL BACK/FORWARD)
====================================================== */
async function smartofficeHandlePopState(
    event
){
    const state =
        event.state;

    if(
        state &&
        state.page
    ){
        await smartofficeNavigate(
            state.page,
            state.params || {},
            {
                pushState: false
            }
        );
    }
    else{

        /* =========================
           FALLBACK KALAU STATE
           KOSONG (MISAL LOAD AWAL)
        ========================= */
        const hash =
            window.location.hash
                .replace("#", "");

        const [pageName, queryString] =
            hash.split("?");

        const params =
            queryString
                ? Object.fromEntries(
                    new URLSearchParams(
                        queryString
                    )
                )
                : {};

        await smartofficeNavigate(
            pageName || "login",
            params,
            {
                pushState: false
            }
        );
    }
}


/* ======================================================
   LOAD PAGE
====================================================== */
export async function smartofficeNavigate(
    pageName,
    params = {},
    options = {}
){
    if(!pageName){
        return;
    }

    const {
        pushState = true
    } = options;

    /* ==================================================
       CEGAH NAVIGASI BERTUMPUK
       Navigasi baru tidak dijalankan jika router
       masih memproses navigasi sebelumnya.
    ================================================== */
    if(smartofficeIsNavigating){
        console.warn(
            "SMARTOFFICE NAVIGATE DIABAIKAN:",
            pageName
        );

        return;
    }

    smartofficeIsNavigating = true;
    
    try{

        /* ==================================================
           ABORT SEMUA REQUEST LAMA
           REQUEST HALAMAN SEBELUMNYA TIDAK BOLEH
           MENGHALANGI HALAMAN BARU
        ================================================== */
        smartofficeAbortAllRequests();

        /* ==================================================
           DESTROY CURRENT PAGE
        ================================================== */
        await smartofficeDestroyCurrentPage();

        /* ==================================================
           AMBIL CONTAINER APP
        ================================================== */
        const app =
            document.getElementById(
                "app"
            );

        if(!app){

            throw new Error(
                "Container #app tidak ditemukan."
            );
        }

        /* ==================================================
           LOAD HTML
        ================================================== */
        let html;

        try{
            html =
                await smartofficeGetPageHtml(
                    pageName
                );
        }
        
        catch(error){
            console.error(
                "SMARTOFFICE GAGAL MEMUAT HALAMAN:",
                pageName,
                error
            );

            const errorHtml =
                smartofficeGetErrorHtml(pageName);

            if(
                document.getElementById(
                    "smartofficePageContent"
                )
            ){
                smartofficeSetAppShellContent(
                    errorHtml
                );
            }
            else{
                app.innerHTML = errorHtml;
            }

            return;
        }

        /* ==================================================
           RENDER HTML
           Halaman login dan verify tetap tanpa sidebar.
           Halaman lain menggunakan persistent app shell.
        ================================================== */
        const sessionData =
            smartofficeStorageGet(
                "smartoffice_session"
            );

        const useAppShell =
            pageName !== "login" &&
            pageName !== "verify-cuti" &&
            !!sessionData;

        if(useAppShell){

            /* Pastikan sidebar tersedia */
            smartofficeRenderAppShell(
                sessionData,
                pageName,
                smartofficeNavigate
            );

            /* Masukkan halaman ke area konten */
            smartofficeSetAppShellContent(
                html
            );

        }
        else{

            /* Login / Verify tetap menggunakan layout lama */
            app.innerHTML =
                html;

        }

        /* ==================================================
           LOAD MODULE
        ================================================== */
        const loader =
            smartofficeModules[
                pageName
            ];

        if(!loader){
            throw new Error(
                `Halaman "${pageName}" tidak ditemukan`
            );
        }

        const module =
            await smartofficeLoadModule(
                loader,
                pageName
            );

        /* ==================================================
           INIT PAGE
        ================================================== */
        const loadFunction =
            module.smartofficeLoadPage ||
            module.smartofficeLoadLoginPage ||
            module.default;

        if(
            typeof loadFunction ===
            "function"
        ){            
            /*
            * Jalankan lifecycle halaman.
            *
            * Tidak di-await oleh router karena halaman
            * sudah memiliki sistem loading internal.
            */
            Promise.resolve(
                loadFunction(params)
            ).catch(function(error){

                console.error(
                    "SMARTOFFICE PAGE LOAD ERROR:",
                    pageName,
                    error
                );
            });
        }

        /* ==================================================
           SIMPAN DESTROY FUNCTION
        ================================================== */
        smartofficeCurrentDestroy =
            module.smartofficeDestroyPage ||
            module.smartofficeDestroyLoginPage ||
            null;

        /* ==================================================
           CURRENT PAGE
        ================================================== */
        smartofficeCurrentPage =
            pageName;

        /* ==================================================
           URL
        ================================================== */
        if(pushState){

            const query =
                new URLSearchParams(
                    params
                ).toString();

            const hash =
                query
                    ? `#${pageName}?${query}`
                    : `#${pageName}`;

            history.pushState(
                {
                    page:
                        pageName,
                    params:
                        params
                },
                "",
                hash
            );
        }
    }
    catch(error){

        /* ==================================================
           NAVIGATION ERROR
        ================================================== */
        console.error(
            "SMARTOFFICE NAVIGATE ERROR:",
            pageName,
            error
        );

        const app =
            document.getElementById(
                "app"
            );

        if(app){
            const errorHtml =
                smartofficeGetErrorHtml(pageName);

            if(
                document.getElementById(
                    "smartofficePageContent"
                )
            ){
                smartofficeSetAppShellContent(
                    errorHtml
                );
            }
            else{
                app.innerHTML = errorHtml;
            }
        }
    }
    finally{
        
        /* ==================================================
           ROUTER SIAP UNTUK NAVIGASI BERIKUTNYA
        ================================================== */
        smartofficeIsNavigating =
            false;
    }
}


/* ======================================================
   RESET NAVIGATION STATE
   Digunakan saat logout / reset aplikasi
====================================================== */
export function smartofficeResetNavigationState(){

    smartofficeIsNavigating =
        false;
}


/* ======================================================
   DESTROY CURRENT PAGE
====================================================== */
export async function smartofficeDestroyCurrentPage(){
    if(
        typeof smartofficeCurrentDestroy ===
        "function"
    ){
        await smartofficeCurrentDestroy();
    }

    smartofficeCurrentDestroy =
        null;
}


/* ======================================================
   GET PAGE HTML
====================================================== */
async function smartofficeGetPageHtml(
    pageName
){
    if(
        smartofficePageCache.has(
            pageName
        )
    ){
        return smartofficePageCache.get(
            pageName
        );
    }

    const maxAttempts = 2;
    let lastError = null;

    for(
        let attempt = 1;
        attempt <= maxAttempts;
        attempt++
    ){
        try{
            const response =
                await fetch(
                    `/pages/${pageName}/${pageName}.html`,
                    {
                        cache: "no-store"
                    }
                );

            if(!response.ok){
                throw new Error(
                    `Gagal memuat halaman "${pageName}" (status ${response.status})`
                );
            }
            const html =
                await response.text();

            smartofficePageCache.set(
                pageName,
                html
            );
            return html;
        }
        catch(error){
            lastError = error;
            console.warn(
                `SMARTOFFICE LOAD PAGE FAILED: ${pageName} - attempt ${attempt}`,
                error
            );

            if(
                attempt < maxAttempts
            ){
                await new Promise(
                    resolve =>
                        setTimeout(
                            resolve,
                            500
                        )
                );
            }
        }
    }

    throw (
        lastError ||
        new Error(
            `Gagal memuat halaman "${pageName}".`
        )
    );
}


/* ======================================================
   ERROR HTML (FALLBACK UI)
====================================================== */
function smartofficeGetErrorHtml(
    pageName
){
    return `
        <div style="padding: 40px; text-align: center;">
            <p style="font-weight: bold; margin-bottom: 8px;">
                Gagal memuat halaman "${pageName}"
            </p>
            <p style="margin-bottom: 16px; color: #666;">
                Periksa koneksi internet kamu, lalu coba lagi.
            </p>
            <button
                onclick="window.smartofficeLoadPage('${pageName}')"
                style="padding: 8px 16px; cursor: pointer;"
            >
                Coba Lagi
            </button>
        </div>
    `;
}


/* ======================================================
   RECOVERY VITE CHUNK ERROR
====================================================== */
function smartofficeIsChunkLoadError(
    error
){
    const message =
        String(
            error?.message ||
            error ||
            ""
        ).toLowerCase();

    return (
        message.includes(
            "failed to fetch dynamically imported module"
        ) ||

        message.includes(
            "importing a module script failed"
        ) ||

        message.includes(
            "dynamically imported module"
        ) ||

        message.includes(
            "chunkloaderror"
        )
    );
}


/* ======================================================
   RETRY LOAD MODULE
====================================================== */
async function smartofficeLoadModule(
    loader,
    pageName
){
    try{
        return await loader();
    }
    catch(error){
        console.warn(
            "SMARTOFFICE MODULE LOAD FAILED:",
            pageName,
            error
        );

        /* ==============================================
           BUKAN ERROR CHUNK
        ============================================== */
        if(
            !smartofficeIsChunkLoadError(
                error
            )
        ){
            throw error;
        }

        /* ==============================================
           CEK APAKAH SUDAH PERNAH RECOVERY
        ============================================== */
        const recoveryKey =
            "smartoffice_chunk_recovery";

        const alreadyRecovered =
            sessionStorage.getItem(
                recoveryKey
            );

        if(alreadyRecovered){
            console.error(
                "SMARTOFFICE CHUNK RECOVERY SUDAH PERNAH DILAKUKAN."
            );

            throw error;
        }

        /* ==============================================
           TANDAI RECOVERY
        ============================================== */
        sessionStorage.setItem(
            recoveryKey,
            "1"
        );

        /* ==============================================
           BERSIHKAN CACHE PWA
        ============================================== */
        if(
            "caches" in window
        ){
            try{
                const cacheNames =
                    await caches.keys();

                await Promise.all(
                    cacheNames.map(
                        cacheName =>
                            caches.delete(
                                cacheName
                            )
                    )
                );
            }
            catch(cacheError){
                console.warn(
                    "SMARTOFFICE CACHE CLEAR FAILED:",
                    cacheError
                );
            }
        }

        /* ==============================================
           UPDATE SERVICE WORKER
        ============================================== */
        if(
            "serviceWorker" in navigator
        ){
            try{
                const registrations =
                    await navigator
                        .serviceWorker
                        .getRegistrations();

                await Promise.all(
                    registrations.map(
                        registration =>
                            registration.update()
                    )
                );
            }
            catch(swError){
                console.warn(
                    "SMARTOFFICE SERVICE WORKER UPDATE FAILED:",
                    swError
                );
            }
       }

        /* ==============================================
           RELOAD SATU KALI
        ============================================== */
        console.warn(
            `SMARTOFFICE CHUNK ERROR: ${pageName}. Reload aplikasi untuk mengambil asset terbaru.`
        );

        window.location.reload();

        return new Promise(
            () => {}
        );
    }
}


/* ======================================================
   GLOBAL ROUTER
====================================================== */
window.smartofficeLoadPage =
    smartofficeNavigate;