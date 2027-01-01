import {
  AppWallet,
  BlockfrostProvider,
  ForgeScript,
  KoiosProvider,
  MeshTxBuilder,
  resolveScriptHash,
} from "@meshsdk/core";

const MAX_IMAGE_BYTES = 2_500_000;
const hits = new Map();

function env(name) {
  return (process.env[name] || "").trim();
}

function mintEnabled() {
  return env("MINT_ENABLED") === "true";
}

function networkName() {
  const value = (env("CARDANO_NETWORK") || "preprod").toLowerCase();
  return value === "mainnet" || value === "preview" ? value : "preprod";
}

function mintPrice() {
  const raw = env("MINT_PRICE_LOVELACE") || "0";
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function provider() {
  const blockfrost = env("BLOCKFROST_PROJECT_ID");
  if (blockfrost) return new BlockfrostProvider(blockfrost);
  const net = networkName();
  return new KoiosProvider(net === "mainnet" ? "api" : net);
}

function chunk64(text) {
  const value = String(text || "");
  if (value.length <= 64) return value;
  const parts = [];
  for (let i = 0; i < value.length; i += 64) parts.push(value.slice(i, i + 64));
  return parts;
}

function cleanText(value, max) {
  return String(value || "")
    .replace(/[\u0000-\u001f]/g, "")
    .trim()
    .slice(0, max);
}

function rateLimit(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (recent.length >= 3) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Request is too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(json);
}

let policyCache = null;

async function policyWallet() {
  const secret = env("MINT_POLICY_SKEY");
  if (!secret) return null;
  if (policyCache?.secret === secret && policyCache.network === networkName()) return policyCache;
  const net = networkName();
  const networkId = net === "mainnet" ? 1 : 0;
  const words = secret.split(/\s+/).filter(Boolean);
  const key =
    words.length >= 12
      ? { type: "mnemonic", words }
      : { type: "cli", payment: secret };
  const wallet = new AppWallet({
    networkId,
    fetcher: provider(),
    key,
  });
  await wallet.init();
  const address = wallet.getPaymentAddress();
  const script = ForgeScript.withOneSignature(address);
  policyCache = {
    secret,
    network: net,
    wallet,
    address,
    script,
    policyId: resolveScriptHash(script),
    keyHash: null,
  };
  return policyCache;
}

export async function mintStatus() {
  const net = networkName();
  const missing = [];
  if (!mintEnabled()) missing.push("MINT_ENABLED");
  if (!env("PINATA_JWT")) missing.push("PINATA_JWT");
  if (!env("MINT_POLICY_SKEY")) missing.push("MINT_POLICY_SKEY");
  if (net === "mainnet" && env("CARDANO_ALLOW_MAINNET") !== "true") {
    missing.push("CARDANO_ALLOW_MAINNET");
  }
  const price = mintPrice();
  if (price > 0 && !env("MINT_TREASURY_ADDRESS")) missing.push("MINT_TREASURY_ADDRESS");

  let policyId = "";
  if (!missing.includes("MINT_POLICY_SKEY") && !missing.includes("CARDANO_ALLOW_MAINNET")) {
    try {
      policyId = (await policyWallet())?.policyId || "";
    } catch {
      missing.push("MINT_POLICY_SKEY");
    }
  }

  return {
    ready: missing.length === 0,
    network: net,
    mintPriceLovelace: price,
    policyId,
    missing,
    explorer:
      net === "mainnet"
        ? "https://cardanoscan.io/transaction/"
        : `https://${net}.cardanoscan.io/transaction/`,
  };
}

async function pinImage(png) {
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), "funymuny-bill.png");
  form.append("pinataMetadata", JSON.stringify({ name: "funymuny-bill" }));
  const response = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("PINATA_JWT")}` },
    body: form,
  });
  if (!response.ok) throw new Error("IPFS upload failed");
  const data = await response.json();
  if (!data.IpfsHash) throw new Error("IPFS upload failed");
  return data.IpfsHash;
}

function addressMatchesNetwork(address, net) {
  if (net === "mainnet") return address.startsWith("addr1");
  return address.startsWith("addr_test1");
}

export async function prepareMint(payload) {
  if (!mintEnabled()) {
    const error = new Error("Minting is coming soon");
    error.status = 503;
    throw error;
  }
  const status = await mintStatus();
  if (!status.ready) {
    const error = new Error("Minting is coming soon");
    error.status = 503;
    throw error;
  }

  let address = cleanText(payload.address, 200);
  if (/^[0-9a-fA-F]+$/.test(address)) {
    const { addressToBech32, deserializeAddress } = await import("@meshsdk/core-cst");
    address = addressToBech32(deserializeAddress(address));
  }
  const name = cleanText(payload.name, 28) || "WE THE PEOPLE";
  const serial = cleanText(payload.serial, 24) || "FM-000000";
  const face = cleanText(payload.face, 42) || "IN FUN WE TRUST";
  if (!addressMatchesNetwork(address, status.network)) {
    const error = new Error(
      status.network === "mainnet"
        ? "Connect a mainnet Cardano wallet"
        : "Connect a preprod Cardano wallet",
    );
    error.status = 400;
    throw error;
  }

  const image = String(payload.image || "");
  const match = image.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    const error = new Error("Bill image must be a PNG");
    error.status = 400;
    throw error;
  }
  const png = Buffer.from(match[1], "base64");
  if (png.length < 32 || png.length > MAX_IMAGE_BYTES || png.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    const error = new Error("Bill image must be a PNG");
    error.status = 400;
    throw error;
  }

  const chain = provider();
  const utxos = await chain.fetchAddressUTxOs(address);
  if (!utxos.length) {
    const error = new Error("This wallet has no spendable ADA for the network fee");
    error.status = 400;
    throw error;
  }

  const policy = await policyWallet();
  const cid = await pinImage(png);
  const imageUri = `ipfs://${cid}`;
  const suffix = Math.random().toString(16).slice(2, 8);
  const assetLabel = `FM${serial.replace(/[^A-Za-z0-9]/g, "")}${suffix}`.slice(0, 32);
  const assetNameHex = Buffer.from(assetLabel, "utf8").toString("hex");
  const nftName = `FunyMuny Bill #${serial} – ${name}`;
  const metadata = {
    [policy.policyId]: {
      [assetLabel]: {
        name: chunk64(nftName),
        image: chunk64(imageUri),
        mediaType: "image/png",
        description: chunk64("A personalized FunyMuny bill. FunyMuny is the official token of Happyworld."),
        ownerName: chunk64(name),
        serial,
        face: chunk64(face),
        happyworld: chunk64(
          "FunyMuny is the official token of Happyworld. Minting this bill does not fund Happyworld causes or donations.",
        ),
      },
    },
  };

  const tx = new MeshTxBuilder({
    fetcher: chain,
    evaluator: chain,
    verbose: false,
  });
  tx.setNetwork(status.network === "mainnet" ? "mainnet" : "preprod");
  tx.mint("1", policy.policyId, assetNameHex);
  tx.mintingScript(policy.script);
  tx.metadataValue(721, metadata);
  tx.txOut(address, [
    { unit: "lovelace", quantity: "2000000" },
    { unit: policy.policyId + assetNameHex, quantity: "1" },
  ]);
  if (status.mintPriceLovelace > 0) {
    tx.txOut(env("MINT_TREASURY_ADDRESS"), [
      { unit: "lovelace", quantity: String(status.mintPriceLovelace) },
    ]);
  }
  tx.selectUtxosFrom(utxos);
  tx.changeAddress(address);

  const { resolvePaymentKeyHash } = await import("@meshsdk/core");
  tx.requiredSignerHash(resolvePaymentKeyHash(policy.address));

  const unsigned = await tx.complete();
  const partial = await policy.wallet.signTx(unsigned, true);
  return {
    tx: partial,
    policyId: policy.policyId,
    assetName: assetLabel,
    image: imageUri,
    network: status.network,
    mintPriceLovelace: status.mintPriceLovelace,
    explorer: status.explorer,
  };
}

export async function submitMint(tx) {
  if (!mintEnabled()) {
    const error = new Error("Minting is coming soon");
    error.status = 503;
    throw error;
  }
  const status = await mintStatus();
  if (!status.ready) {
    const error = new Error("Minting is coming soon");
    error.status = 503;
    throw error;
  }
  if (!/^[0-9a-fA-F]+$/.test(tx || "") || tx.length > 32000) {
    const error = new Error("Signed transaction is invalid");
    error.status = 400;
    throw error;
  }
  const hash = await provider().submitTx(tx);
  return { hash, explorer: status.explorer + hash };
}

export async function handleMintApi(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  if (!url.pathname.startsWith("/api/mint")) return false;

  if (!mintEnabled()) {
    send(res, 404, { error: "Not found" });
    return true;
  }

  const ip = req.socket?.remoteAddress || "unknown";
  try {
    if (req.method === "GET" && url.pathname === "/api/mint/status") {
      send(res, 200, await mintStatus());
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/mint/prepare") {
      if (!rateLimit(ip)) {
        send(res, 429, { error: "Too many mint attempts. Wait a minute and try again." });
        return true;
      }
      const raw = await readBody(req, 3_500_000);
      const payload = JSON.parse(raw.toString("utf8") || "{}");
      send(res, 200, await prepareMint(payload));
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/mint/submit") {
      if (!rateLimit(ip)) {
        send(res, 429, { error: "Too many mint attempts. Wait a minute and try again." });
        return true;
      }
      const raw = await readBody(req, 40_000);
      const payload = JSON.parse(raw.toString("utf8") || "{}");
      send(res, 200, await submitMint(payload.tx));
      return true;
    }
    send(res, 404, { error: "Not found" });
    return true;
  } catch (error) {
    const status = error.status || 500;
    const message = status === 500 ? "Minting failed" : error.message;
    send(res, status, { error: message });
    return true;
  }
}
