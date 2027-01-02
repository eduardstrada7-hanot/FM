const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function polymod(values) {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const value of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i += 1) {
      if ((top >> i) & 1) chk ^= generators[i];
    }
  }
  return chk;
}

function hrpExpand(hrp) {
  const out = [];
  for (const char of hrp) out.push(char.charCodeAt(0) >> 5);
  out.push(0);
  for (const char of hrp) out.push(char.charCodeAt(0) & 31);
  return out;
}

function convertBits(data, from, to) {
  let acc = 0;
  let bits = 0;
  const out = [];
  const max = (1 << to) - 1;
  for (const value of data) {
    acc = (acc << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & max);
    }
  }
  if (bits >= from || ((acc << (to - bits)) & max)) return null;
  return out;
}

export function decodeBech32(address) {
  const raw = String(address || "").trim();
  if (raw.length < 8 || raw.length > 120) return null;
  if (raw !== raw.toLowerCase() && raw !== raw.toUpperCase()) return null;
  const text = raw.toLowerCase();
  const pos = text.lastIndexOf("1");
  if (pos < 1 || pos + 7 > text.length) return null;
  const hrp = text.slice(0, pos);
  const data = [];
  for (const char of text.slice(pos + 1)) {
    const idx = CHARSET.indexOf(char);
    if (idx < 0) return null;
    data.push(idx);
  }
  if (polymod([...hrpExpand(hrp), ...data]) !== 1) return null;
  const payload = convertBits(data.slice(0, -6), 5, 8);
  if (!payload) return null;
  return { hrp, payload };
}

export function inspectAddress(address) {
  const decoded = decodeBech32(address);
  if (!decoded) return { ok: false, error: "That address is not valid bech32." };
  if (decoded.hrp !== "addr" && decoded.hrp !== "addr_test") {
    return { ok: false, error: "Use a payment address that starts with addr1 or addr_test1." };
  }
  const header = decoded.payload[0];
  const type = header >> 4;
  const network = header & 0x0f;
  if (type > 7) return { ok: false, error: "Use a Shelley payment address." };
  const expected = type === 6 || type === 7 ? 29 : 57;
  if (decoded.payload.length !== expected) return { ok: false, error: "That payment address has the wrong length." };
  if (decoded.hrp === "addr" && network !== 1) return { ok: false, error: "That mainnet address has the wrong network tag." };
  if (decoded.hrp === "addr_test" && network !== 0) return { ok: false, error: "That testnet address has the wrong network tag." };
  return {
    ok: true,
    hrp: decoded.hrp,
    network: decoded.hrp === "addr" ? "mainnet" : "testnet",
    address: String(address).trim().toLowerCase(),
  };
}

export function addressMatchesNetwork(address, networkName) {
  const info = inspectAddress(address);
  if (!info.ok) return info;
  const wantsMainnet = networkName === "mainnet";
  if (wantsMainnet && info.network !== "mainnet") {
    return { ok: false, error: "This faucet is on mainnet. Use an addr1 address." };
  }
  if (!wantsMainnet && info.network !== "testnet") {
    return { ok: false, error: "This faucet is on preprod. Use an addr_test1 address." };
  }
  return info;
}
