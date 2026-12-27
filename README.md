# Bubi (BB) — Token Jetton TON

Repositori resmi **Bubi (`BB`)**, token utilitas standar TEP-74 / TEP-64 / TEP-89 di TON Mainnet.

Target repositori dan GitHub Pages: [`warvida/bubi`](https://github.com/warvida/bubi) · [`https://warvida.github.io/bubi/`](https://warvida.github.io/bubi/)

---

## Spesifikasi token

| Parameter | Nilai |
| :--- | :--- |
| **Nama** | Bubi |
| **Ticker** | `BB` |
| **Suplai maksimum** | `1,000,000,000` BB (batas keras on-chain) |
| **Desimal** | `9` |
| **Jaringan** | TON Mainnet |
| **Standar** | Jetton TEP-74, metadata TEP-64, discovery TEP-89 |
| **Jetton Master v2** | [`EQAK4x0Vct5icOitay8At_GhTtn4BbxqiaF7Sbnb87gCJnfe`](https://tonviewer.com/EQAK4x0Vct5icOitay8At_GhTtn4BbxqiaF7Sbnb87gCJnfe) |
| **Admin** | [`EQAleoed649QywoLVz3JUxaeyyGXm10MYOOQ2XKBMCEHTUHT`](https://tonviewer.com/EQAleoed649QywoLVz3JUxaeyyGXm10MYOOQ2XKBMCEHTUHT) |
| **Metadata** | [`https://warvida.github.io/bubi/metadata/metadata.json`](https://warvida.github.io/bubi/metadata/metadata.json) |

Alamat v1 lama (`Mesin Uang / MU`) adalah [`EQDV7oyzrGl5W6m4Icf_iSaL1z7EM0nhTiLE8t3nMuFLh7HF`](https://tonviewer.com/EQDV7oyzrGl5W6m4Icf_iSaL1z7EM0nhTiLE8t3nMuFLh7HF). Kontrak itu tidak dapat di-upgrade. Rilis ini adalah master v2 baru dengan URL metadata `warvida.github.io/bubi`.

---

## Opcode terkompilasi

| Pesan | Opcode |
| :--- | :--- |
| `Deploy` | `0x946a98b6` |
| `Mint` | `0x49079133` |
| `ChangeContent` | `0xb5289a58` |
| `RevokeAdmin` | `0x4dc21e91` |
| `provide_wallet_address` (TEP-89) | `0x2c76b973` |
| `take_wallet_address` (TEP-89) | `0xd1735400` |
| `transfer` | `0x0f8a7ea5` |
| `burn` | `0x595f07bc` |

`minter.ton.org` memakai opcode minter standar yang berbeda. Gunakan pesan Tact di atas atau halaman admin `deploy.html`.

---

## Struktur

```
contracts/          Master dan wallet Tact v2
scripts/            Deploy Blueprint dan tes sandbox
wrappers/           Binding master hasil kompilasi Tact
metadata/           JSON TEP-64
logo/logo.png       Logo 512x512
index.html          Situs publik
deploy.html         Portal admin deploy / mint / revoke
```

---

## GitHub Pages

1. Setelah repo di-rename menjadi `warvida/bubi`, buka **Settings → Pages**.
2. Source: branch `main`, folder `/ (root)`.
3. Endpoint:
   - Situs: `https://warvida.github.io/bubi/`
   - Logo: `https://warvida.github.io/bubi/logo/logo.png`
   - Metadata: `https://warvida.github.io/bubi/metadata/metadata.json`

Aktifkan Pages **sebelum** deploy agar wallet dapat membaca metadata.

---

## Alur deploy → mint → verifikasi → revoke

1. `npm install`
2. `npx blueprint build --all`
3. `npm test`
4. Deploy dan mint:
   - CLI: `npx blueprint run deployJettonMaster --mainnet` dengan wallet admin
   - Atau portal admin: `https://warvida.github.io/bubi/deploy.html`
5. Verifikasi di Tonviewer: suplai `1,000,000,000 BB`, metadata, dan saldo master TON > 0
6. Revoke admin dengan opcode `0x4dc21e91` dari wallet admin. Setelah itu mint dan `ChangeContent` ditolak, `get_jetton_data` mengembalikan admin `addr_none`.

Halaman `index.html` tidak menampilkan tombol deploy publik. Aksi admin hanya ada di `deploy.html` dan dibatasi ke wallet admin Mainnet.

---

## Listing DEX

Setelah token v2 aktif dan admin di-revoke:

1. STON.fi atau DeDust → buat pool `TON` / `BB`
2. Tempel alamat master v2 `EQAK4x0Vct5icOitay8At_GhTtn4BbxqiaF7Sbnb87gCJnfe`
3. Kunci atau bakar LP sesuai kebijakan likuiditas

---

## Lisensi

MIT — lihat [LICENSE](LICENSE).
