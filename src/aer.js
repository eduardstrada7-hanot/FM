const PAYOUT_KEY = "funymuny-aer-payout";

async function api(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The Aer printer jammed.");
  return data;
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

export function mountAer({ toast, feedback }) {
  const chip = document.getElementById("aerBalance");
  const panelBalance = document.getElementById("aerPanelBalance");
  const historyEl = document.getElementById("aerHistory");
  const noteEl = document.getElementById("aerNote");
  const faucetNote = document.getElementById("faucetNote");
  const payoutEl = document.getElementById("faucetPayout");
  const accountEl = document.getElementById("accountBox");
  let state = { configured: false, balance: 0, history: [] };
  let faucet = { opensSoon: true, network: "preprod" };
  let account = { kind: "guest", auth: {} };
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

  function paintAccount() {
    if (!accountEl) return;
    if (account.kind === "account") {
      accountEl.innerHTML = `
        <p class="eyebrow">Account</p>
        <h3>Signed in</h3>
        <p class="fine">${escapeHtml(account.email || account.name || "Your ledger follows this account.")}</p>
        <button class="btn btn-ghost" id="accountLogout" type="button">Sign out</button>
      `;
      accountEl.querySelector("#accountLogout")?.addEventListener("click", async () => {
        await api("/api/auth?step=logout", { method: "POST" });
        toast("Signed out. Guest play starts fresh on this browser.");
        refresh();
      });
      return;
    }
    const google = account.auth?.google
      ? `<a class="btn btn-ghost" href="/api/auth?step=google">Continue with Google</a>`
      : `<p class="fine">Google sign-in opens after GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.</p>`;
    accountEl.innerHTML = `
      <p class="eyebrow">Guest mode</p>
      <h3>Playing as a guest</h3>
      <p class="fine">A secure cookie remembers this guest ledger. Sign in to keep Aer across devices. Guests can earn and bank Aer. Redeeming needs an account.</p>
      <form id="magicForm" class="score-form">
        <label>Email for a sign-in link
          <input id="magicEmail" type="email" maxlength="120" autocomplete="email" placeholder="you@example.com" />
        </label>
        <button class="btn btn-buy" type="submit">Email me a link</button>
      </form>
      <div class="form-actions">${google}</div>
      <p class="fine" id="magicNote"></p>
    `;
    accountEl.querySelector("#magicForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = document.getElementById("magicEmail").value.trim();
      const note = document.getElementById("magicNote");
      try {
        const data = await api("/api/auth?step=magic", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        if (data.devLink) {
          note.innerHTML = `Local dry run: <a href="${escapeHtml(data.devLink)}">open the sign-in link</a>`;
        } else {
          note.textContent = data.note || "Check your email.";
        }
      } catch (error) {
        note.textContent = error.message;
      }
    });
  }

  function paintConvert() {
    const balanceEl = document.getElementById("convertBalance");
    const fill = document.getElementById("convertFill");
    const progress = document.getElementById("convertProgress");
    const range = document.getElementById("convertRange");
    const calc = document.getElementById("convertCalc");
    const bill = document.getElementById("convertBillFm");
    const note = document.getElementById("convertFaucetNote");
    const balance = state.configured ? Math.max(0, Math.floor(Number(state.balance) || 0)) : 0;
    const unit = 1_000_000;
    if (balanceEl) balanceEl.textContent = state.configured ? `${formatAer(balance)} Aer` : "Aer ledger offline";
    const toward = balance % unit;
    if (fill) fill.style.width = `${Math.min(100, (toward / unit) * 100)}%`;
    if (progress) {
      const ready = Math.floor(balance / unit);
      progress.textContent = state.configured
        ? `${formatAer(toward)} / ${formatAer(unit)} Aer toward the next 10 FM. Ready units: ${ready}.`
        : "Progress shows when the Aer ledger is on.";
    }
    if (range) {
      range.max = String(Math.max(unit, balance));
      if (Number(range.value) > Number(range.max)) range.value = range.max;
    }
    const picked = Math.max(0, Math.floor(Number(range?.value) || 0));
    const fm = (picked / unit) * 10;
    if (calc) calc.textContent = `${formatAer(picked)} Aer = ${fm.toFixed(2)} FM`;
    if (bill) bill.textContent = `${fm.toFixed(2)} FM`;
    document.getElementById("convertBill")?.style.setProperty("--print", `${Math.min(100, (picked / unit) * 100)}%`);
    if (note) {
      note.textContent = faucet.dateOpen === false
        ? `${faucet.openLabel || "Faucet opens February 2027"}. Sign in to redeem later. Guests can still earn and bank Aer.`
        : state.configured && !state.canRedeem
          ? "Sign in to redeem. Guest Aer stays banked until then."
          : "Redeeming needs a full unit, an account, and an open faucet.";
    }
  }

  function paint() {
    const label = state.configured ? formatAer(state.balance) : "—";
    if (chip && !feedback) chip.textContent = label;
    feedback?.sync(state);
    if (panelBalance) panelBalance.textContent = state.configured ? `${label} Aer` : "Aer ledger offline";
    paintConvert();
    if (noteEl) {
      noteEl.textContent = state.configured
        ? `Today ${formatAer(state.earnedToday || 0)} / ${formatAer(state.dailyCap || 0)} Aer from play. Spin prizes bank outside that cap. Fun points only. No cash value.`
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
      } else if (state.configured && !state.canRedeem) {
        faucetNote.textContent = "Sign in to redeem. Guest Aer stays banked until then.";
      } else if (faucet.opensSoon) {
        faucetNote.textContent = `The faucet opens soon. Network: ${faucet.network || "preprod"}. Redeems queue as pending until the hot wallet keys are set.`;
      } else {
        faucetNote.textContent = `Faucet is open on ${faucet.network}. 1,000,000 Aer redeems for 10 FM, subject to limits.`;
      }
    }
    const form = document.getElementById("faucetForm");
    const button = form?.querySelector("button");
    const address = document.getElementById("faucetAddress");
    const closed = faucet.dateOpen !== true || (state.configured && !state.canRedeem);
    if (form) form.hidden = false;
    if (button) button.disabled = closed;
    if (address) address.disabled = closed;
    if (payoutEl && closed) payoutEl.hidden = true;
    if (payoutEl && !closed) payoutEl.hidden = false;
    paintAccount();
  }

  async function refresh() {
    if (refreshJob) return refreshJob;
    refreshJob = (async () => {
      try {
        const status = await api("/api/status");
        faucet = status.faucet || faucet;
        try {
          account = await api("/api/auth?step=me");
        } catch {
          account = { kind: "guest", auth: {} };
        }
        if (!status.aer) {
          state = { configured: false, balance: 0, history: [] };
          paint();
          return state;
        }
        state = await api("/api/aer");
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

  async function post(action, extra = {}, quiet = false, point) {
    if (!state.configured) await refresh();
    if (!state.configured) return null;
    const data = await api("/api/aer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    await refresh();
    if (quiet) return data;
    const gained = Math.floor(Number(data.gained) || 0);
    if (gained > 0) {
      feedback?.credited({ gained, balance: state.balance, state, point });
      if (gained >= (feedback?.bigAward || 1000)) toast(`+${formatAer(gained)} Aer`);
    } else if (data.capped) {
      feedback?.capped(data.note || "No Aer for this. A daily cap is already full.");
    }
    return data;
  }

  document.getElementById("faucetForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const address = document.getElementById("faucetAddress").value.trim();
    const button = event.currentTarget.querySelector("button");
    const idemKey = `funymuny-redeem-${state.sessionId || "guest"}-${address}`;
    if (button) button.disabled = true;
    try {
      const data = await api("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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

  document.getElementById("convertRange")?.addEventListener("input", () => paintConvert());
  api("/api/faucet?mine=1").then((data) => {
    const list = document.getElementById("convertHistory");
    if (!list) return;
    const rows = data.payouts || [];
    list.innerHTML = rows.length
      ? rows.map((row) => {
        const when = row.createdAt ? new Date(row.createdAt).toLocaleString() : "";
        const link = row.txHash && row.explorer
          ? ` <a href="${escapeHtml(row.explorer)}" target="_blank" rel="noopener noreferrer">Transaction</a>`
          : "";
        return `<li><span>${escapeHtml(row.status || "pending")} · ${escapeHtml(when)}</span><strong>${escapeHtml(String(row.fm || 10))} FM${link}</strong></li>`;
      }).join("")
      : "<li>No redemptions yet.</li>";
  }).catch(() => {});

  refresh();

  return {
    sessionId: () => state.sessionId || "",
    state: () => state,
    refresh,
    async startRound() {
      try {
        const data = await post("round-start");
        roundToken = data?.token || "";
      } catch (error) {
        roundToken = "";
        if (error?.message) toast(error.message);
      }
    },
    async finishRound(round, point) {
      for (let i = 0; i < 25 && !roundToken; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (!roundToken) return null;
      const token = roundToken;
      roundToken = "";
      try {
        return await post("round-finish", { token, ...round, localDate: round.localDate }, false, point);
      } catch (error) {
        toast(error.message);
        return null;
      }
    },
    async startQuiz(extra) {
      try {
        const data = await post("quiz-start", extra);
        quizId = data?.quizId || "";
        quizStarted = Date.now();
        return data;
      } catch (error) {
        quizId = "";
        toast(error.message);
        return null;
      }
    },
    async answerQuiz(extra) {
      if (!quizId) return null;
      try {
        return await api("/api/aer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "quiz-answer", quizId, ...extra }),
        });
      } catch (error) {
        toast(error.message);
        return null;
      }
    },
    async finishQuiz(answers, point) {
      if (!quizId) return null;
      const wait = Math.max(0, 20_000 - (Date.now() - quizStarted));
      if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
      try {
        return await post("quiz-finish", { quizId, answers }, false, point);
      } catch (error) {
        toast(error.message);
        return null;
      }
    },
    async spin() {
      try {
        return await post("spin", {}, true);
      } catch (error) {
        toast(error.message);
        return null;
      }
    },
    async print() {
      try {
        return await post("print");
      } catch {
        // Printing still works if Aer is offline.
        return null;
      }
    },
    async siteClick(extra) {
      if (!state.configured) await refresh();
      if (!state.configured) return null;
      const data = await api("/api/aer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "site-click", ...extra }),
      });
      state = { ...state, ...data, balance: data.balance ?? state.balance };
      paint();
      return data;
    },
    async heroClick(extra) {
      if (!state.configured) await refresh();
      if (!state.configured) return null;
      const data = await api("/api/aer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "hero-click", ...extra }),
      });
      state = { ...state, ...data, balance: data.balance ?? state.balance };
      paint();
      return data;
    },
    feedback,
    post,
  };
}
