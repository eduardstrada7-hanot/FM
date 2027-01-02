const SESSION_KEY = "funymuny-aer-session";
const PAYOUT_KEY = "funymuny-aer-payout";

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The Aer printer jammed.");
  return data;
}

function sessionId() {
  return localStorage.getItem(SESSION_KEY) || "";
}

function saveSession(id) {
  if (id) localStorage.setItem(SESSION_KEY, id);
}

function formatAer(value) {
  return new Intl.NumberFormat("en-US").format(Math.max(0, Math.floor(Number(value) || 0)));
}

function formatDelta(value) {
  const amount = Math.floor(Number(value) || 0);
  const label = new Intl.NumberFormat("en-US").format(Math.abs(amount));
  return amount > 0 ? `+${label}` : amount < 0 ? `−${label}` : "0";
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

export function mountAer({ toast }) {
  const chip = document.getElementById("aerBalance");
  const panelBalance = document.getElementById("aerPanelBalance");
  const historyEl = document.getElementById("aerHistory");
  const noteEl = document.getElementById("aerNote");
  const faucetNote = document.getElementById("faucetNote");
  const payoutEl = document.getElementById("faucetPayout");
  let state = { configured: false, balance: 0, history: [] };
  let faucet = { opensSoon: true, network: "preprod" };
  let roundToken = "";
  let quizId = "";
  let quizStarted = 0;
  let refreshJob = null;

  function paintPayout(payout) {
    if (!payoutEl || !payout) return;
    if (payout.txHash) {
      const href = escapeHtml(payout.explorer);
      const hash = escapeHtml(payout.txHash);
      payoutEl.innerHTML = `Sent. <a href="${href}" target="_blank" rel="noopener noreferrer">Cardanoscan ${hash}</a>`;
      return;
    }
    payoutEl.textContent = payout.note || "Redeem queued. The faucet opens soon.";
  }

  function paint() {
    const label = state.configured ? formatAer(state.balance) : "—";
    if (chip) chip.textContent = label;
    if (panelBalance) panelBalance.textContent = state.configured ? `${label} Aer` : "Aer ledger offline";
    if (noteEl) {
      noteEl.textContent = state.configured
        ? `Today ${formatAer(state.earnedToday || 0)} / ${formatAer(state.dailyCap || 0)} Aer. Fun points only. No cash value.`
        : "Aer credits only after the server ledger keys are set. The browser cannot mint Aer on its own.";
    }
    if (historyEl) {
      const rows = state.history || [];
      historyEl.innerHTML = rows.length
        ? rows.map((row) => `<li><span>${escapeHtml(row.reason)}</span><strong>${formatDelta(row.delta)}</strong></li>`).join("")
        : "<li>No Aer yet. Play a round, print a bill, or finish the quiz.</li>";
    }
    if (faucetNote) {
      if (faucet.dateOpen === false) {
        faucetNote.textContent = `${faucet.openLabel || "Faucet opens February 2027"}. Aer can still be earned and banked.`;
      } else if (faucet.opensSoon) {
        faucetNote.textContent = `The faucet opens soon. Network: ${faucet.network || "preprod"}. Redeems queue as pending until the hot wallet keys are set.`;
      } else {
        faucetNote.textContent = `Faucet is open on ${faucet.network}. 1,000,000 Aer redeems for 10 FM, subject to limits.`;
      }
    }
    const form = document.getElementById("faucetForm");
    const button = form?.querySelector("button");
    const closed = faucet.dateOpen !== true;
    if (form) form.hidden = closed;
    if (button) button.disabled = closed;
    if (payoutEl && closed && !localStorage.getItem(PAYOUT_KEY)) {
      payoutEl.textContent = faucet.openLabel || "Faucet opens February 2027";
    }
  }

  async function refresh() {
    if (refreshJob) return refreshJob;
    refreshJob = (async () => {
      try {
        const status = await api("/api/status");
        faucet = status.faucet || faucet;
        if (!status.aer) {
          state = { configured: false, balance: 0, history: [] };
          paint();
          return state;
        }
        let id = sessionId();
        if (!id) {
          const created = await api("/api/aer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "session" }),
          });
          id = created.sessionId;
          saveSession(id);
        }
        let next = await api(`/api/aer?sessionId=${encodeURIComponent(id)}`);
        if (next.missing) {
          localStorage.removeItem(SESSION_KEY);
          const created = await api("/api/aer", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "session" }),
          });
          saveSession(created.sessionId);
          next = await api(`/api/aer?sessionId=${encodeURIComponent(created.sessionId)}`);
        }
        state = next;
        paint();
        try {
          paintPayout(JSON.parse(localStorage.getItem(PAYOUT_KEY) || "null"));
        } catch {
          // A bad saved payout note can be ignored.
        }
        return state;
      } catch (error) {
        state = { configured: false, balance: 0, history: [] };
        paint();
        if (noteEl && error?.message) noteEl.textContent = error.message;
        return state;
      } finally {
        refreshJob = null;
      }
    })();
    return refreshJob;
  }

  async function post(action, extra = {}) {
    if (!state.configured) await refresh();
    if (!state.configured || !sessionId()) return null;
    const data = await api("/api/aer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, sessionId: sessionId(), ...extra }),
    });
    await refresh();
    if (data.gained) toast(`+${formatAer(data.gained)} Aer`);
    return data;
  }

  document.getElementById("faucetForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const address = document.getElementById("faucetAddress").value.trim();
    const button = event.currentTarget.querySelector("button");
    const idemKey = `funymuny-redeem-${sessionId()}-${address}`;
    if (button) button.disabled = true;
    try {
      const data = await api("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId(),
          address,
          idempotencyKey: idemKey.slice(0, 180),
        }),
      });
      const payout = data.payout || {};
      localStorage.setItem(PAYOUT_KEY, JSON.stringify(payout));
      paintPayout(payout);
      toast(payout.status === "paid" ? "FM sent." : "Redeem saved.");
      refresh();
    } catch (error) {
      if (payoutEl) payoutEl.textContent = error.message;
      toast(error.message);
    } finally {
      if (button) button.disabled = false;
    }
  });

  refresh();

  return {
    sessionId,
    refresh,
    async startRound() {
      try {
        const data = await post("round-start");
        roundToken = data?.token || "";
      } catch {
        roundToken = "";
      }
    },
    async finishRound(round) {
      for (let i = 0; i < 25 && !roundToken; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (!roundToken) return;
      const token = roundToken;
      roundToken = "";
      try {
        await post("round-finish", { token, ...round, localDate: round.localDate });
      } catch (error) {
        toast(error.message);
      }
    },
    async startQuiz() {
      try {
        const data = await post("quiz-start");
        quizId = data?.quizId || "";
        quizStarted = Date.now();
        return data?.questions || null;
      } catch {
        quizId = "";
        return null;
      }
    },
    async finishQuiz(answers) {
      if (!quizId) return null;
      const wait = Math.max(0, 20_000 - (Date.now() - quizStarted));
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      try {
        return await post("quiz-finish", { quizId, answers });
      } catch (error) {
        toast(error.message);
        return null;
      }
    },
    async spin() {
      try {
        return await post("spin");
      } catch {
        return null;
      }
    },
    async print() {
      try {
        await post("print");
      } catch {
        // Printing still works if Aer is offline.
      }
    },
  };
}
