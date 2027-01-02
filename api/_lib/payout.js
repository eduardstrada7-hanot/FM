import { FM_DECIMALS } from "./rates.js";

function env(name) {
  return (process.env[name] || "").trim();
}

export function faucetNetwork() {
  const value = (env("CARDANO_NETWORK") || "preprod").toLowerCase();
  if (value === "mainnet" || value === "preview") return value;
  return "preprod";
}

export function mainnetAllowed() {
  return faucetNetwork() !== "mainnet" || env("FAUCET_ALLOW_MAINNET") === "true";
}

export function faucetAsset() {
  return {
    policyId: env("FM_POLICY_ID") || "100d682bcbf0817ff8670f6ed36a3a3560c0ddd6b773bb4822090a21",
    assetName: env("FM_ASSET_NAME") || "0014df10464d",
    decimals: Number(env("FM_DECIMALS") || FM_DECIMALS) || FM_DECIMALS,
  };
}

export function faucetSecret() {
  return env("FAUCET_WALLET_MNEMONIC") || env("FAUCET_WALLET_SKEY") || env("SKEY");
}

export function faucetSendReady() {
  return env("FAUCET_ENABLED") === "true" && Boolean(faucetSecret()) && mainnetAllowed() && Number(env("FAUCET_DAILY_BUDGET_FM") || 0) > 0;
}

export function explorerBase(network = faucetNetwork()) {
  return network === "mainnet" ? "https://cardanoscan.io/transaction/" : `https://${network}.cardanoscan.io/transaction/`;
}

async function provider() {
  const { BlockfrostProvider, KoiosProvider } = await import("@meshsdk/core");
  const blockfrost = env("BLOCKFROST_PROJECT_ID");
  if (blockfrost) return new BlockfrostProvider(blockfrost);
  const net = faucetNetwork();
  return new KoiosProvider(net === "mainnet" ? "api" : net);
}

export async function sendFm({ address, fmAmount }) {
  if (!faucetSendReady()) {
    const error = new Error("The faucet is not open for sends yet.");
    error.status = 503;
    throw error;
  }
  const { AppWallet, MeshTxBuilder } = await import("@meshsdk/core");
  const net = faucetNetwork();
  const chain = await provider();
  const secret = faucetSecret();
  const words = secret.split(/\s+/).filter(Boolean);
  const wallet = new AppWallet({
    networkId: net === "mainnet" ? 1 : 0,
    fetcher: chain,
    submitter: chain,
    key: words.length >= 12 ? { type: "mnemonic", words } : { type: "cli", payment: secret },
  });
  await wallet.init();
  const change = wallet.getPaymentAddress();
  const utxos = await chain.fetchAddressUTxOs(change);
  if (!utxos?.length) {
    const error = new Error("The faucet wallet has no spendable UTXOs.");
    error.status = 503;
    throw error;
  }
  const asset = faucetAsset();
  const unit = `${asset.policyId}${asset.assetName}`;
  const quantity = BigInt(fmAmount) * (10n ** BigInt(asset.decimals));
  let held = 0n;
  let lovelace = 0n;
  for (const utxo of utxos) {
    for (const amount of utxo.output?.amount || []) {
      if (amount.unit === "lovelace") lovelace += BigInt(amount.quantity || 0);
      if (amount.unit === unit) held += BigInt(amount.quantity || 0);
    }
  }
  if (held < quantity) {
    const error = new Error("The faucet wallet does not hold enough FM for this send.");
    error.status = 503;
    throw error;
  }
  if (lovelace < 3_000_000n) {
    const error = new Error("The faucet wallet needs more ADA for the min-UTXO and fee.");
    error.status = 503;
    throw error;
  }
  const tx = new MeshTxBuilder({ fetcher: chain, evaluator: chain, verbose: false });
  tx.setNetwork(net === "mainnet" ? "mainnet" : net === "preview" ? "preview" : "preprod");
  tx.txOut(address, [
    { unit: "lovelace", quantity: "1500000" },
    { unit, quantity: String(quantity) },
  ]);
  tx.changeAddress(change);
  tx.selectUtxosFrom(utxos);
  const unsigned = await tx.complete();
  const signed = await wallet.signTx(unsigned);
  const hash = await wallet.submitTx(signed);
  return { hash, network: net, explorer: `${explorerBase(net)}${hash}` };
}

export async function inspectFaucetWallet() {
  const secret = faucetSecret();
  if (!secret) return { ready: false, reason: "No faucet wallet secret." };
  const { AppWallet } = await import("@meshsdk/core");
  const net = faucetNetwork();
  const chain = await provider();
  const words = secret.split(/\s+/).filter(Boolean);
  const wallet = new AppWallet({
    networkId: net === "mainnet" ? 1 : 0,
    fetcher: chain,
    submitter: chain,
    key: words.length >= 12 ? { type: "mnemonic", words } : { type: "cli", payment: secret },
  });
  await wallet.init();
  const address = wallet.getPaymentAddress();
  const utxos = await chain.fetchAddressUTxOs(address);
  return { ready: true, network: net, address, utxoCount: utxos?.length || 0 };
}
