import { AppWallet, ForgeScript, resolveScriptHash } from "@meshsdk/core";

const network = (process.env.CARDANO_NETWORK || "preprod").toLowerCase() === "mainnet" ? 1 : 0;
const words = AppWallet.brew(256);
const wallet = new AppWallet({
  networkId: network,
  key: { type: "mnemonic", words },
});
await wallet.init();
const address = wallet.getPaymentAddress();
const policyId = resolveScriptHash(ForgeScript.withOneSignature(address));

console.log("Store this mnemonic only in the MINT_POLICY_SKEY secret. Do not commit it.");
console.log(words.join(" "));
console.log(`Policy address: ${address}`);
console.log(`Policy id: ${policyId}`);
