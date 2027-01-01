/* ======================================================
   ESCAPE TEXT HTML
====================================================== */
function smartofficeEscapeHtml(value){

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/* ======================================================
   SIDEBAR ICON — SVG OUTLINE
====================================================== */
function smartofficeSidebarIcon(name){

    const icons = {

        dashboard: `
            <rect x="3" y="3" width="7" height="7" rx="1.5"/>
            <rect x="14" y="3" width="7" height="7" rx="1.5"/>
            <rect x="3" y="14" width="7" height="7" rx="1.5"/>
            <rect x="14" y="14" width="7" height="7" rx="1.5"/>
        `,

        approval: `
            <path d="M9 11l3 3L21 5"/>
            <path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11"/>
        `,

        management: `
            <circle cx="10" cy="8" r="4"/>
            <path d="M3 21v-2a7 7 0 0 1 14 0v2"/>
            <path d="M19 8v6M16 11h6"/>
        `,

        arsip: `
            <path d="M4 4h16v16H4z"/>
            <path d="M8 8h8M8 12h8M8 16h5"/>
        `,

        spd: `
            <rect x="3" y="5" width="18" height="16" rx="2"/>
            <path d="M16 3v4M8 3v4M3 10h18"/>
            <path d="m9 15 2 2 4-4"/>
        `,

        cuti: `
            <rect x="3" y="5" width="18" height="16" rx="2"/>
            <path d="M16 3v4M8 3v4M3 10h18"/>
        `,

        perjalanan: `
            <path d="M5 12h14M13 6l6 6-6 6"/>
            <path d="M11 6l-6 6 6 6"/>
        `,

        dokumen: `
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <path d="M14 2v6h6M8 13h8M8 17h8"/>
        `,

        tamu: `
            <circle cx="12" cy="8" r="4"/>
            <path d="M4 21a8 8 0 0 1 16 0"/>
            <path d="M19 8h3M20.5 6.5v3"/>
        `,

        surat: `
            <rect x="3" y="5" width="18" height="14" rx="2"/>
            <path d="m3 7 9 6 9-6"/>
        `,

        jurnal: `
            <rect x="3" y="5" width="18" height="16" rx="2"/>
            <path d="M16 3v4M8 3v4M3 10h18"/>
            <path d="M8 14h3M8 17h6"/>
        `,

        pusatDokumen: `
            <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
            <path d="M3 11h18"/>
        `,

        pajak: `
            <rect x="4" y="2" width="16" height="20" rx="2"/>
            <path d="M8 7h8M8 11h8M8 15h3M15 15h1"/>
        `,

        simbok: `
            <path d="M3 17l6-6 4 4 8-9"/>
            <path d="M15 6h6v6"/>
            <path d="M3 21h18"/>
        `,

        profil: `
            <path d="M3 21h18"/>
            <path d="M5 21V7l7-4 7 4v14"/>
            <path d="M9 21v-6h6v6M12 8v4M10 10h4"/>
        `,

        laporan: `
            <path d="M3 3v18h18"/>
            <rect x="7" y="12" width="3" height="6" rx="1"/>
            <rect x="13" y="8" width="3" height="10" rx="1"/>
            <rect x="19" y="5" width="2" height="13" rx="1"/>
        `
    };

    return `
        <svg
            viewBox="0 0 24 24"
            width="19"
            height="19"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            ${icons[name] || icons.dokumen}
        </svg>
    `;
}

/* ======================================================
   SMART OFFICE — APP SHELL & DESKTOP SIDEBAR
====================================================== */
const smartofficeSidebarMenus = [

    {
        section: "UTAMA",
        items: [
            {
                page: "dashboard",
                label: "Dashboard",
                icon: "dashboard",
                color: "#60A5FA"
            }
        ]
    },

    {
        section: "MANAJEMEN & ADMINISTRASI",
        items: [
            {
                page: "approval",
                label: "Approval",
                icon: "approval",
                color: "#FBBF24"
            },
            {
                page: "management-cuti",
                label: "Management Cuti",
                icon: "management",
                color: "#FB7185"
            },
            {
                page: "arsip-pegawai",
                label: "Arsip Kepegawaian",
                icon: "arsip",
                color: "#2DD4BF"
            },
            {
                page: "pengelolaan-spd",
                label: "Pengelolaan SPD BLUD",
                icon: "spd",
                color: "#A78BFA"
            }
        ]
    },

    {
        section: "LAYANAN SAYA",
        items: [
            {
                page: "cuti",
                label: "E-Cuti",
                icon: "cuti",
                color: "#4ADE80"
            },
            {
                page: "smartspd-blud",
                label: "SmartSPD BLUD",
                icon: "perjalanan",
                color: "#60A5FA"
            },
            {
                page: null,
                label: "SmartSPD BOK",
                icon: "perjalanan",
                color: "#FB7185",
                disabled: true
            },
            {
                page: "dokumen-saya",
                label: "Dokumen Saya",
                icon: "dokumen",
                color: "#A78BFA"
            }
        ]
    },

    {
        section: "ADMINISTRASI",
        items: [
            {
                page: "buku-tamu",
                label: "Buku Tamu",
                icon: "tamu",
                color: "#FBBF24"
            },
            {
                page: "buku-surat",
                label: "Buku Surat",
                icon: "surat",
                color: "#60A5FA"
            },
            {
                page: null,
                label: "Jurnal Apel",
                icon: "jurnal",
                color: "#FBBF24",
                disabled: true
            },
            {
                page: "pusat-dokumen",
                label: "Pusat Dokumen",
                icon: "pusatDokumen",
                color: "#2DD4BF"
            }
        ]
    },

    {
        section: "KEUANGAN",
        items: [
            {
                page: "data-pajak",
                label: "Data Pajak",
                icon: "pajak",
                color: "#FBBF24"
            },
            {
                page: "simbok",
                label: "simBOK",
                icon: "simbok",
                color: "#34D399"
            }
        ]
    },

    {
        section: "INFORMASI & LAPORAN",
        items: [
            {
                page: "profil-puskesmas",
                label: "Profil Puskesmas",
                icon: "profil",
                color: "#60A5FA"
            },
            {
                page: null,
                label: "Laporan & Rekap",
                icon: "laporan",
                color: "#A78BFA",
                disabled: true
            }
        ]
    }

];


/* ======================================================
   ROLE ACCESS
   Mengikuti filter menu di dashboard.js
====================================================== */
function smartofficeSidebarCanShow(page, role){

    /* USER, PENGELOLA, PPTK, KLASTER
       Tidak melihat kategori Manajemen & Administrasi */
    if([
        "USER",
        "PENGELOLA",
        "PPTK",
        "KLASTER"
    ].includes(role)){

        return ![
            "approval",
            "management-cuti",
            "arsip-pegawai",
            "pengelolaan-spd"
        ].includes(page);
    }

    /* BENDAHARA
       Hanya Pengelolaan SPD BLUD dari kategori ini */
    if(role === "BENDAHARA"){

        return ![
            "approval",
            "management-cuti",
            "arsip-pegawai"
        ].includes(page);
    }

    /* ADUM
       Hanya Management Cuti dan Arsip Kepegawaian */
    if(role === "ADUM"){

        return ![
            "approval",
            "pengelolaan-spd"
        ].includes(page);
    }

    /* ADMIN, SUPERADMIN, PJ, KAPUS */
    return true;
}


/* ======================================================
   RENDER APP SHELL
====================================================== */
export function smartofficeRenderAppShell(
    session,
    activePage,
    onNavigate
){

    const app = document.getElementById("app");

    if(!app || !session){
        return;
    }

    let shell = document.getElementById(
        "smartofficeAppShell"
    );

    /* Buat shell hanya sekali */
    if(!shell){

        const displayName = smartofficeEscapeHtml(
            session.nama ||
            session.namaPegawai ||
            session.name ||
            "Pengguna"
        );

        const displayInitial =
            displayName.charAt(0).toUpperCase();

        const displayRole = smartofficeEscapeHtml(
            session.role || "USER"
        );

        app.innerHTML = `
            <div id="smartofficeAppShell"
                 class="smartoffice-app-shell">

                <aside class="smartoffice-sidebar">
                    
                    <div class="smartoffice-sidebar-user">
                        <div class="smartoffice-sidebar-avatar">
                            ${displayInitial}
                        </div>

                        <div class="smartoffice-sidebar-user-info">
                            <strong>${displayName}</strong>
                            <span>${displayRole}</span>
                        </div>
                    </div>

                    <nav id="smartofficeSidebarNav"
                         class="smartoffice-sidebar-nav">
                    </nav>

                    <div class="smartoffice-sidebar-footer">
                        <span>SMART OFFICE V3</span>
                        <small>Integrated Management System</small>
                    </div>

                </aside>

                <main class="smartoffice-shell-main">
                    <div id="smartofficePageContent"
                         class="smartoffice-page-content">
                    </div>
                </main>

            </div>
        `;

        shell = document.getElementById(
            "smartofficeAppShell"
        );

        smartofficeRenderSidebarMenu(
            session.role || "USER",
            activePage,
            onNavigate
        );
    }

    /* Perbarui menu aktif tanpa membuat ulang sidebar */
    else {
        smartofficeSetSidebarActive(activePage);
    }
}


/* ======================================================
   RENDER SIDEBAR MENU
====================================================== */
function smartofficeRenderSidebarMenu(
    role,
    activePage,
    onNavigate
){

    const nav = document.getElementById(
        "smartofficeSidebarNav"
    );

    if(!nav){
        return;
    }

    nav.innerHTML = smartofficeSidebarMenus
        .map(group => {

            const visibleItems = group.items.filter(
                item => smartofficeSidebarCanShow(
                    item.page,
                    role
                )
            );

            if(!visibleItems.length){
                return "";
            }

            return `
                <div class="smartoffice-sidebar-group">

                    <div class="smartoffice-sidebar-section">
                        ${group.section}
                    </div>
                    
                    ${visibleItems.map(item => `
                        <button
                            type="button"
                            class="smartoffice-sidebar-item"
                            ${item.page ? `data-page="${item.page}"` : ""}
                            ${item.disabled ? "disabled aria-disabled=\"true\"" : ""}
                            title="${item.disabled ? `${item.label} — Dalam pengembangan` : item.label}"
                            style="--sidebar-icon-color:${item.color || "#60A5FA"}"
                        >
                            <span class="smartoffice-sidebar-item-icon">
                                ${smartofficeSidebarIcon(item.icon)}
                            </span>

                            <span class="smartoffice-sidebar-item-label">
                                ${item.label}
                            </span>

                            ${item.disabled ? `
                                <span class="smartoffice-sidebar-coming-soon">
                                    Segera
                                </span>
                            ` : ""}
                        </button>
                    `).join("")}

                </div>
            `;
        })
        .join("");

    /* =========================================
       EVENT NAVIGASI SIDEBAR
    ========================================= */
    nav.querySelectorAll("[data-page]").forEach(
        button => {

            button.addEventListener("click", function(){

                const page = this.dataset.page;

                if(
                    page &&
                    typeof onNavigate === "function"
                ){
                    onNavigate(page);
                }

            });

        }
    );

    smartofficeSetSidebarActive(activePage);
}


/* ======================================================
   SET ACTIVE SIDEBAR
====================================================== */
export function smartofficeSetSidebarActive(page){

    document
        .querySelectorAll(".smartoffice-sidebar-item")
        .forEach(button => {

            const active =
                button.dataset.page === page;

            button.classList.toggle("active", active);

            if(active){
                button.setAttribute("aria-current", "page");
            }
            else{
                button.removeAttribute("aria-current");
            }

        });
}


/* ======================================================
   SET PAGE CONTENT
====================================================== */
export function smartofficeSetAppShellContent(html){

    const content = document.getElementById(
        "smartofficePageContent"
    );

    if(content){
        content.innerHTML = html;
    }

}
