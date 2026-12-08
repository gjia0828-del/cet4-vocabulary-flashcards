const words = Array.isArray(window.CET4_WORDS) ? window.CET4_WORDS : [];

const elements = {
  countHard: document.getElementById("countHard"),
  countMedium: document.getElementById("countMedium"),
  countHighschool: document.getElementById("countHighschool"),
  countHighfreq: document.getElementById("countHighfreq"),
  countAll: document.getElementById("countAll"),
  shuffleToggle: document.getElementById("shuffleToggle"),
  speakButton: document.getElementById("speakButton"),
  speakLabel: document.getElementById("speakLabel"),
  studyPanel: document.getElementById("studyPanel"),
  completionPanel: document.getElementById("completionPanel"),
  completionText: document.getElementById("completionText"),
  levelBadge: document.getElementById("levelBadge"),
  progressText: document.getElementById("progressText"),
  progressFill: document.getElementById("progressFill"),
  card: document.getElementById("studyCard"),
  cardPrompt: document.getElementById("cardPrompt"),
  cardNumber: document.getElementById("cardNumber"),
  cardHint: document.getElementById("cardHint"),
  word: document.getElementById("wordText"),
  phonetic: document.getElementById("phoneticText"),
  answerArea: document.getElementById("answerArea"),
  pos: document.getElementById("posText"),
  definition: document.getElementById("definitionText"),
  prevButton: document.getElementById("prevButton"),
  primaryButton: document.getElementById("primaryButton"),
  restartButton: document.getElementById("restartButton"),
  againButton: document.getElementById("againButton"),
  modeButtons: Array.from(document.querySelectorAll(".mode-tab")),
};

const levelLabels = {
  highfreq: "高三高频",
  hard: "高难",
  medium: "较难",
  highschool: "高中易错",
  all: "全部",
};

const speech = window.speechSynthesis || null;
let englishVoices = [];

const state = {
  mode: "highfreq",
  shuffle: true,
  deck: [],
  index: 0,
  revealed: false,
  completed: false,
  animating: false,
};

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("cet4-card-settings-v2") || "{}");
    if (["highfreq", "hard", "medium", "highschool", "all"].includes(saved.mode)) state.mode = saved.mode;
    if (typeof saved.shuffle === "boolean") state.shuffle = saved.shuffle;
  } catch (error) {
    // Local settings are optional; the study flow still works without storage access.
  }
}

function saveSettings() {
  try {
    localStorage.setItem(
      "cet4-card-settings-v2",
      JSON.stringify({ mode: state.mode, shuffle: state.shuffle })
    );
  } catch (error) {
    // Ignore storage restrictions when the page is opened directly from disk.
  }
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getWordsForMode(mode) {
  if (mode === "highfreq") {
    return words
      .filter((item) => item.level === "高三高频")
      .sort((a, b) => (a.rank ?? 999999) - (b.rank ?? 999999));
  }
  if (mode === "hard") return words.filter((item) => item.level === "高难");
  if (mode === "medium") return words.filter((item) => item.level === "较难");
  if (mode === "highschool") return words.filter((item) => item.level === "高中易错");
  return [...words].sort((a, b) => a.id - b.id);
}

function buildDeck() {
  const filtered = getWordsForMode(state.mode);
  state.deck = state.shuffle ? shuffle(filtered) : filtered;
  state.index = 0;
  state.revealed = false;
  state.completed = false;
}

function setMode(mode) {
  if (state.animating || !["highfreq", "hard", "medium", "highschool", "all"].includes(mode)) return;
  state.mode = mode;
  saveSettings();
  elements.modeButtons.forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  buildDeck();
  render({ animate: true });
}

function formatNumber(value) {
  return String(value).padStart(2, "0");
}

function refreshVoices() {
  if (!speech) return;
  englishVoices = speech
    .getVoices()
    .filter((voice) => voice.lang.toLowerCase().startsWith("en"));
}

function preferredEnglishVoice() {
  return (
    englishVoices.find((voice) => /^en[-_]US$/i.test(voice.lang) && /natural|samantha|alex|google/i.test(voice.name)) ||
    englishVoices.find((voice) => /^en[-_]US$/i.test(voice.lang)) ||
    englishVoices.find((voice) => /^en[-_]GB$/i.test(voice.lang)) ||
    englishVoices[0] ||
    null
  );
}

function stopSpeaking() {
  if (!speech) return;
  speech.cancel();
  elements.speakButton.classList.remove("is-speaking");
  elements.speakLabel.textContent = "发音";
}

function speakCurrent() {
  if (!speech || !state.deck[state.index]) return;
  stopSpeaking();
  const current = state.deck[state.index];
  const utterance = new SpeechSynthesisUtterance(current.word);
  utterance.lang = "en-US";
  utterance.rate = 0.84;
  utterance.pitch = 1;
  const voice = preferredEnglishVoice();
  if (voice) utterance.voice = voice;
  utterance.onstart = () => {
    elements.speakButton.classList.add("is-speaking");
    elements.speakLabel.textContent = "播放中";
  };
  utterance.onend = () => {
    elements.speakButton.classList.remove("is-speaking");
    elements.speakLabel.textContent = "发音";
  };
  utterance.onerror = () => {
    elements.speakButton.classList.remove("is-speaking");
    elements.speakLabel.textContent = "重试发音";
  };
  speech.speak(utterance);
}

function updateModeCounts() {
  elements.countHighfreq.textContent = String(words.filter((item) => item.level === "高三高频").length);
  elements.countHard.textContent = String(words.filter((item) => item.level === "高难").length);
  elements.countMedium.textContent = String(words.filter((item) => item.level === "较难").length);
  elements.countHighschool.textContent = String(words.filter((item) => item.level === "高中易错").length);
  elements.countAll.textContent = String(words.length);
}

function render({ animate = false } = {}) {
  if (state.completed) {
    elements.studyPanel.hidden = true;
    elements.completionPanel.hidden = false;
    elements.completionText.textContent = `你已经复习完「${levelLabels[state.mode]}」中的 ${state.deck.length} 个单词。`;
    return;
  }

  elements.studyPanel.hidden = false;
  elements.completionPanel.hidden = true;

  const current = state.deck[state.index];
  if (!current) return;

  const renderContent = () => {
    stopSpeaking();
    elements.word.textContent = current.word;
    elements.phonetic.textContent = current.phonetic || "暂无音标";
    elements.definition.textContent = current.definition;
    elements.pos.textContent = current.pos || "释义";
    elements.levelBadge.textContent = current.level;
    elements.levelBadge.classList.toggle("is-medium", current.level === "较难");
    elements.levelBadge.classList.toggle("is-highschool", current.level === "高中易错");
    elements.levelBadge.classList.toggle("is-highfreq", current.level === "高三高频");
    elements.progressText.textContent = `${state.index + 1} / ${state.deck.length}`;
    elements.progressFill.style.width = `${((state.index + 1) / state.deck.length) * 100}%`;
    elements.cardNumber.textContent = formatNumber(state.index + 1);
    elements.prevButton.disabled = state.index === 0;
    elements.card.classList.remove("is-revealed");
    elements.answerArea.setAttribute("aria-hidden", "true");
    elements.cardPrompt.textContent = "先回忆中文意思";
    elements.cardHint.lastChild.textContent = " 点击卡片查看中文";
    elements.primaryButton.textContent = "查看中文";
    elements.card.setAttribute("aria-label", `单词 ${current.word}，点击查看中文释义`);
    elements.speakButton.setAttribute("aria-label", `播放单词 ${current.word} 的发音`);
  };

  if (!animate) {
    renderContent();
    return;
  }

  state.animating = true;
  elements.card.classList.remove("card-is-entering");
  elements.card.classList.add("card-is-leaving");
  window.setTimeout(() => {
    renderContent();
    elements.card.classList.remove("card-is-leaving");
    elements.card.classList.add("card-is-entering");
    window.setTimeout(() => {
      elements.card.classList.remove("card-is-entering");
      state.animating = false;
    }, 270);
  }, 170);
}

function reveal() {
  if (state.revealed || state.completed) return;
  state.revealed = true;
  elements.card.classList.add("is-revealed");
  elements.answerArea.setAttribute("aria-hidden", "false");
  elements.cardPrompt.textContent = "答案已揭晓";
  elements.cardHint.lastChild.textContent = " 点击卡片进入下一个";
  elements.primaryButton.textContent =
    state.index === state.deck.length - 1 ? "完成本轮" : "下一个单词";
  elements.card.setAttribute(
    "aria-label",
    `${state.deck[state.index].word}，中文释义：${state.deck[state.index].definition}。点击进入下一个单词`
  );
}

function advance() {
  if (state.animating) return;
  if (!state.revealed) {
    reveal();
    return;
  }

  if (state.index >= state.deck.length - 1) {
    state.completed = true;
    elements.studyPanel.hidden = true;
    elements.completionPanel.hidden = false;
    elements.completionText.textContent = `你已经复习完「${levelLabels[state.mode]}」中的 ${state.deck.length} 个单词。`;
    return;
  }

  state.index += 1;
  state.revealed = false;
  render({ animate: true });
}

function previous() {
  if (state.index === 0 || state.animating) return;
  state.index -= 1;
  state.revealed = false;
  render({ animate: true });
}

function restart() {
  if (state.animating) return;
  buildDeck();
  render({ animate: true });
}

function setupEvents() {
  elements.modeButtons.forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.mode));
  });

  elements.shuffleToggle.addEventListener("change", () => {
    state.shuffle = elements.shuffleToggle.checked;
    saveSettings();
    restart();
  });

  elements.card.addEventListener("click", advance);
  elements.primaryButton.addEventListener("click", advance);
  elements.speakButton.addEventListener("click", (event) => {
    event.stopPropagation();
    speakCurrent();
  });
  elements.prevButton.addEventListener("click", previous);
  elements.restartButton.addEventListener("click", restart);
  elements.againButton.addEventListener("click", restart);

  elements.card.addEventListener("keydown", (event) => {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      advance();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.target instanceof HTMLButtonElement && (event.key === " " || event.key === "Enter")) return;

    if (event.code === "Space" || event.key === "Enter") {
      event.preventDefault();
      advance();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      previous();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      advance();
    } else if (event.key.toLowerCase() === "p") {
      event.preventDefault();
      speakCurrent();
    } else if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      restart();
    }
  });

  let touchStartX = null;
  elements.card.addEventListener(
    "touchstart",
    (event) => {
      touchStartX = event.changedTouches[0]?.clientX ?? null;
    },
    { passive: true }
  );

  elements.card.addEventListener(
    "touchend",
    (event) => {
      if (touchStartX === null) return;
      const delta = (event.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
      touchStartX = null;
      if (Math.abs(delta) < 55) return;
      if (delta > 0) previous();
      else advance();
    },
    { passive: true }
  );
}

function init() {
  readSettings();
  if (speech) {
    refreshVoices();
    speech.addEventListener("voiceschanged", refreshVoices);
  } else {
    elements.speakButton.disabled = true;
    elements.speakLabel.textContent = "不支持语音";
    elements.speakButton.title = "当前浏览器不支持语音朗读";
  }
  elements.shuffleToggle.checked = state.shuffle;
  updateModeCounts();
  elements.modeButtons.forEach((button) => {
    const active = button.dataset.mode === state.mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  buildDeck();
  setupEvents();
  render();
}

init();
