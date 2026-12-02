import { PLAYTEST_API } from './config.js';
import { avatars, drawArtifact, drawPortrait } from './assets/game/sprites.js?v=playtest-2';

const byId = (id) => document.getElementById(id);
const sessionKey = 'concept-hunters-playtest-session';
const saveKey = 'concept-hunters-gemini-v1';
const screens = ['intro', 'create', 'encounter', 'rewards'];
const encounterIds = ['quiet-seat', 'less-sugar', 'repeat'];
const damageByVerdict = { natural_success: 100, paraphrase_success: 60, partial: 30, unsuccessful: 0, needs_clarification: 0 };
const avatarIds = ['amber', 'leaf', 'indigo'];
const rewards = [['✷', 'joke'], ['≋', 'recipe'], ['✦', 'art']];
const barista = { hair: '#502834', coat: '#a45865' };
const requestedLocale = navigator.language || 'en';
const boot = requestedLocale.startsWith('zh') ? {
  loading: '正在連接 Gemini…',
  missing: '請在本機 .env.local 設定 GEMINI_API_KEY，再按重試連線。',
  credentials: 'Gemini 金鑰或專案權限有問題，請確認後再試。',
  quota: 'Gemini 免費額度或請求速率暫時受限，請稍後再試。',
  failure: '暫時無法載入 Gemini 輸出的遊戲文字。',
  retry: '重試連線',
  invite: '輸入試玩碼',
  join: '開始內部試玩',
  joining: '正在連線，後端剛啟動時可能需要約一分鐘。',
  invalidInvite: '這組試玩碼無效，請確認後再試。',
} : {
  loading: 'Connecting to Gemini…',
  missing: 'Set GEMINI_API_KEY in .env.local and retry the connection.',
  credentials: 'Check the Gemini key and project permissions.',
  quota: 'The Gemini free quota or rate limit has been reached. Try again later.',
  failure: 'Gemini could not load the game text.',
  retry: 'Retry connection',
  invite: 'Playtest code',
  join: 'Join the internal playtest',
  joining: 'Connecting. A cold start can take about a minute.',
  invalidInvite: 'This playtest code is invalid. Please check it and try again.',
};

let content = null;
let playtestSession = PLAYTEST_API && readStorage(sessionStorage, sessionKey);
let contextRevision = null;
let state = readStorage(localStorage, saveKey);
let pending = false;
let setupPending = false;

function readStorage(storage, key) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}

function writeStorage(storage, key, value) {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ }
}

function labels() { return content.labels; }
function current() { return content.encounters[encounterIds[state.index]]; }
function opening() { return current().opening; }
function num(value) { return new Intl.NumberFormat(content.interfaceLanguage).format(value); }
function score(value, total) { return `${num(value)} / ${num(total)}`; }

function pairOf({ interfaceLanguage, targetLanguage }) { return { interfaceLanguage, targetLanguage }; }
function samePair(left, right) {
  return left && right && left.interfaceLanguage === right.interfaceLanguage && left.targetLanguage === right.targetLanguage;
}
function selection() {
  return pairOf({ interfaceLanguage: byId('interface-language').value, targetLanguage: byId('target-language').value });
}

function show(id) {
  for (const screen of screens) byId(screen).hidden = screen !== id;
  byId(id).querySelector('h1, h2')?.focus({ preventScroll: true });
}

function showVictory() {
  const victory = byId('victory');
  const result = state.lastResult;
  drawArtifact(byId('artifact'), state.index);
  byId('victory-title').textContent = labels().artifactRecovered ?? labels().natural_success;
  byId('victory-next').textContent = (state.index + 1 === encounterIds.length
    ? labels().viewRewards ?? labels().rewards
    : labels().nextEncounter ?? labels().continue);
  byId('victory-learning').hidden = !result;
  if (result) {
    byId('victory-reply').textContent = result.npcReply;
    byId('victory-coach').textContent = result.coachNote;
    showVocabulary(byId('victory-vocabulary'), result.vocabulary);
  }
  victory.showModal();
  byId('victory-title').focus({ preventScroll: true });
  byId('victory-title').closest('.victory-scroll').scrollTop = 0;
}

function defeatMonster() {
  const mist = byId('mist');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    showVictory();
    return;
  }
  mist.closest('.encounter-stage').scrollIntoView({ block: 'start', behavior: 'instant' });
  mist.classList.add('defeated');
  const animation = mist.getAnimations().find((effect) => effect.animationName === 'mist-defeat');
  if (animation) animation.finished.then(showVictory, showVictory);
  else showVictory();
}

function showHP() {
  byId('hp').value = state.hp;
  byId('hp-text').textContent = `${score(state.hp, 100)} ${labels().hp}`;
  const knockedOut = state.hp === 0;
  for (const id of ['attempt', 'hint', 'simplify', 'next']) byId(id).hidden = knockedOut;
}

function showPlayer() { byId('player').textContent = `${state.nickname} · ${num(state.xp)} ${labels().xp}`; }

function busy(active) {
  pending = active;
  for (const id of ['send', 'hint', 'simplify', 'next']) byId(id).disabled = active;
  byId('answer').readOnly = active;
}

function setHint(text) {
  byId('support').textContent = text;
  byId('support').hidden = !text;
}

function feedback(result) {
  byId('feedback').hidden = false;
  byId('verdict').textContent = result.damage
    ? `${labels()[result.verdict]} · −${num(result.damage)} ${labels().hp}`
    : labels()[result.verdict];
  byId('coach').textContent = result.coachNote;
  byId('npc').textContent = result.npcReply;
  showVocabulary(byId('vocabulary'), result.vocabulary);
  drawPortrait(byId('barista'), barista, result.verdict.endsWith('_success') ? 'understood' : 'confused');
  byId('next').textContent = labels().continue;
}

function showVocabulary(element, vocabulary) {
  element.replaceChildren();
  element.hidden = !vocabulary;
  if (!vocabulary) return;
  const term = document.createElement('bdi');
  term.lang = content.targetLanguage;
  term.textContent = vocabulary.expression;
  element.append(term, ' · ', vocabulary.gloss);
}

function displayEncounter() {
  if (state.contextRevision !== contextRevision) {
    state.contextRevision = contextRevision;
    state.turnContext = current().context;
    if (state.hp !== 0) state.lastResult = null;
    delete state.opening;
    delete state.history;
    writeStorage(localStorage, saveKey, state);
  }
  show('encounter');
  byId('quest-count').textContent = `${labels().encounter} ${score(state.index + 1, encounterIds.length)}`;
  byId('task').textContent = state.simplified ? current().simplifiedTask : current().task;
  showPlayer();
  byId('npc').textContent = opening();
  byId('feedback').hidden = true;
  byId('error').hidden = true;
  byId('answer').value = '';
  byId('next').textContent = labels().skip;
  setHint('');
  byId('mist').classList.remove('hit', 'defeated');
  byId('mist').classList.toggle('vanish', state.hp === 0);
  showHP();
  drawPortrait(byId('barista'), barista);
  if (state.lastResult) feedback(state.lastResult);
  if (state.hp === 0) showVictory();
}

function displayRewards() {
  show('rewards');
  const completed = state.results.filter((result) => result === 'success').length;
  byId('summary').textContent = `${labels().completed} ${score(completed, encounterIds.length)} · ${num(state.xp)} ${labels().xp}`;
  const options = byId('reward-options');
  options.replaceChildren();
  rewards.forEach(([icon, id]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = state.reward !== null;
    button.setAttribute('aria-pressed', String(state.reward === id));
    const symbol = document.createElement('span');
    symbol.className = 'reward-icon';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = icon;
    button.append(symbol, content.rewards[id].label);
    button.addEventListener('click', () => {
      state.reward = id;
      writeStorage(localStorage, saveKey, state);
      displayRewards();
      byId('reward-content').focus();
    });
    options.append(button);
  });
  const benefit = byId('reward-content');
  benefit.tabIndex = -1;
  benefit.hidden = state.reward === null;
  benefit.replaceChildren();
  if (state.reward === null) return;
  if (state.reward === 'art') {
    const art = document.createElement('canvas');
    art.className = 'reward-portrait';
    art.width = 17;
    art.height = 20;
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', content.rewards.art.label);
    drawPortrait(art, avatars[state.avatar]);
    benefit.append(art);
  }
  benefit.append(content.rewards[state.reward].description);
}

function startNext() {
  if (pending) return;
  state.results.push(state.success ? 'success' : state.lastResult ? 'attempted' : 'skipped');
  Object.assign(state, {
    index: state.index + 1, hp: 100, success: false, lastResult: null, simplified: false,
  });
  state.turnContext = current()?.context ?? null;
  writeStorage(localStorage, saveKey, state);
  if (state.index === encounterIds.length) displayRewards();
  else displayEncounter();
}

function showIntro() {
  syncLanguageControls();
  show('intro');
}

function renderAvatars() {
  const options = byId('avatars');
  options.replaceChildren();
  for (const [index, avatar] of avatars.entries()) {
    const label = document.createElement('label');
    label.className = 'avatar';
    const radio = document.createElement('input');
    Object.assign(radio, { type: 'radio', name: 'avatar', value: String(index), checked: index === 0 });
    const canvas = document.createElement('canvas');
    canvas.width = 17;
    canvas.height = 20;
    canvas.setAttribute('aria-hidden', 'true');
    drawPortrait(canvas, avatar);
    const name = document.createElement('span');
    name.textContent = content.avatars[avatarIds[index]];
    label.append(radio, canvas, name);
    options.append(label);
  }
}

function applyCopy() {
  document.documentElement.lang = content.interfaceLanguage;
  document.documentElement.dir = content.interfaceLanguage === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-copy]').forEach((element) => {
    element.textContent = labels()[element.dataset.copy];
  });
  byId('mode').textContent = labels().mode;
  byId('answer').placeholder = labels().answerPlaceholder;
  byId('hp').setAttribute('aria-label', labels().monster);
  byId('npc').lang = content.targetLanguage;
  byId('victory-reply').lang = content.targetLanguage;
  renderAvatars();
  byId('languages').hidden = false;
  byId('start').hidden = false;
}

function syncLanguageControls() {
  const ready = Boolean(!setupPending && samePair(content, selection()));
  byId('apply-languages').disabled = setupPending || ready;
  byId('interface-language').disabled = setupPending;
  byId('target-language').disabled = setupPending;
  byId('start').disabled = !ready;
  byId('resume').disabled = !ready;
  byId('resume').hidden = !samePair(state?.languages, content);
}

function setSetupError(message) {
  byId('setup-error').textContent = message;
  byId('setup-error').hidden = !message;
}

function showInvite() {
  playtestSession = null;
  writeStorage(sessionStorage, sessionKey, null);
  byId('invite-panel').hidden = false;
  byId('mode').textContent = '';
  byId('retry-setup').hidden = true;
  byId('invite-code').focus({ preventScroll: true });
}

function inviteStatus(message) {
  byId('invite-status').textContent = message;
}

async function request(path, data) {
  const headers = {};
  if (PLAYTEST_API && playtestSession) headers.Authorization = `Bearer ${playtestSession}`;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const url = PLAYTEST_API ? new URL(path, PLAYTEST_API) : path;
  const response = await fetch(url, {
    headers,
    ...(data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function loadLanguages(pair, restoreCached = false) {
  const key = `${saveKey}:copy:${contextRevision}:${pair.interfaceLanguage}:${pair.targetLanguage}`;
  setupPending = true;
  syncLanguageControls();
  setSetupError('');
  byId('mode').textContent = content ? labels().saving : boot.loading;
  try {
    content = (restoreCached && readStorage(sessionStorage, key)) || await request('./api/setup', pair);
    writeStorage(sessionStorage, key, content);
    applyCopy();
  } catch (error) {
    if (PLAYTEST_API && error.message === 'auth_required') {
      showInvite();
      return;
    }
    const message = error.message === 'quota' ? (content ? labels().quota : boot.quota)
      : error.message === 'credentials' ? boot.credentials
        : content ? labels().retry : boot.failure;
    setSetupError(message);
    byId('mode').textContent = content ? labels().mode : '';
    byId('retry-setup').hidden = Boolean(content);
  } finally {
    setupPending = false;
    syncLanguageControls();
  }
}

function defaultLocale(languages) {
  const requested = new Intl.Locale(requestedLocale);
  if (requested.language === 'zh') return requested.script === 'Hans' || ['CN', 'SG'].includes(requested.region) ? 'zh-CN' : 'zh-TW';
  return languages.find(({ code }) => code === requested.language)?.code || 'en';
}

async function initialize() {
  byId('mode').textContent = boot.loading;
  byId('retry-setup').hidden = true;
  setSetupError('');
  if (PLAYTEST_API && !playtestSession) {
    showInvite();
    return;
  }
  try {
    const status = await request('./api/status');
    if (!status.configured) {
      setSetupError(boot.missing);
      byId('mode').textContent = '';
      byId('retry-setup').hidden = false;
      return;
    }
    contextRevision = status.contextRevision;
    const locale = defaultLocale(status.languages);
    const pair = state?.languages || {
      interfaceLanguage: locale,
      targetLanguage: locale === 'id' ? 'en' : 'id',
    };
    for (const [id, selected] of Object.entries({
      'interface-language': pair.interfaceLanguage,
      'target-language': pair.targetLanguage,
    })) {
      const select = byId(id);
      select.replaceChildren(...status.languages.map(({ name, code }) => {
        const option = new Option(name, code, false, code === selected);
        option.lang = code;
        return option;
      }));
    }
    await loadLanguages(selection(), true);
  } catch (error) {
    if (PLAYTEST_API && error.message === 'auth_required') showInvite();
    else {
      setSetupError(boot.failure);
      byId('mode').textContent = '';
      byId('retry-setup').hidden = false;
    }
  }
}

byId('invite-label').textContent = boot.invite;
byId('invite-submit').textContent = boot.join;
byId('invite-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = byId('invite-submit');
  const input = byId('invite-code');
  if (!PLAYTEST_API || button.disabled || !input.value.trim()) return;
  button.disabled = true;
  inviteStatus(boot.joining);
  try {
    const result = await request('./api/join', { code: input.value.trim() });
    playtestSession = result.session;
    writeStorage(sessionStorage, sessionKey, playtestSession);
    input.value = '';
    inviteStatus('');
    byId('invite-panel').hidden = true;
    if (byId('intro').hidden && content) {
      byId('mode').textContent = labels().mode;
      byId('answer').focus({ preventScroll: true });
    } else await initialize();
  } catch (error) {
    const message = error.message === 'quota' ? boot.quota
      : error.message === 'invalid_invite' ? boot.invalidInvite : boot.failure;
    inviteStatus(message);
    input.focus({ preventScroll: true });
  } finally {
    button.disabled = false;
  }
});

byId('retry-setup').textContent = boot.retry;
byId('retry-setup').addEventListener('click', initialize);
byId('language-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!setupPending) loadLanguages(selection());
});
for (const id of ['interface-language', 'target-language']) byId(id).addEventListener('change', syncLanguageControls);
byId('start').addEventListener('click', () => show('create'));
byId('back').addEventListener('click', showIntro);
byId('restart').addEventListener('click', showIntro);
byId('resume').addEventListener('click', () => state.index === encounterIds.length ? displayRewards() : displayEncounter());
byId('character').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const nickname = data.get('nickname').trim();
  if (!nickname) { byId('nickname').focus(); return; }
  state = {
    languages: pairOf(content), nickname, avatar: Number(data.get('avatar')),
    index: 0, hp: 100, xp: 0, success: false, lastResult: null,
    contextRevision, turnContext: content.encounters[encounterIds[0]].context,
    simplified: false, results: [], reward: null,
  };
  writeStorage(localStorage, saveKey, state);
  displayEncounter();
});
byId('hint').addEventListener('click', () => setHint(current().hint));
byId('simplify').addEventListener('click', () => {
  state.simplified = true;
  byId('task').textContent = current().simplifiedTask;
  writeStorage(localStorage, saveKey, state);
});
byId('next').addEventListener('click', startNext);
byId('victory').addEventListener('cancel', (event) => event.preventDefault());
byId('victory-next').addEventListener('click', () => {
  byId('victory').close();
  startNext();
  byId('game').scrollIntoView({ block: 'start', behavior: 'instant' });
});

byId('attempt').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = byId('answer');
  const answer = input.value.trim();
  if (pending || state.hp === 0 || !answer) return;
  if (PLAYTEST_API && !playtestSession) { showInvite(); return; }
  busy(true);
  byId('error').hidden = true;
  byId('npc').lang = content.interfaceLanguage;
  byId('npc').textContent = labels().thinking;
  drawPortrait(byId('barista'), barista, 'thinking');
  try {
    const result = await request('./api/evaluate', {
      context: state.turnContext, answer,
    });
    if (!Object.hasOwn(damageByVerdict, result.verdict)) throw new Error('invalid_response');
    const targetHP = result.verdict === 'partial' ? Math.max(0, state.hp - 10) : state.hp;
    result.damage = Math.min(targetHP, damageByVerdict[result.verdict]);
    state.hp -= result.damage;
    if (state.hp === 0) state.xp += 20;
    if (result.verdict.endsWith('_success')) state.success = true;
    const { context, ...feedbackResult } = result;
    state.turnContext = context;
    state.lastResult = feedbackResult;
    writeStorage(localStorage, saveKey, state);
    showPlayer();
    showHP();
    const mist = byId('mist');
    mist.classList.remove('hit');
    if (state.hp > 0 && result.damage) { void mist.offsetWidth; mist.classList.add('hit'); }
    byId('npc').lang = content.targetLanguage;
    feedback(result);
    input.value = '';
    if (state.hp === 0) defeatMonster();
  } catch (error) {
    byId('npc').lang = content.targetLanguage;
    byId('npc').textContent = state.lastResult?.npcReply ?? opening();
    if (PLAYTEST_API && error.message === 'auth_required') showInvite();
    const messages = { quota: labels().quota, stale_context: labels().reconnect };
    const message = Object.hasOwn(messages, error.message) ? messages[error.message] : labels().retry;
    byId('error').textContent = `${message} ${labels().answerKept}`;
    byId('error').hidden = false;
    drawPortrait(byId('barista'), barista);
  } finally {
    busy(false);
    if (state.hp > 0) input.focus({ preventScroll: true });
  }
});

initialize();
