import { useEffect } from 'react';

/**
 * Mengatur variabel CSS `--float-stack` di <html>: tinggi elemen melayang
 * (bar keranjang, bar "Tambah ke Keranjang" di detail kelas) yang sedang
 * tampil di atas navigasi bawah mobile. Tombol WhatsApp memakai nilai ini
 * supaya posisinya tepat di atas elemen tersebut — dan turun lagi ke dekat
 * navigasi bawah saat elemen itu tidak ada.
 */
export function useFloatStack(height: string | null) {
  useEffect(() => {
    if (!height) return;
    const root = document.documentElement;
    root.style.setProperty('--float-stack', height);
    return () => {
      root.style.removeProperty('--float-stack');
    };
  }, [height]);
}
