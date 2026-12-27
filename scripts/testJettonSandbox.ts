import { Address, beginCell, Cell, toNano } from "@ton/core";
import { Blockchain, SandboxContract, createShardAccount } from "@ton/sandbox";
import { JettonMaster } from "../wrappers/JettonMaster";
import { JettonWallet } from "../build/JettonMaster/tact_JettonWallet";
import assert from "node:assert";

const METADATA_URL = "https://warvida.github.io/bubi/metadata/metadata.json";
const MAX_SUPPLY = 1000000000000000000n;

type OpenMaster = SandboxContract<JettonMaster>;

function contentCell(url: string = METADATA_URL): Cell {
    return beginCell().storeUint(0x01, 8).storeStringTail(url).endCell();
}

function exitCode(tx: any): number | null {
    if (tx.description?.type === "generic" && tx.description.computePhase?.type === "vm") {
        return tx.description.computePhase.exitCode;
    }
    return null;
}

function assertNoJettonAbort(res: { transactions: any[] }, label: string) {
    for (const tx of res.transactions) {
        if (tx.description.type === "generic" && tx.description.computePhase.type === "vm") {
            assert.strictEqual(
                tx.description.computePhase.exitCode,
                0,
                `${label} failed with exit ${tx.description.computePhase.exitCode}`
            );
        }
    }
}

function findOutBody(res: { transactions: any[] }, opcode: number): Cell | null {
    for (const tx of res.transactions) {
        for (const msg of tx.outMessages.values()) {
            try {
                const s = msg.body.beginParse();
                if (s.remainingBits >= 32 && s.preloadUint(32) === opcode) {
                    return msg.body;
                }
            } catch {
                // ignore empty bodies
            }
        }
    }
    return null;
}

async function deployFixture() {
    const blockchain = await Blockchain.create();
    const admin = await blockchain.treasury("admin");
    const user = await blockchain.treasury("user");
    const stranger = await blockchain.treasury("stranger");
    const master = blockchain.openContract(await JettonMaster.fromInit(admin.address, contentCell()));
    return { blockchain, admin, user, stranger, master };
}

async function deployAndMint(amount: bigint = MAX_SUPPLY) {
    const fx = await deployFixture();
    const deployRes = await fx.master.send(fx.admin.getSender(), { value: toNano("0.15") }, { $$type: "Deploy", queryId: 0n });
    assertNoJettonAbort(deployRes, "deploy");
    const mintRes = await fx.master.send(
        fx.admin.getSender(),
        { value: toNano("0.1") },
        { $$type: "Mint", amount, receiver: fx.admin.address }
    );
    assertNoJettonAbort(mintRes, "mint");
    const adminWalletAddr = await fx.master.getGetWalletAddress(fx.admin.address);
    const userWalletAddr = await fx.master.getGetWalletAddress(fx.user.address);
    return { ...fx, adminWalletAddr, userWalletAddr };
}

function transferPayload(opts: {
    amount: bigint;
    destination: Address;
    response?: Address | null;
    custom?: Cell | null;
    forwardTon?: bigint;
    comment?: string;
    refPayload?: Cell;
}): Cell {
    const b = beginCell()
        .storeUint(0x0f8a7ea5, 32)
        .storeUint(1n, 64)
        .storeCoins(opts.amount)
        .storeAddress(opts.destination);
    if (opts.response) {
        b.storeAddress(opts.response);
    } else {
        b.storeUint(0, 2);
    }
    if (opts.custom) {
        b.storeBit(true).storeRef(opts.custom);
    } else {
        b.storeBit(false);
    }
    b.storeCoins(opts.forwardTon ?? 0n);
    if (opts.refPayload) {
        b.storeBit(true).storeRef(opts.refPayload);
    } else if (opts.comment) {
        b.storeUint(0, 32).storeStringTail(opts.comment);
    } else {
        b.storeBit(false);
    }
    return b.endCell();
}

async function testDeployReserve() {
    const { blockchain, admin, master } = await deployFixture();
    const res = await master.send(admin.getSender(), { value: toNano("0.15") }, { $$type: "Deploy", queryId: 0n });
    assertNoJettonAbort(res, "deploy");
    const masterTon = (await blockchain.getContract(master.address)).balance;
    assert(masterTon > toNano("0.05"), `master TON reserve too low after deploy: ${masterTon}`);
    const data = await master.getGetJettonData();
    assert.strictEqual(data.totalSupply, 0n);
    assert.strictEqual(data.mintable, true);
    assert(data.adminAddress !== null);
    assert(data.adminAddress!.equals(admin.address));
    console.log("ok deploy + master TON reserve");
}

async function testMintAndCap() {
    const fx = await deployAndMint(MAX_SUPPLY);
    const data = await fx.master.getGetJettonData();
    assert.strictEqual(data.totalSupply, MAX_SUPPLY);
    const wallet = fx.blockchain.openContract(JettonWallet.fromAddress(fx.adminWalletAddr));
    assert.strictEqual((await wallet.getGetWalletData()).balance, MAX_SUPPLY);

    const masterTon = (await fx.blockchain.getContract(fx.master.address)).balance;
    assert(masterTon > 0n, "master TON dropped to 0 after mint");
    assert(masterTon >= toNano("0.04"), `master reserve unexpectedly low after mint: ${masterTon}`);

    const over = await fx.master.send(
        fx.admin.getSender(),
        { value: toNano("0.1") },
        { $$type: "Mint", amount: 1n, receiver: fx.admin.address }
    );
    const masterTx = over.transactions.find((tx) => {
        try {
            return Address.parseRaw(`0:${tx.address.toString(16).padStart(64, "0")}`).equals(fx.master.address);
        } catch {
            return false;
        }
    });
    assert(masterTx, "missing master tx for over-cap mint");
    assert.strictEqual(exitCode(masterTx), 61203, "expected supply cap exit");
    assert.strictEqual((await fx.master.getGetJettonData()).totalSupply, MAX_SUPPLY);
    console.log("ok mint + supply cap");
}

async function testFailedMintBounce() {
    const { blockchain, admin, user, master } = await deployFixture();
    await master.send(admin.getSender(), { value: toNano("0.15") }, { $$type: "Deploy", queryId: 0n });

    const under = await master.send(
        admin.getSender(),
        { value: toNano("0.01") },
        { $$type: "Mint", amount: 7n, receiver: user.address }
    );
    const underMaster = under.transactions.find((tx) =>
        Address.parseRaw(`0:${tx.address.toString(16).padStart(64, "0")}`).equals(master.address)
    );
    assert(underMaster, "missing underfunded mint tx");
    assert.strictEqual(exitCode(underMaster), 59571, "underfunded mint should fail min TON check");
    assert.strictEqual((await master.getGetJettonData()).totalSupply, 0n);

    // Occupy the destination wallet address with rejecting code so mint credit bounces.
    const userWalletAddr = await master.getGetWalletAddress(user.address);
    const rejectCode = beginCell().storeUint(0xff, 8).endCell();
    await blockchain.setShardAccount(
        userWalletAddr,
        createShardAccount({
            address: userWalletAddr,
            code: rejectCode,
            data: beginCell().endCell(),
            balance: toNano("0.05"),
        })
    );
    await master.send(
        admin.getSender(),
        { value: toNano("0.08") },
        { $$type: "Mint", amount: 11n, receiver: user.address }
    );
    assert.strictEqual((await master.getGetJettonData()).totalSupply, 0n, "failed mint inflated totalSupply");
    console.log("ok underfunded/failed mint accounting");
}

async function testTep89() {
    const { admin, user, master } = await deployAndMint(1000n);
    const expected = await master.getGetWalletAddress(user.address);

    for (const include of [true, false]) {
        const body = beginCell()
            .storeUint(0x2c76b973, 32)
            .storeUint(include ? 77n : 78n, 64)
            .storeAddress(user.address)
            .storeBit(include)
            .endCell();
        const res = await user.send({ to: master.address, value: toNano("0.05"), body });
        assertNoJettonAbort(res, `tep89 include=${include}`);
        const reply = findOutBody(res, 0xd1735400);
        assert(reply, `missing take_wallet_address include=${include}`);
        const s = reply.beginParse();
        assert.strictEqual(s.loadUint(32), 0xd1735400);
        assert.strictEqual(s.loadUintBig(64), include ? 77n : 78n);
        const wallet = s.loadAddress();
        assert(wallet.equals(expected), "TEP-89 wallet address mismatch");
        if (include) {
            assert(s.loadBit(), "include_address=true must set Maybe ref");
            const owner = s.loadRef().beginParse().loadAddress();
            assert(owner.equals(user.address), "TEP-89 owner mismatch");
        } else {
            assert.strictEqual(s.loadBit(), false, "include_address=false must omit owner");
        }
    }
    console.log("ok TEP-89 provide_wallet_address");
}

async function testTransfers() {
    const fx = await deployAndMint(toNano("1000"));
    const adminWallet = fx.blockchain.openContract(JettonWallet.fromAddress(fx.adminWalletAddr));
    const userWallet = fx.blockchain.openContract(JettonWallet.fromAddress(fx.userWalletAddr));

    const cases: Array<{ name: string; body: Cell; value: bigint; expectUser: bigint }> = [
        {
            name: "addr_none",
            body: transferPayload({ amount: toNano("10"), destination: fx.user.address, response: null }),
            value: toNano("0.05"),
            expectUser: toNano("10"),
        },
        {
            name: "comment",
            body: transferPayload({
                amount: toNano("5"),
                destination: fx.user.address,
                response: fx.admin.address,
                forwardTon: toNano("0.01"),
                comment: "halo BB",
            }),
            value: toNano("0.08"),
            expectUser: toNano("15"),
        },
        {
            name: "ref payload",
            body: transferPayload({
                amount: toNano("3"),
                destination: fx.user.address,
                response: fx.admin.address,
                forwardTon: 1n,
                refPayload: beginCell().storeUint(0, 32).storeStringTail("ref").endCell(),
            }),
            value: toNano("0.08"),
            expectUser: toNano("18"),
        },
        {
            name: "custom payload",
            body: transferPayload({
                amount: toNano("2"),
                destination: fx.user.address,
                response: fx.admin.address,
                custom: beginCell().storeUint(1, 32).endCell(),
            }),
            value: toNano("0.05"),
            expectUser: toNano("20"),
        },
    ];

    for (const c of cases) {
        const res = await fx.admin.send({ to: fx.adminWalletAddr, value: c.value, body: c.body });
        assertNoJettonAbort(res, c.name);
        assert.strictEqual((await userWallet.getGetWalletData()).balance, c.expectUser, c.name);
    }

    const low = await fx.admin.send({
        to: fx.adminWalletAddr,
        value: toNano("0.01"),
        body: transferPayload({ amount: toNano("1"), destination: fx.user.address, response: fx.admin.address }),
    });
    const lowWalletTx = low.transactions.find((tx) =>
        Address.parseRaw(`0:${tx.address.toString(16).padStart(64, "0")}`).equals(fx.adminWalletAddr)
    );
    assert(lowWalletTx, "missing low-gas transfer tx");
    assert.strictEqual(exitCode(lowWalletTx), 33487, "low-gas transfer should fail");
    assert.strictEqual((await userWallet.getGetWalletData()).balance, toNano("20"));
    assert.strictEqual((await adminWallet.getGetWalletData()).balance, toNano("980"));
    console.log("ok TEP-74 transfers + gas check");
}

async function testBurnStorage() {
    const fx = await deployAndMint(toNano("100"));
    const userWalletAddr = fx.userWalletAddr;
    await fx.admin.send({
        to: fx.adminWalletAddr,
        value: toNano("0.05"),
        body: transferPayload({ amount: toNano("20"), destination: fx.user.address, response: fx.admin.address }),
    });
    const beforeTon = (await fx.blockchain.getContract(userWalletAddr)).balance;
    const burn = beginCell()
        .storeUint(0x595f07bc, 32)
        .storeUint(9n, 64)
        .storeCoins(toNano("5"))
        .storeAddress(fx.user.address)
        .storeBit(false)
        .endCell();
    const res = await fx.user.send({ to: userWalletAddr, value: toNano("0.05"), body: burn });
    assertNoJettonAbort(res, "burn");
    const afterTon = (await fx.blockchain.getContract(userWalletAddr)).balance;
    assert(afterTon >= toNano("0.009"), `burn drained wallet storage TON: before=${beforeTon} after=${afterTon}`);
    assert.strictEqual(
        (await fx.blockchain.openContract(JettonWallet.fromAddress(userWalletAddr)).getGetWalletData()).balance,
        toNano("15")
    );
    assert.strictEqual((await fx.master.getGetJettonData()).totalSupply, toNano("95"));
    console.log("ok burn preserves wallet storage TON");
}

async function testUnauthorized() {
    const fx = await deployAndMint(1000n);

    const mint = await fx.master.send(
        fx.stranger.getSender(),
        { value: toNano("0.1") },
        { $$type: "Mint", amount: 1n, receiver: fx.stranger.address }
    );
    assert.strictEqual((await fx.master.getGetJettonData()).totalSupply, 1000n);
    assert(mint.transactions.some((tx) => exitCode(tx) === 49384), "unauthorized mint not rejected");

    const change = await fx.master.send(
        fx.stranger.getSender(),
        { value: toNano("0.05") },
        { $$type: "ChangeContent", content: contentCell("https://evil.example/x.json") }
    );
    assert(change.transactions.some((tx) => exitCode(tx) === 29505), "unauthorized content change not rejected");

    const revoke = await fx.master.send(fx.stranger.getSender(), { value: toNano("0.05") }, { $$type: "RevokeAdmin" });
    assert(revoke.transactions.some((tx) => exitCode(tx) === 36363), "unauthorized revoke not rejected");
    assert.strictEqual((await fx.master.getGetJettonData()).mintable, true);

    const spoof = beginCell()
        .storeUint(0x178d4519, 32)
        .storeUint(1n, 64)
        .storeCoins(500n)
        .storeAddress(fx.stranger.address)
        .storeUint(0, 2)
        .storeCoins(0n)
        .storeBit(false)
        .endCell();
    const spoofRes = await fx.stranger.send({ to: fx.adminWalletAddr, value: toNano("0.05"), body: spoof });
    assert(spoofRes.transactions.some((tx) => exitCode(tx) === 4429), "spoofed internal_transfer not rejected");
    assert.strictEqual(
        (await fx.blockchain.openContract(JettonWallet.fromAddress(fx.adminWalletAddr)).getGetWalletData()).balance,
        1000n
    );
    console.log("ok unauthorized calls rejected");
}

async function testRevoke() {
    const fx = await deployAndMint(1000n);
    const newContent = contentCell("https://example.com/v2.json");
    const change = await fx.master.send(
        fx.admin.getSender(),
        { value: toNano("0.05") },
        { $$type: "ChangeContent", content: newContent }
    );
    assertNoJettonAbort(change, "change content");

    const revoke = await fx.master.send(fx.admin.getSender(), { value: toNano("0.05") }, { $$type: "RevokeAdmin" });
    assertNoJettonAbort(revoke, "revoke");
    const data = await fx.master.getGetJettonData();
    assert.strictEqual(data.mintable, false);
    assert.strictEqual(data.adminAddress, null, "revoked admin must be addr_none");

    const mint = await fx.master.send(
        fx.admin.getSender(),
        { value: toNano("0.1") },
        { $$type: "Mint", amount: 1n, receiver: fx.admin.address }
    );
    assert(mint.transactions.some((tx) => exitCode(tx) === 58007 || exitCode(tx) === 49384 || exitCode(tx) === 58787));
    assert.strictEqual((await fx.master.getGetJettonData()).totalSupply, 1000n);

    const changeAfter = await fx.master.send(
        fx.admin.getSender(),
        { value: toNano("0.05") },
        { $$type: "ChangeContent", content: contentCell("https://example.com/v3.json") }
    );
    assert(changeAfter.transactions.some((tx) => exitCode(tx) === 58007 || exitCode(tx) === 29505));
    assert.strictEqual((await fx.master.getGetJettonData()).content.hash().toString("hex"), newContent.hash().toString("hex"));
    console.log("ok RevokeAdmin addr_none + mint/content blocked");
}

async function main() {
    await testDeployReserve();
    await testMintAndCap();
    await testFailedMintBounce();
    await testTep89();
    await testTransfers();
    await testBurnStorage();
    await testUnauthorized();
    await testRevoke();
    console.log("ALL SANDBOX TESTS PASSED");
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
