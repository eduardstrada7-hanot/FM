const STICKERS = [
  {
    id: "brrr",
    line: "BRRR",
    sub: "PRINTER GO",
    stories: [
      "The printer in the back room only knew one song. BRRR at breakfast, BRRR when the coffee went cold, BRRR if somebody asked it to whisper. Neighbors called the noise a nuisance. The printer called it a work ethic. Every sheet came out warm, slightly crooked, and stamped with a wink that said this is funny money, please do not hang it next to a diploma. People still lined up, not for a fortune, just to hear the machine clear its throat and spit out another ridiculous bill.",
      "A sleepy clerk tried to oil the press so it would hum instead of shout. The press took the oil, considered the offer, and answered BRRR louder than before. By noon the whole block knew the rhythm. Kids clapped on the beat. The clerk gave up, taped a sign that said PLEASE ENJOY THE NOISE, and went back to stacking jokes that looked almost official if you squinted from across the street.",
    ],
  },
  {
    id: "money",
    line: "MONEY",
    sub: "HANDLE WITH JOKES",
    stories: [
      "Money walked into the corner shop wearing a serious coat and asked for respect. The shopkeeper nodded, then asked if Money had exact change for a laugh. Money checked every pocket and found only coupons for future confidence. The shopkeeper stamped the coupons FUNNY, handed over a warm bun, and said the bun was real even if the speech was not. Money left lighter, slightly embarrassed, and weirdly happy to have bought something that could actually be eaten.",
      "Two envelopes sat on a table. One said MONEY in gold letters. The other said GROCERIES in pencil. A gust of wind opened the gold one and revealed doodles of coins with tiny faces. The pencil envelope held rice, soap, and a note that said spend me on Tuesday. The doodles looked offended. Tuesday arrived anyway, and the pencil envelope did the useful work while the gold one practiced looking important.",
    ],
  },
  {
    id: "fomo",
    line: "FOMO",
    sub: "FEAR OF MISSING OUT",
    stories: [
      "FOMO arrived at the party already out of breath, sure the good snacks had vanished. The snacks were still there. So were the chairs, the music, and a bowl of oranges nobody had touched. FOMO circled the room twice, refreshing an imaginary feed, then sat down because standing dramatically was tiring. A friend passed an orange and said the party was not a race. FOMO peeled it slowly and discovered the wild idea of being on time for nothing in particular.",
      "A rumor said the last golden ticket was hiding behind the bakery. Half the street sprinted. FOMO sprinted too, then stopped to tie a shoe and missed the stampede. At the bakery the baker shrugged: there were no tickets, only bread, and the bread was still warm. FOMO bought a loaf, walked home, and felt the strange calm of having missed a panic instead of a prize.",
    ],
  },
  {
    id: "dyor",
    line: "DYOR",
    sub: "NOT ADVICE",
    stories: [
      "DYOR is the little stamp that refuses to wear a cape. It does not pick winners, bless charts, or whisper shortcuts. It just taps the page and says read the boring bits, check the link twice, and do not let a loud joke dress up as a promise. FunyMuny can print a grin on a bill. DYOR prints a pause. If a sentence sounds like a fortune cookie with a rocket on it, DYOR suggests a glass of water and a second look before anyone treats a meme like a map.",
      "Someone asked the stamp for a hot tip. The stamp replied with a question: who benefits if you stop asking questions? Then it pointed at the footer, the disclaimer, and the official buy page, and went back to being small. The asker wanted fireworks and a shortcut. DYOR offered a flashlight and a second look. The flashlight was less exciting, slower to brag about, and much harder to trip over in the dark.",
    ],
  },
  {
    id: "muny",
    line: "MUNY",
    sub: "FUNNY MONEY",
    stories: [
      "MUNY is cash that knows it is a costume. It likes crisp corners, loud colors, and the sound of a printer showing off. It does not pay the bus fare, and it will tell you so before you reach the door. What it can do is make a dull afternoon feel like a tiny parade. People trade jokes, print names, and remember that a smile is allowed to be cheap. The serious mission sits beside the joke, not underneath a promise.",
      "A kid taped a MUNY bill to a lemonade stand and charged one grin per cup. Business was excellent. A grown-up asked whether the bill was legal tender. The kid said it was legal fun, which is a different department. The grown-up paid with a real coin for the cup and kept the grin for free. The stand closed at sunset with sticky fingers and zero financial advice.",
    ],
  },
  {
    id: "fm",
    line: "$FM",
    sub: "FUNYMUNY",
    stories: [
      "The little $FM mark is a wink with a job. It shows up on stickers, bills, and the square glitch coin so nobody mistakes the joke for a government office. It does not open a vault. It does point at a community project and then immediately adds the footnote: buying the token does not fund that project. The mark is loud on purpose. Loud jokes are easier to spot, and easier to laugh at, than quiet promises.",
      "$FM tried to write a mission statement and kept doodling stripes in the margin. The doodles stayed. The statement got shorter: funny money, serious mission, communities everywhere, no magic returns. Then the mark went back to being a picture people can spin, print, and share. The footnote stayed in the footer where footnotes belong, quiet and stubborn, so the wink never had to pretend it was a vault.",
    ],
  },
  {
    id: "world",
    line: "WORLD",
    sub: "SERIOUS MISSION",
    stories: [
      "WORLD is the part of the joke that looks up from the printer. Blocks get messy everywhere, not only in one famous postcard. The planned work is ordinary and stubborn: cleaner corners, gardens, shop love, fuller fridges, and bills drawn by local artists. None of that is finished, and none of it is a scoreboard. The globe on this site is a sketch, not a survey. The point is to remember that a meme can still wave at real streets.",
      "A paper boat labeled WORLD floated in a puddle after rain. Someone almost stepped on it, then noticed a tiny drawn broom on the sail. They moved the boat to the curb, picked up a wrapper, and kept walking. No anthem played. The puddle did not become a monument. The block was just a little less sticky, which is a decent day's work for a joke with a mission.",
    ],
  },
  {
    id: "fresh",
    line: "FRESH",
    sub: "BLOCK PARTY",
    stories: [
      "FRESH is what a block feels like after somebody bothers. Not perfect, not branded, just swept enough that the stoop can hold a conversation. FunyMuny talks about fresh blocks the way a printer talks about new paper: hopeful, a little loud, and not pretending the work is already done. A party can start with music. It lasts longer if the cups get picked up before the rain.",
      "The mural committee wanted the wall to say FRESH in letters taller than the bakery sign. The baker asked if they could also move the bags of flour out of the alley. They did both. The letters looked great. The alley looked usable. People photographed the wall and then borrowed a broom without being asked. Fresh, it turned out, was a verb wearing party clothes.",
    ],
  },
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

function paintStory(back, spec, index) {
  back.querySelector(".story-kicker").textContent = spec.sub;
  back.querySelector(".story-title").textContent = spec.line;
  back.querySelector(".story-copy").textContent = spec.stories[index];
  back.querySelector(".story-count").textContent = `${index + 1} / ${spec.stories.length}`;
}

export function mountStickers(grid, logo, { onDownload, shareHref }) {
  grid.innerHTML = "";
  STICKERS.forEach((spec) => {
    const card = document.createElement("article");
    card.className = "sticker-card story-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-pressed", "false");
    card.setAttribute("aria-label", `${spec.line} sticker. Flip for a money story.`);

    const inner = document.createElement("div");
    inner.className = "story-inner";

    const front = document.createElement("div");
    front.className = "story-face story-front";
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 760;
    canvas.setAttribute("aria-label", `${spec.line} sticker`);
    drawSticker(canvas, logo, spec);

    const hint = document.createElement("p");
    hint.className = "story-hint";
    hint.textContent = "Tap or press Enter to flip the story";

    const actions = document.createElement("div");
    actions.className = "sticker-actions";

    const download = document.createElement("button");
    download.type = "button";
    download.className = "btn btn-small";
    download.textContent = "Download";
    download.addEventListener("click", (event) => {
      event.stopPropagation();
      onDownload(canvas, `funymuny-${spec.id}.png`);
    });

    const share = document.createElement("a");
    share.className = "btn btn-small btn-ghost";
    share.href = shareHref(`FunyMuny sticker: ${spec.line}. $FM is funny money with a serious mission.`);
    share.target = "_blank";
    share.rel = "noopener noreferrer";
    share.textContent = "Share on X";
    share.addEventListener("click", (event) => event.stopPropagation());

    actions.append(download, share);
    front.append(canvas, hint, actions);

    const back = document.createElement("div");
    back.className = "story-face story-back";
    back.innerHTML = `
      <p class="story-kicker"></p>
      <strong class="story-title"></strong>
      <p class="story-copy"></p>
      <div class="story-tools">
        <button class="btn btn-small" type="button" data-story-next>Read another</button>
        <button class="btn btn-small btn-ghost" type="button" data-story-back>Flip back</button>
      </div>
      <p class="story-foot"><span class="story-count"></span> · Tap the card or Flip back</p>
    `;
    let storyIndex = 0;
    paintStory(back, spec, storyIndex);

    function setFlipped(on) {
      card.classList.toggle("flipped", on);
      card.setAttribute("aria-pressed", on ? "true" : "false");
    }

    function toggleFlip() {
      setFlipped(!card.classList.contains("flipped"));
    }

    card.addEventListener("click", (event) => {
      if (event.target.closest("button, a")) return;
      toggleFlip();
    });
    card.addEventListener("keydown", (event) => {
      if (event.target !== card) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleFlip();
      }
    });
    back.querySelector("[data-story-next]").addEventListener("click", (event) => {
      event.stopPropagation();
      storyIndex = (storyIndex + 1) % spec.stories.length;
      paintStory(back, spec, storyIndex);
    });
    back.querySelector("[data-story-back]").addEventListener("click", (event) => {
      event.stopPropagation();
      setFlipped(false);
      card.focus();
    });

    inner.append(front, back);
    card.append(inner);
    grid.append(card);
  });
}
