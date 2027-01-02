import { blip } from "./spin-wheel.js";

export function mountArcade({ aer, toast }) {
  const flipFace = document.getElementById("flipFace");

  const flipNote = document.getElementById("flipNote");
  const stackCanvas = document.getElementById("stackCanvas");
  const stackNote = document.getElementById("stackNote");
  let flipId = "";
  let stack = null;

  async function startFlip() {
    const data = await aer.post("flip-start");
    flipId = data?.flipId || "";
    if (flipNote) flipNote.textContent = flipId ? "Call heads or tails. A miss ends the streak." : "Coin flip needs the Aer ledger.";
    if (flipFace) flipFace.textContent = "MUNY";
  }

  async function callFlip(call) {
    if (!flipId) await startFlip();
    if (!flipId) return;
    try {
      const data = await aer.post("flip", { flipId, call });
      if (flipFace) flipFace.textContent = data.face === "heads" ? "HEADS" : "TAILS";
      blip(data.win ? 640 : 160, 0.08);
      if (flipNote) {
        flipNote.textContent = data.win
          ? `Streak ${data.streak}. +${data.gained} Aer.`
          : `It was ${data.face}. Streak over.`;
      }
      if (!data.open) flipId = "";
    } catch (error) {
      toast(error.message);
    }
  }

  document.getElementById("flipHeads")?.addEventListener("click", () => callFlip("heads"));
  document.getElementById("flipTails")?.addEventListener("click", () => callFlip("tails"));
  document.getElementById("flipStart")?.addEventListener("click", startFlip);

  function drawStack() {
    if (!stackCanvas || !stack) return;
    const ctx = stackCanvas.getContext("2d");
    const w = stackCanvas.width;
    const h = stackCanvas.height;
    ctx.fillStyle = "#100c28";
    ctx.fillRect(0, 0, w, h);
    stack.rows.forEach((row, index) => {
      ctx.fillStyle = index % 2 ? "#ff7ae0" : "#3cf0ff";
      ctx.fillRect(row.left, h - 28 - index * 16, row.width, 14);
    });
    if (stack.live) {
      ctx.fillStyle = "#ffe66d";
      ctx.fillRect(stack.live.left, 24, stack.width, 14);
    }
  }

  function liveLeft(now) {
    const stacked = stack.rows.length;
    const dir = stacked % 2 === 0 ? 1 : -1;
    const speed = 90 + stacked * 8;
    const travel = now - stack.born;
    const span = 220;
    let x = dir > 0 ? 16 : 16 + span;
    x += dir * speed * (travel / 1000);
    const cycle = span * 2;
    let pos = ((x - 16) % cycle + cycle) % cycle;
    if (pos > span) pos = cycle - pos;
    return 16 + pos;
  }

  function loop(now) {
    if (!stack?.live) return;
    stack.live.left = liveLeft(now);
    drawStack();
    stack.raf = requestAnimationFrame(loop);
  }

  async function startStackGame() {
    const data = await aer.post("stack-start");
    if (!data?.stackId) {
      if (stackNote) stackNote.textContent = "Stack the MUNY needs the Aer ledger.";
      return;
    }
    stack = {
      id: data.stackId,
      width: data.block || 168,
      rows: [{ left: 40, width: data.block || 168 }],
      drops: [],
      live: { left: 16 },
      born: performance.now(),
      raf: 0,
    };
    if (stackNote) stackNote.textContent = "Tap or press the button when the bill lines up.";
    cancelAnimationFrame(stack.raf);
    stack.raf = requestAnimationFrame(loop);
  }

  async function dropStack() {
    if (!stack?.live) return;
    const travel = performance.now() - stack.born;
    const left = liveLeft(performance.now());
    const prev = stack.rows[stack.rows.length - 1];
    const overlapLeft = Math.max(prev.left, left);
    const overlapRight = Math.min(prev.left + prev.width, left + stack.width);
    const overlap = overlapRight - overlapLeft;
    stack.drops.push(Math.round(travel));
    blip(overlap >= 18 ? 480 : 140, 0.05);
    if (overlap < 18 || stack.rows.length >= 24) {
      cancelAnimationFrame(stack.raf);
      stack.live = null;
      drawStack();
      try {
        const data = await aer.post("stack-finish", { stackId: stack.id, drops: stack.drops });
        if (stackNote) stackNote.textContent = `Stacked ${data.stacked}. Score = ${data.aer} Aer. Credited ${data.gained}.`;
      } catch (error) {
        toast(error.message);
      }
      return;
    }
    stack.rows.push({ left: overlapLeft, width: overlap });
    stack.width = overlap;
    stack.born = performance.now();
    if (stackNote) stackNote.textContent = `Height ${stack.rows.length - 1}. Keep stacking.`;
  }

  document.getElementById("stackStart")?.addEventListener("click", startStackGame);
  document.getElementById("stackDrop")?.addEventListener("click", dropStack);
  stackCanvas?.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    dropStack();
  });
}
