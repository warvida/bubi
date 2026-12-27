require('ts-node').register({ transpileOnly: true, compilerOptions: { module: 'commonjs', moduleResolution: 'node' } });
const fs = require('fs');
const { beginCell, Address, storeStateInit } = require('@ton/core');
const { JettonMaster, storeDeploy, storeMint, storeRevokeAdmin } = require('./build/JettonMaster/tact_JettonMaster');

const ADMIN = 'EQAleoed649QywoLVz3JUxaeyyGXm10MYOOQ2XKBMCEHTUHT';
const METADATA_URL = 'https://warvida.github.io/bubi/metadata/metadata.json';
const TONCONNECT_SRC = 'https://unpkg.com/@tonconnect/ui@6.2.2/dist/tonconnect-ui.min.js';
const TONCONNECT_SRI = 'sha384-tGYH3eGsJLvV55NBjSFnMpvk3JnZSaEXXntJbG0Ir5vU2o6mojIVUQq3VsVppwt/';

async function main() {
    const adminAddress = Address.parse(ADMIN);
    const contentCell = beginCell().storeUint(1, 8).storeStringTail(METADATA_URL).endCell();
    const jettonMaster = await JettonMaster.fromInit(adminAddress, contentCell);

    const contractAddress = jettonMaster.address.toString({ bounceable: true });
    const stateInitCell = beginCell().store(storeStateInit(jettonMaster.init)).endCell();
    const stateInitBase64 = stateInitCell.toBoc().toString('base64');
    const deployPayload = beginCell().store(storeDeploy({ $$type: 'Deploy', queryId: 0n })).endCell().toBoc().toString('base64');
    const mintPayload = beginCell().store(storeMint({ $$type: 'Mint', amount: 1000000000000000000n, receiver: adminAddress })).endCell().toBoc().toString('base64');
    const revokePayload = beginCell().store(storeRevokeAdmin({ $$type: 'RevokeAdmin' })).endCell().toBoc().toString('base64');

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin Deploy Bubi (BB)</title>
    <script src="${TONCONNECT_SRC}" integrity="${TONCONNECT_SRI}" crossorigin="anonymous"></script>
    <style>
        :root { --bg:#061525; --card:#0b2238; --line:#1d4d73; --blue:#0093FD; --text:#f4fbff; --muted:#9ec3dc; --ok:#3dd68c; --bad:#ff7b7b; --warn:#f5c451; }
        * { box-sizing: border-box; }
        body { margin:0; min-height:100vh; font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: radial-gradient(circle at top, #0d3a63, var(--bg) 55%); color:var(--text); display:flex; justify-content:center; padding:24px; }
        .card { width:100%; max-width:560px; background:rgba(11,34,56,.92); border:1px solid var(--line); border-radius:24px; padding:28px; box-shadow:0 24px 60px rgba(0,0,0,.35); }
        img.logo { width:88px; height:88px; border-radius:22px; display:block; margin:0 auto 14px; }
        h1 { margin:0; text-align:center; font-size:28px; }
        .sub { text-align:center; color:var(--muted); margin:8px 0 18px; line-height:1.5; }
        .badges { display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin-bottom:18px; }
        .badge { border:1px solid var(--line); color:#d7f0ff; border-radius:999px; padding:4px 10px; font-size:12px; }
        #ton-connect-button { display:flex; justify-content:center; margin:12px 0 18px; }
        .btn { width:100%; border:0; border-radius:14px; padding:14px 16px; font-weight:700; color:white; background:var(--blue); cursor:pointer; margin-top:10px; }
        .btn:disabled { opacity:.45; cursor:not-allowed; }
        .btn-mint { background:#0b7ad1; }
        .btn-revoke { background:#8a2f2f; }
        .info { background:#07192b; border:1px solid var(--line); border-radius:14px; padding:14px; margin-top:16px; font-size:13px; color:var(--muted); word-break:break-all; }
        .info strong { color:var(--text); }
        #status { margin-top:14px; padding:12px; border-radius:12px; font-size:14px; display:none; }
        .ok { display:block; background:rgba(61,214,140,.12); color:var(--ok); }
        .err { display:block; background:rgba(255,123,123,.12); color:var(--bad); }
        .wait { display:block; background:rgba(245,196,81,.12); color:var(--warn); }
        a { color:#7fd0ff; }
    </style>
</head>
<body>
    <div class="card">
        <img class="logo" src="logo/logo.png" alt="Logo Bubi (BB)">
        <h1>Admin Bubi (BB)</h1>
        <p class="sub">Halaman khusus admin untuk deploy, mint, dan revoke. Hanya wallet admin di TON Mainnet yang dapat menjalankan aksi ini.</p>
        <div class="badges">
            <span class="badge">TON Mainnet</span>
            <span class="badge">TEP-74</span>
            <span class="badge">v2</span>
        </div>
        <div id="ton-connect-button"></div>
        <button id="btn-deploy" class="btn" disabled>1. Deploy kontrak v2</button>
        <button id="btn-mint" class="btn btn-mint" disabled>2. Mint 1.000.000.000 BB ke admin</button>
        <button id="btn-revoke" class="btn btn-revoke" disabled>3. Revoke admin</button>
        <div id="status"></div>
        <div class="info">
            <strong>Jetton Master v2</strong><br>${contractAddress}<br><br>
            <strong>Admin / penerima mint</strong><br>${ADMIN}<br><br>
            <strong>Metadata</strong><br>${METADATA_URL}<br><br>
            <a href="https://tonviewer.com/${contractAddress}" target="_blank" rel="noopener">Tonviewer</a>
            ·
            <a href="https://tonscan.org/address/${contractAddress}" target="_blank" rel="noopener">Tonscan</a>
            ·
            <a href="index.html">Kembali ke beranda</a>
        </div>
    </div>
    <script>
        const ADMIN_RAW_FRIENDLY = "${ADMIN}";
        const MAINNET = "-239";
        const contractAddress = "${contractAddress}";
        const stateInitBase64 = "${stateInitBase64}";
        const deployPayload = "${deployPayload}";
        const mintPayload = "${mintPayload}";
        const revokePayload = "${revokePayload}";

        const tonConnectUI = new TON_CONNECT_UI.TonConnectUI({
            manifestUrl: "https://warvida.github.io/bubi/tonconnect-manifest.json",
            buttonRootId: "ton-connect-button"
        });

        const btnDeploy = document.getElementById("btn-deploy");
        const btnMint = document.getElementById("btn-mint");
        const btnRevoke = document.getElementById("btn-revoke");
        const statusDiv = document.getElementById("status");

        function setStatus(kind, text) {
            statusDiv.className = kind;
            statusDiv.textContent = text;
        }

        function normalize(addr) {
            return (addr || "").replace(/-/g, "+").replace(/_/g, "/");
        }

        const ADMIN_RAW = "0:257a879deb8f50cb0a0b573dc953169ecb21979b5d0c60e390d972813021074d";

        function isAdminWallet(wallet) {
            if (!wallet) return false;
            const raw = String(wallet.account.address || "").toLowerCase();
            return raw === ADMIN_RAW || raw === ADMIN_RAW_FRIENDLY.toLowerCase();
        }

        async function accountState() {
            const res = await fetch("https://tonapi.io/v2/blockchain/accounts/" + contractAddress);
            if (!res.ok) return null;
            return res.json();
        }

        async function jettonState() {
            const res = await fetch("https://tonapi.io/v2/jettons/" + contractAddress);
            if (!res.ok) return null;
            return res.json();
        }

        async function waitUntil(check, label) {
            for (let i = 0; i < 30; i++) {
                if (await check()) return true;
                setStatus("wait", label + " (" + (i + 1) + "/30)");
                await new Promise((r) => setTimeout(r, 4000));
            }
            return false;
        }

        function refreshButtons(wallet) {
            const connected = !!wallet;
            const mainnet = connected && String(wallet.account.chain) === MAINNET;
            const admin = connected && isAdminWallet(wallet);
            btnDeploy.disabled = !(connected && mainnet && admin);
            btnMint.disabled = true;
            btnRevoke.disabled = true;
            if (!connected) {
                setStatus("", "");
                statusDiv.style.display = "none";
                return;
            }
            if (!mainnet) {
                setStatus("err", "Hubungkan wallet ke TON Mainnet (-239).");
                return;
            }
            if (!admin) {
                setStatus("err", "Wallet ini bukan admin. Aksi hanya untuk " + ADMIN_RAW_FRIENDLY);
                return;
            }
            setStatus("ok", "Wallet admin Mainnet terhubung.");
            accountState().then((acc) => {
                const deployed = acc && acc.status === "active";
                btnMint.disabled = !deployed;
                btnRevoke.disabled = !deployed;
            }).catch(() => {});
        }

        tonConnectUI.onStatusChange(refreshButtons);

        async function sendAndWait(tx, confirmFn, pendingText, successText) {
            setStatus("wait", pendingText);
            await tonConnectUI.sendTransaction(tx);
            const ok = await waitUntil(confirmFn, "Menunggu konfirmasi on-chain");
            if (!ok) throw new Error("Konfirmasi on-chain belum terlihat. Cek Tonviewer sebelum mengulang.");
            setStatus("ok", successText);
        }

        btnDeploy.addEventListener("click", async () => {
            try {
                await sendAndWait({
                    validUntil: Math.floor(Date.now() / 1000) + 600,
                    network: MAINNET,
                    messages: [{ address: contractAddress, amount: "150000000", stateInit: stateInitBase64, payload: deployPayload }]
                }, async () => {
                    const acc = await accountState();
                    return acc && acc.status === "active";
                }, "Mengirim transaksi deploy...", "Deploy terkonfirmasi on-chain. Lanjut mint.");
                btnMint.disabled = false;
                btnRevoke.disabled = false;
            } catch (e) {
                setStatus("err", e.message || String(e));
            }
        });

        btnMint.addEventListener("click", async () => {
            try {
                const acc = await accountState();
                if (!acc || acc.status !== "active") {
                    setStatus("err", "Deploy belum terkonfirmasi. Selesaikan langkah 1 dulu.");
                    return;
                }
                await sendAndWait({
                    validUntil: Math.floor(Date.now() / 1000) + 600,
                    network: MAINNET,
                    messages: [{ address: contractAddress, amount: "100000000", payload: mintPayload }]
                }, async () => {
                    const jetton = await jettonState();
                    return jetton && jetton.total_supply === "1000000000000000000";
                }, "Mengirim transaksi mint ke " + ADMIN_RAW_FRIENDLY + "...", "Mint 1.000.000.000 BB ke admin terkonfirmasi.");
            } catch (e) {
                setStatus("err", e.message || String(e));
            }
        });

        btnRevoke.addEventListener("click", async () => {
            try {
                await sendAndWait({
                    validUntil: Math.floor(Date.now() / 1000) + 600,
                    network: MAINNET,
                    messages: [{ address: contractAddress, amount: "50000000", payload: revokePayload }]
                }, async () => {
                    const jetton = await jettonState();
                    return jetton && jetton.mintable === false;
                }, "Mengirim transaksi revoke admin...", "Admin sudah di-revoke. Mint dan ubah metadata terkunci.");
            } catch (e) {
                setStatus("err", e.message || String(e));
            }
        });
    </script>
</body>
</html>`;

    fs.writeFileSync('deploy.html', html);
    console.log('Updated deploy.html for Bubi (BB) v2: ' + contractAddress);
    console.log('Revoke payload:', revokePayload);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
