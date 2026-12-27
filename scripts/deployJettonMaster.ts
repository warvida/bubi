import { toNano, beginCell } from "@ton/core";
import { JettonMaster } from "../wrappers/JettonMaster";
import { NetworkProvider } from "@ton/blueprint";

export async function run(provider: NetworkProvider) {
    const adminAddress = provider.sender().address!;

    console.log("Deploying Bubi (BB) Jetton Token v2...");
    console.log("Admin Address:", adminAddress.toString());

    const metadataUrl = "https://warvida.github.io/bubi/metadata/metadata.json";
    const contentCell = beginCell()
        .storeUint(0x01, 8)
        .storeStringTail(metadataUrl)
        .endCell();

    const jettonMaster = provider.open(
        await JettonMaster.fromInit(adminAddress, contentCell)
    );

    console.log("Contract Address:", jettonMaster.address.toString());
    console.log("Metadata URL:", metadataUrl);

    await jettonMaster.send(
        provider.sender(),
        { value: toNano("0.15") },
        {
            $$type: "Deploy",
            queryId: 0n,
        }
    );

    await provider.waitForDeploy(jettonMaster.address);

    console.log("Minting 1,000,000,000 BB to admin wallet...");
    await jettonMaster.send(
        provider.sender(),
        { value: toNano("0.1") },
        {
            $$type: "Mint",
            amount: 1000000000000000000n,
            receiver: adminAddress,
        }
    );

    console.log("----------------------------------------------------");
    console.log("Bubi (BB) v2 deployed and minted.");
    console.log("Contract Address:", jettonMaster.address.toString());
    console.log("Total Supply: 1,000,000,000 BB (minted to admin)");
    console.log("Tonviewer: https://tonviewer.com/" + jettonMaster.address.toString());
    console.log("----------------------------------------------------");
}
