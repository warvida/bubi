import "./jetton_wallet.tact";

// ============================================================================
// TEP-74 / TEP-64 / TEP-89 Jetton Master — Bubi (BB) v2
// Hard cap: 1,000,000,000 BB (9 decimals)
// ============================================================================

struct JettonData {
    totalSupply: Int;
    mintable: Bool;
    adminAddress: Address?;
    content: Cell;
    walletCode: Cell;
}

message(0x946a98b6) Deploy {
    queryId: Int as uint64;
}

message Mint {
    amount: Int as coins;
    receiver: Address;
}

message ChangeContent {
    content: Cell;
}

message RevokeAdmin {
}

message(0x2c76b973) ProvideWalletAddress {
    queryId: Int as uint64;
    ownerAddress: Address;
    includeAddress: Bool;
}

contract JettonMaster {
    const maxSupply: Int = 1000000000000000000; // 1_000_000_000 * 10^9
    const minTonsForStorage: Int = ton("0.05");
    const minTonsForMint: Int = ton("0.05");
    const minTonsForDiscovery: Int = ton("0.0061");

    totalSupply: Int as coins;
    mintable: Bool;
    adminAddress: Address?;
    content: Cell;
    walletCode: Cell;

    init(adminAddress: Address, content: Cell) {
        self.totalSupply = 0;
        self.mintable = true;
        self.adminAddress = adminAddress;
        self.content = content;
        self.walletCode = (initOf JettonWallet(adminAddress, myAddress())).code;
    }

    receive() {
        // Accept plain TON top-ups so the master can keep a storage reserve.
    }

    receive(msg: Deploy) {
        // Keep deploy TON on the master. Do not cash out leftover value.
        let _queryId: Int = msg.queryId;
    }

    receive(msg: Mint) {
        let ctx: Context = context();
        require(self.adminAddress != null, "Admin revoked");
        require(ctx.sender == self.adminAddress!!, "Only admin can mint");
        require(self.mintable, "Token is no longer mintable");
        require(msg.amount > 0, "Mint amount must be positive");
        require(self.totalSupply + msg.amount <= self.maxSupply, "Supply cap exceeded");
        require(ctx.value >= self.minTonsForMint, "Insufficient TON attached for mint");

        self.totalSupply = self.totalSupply + msg.amount;
        self.deployWallet(msg.receiver, msg.amount, ctx.sender);
    }

    receive(msg: ChangeContent) {
        let ctx: Context = context();
        require(self.adminAddress != null, "Admin revoked");
        require(ctx.sender == self.adminAddress!!, "Only admin can change content");
        self.content = msg.content;
    }

    receive(msg: RevokeAdmin) {
        let ctx: Context = context();
        require(self.adminAddress != null, "Admin revoked");
        require(ctx.sender == self.adminAddress!!, "Only admin can revoke");
        self.adminAddress = null;
        self.mintable = false;
    }

    receive(msg: ProvideWalletAddress) {
        let ctx: Context = context();
        require(ctx.value >= self.minTonsForDiscovery, "Insufficient TON for wallet discovery");

        let ownerSlice: Slice = msg.ownerAddress.asSlice();
        let walletAddress: Address? = null;
        if (ownerSlice.preloadUint(3) == 4 && parseStdAddress(ownerSlice).workchain == 0) {
            walletAddress = contractAddress(initOf JettonWallet(msg.ownerAddress, myAddress()));
        }

        let ownerRef: Cell? = null;
        if (msg.includeAddress) {
            ownerRef = beginCell().storeAddress(msg.ownerAddress).endCell();
        }

        let walletSlice: Slice = emptyAddressSlice();
        if (walletAddress != null) {
            walletSlice = walletAddress!!.asSlice();
        }

        send(SendParameters{
            to: ctx.sender,
            value: 0,
            mode: SendRemainingValue | SendIgnoreErrors,
            bounce: false,
            body: beginCell()
                .storeUint(0xd1735400, 32)
                .storeUint(msg.queryId, 64)
                .storeSlice(walletSlice)
                .storeMaybeRef(ownerRef)
                .endCell()
        });
    }

    receive(msg: TokenBurnNotification) {
        let ctx: Context = context();
        let expectedWallet: Address = contractAddress(initOf JettonWallet(msg.sender, myAddress()));
        require(ctx.sender == expectedWallet, "Invalid burn notification sender");
        require(self.totalSupply >= msg.amount, "Burn exceeds total supply");

        self.totalSupply = self.totalSupply - msg.amount;

        if (msg.responseDestination != null) {
            send(SendParameters{
                to: msg.responseDestination!!,
                value: 0,
                mode: SendRemainingValue + SendIgnoreErrors,
                bounce: false,
                body: TokenExcesses{
                    queryId: msg.queryId
                }.toCell()
            });
        }
    }

    bounced(src: bounced<TokenTransferInternal>) {
        // Failed mint credit: roll supply back so a bounce never inflates totalSupply.
        require(self.totalSupply >= src.amount, "Invalid mint bounce amount");
        self.totalSupply = self.totalSupply - src.amount;
    }

    fun deployWallet(to: Address, amount: Int, responseAddress: Address) {
        let walletInit: StateInit = initOf JettonWallet(to, myAddress());
        let walletAddress: Address = contractAddress(walletInit);

        nativeReserve(self.minTonsForStorage, ReserveExact | ReserveBounceIfActionFail);

        send(SendParameters{
            to: walletAddress,
            value: 0,
            mode: SendRemainingBalance | SendBounceIfActionFail,
            bounce: true,
            body: TokenTransferInternal{
                queryId: 0,
                amount: amount,
                from: myAddress(),
                responseAddress: responseAddress,
                forwardTonAmount: 0,
                forwardPayload: emptySlice()
            }.toCell(),
            code: walletInit.code,
            data: walletInit.data
        });
    }

    get fun get_jetton_data(): JettonData {
        return JettonData{
            totalSupply: self.totalSupply,
            mintable: self.mintable,
            adminAddress: self.adminAddress,
            content: self.content,
            walletCode: self.walletCode
        };
    }

    get fun get_wallet_address(owner: Address): Address {
        let walletInit: StateInit = initOf JettonWallet(owner, myAddress());
        return contractAddress(walletInit);
    }
}

asm fun emptyAddressSlice(): Slice { b{00} PUSHSLICE }
