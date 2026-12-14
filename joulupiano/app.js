(() => {
  "use strict";

  // ---------- Sävelet ----------
  // Suomalaiset nimet: B = alennettu H, H = luonnollinen H.
  const NAMES_FI = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "B", "H"];
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);
  const nameOf = (m) => NAMES_FI[m % 12];
  const freq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function parsePitch(txt) {
    const r = /^([A-Ha-h])([#b]?)(-?\d)$/.exec(txt);
    if (!r) throw new Error("Tuntematon sävel: " + txt);
    let m = PC[r[1].toUpperCase()] + 12 * (Number(r[3]) + 1);
    if (r[2] === "#") m += 1;
    if (r[2] === "b") m -= 1;
    return m;
  }

  // ---------- Kappaleen jäsentäminen ----------
  function parseSong(song) {
    const notes = [];
    let bar = 0;
    for (const tok of song.melody.replace(/\|/g, " | ").trim().split(/\s+/)) {
      if (tok === "|") { bar++; continue; }
      const [p, d] = tok.split(":");
      const beats = d ? Number(d) : 1;
      const midi = /^R$/i.test(p) ? null : parsePitch(p);
      notes.push({ midi, beats, bar });
    }
    const verses = (song.verses || []).map((v, vi) => {
      const syl = v.replace(/\|/g, " ").trim().split(/\s+/);
      const out = [];
      let k = 0;
      notes.forEach((n) => {
        if (n.midi === null) { out.push(""); return; }
        const s = syl[k++];
        out.push(s === undefined ? "" : s === "_" ? "~" : s);
      });
      if (k !== syl.length) {
        console.warn(`${song.title}: säkeistössä ${vi + 1} on ${syl.length} tavua, mutta ${k} säveltä.`);
      }
      return out;
    });
    return { ...song, notes, verses, barsPerLine: song.barsPerLine || 4 };
  }

  // ---------- Ääni (Web Audio, kevyt piano-tyyppinen soundi) ----------
  let ctx = null;
  let master = null;
  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function playTone(midi, dur = 0.8) {
    const ac = audio();
    const t = ac.currentTime;
    const f = freq(midi);
    const g = ac.createGain();
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(f * 8, 9000), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(f * 2, 600), t + 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.25);
    const end = t + Math.max(dur, 0.15);
    g.gain.setTargetAtTime(0.0001, end, 0.08);
    lp.connect(g).connect(master);
    [[ "triangle", 1, 0.8 ], [ "sine", 2, 0.25 ], [ "sine", 3, 0.08 ]].forEach(([type, mul, vol]) => {
      const o = ac.createOscillator();
      const og = ac.createGain();
      o.type = type;
      o.frequency.value = f * mul;
      og.gain.value = vol;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(end + 0.6);
    });
  }

  // ---------- Elementit ----------
  const $ = (id) => document.getElementById(id);
  const el = {
    songSelect: $("songSelect"), sheet: $("sheet"), piano: $("piano"),
    message: $("message"), stars: $("stars"),
    playBtn: $("playBtn"), restartBtn: $("restartBtn"), loopBtn: $("loopBtn"),
    prevBtn: $("prevBtn"), hintBtn: $("hintBtn"), nextBtn: $("nextBtn"),
    practiceRestartBtn: $("practiceRestartBtn"),
    speed: $("speed"), speedOut: $("speedOut"),
    melodySound: $("melodySound"), showNames: $("showNames"),
    celebrate: $("celebrate"), againBtn: $("againBtn"), songSource: $("songSource"),
  };

  // ---------- Tila ----------
  const state = {
    song: null, verse: 0, pos: 0, mode: "listen",
    playing: false, started: false, loop: false, timer: null, stars: 0,
  };
  const keyEls = new Map(); // midi -> element
  let sylEls = [];

  const LOW_KEYS = "zsxdcvgbhnjm";
  const HIGH_KEYS = "q2w3er5t6y7ui9o0p";
  let kbdMap = new Map(); // näppäin -> midi

  // ---------- Piano ----------
  const compact = () => window.innerWidth < 700;
  let wasCompact = compact();
  window.addEventListener("resize", () => {
    if (compact() !== wasCompact) { wasCompact = compact(); buildPiano(); render(); }
  });
  function buildPiano() {
    const midis = state.song.notes.filter((n) => n.midi !== null).map((n) => n.midi);
    let lo, hi;
    if (compact()) {
      // Kapealla näytöllä vain kappaleen tarvitsemat koskettimet + yksi valkoinen kummallekin puolelle.
      lo = Math.min(...midis) - 1; while (isBlack(lo)) lo--;
      hi = Math.max(...midis) + 1; while (isBlack(hi)) hi++;
    } else {
      lo = Math.floor(Math.min(...midis) / 12) * 12;
      hi = Math.floor(Math.max(...midis) / 12) * 12 + 12;
      if (hi - lo < 24) hi = lo + 24;
    }
    const base = Math.floor(lo / 12) * 12;
    el.piano.innerHTML = "";
    keyEls.clear();
    kbdMap = new Map();
    const whites = [];
    for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    const w = 100 / whites.length;
    const chars = LOW_KEYS + HIGH_KEYS;
    for (let m = lo; m <= hi; m++) {
      const k = document.createElement("div");
      const ch = chars[m - base];
      if (ch) kbdMap.set(ch, m);
      k.className = "key " + (isBlack(m) ? "black" : "white");
      k.dataset.midi = m;
      k.setAttribute("aria-label", nameOf(m));
      if (isBlack(m)) {
        const wi = whites.indexOf(m - 1);
        k.style.left = `calc(${(wi + 1) * w}% - ${w * 0.3}%)`;
        k.style.width = `${w * 0.6}%`;
      } else {
        k.innerHTML =
          (m === 60 ? '<span class="dot" title="Keski-C"></span>' : "") +
          `<span class="label">${nameOf(m)}</span>` +
          (ch ? `<span class="kbd">${ch.toUpperCase()}</span>` : "");
      }
      el.piano.appendChild(k);
      keyEls.set(m, k);
    }
  }

  // Kosketus ja hiiri: monikosketus toimii, liu'uttaminen ei soita vahingossa.
  el.piano.addEventListener("pointerdown", (e) => {
    const k = e.target.closest(".key");
    if (!k) return;
    e.preventDefault();
    pressKey(Number(k.dataset.midi));
  });

  document.addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;
    if (e.key === " ") {
      e.preventDefault();
      state.mode === "listen" ? togglePlay() : playHint();
      return;
    }
    const m = kbdMap.get(e.key.toLowerCase());
    if (m !== undefined) pressKey(m);
  });

  function flash(m, cls, ms) {
    const k = keyEls.get(m);
    if (!k) return;
    k.classList.remove(cls);
    void k.offsetWidth;
    k.classList.add(cls);
    setTimeout(() => k.classList.remove(cls), ms);
  }

  function pressKey(m) {
    playTone(m, 0.7);
    flash(m, "pressed", 160);
    const target = state.song.notes[state.pos];
    const ok = target && target.midi === m;
    if (state.mode === "practice") {
      if (!state.started || !target) return;
      if (ok) {
        addStar();
        const nxt = nextIndex(state.pos);
        if (nxt === -1) { state.pos = state.song.notes.length; render(); finish(); return; }
        state.pos = nxt;
        setMsg(cheer());
        render();
      } else {
        flash(target.midi, "wrong", 300);
        setMsg("Melkein! Etsi vihreä kosketin 💚");
      }
    } else if (ok && state.playing) {
      addStar();
    }
  }

  // ---------- Nuottirivi ja sanat ----------
  function buildSheet() {
    const s = state.song;
    el.sheet.innerHTML = "";
    sylEls = [];
    const syl = s.verses[state.verse] || [];
    if (s.verses.length > 1) {
      const vs = document.createElement("div");
      vs.className = "line";
      vs.innerHTML = "<b>Säkeistö:</b> " + s.verses.map((_, i) =>
        `<button class="mode${i === state.verse ? " active" : ""}" data-verse="${i}" style="padding:4px 14px;font-size:1rem">${i + 1}</button>`
      ).join(" ");
      vs.style.alignItems = "center";
      vs.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
        state.verse = Number(b.dataset.verse);
        buildSheet();
        render();
      }));
      vs.querySelectorAll("button").forEach((b) => { b.style.borderColor = "var(--gold)"; b.style.color = b.classList.contains("active") ? "#fff" : "var(--ink)"; });
      el.sheet.appendChild(vs);
    }
    let line = null, barEl = null, curBar = -1;
    s.notes.forEach((n, i) => {
      if (n.bar !== curBar) {
        if (n.bar % s.barsPerLine === 0 || !line) {
          line = document.createElement("div");
          line.className = "line";
          el.sheet.appendChild(line);
        }
        barEl = document.createElement("div");
        barEl.className = "bar";
        line.appendChild(barEl);
        curBar = n.bar;
      }
      const d = document.createElement("div");
      d.className = "syl" + (n.beats < 1 ? " short" : "");
      d.title = n.midi === null ? "tauko" : nameOf(n.midi);
      const word = n.midi === null ? "𝄽" : syl[i] || "•";
      const note = n.midi === null ? "" : nameOf(n.midi) + (n.beats >= 2 ? " –" : "");
      d.innerHTML = `<span class="word">${word}</span><span class="note">${note}</span>`;
      d.addEventListener("click", () => jumpTo(i));
      barEl.appendChild(d);
      sylEls.push(d);
    });
  }

  // ---------- Korostus ----------
  function nextIndex(i) {
    const n = state.song.notes;
    for (let j = i + 1; j < n.length; j++) if (n[j].midi !== null) return j;
    return -1;
  }

  function render() {
    const notes = state.song.notes;
    const active = state.started && state.pos < notes.length;
    const cur = active ? state.pos : -1;
    // Ennen aloitusta ensimmäinen kosketin näkyy keltaisena (seuraava).
    const nxt = !state.started ? nextIndex(-1) : active ? nextIndex(cur) : -1;
    keyEls.forEach((k) => k.classList.remove("current", "next"));
    sylEls.forEach((s, i) => {
      s.classList.toggle("current", i === cur);
      s.classList.toggle("next", i === nxt);
      s.classList.toggle("done", state.started && i < state.pos);
    });
    if (cur >= 0 && notes[cur].midi !== null) keyEls.get(notes[cur].midi)?.classList.add("current");
    if (nxt >= 0) keyEls.get(notes[nxt].midi)?.classList.add("next");
    const s = sylEls[cur >= 0 ? cur : nxt];
    if (s) s.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // ---------- Kuuntele-tila ----------
  const beatSec = () => 60 / (state.song.tempo * (Number(el.speed.value) / 100));

  function step() {
    const notes = state.song.notes;
    if (state.pos >= notes.length) {
      if (state.loop) {
        state.pos = 0;
        state.timer = setTimeout(step, beatSec() * 1000);
        render();
        return;
      }
      stop();
      state.started = false;
      state.pos = 0;
      render();
      setMsg("Valmis! 🎉 Paina ▶ Soita, niin kappale soi uudestaan.");
      return;
    }
    const n = notes[state.pos];
    const dur = n.beats * beatSec();
    if (n.midi !== null && el.melodySound.checked) {
      playTone(n.midi, dur * 0.9);
      flash(n.midi, "pressed", Math.min(160, dur * 800));
    }
    render();
    state.timer = setTimeout(() => { state.pos++; step(); }, dur * 1000);
  }

  function play() {
    audio();
    clearTimeout(state.timer);
    state.playing = true;
    state.started = true;
    el.playBtn.textContent = "⏸ Tauko";
    setMsg(el.melodySound.checked ? "Kuuntele ja katso: vihreä soi nyt, keltainen seuraavaksi." : "Soita sinä! Paina vihreää kosketinta.");
    step();
  }

  function stop() {
    clearTimeout(state.timer);
    state.playing = false;
    el.playBtn.textContent = state.started ? "▶ Jatka" : "▶ Soita";
  }

  function togglePlay() {
    if (state.playing) { stop(); setMsg("Tauko. Paina ▶ Jatka, kun olet valmis."); }
    else play();
  }

  function restart() {
    const was = state.playing;
    stop();
    state.pos = 0;
    state.started = false;
    el.playBtn.textContent = "▶ Soita";
    render();
    if (was || state.mode === "practice") {
      if (state.mode === "listen") play(); else startPractice();
    } else setMsg("Alussa ollaan. Paina ▶ Soita.");
  }

  // ---------- Harjoittele-tila ----------
  function startPractice() {
    state.started = true;
    state.pos = nextIndex(-1);
    setMsg("Paina vihreää kosketinta. Keltainen on seuraava.");
    render();
  }

  function playHint() {
    const n = state.song.notes[state.pos];
    if (n && n.midi !== null) { playTone(n.midi, 0.8); flash(n.midi, "pressed", 200); }
  }

  function moveBy(dir) {
    const n = state.song.notes;
    let j = state.pos + dir;
    while (j >= 0 && j < n.length && n[j].midi === null) j += dir;
    if (j < 0 || j >= n.length) return;
    state.pos = j;
    render();
    playHint();
  }

  function jumpTo(i) {
    if (state.song.notes[i].midi === null) return;
    state.pos = i;
    state.started = true;
    if (state.mode === "listen") {
      if (state.playing) { clearTimeout(state.timer); step(); }
      else { stop(); render(); playHint(); }
    } else { render(); playHint(); }
  }

  function finish() {
    el.celebrate.hidden = false;
    setMsg("Koko kappale soitettu! 🌟");
  }

  // ---------- Muut ----------
  const CHEERS = ["Hyvä! 👍", "Oikein! ⭐", "Jee! 🎄", "Mahtavaa! 🎅", "Hienoa! ❄️", "Taitava! 🦌"];
  const cheer = () => CHEERS[Math.floor(Math.random() * CHEERS.length)];
  function addStar() { state.stars++; el.stars.textContent = "⭐ " + state.stars; }
  function setMsg(t) { el.message.textContent = t; }

  function setMode(mode) {
    stop();
    state.mode = mode;
    state.pos = 0;
    state.started = false;
    el.playBtn.textContent = "▶ Soita";
    document.querySelectorAll(".mode[data-mode]").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    document.querySelectorAll(".listen-only").forEach((x) => (x.hidden = mode !== "listen"));
    document.querySelectorAll(".practice-only").forEach((x) => (x.hidden = mode !== "practice"));
    if (mode === "practice") startPractice();
    else { setMsg("Paina ▶ Soita, niin kuulet kappaleen. Vihreä kosketin soi nyt, keltainen seuraavaksi."); render(); }
  }

  function loadSong(i) {
    stop();
    state.song = parseSong(window.SONGS[i]);
    state.verse = 0;
    el.songSource.textContent = state.song.source ? "Kappaleen tiedot: " + state.song.source : "";
    buildPiano();
    buildSheet();
    setMode(state.mode);
  }

  // Tapahtumat
  document.querySelectorAll(".mode[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  el.playBtn.addEventListener("click", togglePlay);
  el.restartBtn.addEventListener("click", restart);
  el.practiceRestartBtn.addEventListener("click", restart);
  el.loopBtn.addEventListener("click", () => {
    state.loop = !state.loop;
    el.loopBtn.setAttribute("aria-pressed", String(state.loop));
  });
  el.prevBtn.addEventListener("click", () => moveBy(-1));
  el.nextBtn.addEventListener("click", () => moveBy(1));
  el.hintBtn.addEventListener("click", playHint);
  el.speed.addEventListener("input", () => { el.speedOut.textContent = el.speed.value + " %"; });
  el.showNames.addEventListener("change", () => document.body.classList.toggle("hide-names", !el.showNames.checked));
  el.againBtn.addEventListener("click", () => { el.celebrate.hidden = true; restart(); });
  el.songSelect.addEventListener("change", () => loadSong(Number(el.songSelect.value)));

  window.SONGS.forEach((s, i) => {
    const o = document.createElement("option");
    o.value = i;
    o.textContent = `${s.emoji || "🎵"} ${s.title}`;
    el.songSelect.appendChild(o);
  });

  // Lumisade
  const snow = $("snow");
  for (let i = 0; i < 28; i++) {
    const f = document.createElement("span");
    f.className = "flake";
    f.textContent = "❄";
    f.style.left = Math.random() * 100 + "vw";
    f.style.fontSize = 8 + Math.random() * 14 + "px";
    f.style.animationDuration = 8 + Math.random() * 12 + "s";
    f.style.animationDelay = -Math.random() * 20 + "s";
    snow.appendChild(f);
  }

  loadSong(0);
})();
