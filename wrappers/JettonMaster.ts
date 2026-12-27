export { JettonMaster } from "../build/JettonMaster/tact_JettonMaster";
export { JettonWallet } from "../build/JettonMaster/tact_JettonWallet";

import { Address, beginCell, Cell } from "@ton/core";
import { JettonMaster } from "../build/JettonMaster/tact_JettonMaster";

export const BB_ADMIN_ADDRESS = "EQAleoed649QywoLVz3JUxaeyyGXm10MYOOQ2XKBMCEHTUHT";
export const BB_METADATA_URL = "https://warvida.github.io/bubi/metadata/metadata.json";
export const BB_MAX_SUPPLY = 1000000000000000000n;

export function buildBbContentCell(metadataUrl: string = BB_METADATA_URL): Cell {
    return beginCell().storeUint(0x01, 8).storeStringTail(metadataUrl).endCell();
}

export async function openBbMaster(
    adminAddress: Address = Address.parse(BB_ADMIN_ADDRESS),
    content: Cell = buildBbContentCell()
): Promise<JettonMaster> {
    return JettonMaster.fromInit(adminAddress, content);
}
