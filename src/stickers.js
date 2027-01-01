const STICKERS = [
  { id: "brrr", line: "BRRR", sub: "PRINTER GO" },
  { id: "muny", line: "MUNY", sub: "FUNNY MONEY" },
  { id: "fm", line: "$FM", sub: "FUNYMUNY" },
  { id: "world", line: "WORLD", sub: "SERIOUS MISSION" },
  { id: "dyor", line: "DYOR", sub: "NOT ADVICE" },
  { id: "fresh", line: "FRESH", sub: "BLOCK PARTY" },
];

function drawSticker(canvas, logo, spec) {
  const size = 640;
  canvas.width = size;
  canvas.height = 760;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, canvas.height);

  ctx.fillStyle = "#07061a";
  ctx.fillRect(0, 0, size, canvas.height);

  if (logo) ctx.drawImage(logo, 28, 28, 584, 584);

  ctx.lineWidth = 18;
  ctx.strokeStyle = "#ffffff";
  ctx.strokeRect(28, 28, 584, 584);
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#ff4fd8";
  ctx.strokeRect(16, 16, 608, 608);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "800 72px 'Bricolage Grotesque', sans-serif";
  ctx.fillText(spec.line, size / 2, 680);
  ctx.font = "600 26px 'IBM Plex Mono', monospace";
  ctx.fillText(spec.sub, size / 2, 722);
}

export function mountStickers(grid, logo, { onDownload, shareHref }) {
  grid.innerHTML = "";
  STICKERS.forEach((spec) => {
    const card = document.createElement("article");
    card.className = "sticker-card tilt";
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 760;
    canvas.setAttribute("aria-label", `${spec.line} sticker`);
    drawSticker(canvas, logo, spec);

    const actions = document.createElement("div");
    actions.className = "sticker-actions";

    const download = document.createElement("button");
    download.type = "button";
    download.className = "btn btn-small";
    download.textContent = "Download";
    download.addEventListener("click", () => onDownload(canvas, `funymuny-${spec.id}.png`));

    const share = document.createElement("a");
    share.className = "btn btn-small btn-ghost";
    share.href = shareHref(`FunyMuny sticker: ${spec.line}. $FM is funny money with a serious mission.`);
    share.target = "_blank";
    share.rel = "noopener noreferrer";
    share.textContent = "Share on X";

    actions.append(download, share);
    card.append(canvas, actions);
    grid.append(card);
  });
}
