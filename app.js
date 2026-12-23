(() => {
  const app = document.getElementById("app");
  const toastEl = document.getElementById("toast");
  const confettiEl = document.getElementById("confetti");

  const GAMES = [
    {
      id: "sound-boxes",
      emoji: "📦",
      label: "Sound Boxes",
      sub: "Tap each sound, then spell",
    },
    {
      id: "missing",
      emoji: "❓",
      label: "What's Missing?",
      sub: "Find the missing letter",
    },
    {
      id: "build",
      emoji: "🧩",
      label: "Build the Word",
      sub: "Put the letters in order",
    },
  ];

  const state = {
    screen: "home",
    game: "sound-boxes",
    vowel: "a",
    length: 3,
    queue: [],
    index: 0,
    stars: 0,
    attempt: null,
  };

  function shuffle(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function allWords() {
    return Object.values(window.PHONICS_WORDS).flat();
  }

  const recentWords = [];

  function pickWords(vowel, length, count) {
    let pool = vowel === "mix" ? allWords() : window.PHONICS_WORDS[vowel];
    if (length !== "mix") {
      const matching = pool.filter((item) => item.word.length === Number(length));
      if (matching.length) pool = matching;
    }
    const unused = shuffle(pool.filter((item) => !recentWords.includes(item.word)));
    const used = pool
      .filter((item) => recentWords.includes(item.word))
      .sort((a, b) => recentWords.indexOf(a.word) - recentWords.indexOf(b.word));
    const chosen = [...unused, ...used].slice(0, Math.min(count, pool.length));
    chosen.forEach((item) => {
      const i = recentWords.indexOf(item.word);
      if (i >= 0) recentWords.splice(i, 1);
      recentWords.push(item.word);
    });
    return chosen;
  }

  function currentWord() {
    return state.queue[state.index];
  }

  const audioCache = new Map();
  let currentAudio = null;
  let currentFinish = null;
  let speakToken = 0;

  function audioUrl(kind, name) {
    return `audio/${kind}/${name}.mp3?v=phonics5`;
  }

  function getAudio(src) {
    let audio = audioCache.get(src);
    if (!audio) {
      audio = new Audio(src);
      audio.preload = "auto";
      audioCache.set(src, audio);
    }
    return audio;
  }

  function stopCurrentClip() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    }
    if (currentFinish) currentFinish();
    currentAudio = null;
    currentFinish = null;
  }

  function cancelSpeech() {
    speakToken += 1;
    stopCurrentClip();
  }

  function playSrc(src) {
    return new Promise((resolve) => {
      stopCurrentClip();
      const audio = getAudio(src);
      currentAudio = audio;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        audio.removeEventListener("ended", done);
        audio.removeEventListener("error", done);
        if (currentAudio === audio) currentAudio = null;
        currentFinish = null;
        resolve();
      };
      currentFinish = done;
      audio.addEventListener("ended", done);
      audio.addEventListener("error", done);
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && playPromise.catch) playPromise.catch(done);
    });
  }

  function speakWord(word) {
    cancelSpeech();
    return playSrc(audioUrl("words", word));
  }

  function speakPhrase(name) {
    cancelSpeech();
    return playSrc(audioUrl("phrases", name));
  }

  function preloadAudio() {
    const words = Object.values(window.PHONICS_WORDS)
      .flat()
      .map((item) => item.word);
    [...new Set(words)].forEach((word) => getAudio(audioUrl("words", word)));
    ["you-did-it", "great-job", "superstar", "nice-work", "keep-trying"].forEach((name) =>
      getAudio(audioUrl("phrases", name))
    );
    getAudio(audioUrl("sfx", "yay"));
  }

  let sfxCtx = null;

  function getSfxContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!sfxCtx) sfxCtx = new Ctx();
    if (sfxCtx.state === "suspended") sfxCtx.resume();
    return sfxCtx;
  }

  function playSfx(name) {
    const audio = getAudio(audioUrl("sfx", name));
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise && playPromise.catch) playPromise.catch(() => {});
  }

  function playTones(notes) {
    const ctx = getSfxContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    notes.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type || "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.delay);
      gain.gain.setValueAtTime(note.gain || 0.12, now + note.delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.delay + note.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.dur);
    });
  }

  function playWrongSound() {
    playTones([
      { freq: 340, dur: 0.11, delay: 0, type: "sine", gain: 0.1 },
      { freq: 220, dur: 0.18, delay: 0.1, type: "sine", gain: 0.1 },
    ]);
  }

  function playYaySound() {
    playSfx("yay");
    playTones([
      { freq: 523.25, dur: 0.18, delay: 0, gain: 0.11 },
      { freq: 659.25, dur: 0.18, delay: 0.09, gain: 0.11 },
      { freq: 783.99, dur: 0.18, delay: 0.18, gain: 0.11 },
      { freq: 1046.5, dur: 0.32, delay: 0.27, gain: 0.13 },
    ]);
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add("show"));
    setTimeout(() => {
      toastEl.classList.remove("show");
      setTimeout(() => {
        toastEl.hidden = true;
      }, 250);
    }, 1600);
  }

  function burstConfetti() {
    confettiEl.innerHTML = "";
    const colors = ["#ff7a45", "#ffd166", "#2fbf71", "#4ea8de", "#ff6b6b", "#fff"];
    for (let i = 0; i < 28; i += 1) {
      const piece = document.createElement("i");
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDuration = `${1.2 + Math.random()}s`;
      piece.style.transform = `rotate(${Math.random() * 180}deg)`;
      confettiEl.appendChild(piece);
    }
    setTimeout(() => {
      confettiEl.innerHTML = "";
    }, 2200);
  }

  function render() {
    if (state.screen === "home") renderHome();
    else if (state.screen === "play") renderPlay();
    else if (state.screen === "done") renderDone();
  }

  function renderHome() {
    const vowel = window.VOWEL_LABELS[state.vowel];
    app.innerHTML = `
      <section class="screen">
        <header class="hero">
          <h1 class="brand">Phonics Fun</h1>
          <p class="tagline">Hear the sounds. Tap the letters. Spell the word!</p>
        </header>

        <div class="panel">
          <h2>1. Pick a sound</h2>
          <div class="grid vowel-grid" id="vowel-picks"></div>
        </div>

        <div class="panel">
          <h2>2. Pick word length</h2>
          <div class="grid length-grid" id="length-picks"></div>
        </div>

        <div class="panel">
          <h2>3. Pick a game</h2>
          <div class="grid" id="game-picks"></div>
        </div>

        <div class="actions" style="margin-top: 1.25rem">
          <button class="primary-btn" id="start-btn">Let's Play! ${vowel.emoji}</button>
        </div>

        <p class="parent-note">
          Tip for grown-ups: sit together the first few times. Say letter <strong>sounds</strong>
          (not letter names): /c/ /a/ /t/. Short sessions of 5–10 minutes work best.
        </p>
      </section>
    `;

    const vowelPicks = app.querySelector("#vowel-picks");
    Object.entries(window.VOWEL_LABELS).forEach(([key, info]) => {
      const btn = document.createElement("button");
      btn.className = `choice${state.vowel === key ? " selected" : ""}`;
      btn.type = "button";
      btn.innerHTML = `
        <span class="emoji">${info.emoji}</span>
        <span class="label">${info.title}</span>
        <span class="sub">${info.sound}</span>
      `;
      btn.addEventListener("click", () => {
        state.vowel = key;
        renderHome();
      });
      vowelPicks.appendChild(btn);
    });

    const lengthPicks = app.querySelector("#length-picks");
    Object.entries(window.LENGTH_LABELS).forEach(([key, info]) => {
      const value = key === "mix" ? "mix" : Number(key);
      const btn = document.createElement("button");
      btn.className = `choice${state.length === value ? " selected" : ""}`;
      btn.type = "button";
      btn.innerHTML = `
        <span class="emoji">${info.emoji}</span>
        <span class="label">${info.title}</span>
        <span class="sub">${info.sub}</span>
      `;
      btn.addEventListener("click", () => {
        state.length = value;
        renderHome();
      });
      lengthPicks.appendChild(btn);
    });

    const gamePicks = app.querySelector("#game-picks");
    GAMES.forEach((game) => {
      const btn = document.createElement("button");
      btn.className = `choice${state.game === game.id ? " selected" : ""}`;
      btn.type = "button";
      btn.innerHTML = `
        <span class="emoji">${game.emoji}</span>
        <span class="label">${game.label}</span>
        <span class="sub">${game.sub}</span>
      `;
      btn.addEventListener("click", () => {
        state.game = game.id;
        renderHome();
      });
      gamePicks.appendChild(btn);
    });

    app.querySelector("#start-btn").addEventListener("click", startGame);
  }

  function startGame() {
    state.queue = pickWords(state.vowel, state.length, window.ROUND_SIZE);
    state.index = 0;
    state.stars = 0;
    state.screen = "play";
    state.attempt = null;
    render();
  }

  function renderPlay() {
    const item = currentWord();
    if (!item) {
      state.screen = "done";
      render();
      return;
    }

    const gameMeta = GAMES.find((g) => g.id === state.game);
    app.innerHTML = `
      <section class="screen">
        <div class="topbar">
          <button class="icon-btn" id="home-btn" aria-label="Back home">← Home</button>
          <div class="progress">${state.index + 1} / ${state.queue.length}</div>
          <button class="pill-btn skip-btn" id="skip-btn">Skip →</button>
        </div>
        <div class="game-card" id="game-root"></div>
        <div class="star-row" id="star-row"></div>
      </section>
    `;

    app.querySelector("#home-btn").addEventListener("click", () => {
      cancelSpeech();
      state.screen = "home";
      render();
    });
    app.querySelector("#skip-btn").addEventListener("click", skipWord);

    const root = app.querySelector("#game-root");
    if (state.game === "sound-boxes") mountSoundBoxes(root, item);
    else if (state.game === "missing") mountMissing(root, item);
    else mountBuild(root, item);

    const starRow = app.querySelector("#star-row");
    starRow.textContent = `Score: ${state.stars} / ${state.queue.length}`;
  }

  function mountPrompt(root, item, title) {
    root.innerHTML = `
      <p class="prompt-emoji" aria-hidden="true">${item.emoji}</p>
      <p class="prompt-hint">${title}</p>
      <p class="prompt-hint">Hint: ${item.hint}</p>
      <div class="hear-row">
        <button class="pill-btn" id="say-word">🔊 Hear the word</button>
      </div>
      <div id="play-area"></div>
      <p class="feedback" id="feedback" aria-live="polite"></p>
      <div class="actions" id="extra-actions"></div>
    `;
    root.querySelector("#say-word").addEventListener("click", () => speakWord(item.word));
    return {
      area: root.querySelector("#play-area"),
      feedback: root.querySelector("#feedback"),
      actions: root.querySelector("#extra-actions"),
    };
  }

  function distractors(word, count = 3) {
    const alphabet = "abcdefghijklmnopqrstuvwxyz";
    const used = new Set(word.split(""));
    const extras = [];
    while (extras.length < count) {
      const letter = alphabet[Math.floor(Math.random() * alphabet.length)];
      if (!used.has(letter) && !extras.includes(letter)) extras.push(letter);
    }
    return extras;
  }

  function letterTilesFor(word, extraCount = 4) {
    const tiles = word.split("").map((letter, i) => ({ letter, id: `need-${letter}-${i}` }));
    distractors(word, extraCount).forEach((letter, i) => {
      tiles.push({ letter, id: `extra-${letter}-${i}` });
    });
    return shuffle(tiles);
  }

  function mountSoundBoxes(root, item) {
    const { area, feedback, actions } = mountPrompt(
      root,
      item,
      "Say each sound. Tap a letter for every box."
    );
    const letters = item.word.split("");
    let cursor = 0;
    const filled = Array(letters.length).fill("");
    let bankTiles = letterTilesFor(item.word, 4);
    const usedIds = new Set();

    area.innerHTML = `
      <div class="sound-boxes" id="boxes"></div>
      <div class="tile-bank" id="bank"></div>
    `;

    const boxesEl = area.querySelector("#boxes");
    const bankEl = area.querySelector("#bank");

    function paintBoxes() {
      boxesEl.innerHTML = "";
      letters.forEach((_, i) => {
        const box = document.createElement("div");
        box.className = `box${filled[i] ? " filled" : ""}${i === cursor ? " active" : ""}`;
        box.textContent = filled[i] || "";
        boxesEl.appendChild(box);
      });
    }

    function paintBank() {
      bankEl.innerHTML = "";
      bankTiles.forEach((tileData) => {
        const tile = document.createElement("button");
        tile.type = "button";
        const used = usedIds.has(tileData.id);
        tile.className = `tile${"aeiou".includes(tileData.letter) ? " vowel" : ""}${used ? " used" : ""}`;
        tile.textContent = tileData.letter;
        tile.disabled = used;
        tile.addEventListener("click", () => onPick(tileData));
        bankEl.appendChild(tile);
      });
    }

    function onPick(tileData) {
      if (cursor >= letters.length || usedIds.has(tileData.id)) return;
      const box = boxesEl.children[cursor];
      if (tileData.letter === letters[cursor]) {
        filled[cursor] = tileData.letter;
        usedIds.add(tileData.id);
        cursor += 1;
        paintBoxes();
        paintBank();
        if (cursor === letters.length) {
          feedback.textContent = "Yes! You spelled it!";
          feedback.className = "feedback good";
          boxesEl.querySelectorAll(".box").forEach((b) => b.classList.add("correct"));
          succeed();
        }
      } else {
        box.classList.add("wrong");
        feedback.textContent = "Try that sound again!";
        feedback.className = "feedback oops";
        playWrongSound();
        setTimeout(() => box.classList.remove("wrong"), 400);
      }
    }

    actions.innerHTML = `<button class="pill-btn" id="clear-btn">Clear</button>`;
    actions.querySelector("#clear-btn").addEventListener("click", () => {
      cursor = 0;
      filled.fill("");
      usedIds.clear();
      bankTiles = letterTilesFor(item.word, 4);
      feedback.textContent = "";
      feedback.className = "feedback";
      paintBoxes();
      paintBank();
    });

    paintBoxes();
    paintBank();
    setTimeout(() => speakWord(item.word), 250);
  }

  function mountMissing(root, item) {
    const { area, feedback } = mountPrompt(root, item, "Which letter is missing?");
    const letters = item.word.split("");
    const vowelSpot = letters.findIndex((letter) => "aeiou".includes(letter));
    const blankIndex = vowelSpot >= 0 ? vowelSpot : 1;
    const answer = letters[blankIndex];
    const choices = shuffle([answer, ...distractors(item.word, 2)]);

    area.innerHTML = `
      <div class="blank-word" id="blank-word"></div>
      <div class="tile-bank" id="bank"></div>
    `;

    const blankWord = area.querySelector("#blank-word");
    letters.forEach((letter, i) => {
      const span = document.createElement("span");
      if (i === blankIndex) {
        span.className = "blank-letter";
        span.id = "blank";
        span.textContent = "_";
      } else {
        span.textContent = letter;
      }
      blankWord.appendChild(span);
    });

    const bank = area.querySelector("#bank");
    choices.forEach((letter) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = `tile${"aeiou".includes(letter) ? " vowel" : ""}`;
      tile.textContent = letter;
      tile.addEventListener("click", () => {
        const blank = area.querySelector("#blank");
        if (letter === answer) {
          blank.textContent = letter;
          blank.style.color = "var(--good)";
          blank.style.borderBottomColor = "var(--good)";
          feedback.textContent = "You found it!";
          feedback.className = "feedback good";
          bank.querySelectorAll(".tile").forEach((t) => t.classList.add("used"));
          succeed();
        } else {
          tile.classList.add("used");
          feedback.textContent = "Not that one — listen again!";
          feedback.className = "feedback oops";
          playWrongSound();
          setTimeout(() => speakWord(item.word), 450);
        }
      });
      bank.appendChild(tile);
    });

    setTimeout(() => speakWord(item.word), 250);
  }

  function mountBuild(root, item) {
    const { area, feedback, actions } = mountPrompt(
      root,
      item,
      "Build the word from the letters."
    );
    const letters = item.word.split("");
    let built = [];

    area.innerHTML = `
      <div class="answer-slots" id="slots"></div>
      <div class="tile-bank" id="bank"></div>
    `;

    const slotsEl = area.querySelector("#slots");
    const bankEl = area.querySelector("#bank");
    const pool = shuffle(letters.map((letter, i) => ({ letter, id: `${letter}-${i}` })));

    function paintSlots() {
      slotsEl.innerHTML = "";
      for (let i = 0; i < letters.length; i += 1) {
        const slot = document.createElement("div");
        slot.className = `slot${built[i] ? " filled" : ""}`;
        slot.textContent = built[i] ? built[i].letter : "";
        slotsEl.appendChild(slot);
      }
    }

    function paintBank() {
      bankEl.innerHTML = "";
      pool.forEach((itemLetter) => {
        const used = built.some((b) => b.id === itemLetter.id);
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = `tile${"aeiou".includes(itemLetter.letter) ? " vowel" : ""}${used ? " used" : ""}`;
        tile.textContent = itemLetter.letter;
        tile.disabled = used;
        tile.addEventListener("click", () => {
          if (built.length >= letters.length) return;
          built.push(itemLetter);
          paintSlots();
          paintBank();
          if (built.length === letters.length) check();
        });
        bankEl.appendChild(tile);
      });
    }

    function check() {
      const guess = built.map((b) => b.letter).join("");
      const slots = [...slotsEl.children];
      if (guess === item.word) {
        slots.forEach((s) => s.classList.add("correct"));
        feedback.textContent = "Awesome building!";
        feedback.className = "feedback good";
        succeed();
      } else {
        slots.forEach((s) => s.classList.add("wrong"));
        feedback.textContent = "Almost — clear and try again!";
        feedback.className = "feedback oops";
        playWrongSound();
        setTimeout(() => {
          built = [];
          paintSlots();
          paintBank();
        }, 700);
      }
    }

    actions.innerHTML = `<button class="pill-btn" id="clear-btn">Clear</button>`;
    actions.querySelector("#clear-btn").addEventListener("click", () => {
      built = [];
      feedback.textContent = "";
      feedback.className = "feedback";
      paintSlots();
      paintBank();
    });

    paintSlots();
    paintBank();
    setTimeout(() => speakWord(item.word), 250);
  }

  let advancing = false;

  function goToNextWord(delay) {
    setTimeout(() => {
      state.index += 1;
      advancing = false;
      if (state.index >= state.queue.length) {
        state.screen = "done";
      }
      render();
    }, delay);
  }

  function succeed() {
    if (advancing) return;
    advancing = true;
    state.stars += 1;
    burstConfetti();
    playYaySound();
    showToast("Yay!");
    const starRow = document.getElementById("star-row");
    if (starRow) starRow.textContent = `Score: ${state.stars} / ${state.queue.length}`;
    goToNextWord(1500);
  }

  function skipWord() {
    if (advancing) return;
    advancing = true;
    cancelSpeech();
    showToast("Skipped — no point");
    goToNextWord(450);
  }

  function scoreMessage(score) {
    if (score >= 8) {
      return {
        emoji: "🌟",
        title: "Superstar!",
        body: "Amazing spelling! You crushed this round.",
        phrase: "superstar",
        celebrate: true,
      };
    }
    if (score >= 5) {
      return {
        emoji: "💪",
        title: "Nice work!",
        body: "You're getting stronger. Let's try another round!",
        phrase: "nice-work",
        celebrate: false,
      };
    }
    return {
      emoji: "🌱",
      title: "Keep going!",
      body: "Every try helps you grow. You can do it!",
      phrase: "keep-trying",
      celebrate: false,
    };
  }

  function animateScore(el, target) {
    const start = performance.now();
    const duration = 900;
    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) * (1 - t);
      el.textContent = String(Math.round(eased * target));
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function renderDone() {
    const total = state.queue.length || window.ROUND_SIZE;
    const score = state.stars;
    const msg = scoreMessage(score);
    app.innerHTML = `
      <section class="screen done-card game-card">
        <p class="prompt-emoji score-pop">${msg.emoji}</p>
        <p class="score-line"><span id="score-n">0</span> / ${total}</p>
        <h1 class="score-title">${msg.title}</h1>
        <p>${msg.body}</p>
        <div class="actions">
          <button class="primary-btn" id="again-btn">Play again</button>
          <button class="pill-btn" id="home-btn">Choose a new game</button>
        </div>
      </section>
    `;
    animateScore(app.querySelector("#score-n"), score);
    if (msg.celebrate) burstConfetti();
    speakPhrase(msg.phrase);
    app.querySelector("#again-btn").addEventListener("click", startGame);
    app.querySelector("#home-btn").addEventListener("click", () => {
      cancelSpeech();
      state.screen = "home";
      render();
    });
  }

  preloadAudio();
  render();
})();
