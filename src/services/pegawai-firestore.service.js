/* ======================================================
   SMART OFFICE V3
   FIRESTORE PEGAWAI SERVICE
====================================================== */
import {
    collection,
    getDocs,
    doc,
    getDoc
} from "firebase/firestore";

import {
    smartofficeFirestore
} from "../core/firebase-firestore.js";


/* ======================================================
   GET DATA PEGAWAI DARI FIRESTORE
====================================================== */
export async function smartofficeGetPegawaiFromFirestore(nip){

    try{
        const nipValue =
            String(nip || "").trim();

        if(!nipValue){
            return {
                success: false,
                message: "NIP tidak boleh kosong."
            };
        }

        const pegawaiRef =
            doc(
                smartofficeFirestore,
                "pegawai",
                nipValue
            );

        const snapshot =
            await getDoc(
                pegawaiRef
            );

        /* =========================
           DATA TIDAK DITEMUKAN
        ========================= */
        if(!snapshot.exists()){
            return {
                success: false,
                message: "Data pegawai tidak ditemukan."
            };
        }

        /* =========================
           DATA DITEMUKAN
        ========================= */
        const data = snapshot.data();
        return {
            success: true,
            data: {
                ...data,
                pangkat: data.pangkatGol || ""
            }
        };
    }
    catch(error){
        console.error(
            "Firestore Get Pegawai Error:",
            error
        );

        return {
            success: false,
            message:
                error?.message ||
                "Gagal mengambil data pegawai dari Firestore."
        };
    }
}


/* ======================================================
   GET SEMUA DATA PEGAWAI DARI FIRESTORE
====================================================== */
export async function smartofficeGetAllPegawaiFromFirestore(){

    try{
        const snapshot =
            await getDocs(
                collection(
                    smartofficeFirestore,
                    "pegawai"
                )
            );

        console.table(
            snapshot.docs.map(docSnapshot => {
                const data = docSnapshot.data();

                return {
                    nama: data.nama || data.NAMA || "",
                    nip: docSnapshot.id,
                    pangkatGol: data.pangkatGol ?? "(tidak ada)",
                    pangkat: data.pangkat ?? "(tidak ada)",
                    golongan: data.golongan ?? "(tidak ada)"
                };
            })
        );

        return {
            success: true,
            data: snapshot.docs.map(docSnapshot => {

                const data = docSnapshot.data();

                return {
                    ...data,
                    nip: docSnapshot.id,

                    // Samakan format data dengan fungsi Get Pegawai
                    pangkat: data.pangkatGol || data.pangkat || ""
                };

            })
        };
    }
    catch(error){

        console.error(
            "Firestore Get All Pegawai Error:",
            error
        );

        return {
            success: false,
            data: [],
            message:
                error?.message ||
                "Gagal mengambil data pegawai dari Firestore."
        };
    }
}


/* ======================================================
   GET KAPUS DARI FIRESTORE
====================================================== */
export async function smartofficeGetKapusFromFirestore(){

    try{
        const result =
            await smartofficeGetAllPegawaiFromFirestore();
        if(
            !result ||
            !result.success
        ){
            return {
                success: false,
                message:
                    result?.message ||
                    "Gagal mengambil data pegawai dari Firestore."
            };
        }

        const pegawai =
            Array.isArray(result.data)
                ? result.data
                : [];

        /* =========================
           CARI KAPUS AKTIF
        ========================= */
        const kapus =
            pegawai.find(item => {

                const role =
                    String(
                        item.role ||
                        ""
                    )
                    .trim()
                    .toUpperCase();

                const status =
                    String(
                        item.status ||
                        ""
                    )
                    .trim()
                    .toUpperCase();

                return (
                    role === "KAPUS" &&
                    status === "AKTIF"
                );
            });

        /* =========================
           TIDAK DITEMUKAN
        ========================= */
        if(!kapus){

            return {
                success: false,
                message:
                    "Data Kepala Puskesmas aktif tidak ditemukan di Firestore."
            };
        }

        /* =========================
           FORMAT SAMA DENGAN GAS
        ========================= */
        return {
            success: true,
            data: {
                nama:
                    String(
                        kapus.nama ||
                        ""
                    ).trim(),

                nip:
                    String(
                        kapus.nip ||
                        ""
                    ).trim(),

                jabatan:
                    String(
                        kapus.jabatan ||
                        ""
                    ).trim()
            }
        };
    }
    catch(error){
        console.error(
            "Firestore Get Kapus Error:",
            error
        );

        return {
            success: false,
            message:
                error?.message ||
                "Gagal mengambil data Kepala Puskesmas dari Firestore."
        };
    }
}