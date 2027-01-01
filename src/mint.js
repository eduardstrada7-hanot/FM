function walletEntries() {
  const cardano = window.cardano || {};
  return Object.keys(cardano)
    .filter((key) => cardano[key] && typeof cardano[key].enable === "function")
    .map((key) => ({
      key,
      name: cardano[key].name || key,
    }));
}

function canvasPng(canvas) {
  return canvas.toDataURL("image/png");
}

export function bindMint({ canvas, getBill, toast }) {
  const statusEl = document.getElementById("mintStatus");
  const resultEl = document.getElementById("mintResult");
  const button = document.getElementById("mintBill");
  const select = document.getElementById("walletSelect");
  if (!statusEl || !button || !select) return;

  let status = { ready: false, network: "preprod", mintPriceLovelace: 0 };

  function fillWallets() {
    const wallets = walletEntries();
    select.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = wallets.length ? "Choose a Cardano wallet" : "No CIP-30 wallet found";
    select.append(placeholder);
    wallets.forEach((wallet) => {
      const option = document.createElement("option");
      option.value = wallet.key;
      option.textContent = wallet.name;
      select.append(option);
    });
    select.disabled = !status.ready || wallets.length === 0;
  }

  async function refresh() {
    try {
      const response = await fetch("/api/mint/status");
      if (!response.ok) throw new Error("status");
      status = await response.json();
    } catch {
      status = { ready: false, network: "preprod", mintPriceLovelace: 0 };
    }
    if (!status.ready) {
      button.disabled = true;
      button.textContent = "Mint as NFT — coming soon";
      statusEl.textContent =
        "Minting is coming soon. The policy key and IPFS pin stay on the server, and download or share still works without a wallet.";
      fillWallets();
      return;
    }
    button.disabled = false;
    button.textContent = "Mint as NFT";
    const price = status.mintPriceLovelace
      ? ` Mint price: ${(status.mintPriceLovelace / 1_000_000).toFixed(2)} ADA.`
      : " Mint price: 0 ADA.";
    statusEl.textContent = `Ready on Cardano ${status.network}. Your wallet pays the network fee.${price} A wallet is only needed to mint.`;
    fillWallets();
  }

  button.addEventListener("click", async () => {
    resultEl.textContent = "";
    if (!status.ready) return;
    const walletKey = select.value;
    if (!walletKey || !window.cardano?.[walletKey]) {
      toast("Choose a Cardano wallet to mint");
      return;
    }
    button.disabled = true;
    button.textContent = "Minting…";
    try {
      const api = await window.cardano[walletKey].enable();
      const networkId = await api.getNetworkId();
      const wantsMainnet = status.network === "mainnet";
      if ((wantsMainnet && networkId !== 1) || (!wantsMainnet && networkId !== 0)) {
        throw new Error(`Switch the wallet to ${status.network}`);
      }
      const address = await api.getChangeAddress();
      const bill = getBill();
      const prepared = await fetch("/api/mint/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          name: bill.name,
          face: bill.face,
          serial: bill.serial,
          image: canvasPng(canvas),
        }),
      }).then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not prepare the mint");
        return data;
      });
      const signed = await api.signTx(prepared.tx, true);
      let hash = "";
      try {
        hash = await api.submitTx(signed);
      } catch {
        const submitted = await fetch("/api/mint/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tx: signed }),
        }).then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Submit failed");
          return data;
        });
        hash = submitted.hash;
      }
      const href = `${prepared.explorer}${hash}`;
      resultEl.innerHTML = "";
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `Minted ${prepared.assetName}. View the transaction`;
      resultEl.append(link);
      toast("Bill minted");
    } catch (error) {
      resultEl.textContent = error.message || "Mint cancelled";
      toast("Mint did not finish");
    } finally {
      button.disabled = !status.ready;
      button.textContent = status.ready ? "Mint as NFT" : "Mint as NFT — coming soon";
    }
  });

  refresh();
}
