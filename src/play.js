import { INK_PRESETS, STAMP_CHOICES } from "./bill.js";
import { isMuted, mountSpinWheel, setMuted } from "./spin-wheel.js";

const UNLOCK_KEY = "funymuny-unlocks";
const DAILY_KEY = "funymuny-daily";
const SPIN_KEY = "funymuny-spin";
const ACH_KEY = "funymuny-achievements";
const STATS_KEY = "funymuny-stats";
const LOCAL_SCORES = "funymuny-local-scores";
const LOCAL_GALLERY = "funymuny-local-gallery";
const CLIENT_KEY = "funymuny-client";
const NICK_KEY = "funymuny-nick";

const PAPERS = ["crisp", "aged", "crumpled", "burnt", "foil", "glitch"];
const BORDERS = ["classic", "ornate", "ticket", "deco"];
const GUILLOCHE = ["wave", "spiro", "lattice", "rings"];

const CHALLENGES = [
  { id: "gold", stat: "gold", target: 6, label: "Catch 6 golden bills" },
  { id: "catch", stat: "caught", target: 25, label: "Catch 25 bills" },
  { id: "score", stat: "score", target: 400, label: "Score 400 fun points" },
  { id: "combo", stat: "combo", target: 4, label: "Reach combo x4" },
  { id: "power", stat: "power", target: 3, label: "Grab 3 power-ups" },
  { id: "gold8", stat: "gold", target: 8, label: "Catch 8 golden bills" },
];

const SPIN_PRIZES = [
  { id: "ink:midnight", label: "Midnight press ink" },
  { id: "ink:candy", label: "Candy foil ink" },
  { id: "stamp:brrr", label: "BRRR stamp" },
  { id: "stamp:streak", label: "On a streak stamp" },
  { id: "stamp:fresh", label: "Fresh ink stamp" },
  { id: "graffiti:chrome", label: "Chrome tag" },
  { id: "graffiti:goldtag", label: "Gold marker" },
  { id: "cheer", label: "A loud printer cheer" },
];

const QUIZ = [
  {
    q: "In old money slang, what did “breaking a bill” usually mean?",
    choices: ["Setting it on fire", "Making change", "Framing it", "Mailing it to the moon"],
    answer: 1,
  },
  {
    q: "A “bank holiday” originally meant the bank was…",
    choices: ["Throwing a parade", "Closed", "Giving away hats", "Printing jokes"],
    answer: 1,
  },
  {
    q: "What does HODL poke fun at?",
    choices: ["A typo that became a lifestyle", "A type of sandwich", "A printer jam", "A quiet library"],
    answer: 0,
  },
  {
    q: "“Paper hands” is a joke about someone who…",
    choices: ["Folds origami", "Sells at the first wobble", "Prints newspapers", "Wears gloves"],
    answer: 1,
  },
  {
    q: "Before coins, some places used which of these as money?",
    choices: ["Only glitter", "Shells, salt, or metal scraps", "Wi-Fi passwords", "Signed selfies"],
    answer: 1,
  },
  {
    q: "DYOR is a reminder to…",
    choices: ["Do your own research", "Dance on your roof", "Draw your own rocket", "Delete your old receipts"],
    answer: 0,
  },
  {
    q: "A “whale” in market slang is…",
    choices: ["A very large holder", "A boat that prints cash", "A type of wallet zipper", "A rainy Tuesday"],
    answer: 0,
  },
  {
    q: "Why do some bills have tiny serial numbers?",
    choices: ["To tell copies apart", "To hide a pizza recipe", "To count the clouds", "To name the printer’s cat"],
    answer: 0,
  },
  {
    q: "FOMO is the feeling that…",
    choices: ["The soup is cold", "You might miss the exciting thing", "Your shoes are famous", "The printer needs a nap"],
    answer: 1,
  },
];

const RESULTS = [
  { min: 0, title: "Paper Hands Poet", line: "You felt the vibe, wrote a little verse, and did not pretend it was a trading plan." },
  { min: 4, title: "Corner Store Philosopher", line: "You know the slang, you know the history, and you still check the receipt." },
  { min: 6, title: "DYOR Librarian", line: "You read the boring bits. The printer salutes you and offers no hot tips." },
  { min: 8, title: "Diamond Hands Degen", line: "You caught nearly every joke. Still not advice, still not a vault, still a loud little score." },
  { min: 9, title: "MUNY Press Prophet", line: "Perfect sheet. The press printed a wink and then went back to being a toy." },
];

const BADGES = [
  { id: "catch100", label: "Bill vacuum", hint: "Catch 100 bills" },
  { id: "print10", label: "Night shift", hint: "Print 10 bills" },
  { id: "streak7", label: "Week of noise", hint: "Keep a 7-day streak" },
  { id: "quiz", label: "Quiz kid", hint: "Finish the MUNY quiz" },
  { id: "spin", label: "First spin", hint: "Spin the printer once" },
  { id: "post", label: "Wall debut", hint: "Post a bill to the gallery" },
];

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode can block storage. The toy still works for this visit.
  }
}

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function yesterday() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return localDate(date);
}

function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function clientId() {
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

function nickname() {
  return localStorage.getItem(NICK_KEY) || "";
}

const BLOCKED = [
  "fuck", "shit", "bitch", "asshole", "bastard", "dick", "piss", "cunt", "slut", "whore",
  "nigger", "nigga", "faggot", "retard", "rape", "porn", "sex", "nazi", "hitler",
];

function hasProfanity(value) {
  const text = String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
  return BLOCKED.some((word) => text.split(" ").includes(word) || text.includes(word));
}

function validNick(value) {
  const nickname = String(value || "").trim();
  return /^[A-Za-z0-9][A-Za-z0-9 _-]{1,15}$/.test(nickname) && !hasProfanity(nickname);
}

function saveNick(value) {
  localStorage.setItem(NICK_KEY, value);
}

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => ({}));
  if (response.status === 404) throw new Error("local");
  if (!response.ok) throw new Error(data.error || "The printer jammed.");
  return data;
}

export function mountPlay({ bill, toast, shareHref, reducedMotion, aer }) {
  const root = document.getElementById("play");
  if (!root || !bill) return;

  const daily = dailyDrop();
  let configured = false;
  let quizIndex = 0;
  let quizScore = 0;
  let lastRound = null;

  function stats() {
    return readJson(STATS_KEY, { caught: 0, printed: 0, posted: 0 });
  }

  function saveStats(next) {
    writeJson(STATS_KEY, next);
  }

  function unlocks() {
    return new Set(readJson(UNLOCK_KEY, []));
  }

  function grant(id) {
    const set = unlocks();
    if (set.has(id)) return false;
    set.add(id);
    writeJson(UNLOCK_KEY, [...set]);
    bill.refreshCosmetics();
    return true;
  }

  function badges() {
    return new Set(readJson(ACH_KEY, []));
  }

  function award(id) {
    const set = badges();
    if (set.has(id)) return;
    set.add(id);
    writeJson(ACH_KEY, [...set]);
    const badge = BADGES.find((item) => item.id === id);
    toast(`Trophy unlocked: ${badge?.label || id}`);
    paintTrophies();
  }

  function checkBadges() {
    const current = stats();
    const dailyState = readJson(DAILY_KEY, {});
    if (current.caught >= 100) award("catch100");
    if (current.printed >= 10) award("print10");
    if ((dailyState.streak || 0) >= 7) award("streak7");
    if (current.posted >= 1) award("post");
  }

  function dailyState() {
    const today = localDate();
    const saved = readJson(DAILY_KEY, {});
    if (saved.date !== today) {
      return {
        date: today,
        progress: { gold: 0, caught: 0, score: 0, combo: 0, power: 0 },
        done: false,
        streak: saved.lastDone === yesterday() ? saved.streak || 0 : 0,
        lastDone: saved.lastDone || "",
      };
    }
    return saved;
  }

  function noteDaily(partial) {
    const state = dailyState();
    state.progress.gold += partial.gold || 0;
    state.progress.caught += partial.caught || 0;
    state.progress.power += partial.power || 0;
    state.progress.score = Math.max(state.progress.score, partial.score || 0);
    state.progress.combo = Math.max(state.progress.combo, partial.combo || 0);
    const value = state.progress[daily.challenge.stat] || 0;
    if (!state.done && value >= daily.challenge.target) {
      state.done = true;
      state.streak = state.lastDone === yesterday() ? (state.streak || 0) + 1 : 1;
      state.lastDone = state.date;
      toast(`Daily drop done. Streak ${state.streak}.`);
    }
    writeJson(DAILY_KEY, state);
    paintDaily();
    checkBadges();
  }

  function paintDaily() {
    const state = dailyState();
    const value = Math.min(daily.challenge.target, state.progress[daily.challenge.stat] || 0);
    document.getElementById("dailyDate").textContent = daily.date;
    document.getElementById("dailyPreset").textContent = daily.presetLabel;
    document.getElementById("dailyChallenge").textContent = daily.challenge.label;
    document.getElementById("dailyProgress").textContent = state.done
      ? "Done for today. The printer is smug."
      : `${value} / ${daily.challenge.target}`;
    document.getElementById("dailyStreak").textContent = String(state.streak || 0);
  }

  function paintTrophies() {
    const owned = badges();
    document.getElementById("trophyCase").innerHTML = BADGES.map((badge) => `
      <article class="trophy ${owned.has(badge.id) ? "won" : ""}">
        <strong>${badge.label}</strong>
        <span>${owned.has(badge.id) ? "Unlocked" : badge.hint}</span>
      </article>
    `).join("");
  }

  function paintScores(rows, localOnly) {
    const list = document.getElementById("scoreList");
    document.getElementById("scoreNote").textContent = localOnly
      ? "Your best scores in this browser. The weekly public board wakes up after Eddie adds the Vercel keys."
      : "This week’s top scores. Bragging rights only. No token prizes.";
    if (!rows.length) {
      list.innerHTML = "<li>No scores yet. Catch some MUNY and sign the sheet.</li>";
      return;
    }
    list.innerHTML = rows.map((row, index) => `<li><span>${index + 1}. ${escapeHtml(row.nickname)}</span><strong>${row.score}</strong></li>`).join("");
  }

  function localScores() {
    return readJson(LOCAL_SCORES, []).sort((a, b) => b.score - a.score).slice(0, 10);
  }

  async function refreshScores() {
    try {
      const data = await api("/api/scores");
      configured = Boolean(data.configured);
      if (!configured) {
        paintScores(localScores(), true);
        return;
      }
      paintScores(data.scores || [], false);
    } catch {
      paintScores(localScores(), true);
    }
  }

  function localGallery() {
    return readJson(LOCAL_GALLERY, []);
  }

  let contestCloseAt = 0;
  let contestTimer = 0;

  function formatCountdown(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return `${days}d ${hours}h ${minutes}m ${seconds}s`;
  }

  function paintContest(contest, localOnly) {
    const clock = document.getElementById("contestClock");
    const winners = document.getElementById("contestWinners");
    const archive = document.getElementById("contestArchive");
    if (!clock || !winners || !archive) return;
    if (localOnly || !contest?.configured) {
      clock.textContent = "The weekly contest clock starts when the wall keys are set.";
      winners.innerHTML = "";
      archive.innerHTML = "";
      return;
    }
    contestCloseAt = Number(contest.closesAt) || 0;
    const tick = () => {
      clock.textContent = contest.enabled === false
        ? "Contest payouts are paused. Votes still show on the wall."
        : `Voting closes in ${formatCountdown(contestCloseAt - Date.now())}. Close is Sunday 8:00 PM New York time.`;
    };
    tick();
    if (!contestTimer) contestTimer = window.setInterval(tick, 1000);
    const card = (item, place) => `
      <article class="contest-card">
        <img src="${item.thumb}" alt="Winning bill by ${escapeHtml(item.nickname)}" />
        <p><strong>${place ? `${place}. ` : ""}${escapeHtml(item.nickname)}</strong><br />${item.net || 0} net votes · ${(item.prize || 0).toLocaleString()} Aer</p>
      </article>`;
    winners.innerHTML = `<h3>This week’s winners</h3>${
      contest.winners?.length
        ? `<p class="fine">Week ${escapeHtml(contest.winnersWeek || "")}</p>${contest.winners.map((item) => card(item, item.place)).join("")}`
        : "<p class=\"fine\">Winners appear here after Sunday’s close.</p>"
    }`;
    const past = (contest.archive || []).filter((week) => week.winners?.length);
    archive.innerHTML = `<h3>Winners archive</h3><p class="fine">Winner names, vote counts, and thumbnails stay here after a bill leaves the 45-day wall.</p>${
      past.length
        ? past.map((week) => `<div><p class="fine">Week ${escapeHtml(week.weekId)}</p>${week.winners.map((item) => card(item, item.place)).join("")}</div>`).join("")
        : "<p class=\"fine\">Past winners will land here.</p>"
    }`;
  }

  const wall = { sort: "new", scope: "all", cursor: "", bills: [], hasMore: false, loading: false };

  function daysLeftLabel(item) {
    let days = Number(item.daysLeft);
    if (!Number.isFinite(days)) {
      const at = Number(item.at) || 0;
      days = at ? Math.max(0, Math.ceil((at + 45 * 86400000 - Date.now()) / 86400000)) : NaN;
    }
    if (!Number.isFinite(days)) return "Bills stay on the wall for 45 days";
    if (days <= 0) return "Expires today";
    if (days === 1) return "1 day left";
    return `${days} days left`;
  }

  function paintMigrate(localOnly) {
    const box = document.getElementById("galleryMigrate");
    if (!box) return;
    const pending = localGallery().filter((item) => String(item.id || "").startsWith("local-"));
    if (localOnly || !pending.length) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    box.hidden = false;
    box.innerHTML = `<p>This browser still has ${pending.length} bill${pending.length === 1 ? "" : "s"} that never reached the public wall.</p>
      <div class="form-actions">
        <button class="btn btn-buy" type="button" id="migrateBills">Post them to the wall</button>
        <button class="btn btn-ghost" type="button" id="keepLocalBills">Keep them here</button>
      </div>`;
    box.querySelector("#keepLocalBills")?.addEventListener("click", () => {
      writeJson(LOCAL_GALLERY, []);
      paintMigrate(false);
      toast("Those browser-only bills stay off the public wall.");
    });
    box.querySelector("#migrateBills")?.addEventListener("click", () => migrateLocalBills(pending));
  }

  async function migrateLocalBills(pending) {
    const nick = (document.getElementById("galleryNick").value || nickname() || "Printer pal").trim();
    let posted = 0;
    for (const item of pending.slice(0, 4)) {
      try {
        await api("/api/gallery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nickname: item.nickname || nick, settings: item.settings, thumb: item.thumb, clientId: clientId() }),
        });
        posted += 1;
        writeJson(LOCAL_GALLERY, localGallery().filter((row) => row.id !== item.id));
      } catch (error) {
        toast(error.message);
        break;
      }
    }
    if (posted) toast(posted === 1 ? "Posted 1 browser bill to the public wall." : `Posted ${posted} browser bills to the public wall.`);
    refreshGallery();
  }

  function bindGalleryCards(bills, localOnly) {
    const grid = document.getElementById("galleryGrid");
    grid.querySelectorAll(".gallery-card").forEach((card) => {
      if (card.dataset.bound === "1") return;
      card.dataset.bound = "1";
      const item = bills.find((billItem) => billItem.id === card.dataset.id);
      if (!item) return;
      card.querySelector("[data-remix]")?.addEventListener("click", () => {
        bill.applyDesign(item.settings);
        document.getElementById("print").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
        toast("Loaded that bill into the maker. Photos stay behind.");
      });
      card.querySelector("[data-up]")?.addEventListener("click", () => voteBill(item, "up", localOnly));
      card.querySelector("[data-down]")?.addEventListener("click", () => voteBill(item, "down", localOnly));
      card.querySelector("[data-report]")?.addEventListener("click", () => reportBill(item, localOnly));
      card.querySelector("[data-hide]")?.addEventListener("click", () => hideBill(item, localOnly));
    });
  }

  function galleryCardHtml(item, localOnly) {
    const share = localOnly ? "" : `<a class="btn btn-small btn-ghost" href="/bill/${escapeHtml(item.id)}">Share</a>`;
    return `
      <article class="gallery-card" data-id="${escapeHtml(item.id)}">
        <img src="${item.thumb}" alt="Bill by ${escapeHtml(item.nickname)}" loading="lazy" decoding="async" />
        <p><strong>${escapeHtml(item.nickname)}</strong> · ${item.net ?? item.likes ?? 0} net · ${item.up || 0} up / ${item.down || 0} down${item.underReview ? " · under review" : ""}</p>
        <p class="fine days-left">${escapeHtml(daysLeftLabel(item))}</p>
        <div class="form-actions vote-row">
          <button class="btn btn-small${item.mine === "up" ? " on" : ""}" type="button" data-up>Upvote</button>
          <button class="btn btn-small btn-ghost${item.mine === "down" ? " on" : ""}" type="button" data-down>Downvote</button>
          <button class="btn btn-small btn-ghost" type="button" data-remix>Remix</button>
          ${share}
          <button class="btn btn-small btn-ghost" type="button" data-hide>Hide for me</button>
          <button class="btn btn-small btn-ghost" type="button" data-report>Report</button>
        </div>
      </article>`;
  }

  function paintGallery(bills, localOnly, append = false) {
    document.getElementById("galleryNote").textContent = localOnly
      ? "The public wall needs the database keys. Until then this wall stays in this browser only, and those bills are not shared."
      : "Public wall for everyone, guests included. Signed-in accounts can vote once per bill. Hide for me removes a bill only from your wall. Report sends it for review and leaves it up.";
    const life = document.getElementById("galleryLife");
    if (life) life.textContent = "Bills stay on the wall for 45 days. Anyone can browse the wall, including guests.";
    paintMigrate(localOnly);
    const grid = document.getElementById("galleryGrid");
    const more = document.getElementById("galleryMore");
    if (!bills.length && !append) {
      grid.innerHTML = "<p class=\"fine\">No bills on the wall yet. Print one and post it.</p>";
      if (more) more.hidden = true;
      return;
    }
    const html = bills.map((item) => galleryCardHtml(item, localOnly)).join("");
    if (append) grid.insertAdjacentHTML("beforeend", html);
    else grid.innerHTML = html;
    bindGalleryCards(append ? wall.bills : bills, localOnly);
    if (more) more.hidden = localOnly || !wall.hasMore;
  }

  function galleryQuery(cursor = "") {
    const params = new URLSearchParams({ sort: wall.sort, scope: wall.scope, limit: "12" });
    if (cursor) params.set("cursor", cursor);
    return `/api/gallery?${params.toString()}`;
  }

  async function refreshGallery() {
    wall.cursor = "";
    wall.bills = [];
    wall.hasMore = false;
    try {
      const data = await api(galleryQuery());
      configured = Boolean(data.configured);
      if (!data.configured) {
        paintGallery(localGallery(), true);
        paintContest(null, true);
        return;
      }
      wall.bills = data.bills || [];
      wall.cursor = data.nextCursor || "";
      wall.hasMore = Boolean(data.hasMore);
      paintGallery(wall.bills, false);
      paintContest(data.contest, false);
    } catch {
      paintGallery(localGallery(), true);
      paintContest(null, true);
    }
  }

  async function loadMoreGallery() {
    if (!configured || wall.loading || !wall.hasMore) return;
    wall.loading = true;
    try {
      const data = await api(galleryQuery(wall.cursor));
      const next = data.bills || [];
      wall.bills = wall.bills.concat(next);
      wall.cursor = data.nextCursor || "";
      wall.hasMore = Boolean(data.hasMore);
      paintGallery(next, false, true);
    } catch (error) {
      toast(error.message);
    } finally {
      wall.loading = false;
    }
  }

  async function voteBill(item, dir, localOnly) {
    if (localOnly) {
      toast("The weekly contest needs the public wall.");
      return;
    }
    try {
      await api("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "vote", id: item.id, dir }),
      });
      refreshGallery();
    } catch (error) {
      toast(error.message);
    }
  }

  async function reportBill(item, localOnly) {
    if (localOnly) {
      writeJson(LOCAL_GALLERY, localGallery().filter((billItem) => billItem.id !== item.id));
      paintGallery(localGallery(), true);
      toast("Removed from this browser’s wall.");
      return;
    }
    try {
      const data = await api("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "report", id: item.id, clientId: clientId() }),
      });
      toast(data.note || "Report sent for review. The bill stays on the wall.");
      refreshGallery();
    } catch (error) {
      toast(error.message);
    }
  }

  async function hideBill(item, localOnly) {
    if (localOnly) {
      writeJson(LOCAL_GALLERY, localGallery().filter((billItem) => billItem.id !== item.id));
      paintGallery(localGallery(), true);
      toast("Hidden on this browser.");
      return;
    }
    try {
      await api("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "hide", id: item.id }),
      });
      toast("Hidden for you. Unhide all brings the wall back.");
      refreshGallery();
    } catch (error) {
      toast(error.message);
    }
  }

  async function unhideAll() {
    try {
      await api("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unhide-all" }),
      });
      toast("Hidden bills are back on your wall.");
      refreshGallery();
    } catch (error) {
      toast(error.message);
    }
  }

  async function postBill() {
    const nick = (document.getElementById("galleryNick").value || nickname()).trim();
    if (!validNick(nick)) {
      toast("Use a short nickname with letters or numbers.");
      return;
    }
    saveNick(nick);
    const settings = bill.exportDesign();
    if (hasProfanity(`${settings.name} ${settings.face} ${settings.graffitiName} ${settings.watermark}`)) {
      toast("That bill text needs a cleaner joke.");
      return;
    }
    const thumb = bill.renderThumb();
    const entry = { id: `local-${Date.now()}`, nickname: nick, likes: 0, thumb, settings, at: Date.now() };
    try {
      const status = await api("/api/status");
      if (!status.configured) throw new Error("local");
      const posted = await api("/api/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: nick, settings, thumb, clientId: clientId() }),
      });
      toast("Bill posted to the wall.");
      const galleryGain = Math.floor(Number(posted?.aer) || 0);
      const galleryState = await aer?.refresh?.();
      if (galleryGain > 0) aer?.feedback?.credited({ gained: galleryGain, balance: galleryState?.balance, state: galleryState });
      else if (galleryState?.configured) aer?.feedback?.capped("No Aer for this. The wall post cap is already full.");
    } catch (error) {
      if (error.message !== "local" && !String(error.message).includes("Failed to fetch")) {
        toast(error.message);
        return;
      }
      writeJson(LOCAL_GALLERY, [entry, ...localGallery()].slice(0, 12));
      toast("Saved to this browser’s wall.");
    }
    const current = stats();
    current.posted += 1;
    saveStats(current);
    award("post");
    refreshGallery();
    aer?.refresh?.();
  }

  const wheelUi = mountSpinWheel({
    reducedMotion,
    onFlick: () => spin(),
  });
  let spinning = false;

  function paintOdds(odds) {
    const box = document.getElementById("spinOdds");
    if (!box || !odds?.prizes) return;
    box.innerHTML = `<p class="fine">Published odds. Expected value about ${Math.round(odds.expectedAer)} Aer per spin. Prizes bank outside the 100,000 daily play cap. The jackpot is 1 in 10,000.</p>
      <ul class="spin-prizes">${odds.prizes.map((prize) => `<li>${prize.index + 1}. ${prize.label} · ${(prize.odds * 100).toFixed(2)}%</li>`).join("")}</ul>`;
  }

  let spinPaint = 0;
  async function paintSpin() {
    const ticket = ++spinPaint;
    const result = document.getElementById("spinResult");
    let state = aer?.state?.() || {};
    let odds = state.spinOdds;
    if (!odds?.prizes) {
      try {
        odds = (await api("/api/status")).spinOdds;
      } catch {
        odds = null;
      }
    }
    if (ticket !== spinPaint) return;
    state = aer?.state?.() || state;
    paintOdds(odds);
    if (result) {
      result.textContent = state.configured
        ? `${state.spinsLeft ?? 1} free spin${(state.spinsLeft ?? 1) === 1 ? "" : "s"} left today. Drag or flick the wheel. No purchase and no paid re-spin.`
        : "The wheel needs the Aer ledger before a spin can pay.";
    }
    const count = document.getElementById("spinCount");
    if (count) count.textContent = `Spins left today: ${state.spinsLeft ?? 1}`;
    const spinBtn = document.getElementById("spinBtn");
    if (spinBtn) spinBtn.disabled = state.configured && (state.spinsLeft ?? 1) <= 0;
    const mute = document.getElementById("spinMute");
    if (mute) {
      mute.textContent = isMuted() ? "Unmute wheel" : "Mute wheel";
      mute.setAttribute("aria-pressed", isMuted() ? "true" : "false");
    }
  }

  async function spin() {
    if (spinning) return;
    spinning = true;
    const remote = await aer?.spin?.();
    if (!remote?.prize) {
      spinning = false;
      paintSpin();
      return;
    }
    await wheelUi.land(remote.prize.index, 10);
    const cosmetic = SPIN_PRIZES.find((prize) => prize.id !== "cheer" && !unlocks().has(prize.id));
    if (cosmetic) grant(cosmetic.id);
    const prizeAer = remote.prize.aer || 0;
    wheelUi.reveal(`${remote.prize.label}`, prizeAer);
    wheelUi.burst(prizeAer >= 100000);
    aer?.refresh?.().then((state) => {
      aer?.feedback?.credited({
        gained: Math.floor(Number(remote.gained) || 0),
        balance: state?.balance ?? remote.balance,
        state,
        point: wheelPoint(),
      });
    });
    award("spin");
    if ((Math.floor(Number(remote.gained) || 0)) >= 1000) {
      toast(cosmetic ? `Spin landed on ${remote.prize.label}. ${cosmetic.label} unlocked.` : `Spin landed on ${remote.prize.label}.`);
    }
    spinning = false;
    paintSpin();
  }

  function wheelPoint() {
    const stage = document.getElementById("spinStage")?.getBoundingClientRect();
    if (!stage) return aer?.feedback?.point?.();
    return { x: stage.left + stage.width / 2, y: stage.top + stage.height / 2 };
  }

  let quizAnswers = [];
  let serverQuiz = null;

  const QUIZ_ART = {
    money: "💵", crypto: "🪙", animals: "🐾", movies: "🎬", history: "🏛️", science: "🔬",
    geography: "🌍", sports: "🏅", music: "🎵", food: "🍜", space: "🪐", pop: "✨",
  };
  let quizCombo = 0;
  let quizPendingAer = 0;
  let quizTimer = 0;
  let quizTick = 0;
  let quizBusy = false;

  function selectedCategories() {
    return [...document.querySelectorAll("#quizCats .quiz-card.on")].map((button) => button.dataset.cat);
  }

  function paintQuizMeta() {
    const state = aer?.state?.() || {};
    const progress = document.getElementById("quizProgress");
    const flame = document.getElementById("quizFlame");
    if (progress) {
      progress.textContent = state.configured
        ? `Daily progress: ${state.quizRoundsToday || 0}/${state.quizRoundsCap || 8} rounds.`
        : "Daily progress shows when the Aer ledger is on.";
    }
    if (flame) flame.innerHTML = `<span class="flame" aria-hidden="true"></span> Streak flame: ${state.quizStreak || quizCombo || 0}`;
  }

  async function beginQuiz(randomMix = false) {
    quizIndex = 0;
    quizScore = 0;
    quizAnswers = [];
    quizCombo = 0;
    quizPendingAer = 0;
    quizBusy = false;
    const categories = randomMix ? [] : selectedCategories();
    if (!randomMix && !categories.length) {
      document.getElementById("quizBox").innerHTML = `<p class="fine">Pick at least one category, or use Random mix.</p>`;
      return;
    }
    const difficulty = randomMix ? "" : (document.getElementById("quizDifficulty")?.value || "");
    const started = await aer?.startQuiz?.({ categories, difficulty });
    serverQuiz = started?.questions || null;
    if (!serverQuiz) {
      document.getElementById("quizBox").innerHTML = `<p class="fine">The quiz could not start. Pick at least one category and try again after the Aer ledger is on.</p>`;
      return;
    }
    document.getElementById("quizStart")?.classList.add("quiz-start-pop");
    window.setTimeout(() => document.getElementById("quizStart")?.classList.remove("quiz-start-pop"), 500);
    document.getElementById("quizBox")?.classList.add("quiz-launch");
    paintQuiz();
  }

  function paintQuizSetup(categories) {
    const box = document.getElementById("quizCats");
    if (!box) return;
    const list = categories?.length ? categories : [
      { id: "money", label: "Money" }, { id: "crypto", label: "Crypto" }, { id: "animals", label: "Animals" },
      { id: "movies", label: "Movies" }, { id: "history", label: "History" }, { id: "science", label: "Science" },
      { id: "geography", label: "Geography" }, { id: "sports", label: "Sports" }, { id: "music", label: "Music" },
      { id: "food", label: "Food" }, { id: "space", label: "Space" }, { id: "pop", label: "Pop culture" },
    ];
    const previous = new Set(selectedCategories());
    box.innerHTML = list.map((item) => {
      const on = previous.size ? previous.has(item.id) : true;
      return `<button type="button" class="quiz-card${on ? " on" : ""}" data-cat="${item.id}" aria-pressed="${on ? "true" : "false"}"><img src="/quiz/${item.id}.svg" alt="" width="48" height="48" loading="lazy" /><strong>${item.label}</strong><span class="fine">${item.count || ""} questions</span></button>`;
    }).join("");
    box.querySelectorAll(".quiz-card").forEach((button) => {
      button.addEventListener("click", () => {
        button.classList.toggle("on");
        button.setAttribute("aria-pressed", button.classList.contains("on") ? "true" : "false");
      });
    });
    paintQuizMeta();
  }

  function quizShareCard(score, total, title) {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#12081f";
    ctx.fillRect(0, 0, 900, 480);
    ctx.fillStyle = "#ffe66d";
    ctx.font = "800 42px Bricolage Grotesque, sans-serif";
    ctx.fillText("FunyMuny quiz", 48, 90);
    ctx.fillStyle = "#f7f3ff";
    ctx.font = "700 32px Bricolage Grotesque, sans-serif";
    ctx.fillText(title, 48, 170);
    ctx.fillText(`${score} of ${total} correct`, 48, 230);
    ctx.fillStyle = "#c9c0e4";
    ctx.font = "500 24px Bricolage Grotesque, sans-serif";
    ctx.fillText("Funny money, serious mission.", 48, 300);
    return canvas.toDataURL("image/png");
  }

  function paintQuiz() {
    const box = document.getElementById("quizBox");
    const questions = serverQuiz || QUIZ;
    window.clearInterval(quizTick);
    if (quizIndex >= questions.length) {
      const showResult = (score) => {
        const result = [...RESULTS].reverse().find((item) => score >= item.min) || RESULTS[0];
        const card = quizShareCard(score, questions.length, result.title);
        box.innerHTML = `
          <p class="eyebrow">Your type</p>
          <h3>${result.title}</h3>
          <p>${result.line}</p>
          <p class="fine">You got ${score} of ${questions.length}. The server credited the Aer for this round. This is not financial advice.</p>
          <p class="quiz-aer" id="quizRoundAer">Server credit: checking…</p>
          <img class="quiz-share-card" alt="Quiz result card" src="${card}" />
          <div class="form-actions">
            <a class="btn btn-buy" id="quizShare" target="_blank" rel="noopener noreferrer" href="${shareHref(`I scored ${score}/${questions.length} and got ${result.title} on the FunyMuny quiz. Funny money, serious mission.`)}">Share on X</a>
            <a class="btn btn-ghost" id="quizCardSave" download="funymuny-quiz.png" href="${card}">Save card</a>
            <button class="btn btn-ghost" id="quizAgain" type="button">Try again</button>
          </div>
        `;
        document.getElementById("quizAgain").addEventListener("click", () => {
          beginQuiz();
        });
        award("quiz");
        paintQuizMeta();
      };
      if (serverQuiz) {
        box.innerHTML = `<p class="fine">Checking the joke sheet…</p>`;
        const quizBox = document.getElementById("quizBox")?.getBoundingClientRect();
        aer?.finishQuiz?.(quizAnswers, quizBox ? { x: quizBox.left + quizBox.width / 2, y: quizBox.top + 24 } : undefined).then((graded) => {
          showResult(Number.isFinite(graded?.score) ? graded.score : quizScore);
          const gained = Number(graded?.gained) || 0;
          const aerLine = document.getElementById("quizRoundAer");
          if (aerLine) aerLine.textContent = `Server credited ${gained} Aer for this round, including any badge.`;
          paintQuizMeta();
        });
      } else {
        showResult(quizScore);
      }
      return;
    }
    const item = questions[quizIndex];
    quizTimer = 20;
    const art = item.image || `/quiz/${item.category || "pop"}.svg`;
    box.innerHTML = `
      <div class="quiz-card-play">
        <div class="quiz-qhead">
          <img src="${art}" alt="" width="56" height="56" loading="lazy" />
          <p class="fine">Question ${quizIndex + 1} of ${questions.length} · ${item.category || "mix"} · combo ${quizCombo}</p>
        </div>
        <div class="quiz-timer" id="quizTimer" style="--timer:100%"><span>20</span></div>
        <div class="quiz-combo" aria-hidden="true"><span style="width:${Math.min(100, quizCombo * 20)}%"></span></div>
        <p class="quiz-aer" id="quizAerNow">Pending round score: ${quizPendingAer}. Aer credits after the server checks the sheet.</p>
        <h3>${item.q}</h3>
        <div class="quiz-choices">
          ${item.choices.map((choice, index) => `<button type="button" data-choice="${index}">${choice}</button>`).join("")}
        </div>
        <p class="quiz-answer-line" id="quizRight" hidden></p>
        <p class="fine" id="quizFact" hidden></p>
      </div>
    `;
    const settle = async (choice) => {
      if (quizBusy) return;
      quizBusy = true;
      window.clearInterval(quizTick);
      quizAnswers.push(choice);
      let correct = !serverQuiz && choice === item.answer;
      let fact = "";
      let answerIndex = item.answer;
      let correctText = "";
      if (serverQuiz) {
        const graded = await aer?.answerQuiz?.({ index: quizIndex, choice });
        correct = Boolean(graded?.correct);
        fact = graded?.fact || "";
        answerIndex = Number.isFinite(graded?.answer) ? graded.answer : -1;
        correctText = graded?.correctText || "";
      }
      box.querySelectorAll("[data-choice]").forEach((choiceButton) => {
        const value = Number(choiceButton.dataset.choice);
        if (value === answerIndex) choiceButton.classList.add("right");
        if (value === choice && !correct) choiceButton.classList.add("wrong");
        if (correct && value === choice) choiceButton.classList.add("burst");
      });
      if (correct) {
        quizScore += 1;
        quizCombo += 1;
        quizPendingAer += 40 + (quizCombo >= 3 ? 15 : 0);
      } else {
        quizCombo = 0;
      }
      const aerNow = document.getElementById("quizAerNow");
      if (aerNow) aerNow.textContent = `Pending round score: ${quizPendingAer}. Aer credits after the server checks the sheet.`;
      const rightEl = document.getElementById("quizRight");
      const shownAnswer = correctText || item.choices?.[answerIndex] || "";
      if (rightEl && shownAnswer) {
        rightEl.hidden = false;
        rightEl.textContent = `Right answer: ${shownAnswer}`;
      }
      const factEl = document.getElementById("quizFact");
      if (factEl) {
        const useful = Boolean(fact) && !/^The correct answer is /.test(fact) && !fact.includes("is the correct choice for this question") && !fact.includes(" answers this: ");
        factEl.hidden = !useful;
        factEl.textContent = useful ? `Fun fact: ${fact}` : "";
      }
      paintQuizMeta();
      window.setTimeout(() => {
        quizIndex += 1;
        quizBusy = false;
        paintQuiz();
        }, reducedMotion ? 700 : 2600);
    };
    quizTick = window.setInterval(() => {
      quizTimer = Math.max(0, quizTimer - 1);
      const ring = document.getElementById("quizTimer");
      if (!ring) return;
      ring.style.setProperty("--timer", `${(quizTimer / 20) * 100}%`);
      ring.querySelector("span").textContent = String(quizTimer);
      if (quizTimer <= 0) settle(-1);
    }, 1000);
    box.querySelectorAll("[data-choice]").forEach((button) => {
      button.addEventListener("click", () => settle(Number(button.dataset.choice)));
    });
    box.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  }

  document.getElementById("dailyApply").addEventListener("click", () => {
    bill.applyDesign(daily.preset);
    document.getElementById("print").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    toast("Today’s bill is on the press.");
  });
  document.getElementById("spinBtn").addEventListener("click", spin);
  document.getElementById("spinMute")?.addEventListener("click", () => {
    setMuted(!isMuted());
    paintSpin();
  });
  document.getElementById("quizStart")?.addEventListener("click", () => beginQuiz(false));
  document.getElementById("quizRandom")?.addEventListener("click", () => beginQuiz(true));
  document.getElementById("quizDiff")?.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    document.querySelectorAll("#quizDiff button").forEach((item) => item.classList.toggle("on", item === button));
    const select = document.getElementById("quizDifficulty");
    if (select) select.value = button.dataset.diff || "";
  });
  document.getElementById("unhideAll")?.addEventListener("click", unhideAll);
  document.getElementById("postBill").addEventListener("click", postBill);
  document.getElementById("galleryMore")?.addEventListener("click", loadMoreGallery);
  document.getElementById("wallTools")?.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.wallSort) {
      wall.sort = button.dataset.wallSort;
      document.querySelectorAll("[data-wall-sort]").forEach((item) => item.classList.toggle("on", item === button));
      refreshGallery();
    }
    if (button.dataset.wallScope) {
      wall.scope = button.dataset.wallScope;
      document.querySelectorAll("[data-wall-scope]").forEach((item) => item.classList.toggle("on", item === button));
      refreshGallery();
    }
  });
  const sentinel = document.getElementById("gallerySentinel");
  if (sentinel && "IntersectionObserver" in window) {
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMoreGallery();
    }, { rootMargin: "240px" });
    watcher.observe(sentinel);
  }
  document.getElementById("scoreForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!lastRound) {
      toast("Finish a catch round first.");
      return;
    }
    const nick = document.getElementById("scoreNick").value.trim();
    if (!validNick(nick)) {
      toast("Use a short nickname with letters or numbers.");
      return;
    }
    saveNick(nick);
    const entry = { nickname: nick, score: lastRound.score, caught: lastRound.caught, at: Date.now() };
    try {
      const status = await api("/api/status");
      if (!status.configured) throw new Error("local");
      const data = await api("/api/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...lastRound, nickname: nick, clientId: clientId() }),
      });
      paintScores(data.scores || [], false);
      toast("Score posted. Bragging rights only.");
    } catch (error) {
      if (error.message !== "local" && !String(error.message).includes("Failed to fetch")) {
        toast(error.message);
        return;
      }
      writeJson(LOCAL_SCORES, [entry, ...localScores()].slice(0, 20));
      paintScores(localScores(), true);
      toast("Score saved in this browser.");
    }
  });

  const playBody = root.querySelector(".section-body") || root;
  playBody.querySelectorAll("[data-play-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      playBody.querySelectorAll("[data-play-tab]").forEach((el) => el.classList.toggle("on", el === tab));
      playBody.querySelectorAll("[data-play-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.playPanel !== tab.dataset.playTab;
      });
      const tabs = tab.parentElement;
      const left = tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
      tabs.scrollTo({ left: Math.max(0, left), behavior: reducedMotion ? "auto" : "smooth" });
      if (tab.dataset.playTab === "spin") {
        paintSpin();
        aer?.refresh?.().then(() => paintSpin());
      }
    });
  });

  const nick = nickname();
  if (nick) {
    document.getElementById("scoreNick").value = nick;
    document.getElementById("galleryNick").value = nick;
  }

  paintDaily();
  paintSpin();
  paintQuizSetup(aer?.state?.()?.quizCategories);
  document.getElementById("quizBox").innerHTML = `<p class="fine">Pick one or more categories, then start a round. Questions do not repeat in this session.</p>`;
  paintTrophies();
  aer?.refresh?.().then((state) => {
    paintSpin();
    paintQuizSetup(state?.quizCategories);
    paintQuizMeta();
  });
  refreshScores();
  refreshGallery();
  checkBadges();

  return {
    onPrint() {
      const current = stats();
      current.printed += 1;
      saveStats(current);
      checkBadges();
      aer?.print?.();
    },
    onRoundStart() {
      aer?.startRound?.();
    },
    onCatch(event) {
      const current = stats();
      if (event.kind === "bill" || event.kind === "gold") {
        current.caught += 1;
        saveStats(current);
      }
      noteDaily({
        gold: event.kind === "gold" ? 1 : 0,
        caught: event.kind === "bill" || event.kind === "gold" ? 1 : 0,
        power: event.kind === "magnet" || event.kind === "slow" || event.kind === "double" ? 1 : 0,
        combo: event.combo,
        score: event.score,
      });
    },
    onRound(round) {
      lastRound = round;
      noteDaily({ score: round.score, combo: round.combo });
      document.getElementById("scoreHint").textContent = `Last round: ${round.score} Aer. Score = Aer. Sign the sheet if you want.`;
      refreshScores();
      const stage = document.getElementById("pressGame")?.getBoundingClientRect();
      aer?.finishRound?.(
        { ...round, localDate: localDate() },
        stage ? { x: stage.left + stage.width / 2, y: stage.top + 36 } : undefined,
      );
    },
  };
}

function dailyDrop() {
  const date = localDate();
  const rand = mulberry32(hashSeed(`funymuny-${date}`));
  const inks = Object.keys(INK_PRESETS).filter((key) => !INK_PRESETS[key].rare);
  const stamps = STAMP_CHOICES.filter((stamp) => !stamp.rare);
  const ink = pick(rand, inks);
  const challenge = pick(rand, CHALLENGES);
  const preset = {
    name: "WE THE PEOPLE",
    face: "DAILY MUNY DROP",
    graffitiName: "",
    graffitiOn: false,
    denom: pick(rand, ["1", "5", "20", "100", "777"]),
    ink,
    paper: pick(rand, PAPERS),
    border: pick(rand, BORDERS),
    guilloche: pick(rand, GUILLOCHE),
    guillocheSeed: Math.floor(rand() * 1_000_000),
    serial: `DAY${date.replaceAll("-", "").slice(2)}`,
    seal: "both",
    faceMode: "logo",
    faceFilter: "none",
    mascot: "grin",
    stamps: [{ label: pick(rand, stamps).label, x: 980, y: 180, rot: -0.2 }],
    graffitiStyle: "spray",
    graffitiSeed: Math.floor(rand() * 1_000_000),
    effects: { holo: rand() > 0.5, glitch: rand() > 0.7, halftone: false, watermark: true },
    watermark: "FUNYMUNY",
    signature: [],
  };
  return {
    date,
    challenge,
    preset,
    presetLabel: `${INK_PRESETS[ink].label} · ${preset.paper} paper · ${preset.denom} MUNY`,
  };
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

export async function mountBillShare() {
  const match = window.location.pathname.match(/^\/bill\/([A-Za-z0-9_-]{1,40})\/?$/);
  if (!match) return false;
  document.body.classList.add("bill-route");
  const section = document.getElementById("billShare");
  const title = document.getElementById("billShareTitle");
  const note = document.getElementById("billShareNote");
  const card = document.getElementById("billShareCard");
  if (section) section.hidden = false;
  const id = match[1];
  try {
    const response = await fetch(`/api/gallery?id=${encodeURIComponent(id)}`);
    const data = await response.json().catch(() => ({}));
    if (!data.configured) {
      if (title) title.textContent = "The public wall is offline";
      if (note) note.textContent = "The public wall needs the database keys. Bills stay on the wall for 45 days once it is on.";
      if (card) card.innerHTML = "<p class=\"fine\">This bill link will work after the wall database is set.</p>";
      return true;
    }
    if (data.expired || !data.bill) {
      document.title = "This bill has expired · FunyMuny";
      if (title) title.textContent = "This bill has expired";
      if (note) note.textContent = "Bills stay on the wall for 45 days. This link no longer shows the design.";
      if (card) card.innerHTML = "<p>The printer filed this note away. Print a new one, or browse the bills still on the wall.</p>";
      return true;
    }
    const bill = data.bill;
    const days = Number(bill.daysLeft);
    const left = days <= 0 ? "Expires today" : days === 1 ? "1 day left" : `${days} days left`;
    document.title = `Bill by ${bill.nickname} · FunyMuny`;
    if (title) title.textContent = `Bill by ${bill.nickname}`;
    if (note) note.textContent = `Bills stay on the wall for 45 days. ${left}.`;
    if (card) {
      card.innerHTML = `
        <img src="${bill.thumb}" alt="Bill by ${escapeHtml(bill.nickname)}" />
        <p><strong>${escapeHtml(bill.nickname)}</strong> · ${bill.net || 0} net · ${bill.up || 0} up / ${bill.down || 0} down</p>
        <p class="fine">${escapeHtml(left)}</p>
        <p class="fine">Share link: <a href="/bill/${escapeHtml(bill.id)}">${escapeHtml(window.location.origin)}/bill/${escapeHtml(bill.id)}</a></p>`;
    }
  } catch {
    if (title) title.textContent = "This bill could not be loaded";
    if (note) note.textContent = "Bills stay on the wall for 45 days. Try the wall again in a moment.";
  }
  return true;
}
