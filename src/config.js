/**
 * FunyMuny site config.
 *
 * ASSET_ID is the full Cardano asset id (policy id + asset name).
 * It was read from the official Solada coin page. If you clear it,
 * the copy button copies the Solada coin link instead.
 *
 * Community and contact links are placeholders. Paste full https URLs
 * or a mailto: link when they exist. Leave a value empty to keep the
 * on-page "coming soon" state.
 */
export const CONFIG = {
  name: "FunyMuny",
  ticker: "FM",
  tagline: "Federally reserved and printed MUNY.",
  mission: "Funny money with a serious mission.",
  buyUrl: "https://www.solada.fun/coin/fm-2",
  launchpadUrl: "https://www.solada.fun",
  happyworldUrl: "https://happyworldzce.vercel.app",
  happyworldLine: "The official token of Happyworld",

  // Clearly marked asset id. Full id from https://www.solada.fun/coin/fm-2
  ASSET_ID: "100d682bcbf0817ff8670f6ed36a3a3560c0ddd6b773bb4822090a210014df10464d",
  ASSET_ID_SHORT: "100d68…10464d",
  POLICY_ID: "100d682bcbf0817ff8670f6ed36a3a3560c0ddd6b773bb4822090a21",

  // Launchpad graduation rule, not a live balance. Live progress is on Solada.
  graduationGoalLabel: "36.0K NIGHT",

  // NFT mint UI and wallet connect stay off until this is flipped back on.
  MINT_ENABLED: false,

  // Get involved: shops, volunteers, artists. Empty = placeholder, no backend.
  CONTACT_URL: "",

  community: {
    x: "",
    discord: "",
    telegram: "",
  },
};

export function copyValue() {
  const id = (CONFIG.ASSET_ID || "").trim();
  return id || CONFIG.buyUrl;
}

export function copyLabel() {
  const id = (CONFIG.ASSET_ID || "").trim();
  return id ? "Copy asset id" : "Copy Solada link";
}

export function contactHref() {
  return (CONFIG.CONTACT_URL || "").trim();
}
