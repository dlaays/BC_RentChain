# RentChain Frontend

Frontend HTML, CSS, JavaScript dan ethers.js v6 untuk smart contract `RentChain.sol`.

## Struktur
- `index.html` : struktur halaman
- `style.css` : tampilan responsif
- `app.js` : koneksi MetaMask dan interaksi smart contract

## 1. Deploy smart contract
Deploy `RentChain.sol` melalui Remix ke Ethereum Sepolia. Salin alamat kontrak hasil deployment.

## 2. Atur alamat kontrak
Buka `app.js`, cari:
```js
const CONTRACT_ADDRESS = "PASTE_ALAMAT_CONTRAK_DI_SINI";
```
Ganti dengan alamat kontrak yang benar, misalnya:
```js
const CONTRACT_ADDRESS = "0xAlamatKontrakHasilDeploy";
```
Jangan menggunakan contoh alamat palsu.

## 3. Jalankan melalui server lokal
Jangan membuka `index.html` langsung dengan `file://`. Jalankan server lokal dari folder project.

Pilihan A - VS Code:
1. Buka folder `rentchain-frontend` di VS Code.
2. Pasang ekstensi Live Server.
3. Klik kanan `index.html`.
4. Pilih `Open with Live Server`.

Pilihan B - Python:
```bash
python -m http.server 5500
```
Lalu buka `http://localhost:5500`.

## 4. Gunakan aplikasi
1. Pastikan MetaMask terpasang dan memiliki Sepolia ETH.
2. Buka website dari localhost.
3. Klik Hubungkan MetaMask.
4. Setujui koneksi dan perpindahan jaringan ke Sepolia.
5. Daftarkan barang dengan wallet pemilik.
6. Ganti akun MetaMask ke akun penyewa, lalu sewa barang.
7. Untuk mengembalikan barang, ganti kembali ke wallet pemilik. Daftar penyewaan aktif milik wallet tersebut muncul di panel "Penyewaan barang milik saya yang masih aktif"; klik "Konfirmasi kembali".

## Catatan penting
- Aplikasi ini menggunakan ethers.js v6 dari CDN, sehingga memerlukan koneksi internet saat halaman dimuat.
- ABI di `app.js` harus sesuai dengan kontrak yang dideploy.
- Fungsi `returnItem()` hanya dapat dipanggil pemilik barang sesuai kontrak.
- Kontrak contoh mengirim biaya sewa dan mengembalikan deposit saat pemilik mengonfirmasi pengembalian. Tidak ada mekanisme denda atau batas waktu otomatis.
- Jangan gunakan kontrak contoh untuk dana/aset sungguhan tanpa audit keamanan.
- Sepolia ETH hanya token testnet.
