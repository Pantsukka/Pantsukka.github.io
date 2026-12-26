'use strict';

(() => {
  const $ = sel => document.querySelector(sel);
  const { esc, icon, iconButton } = UI;
  const main = $('#main'), top = $('#top'), bottom = $('#bottom'), dialog = $('#dialog');
  const notice = $('#toast');
  let state, practice, selected = null, code = '', busy = false, audio, toastTimer;
  let accept, cancel, sound = true, name = '', face = 0;
  try {
    sound = localStorage.getItem('pokka.sound') !== 'off';
    name = localStorage.getItem('pokka.name') || '';
    face = Number(localStorage.getItem('pokka.face')) || 0;
    if (!Number.isInteger(face) || face < 0 || face > 7) face = 0;
  } catch { /* Optional preferences. */ }
  const link = gameConnection({
    onState: (data, roomCode) => { code = roomCode; setState(data); },
    onEnd: (reason, stay) => {
      if (!stay && state) home();
      if (stay && state) render();
      if (reason) toast(reason);
    },
    onBusy: value => {
      busy = value;
      const button = $('#submit');
      if (button) {
        button.disabled = value;
        button.firstChild.textContent = value ? 'Yhdistetään…' : join ? 'Liity huoneeseen' : 'Luo huone';
      }
    },
    onReconnect: value => { $('#reconnect').hidden = !value; }
  });
  code = link.roomCode();
  let join = !!code;
  const library = deckLibrary({
    show, close, toast, ask,
    onSelect(deck, apply) {
      if (state && apply) act('setDeck', { deck });
      if (!state) {
        if (apply) join = false;
        render();
      }
    }
  });

  function remember() {
    try {
      localStorage.setItem('pokka.name', name);
      localStorage.setItem('pokka.face', face);
      localStorage.setItem('pokka.sound', sound ? 'on' : 'off');
    } catch { /* The game can run without storage. */ }
  }
  function pop(high = false) {
    if (!sound) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
      osc.frequency.setValueAtTime(high ? 350 : 540, t);
      osc.frequency.exponentialRampToValueAtTime(high ? 850 : 180, t + .055);
      gain.gain.setValueAtTime(.052, t);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .09);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + .1);
    } catch { /* No audio support. */ }
  }
  function toast(message) {
    clearTimeout(toastTimer);
    (dialog.open ? dialog : document.body).append(notice);
    notice.hidden = false;
    notice.textContent = message;
    toastTimer = setTimeout(() => { notice.hidden = true; }, 4200);
  }
  function show(title, content, kind = '') {
    dialog.className = kind;
    dialog.innerHTML = `<div class="modal-head"><h2 id="modal-title">${esc(title)}</h2>
      ${iconButton('close', 'x', 'Sulje')}</div>${content}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function close() {
    dialog.close();
  }
  function ask(title, text, label, yes, no = close) {
    accept = yes;
    cancel = no;
    show(title, `<p>${esc(text)}</p>
      <div class="form-actions"><button class="secondary" data-action="no">Peruuta</button>
      <button class="primary" data-action="yes">${esc(label)}</button></div>`, 'ask');
  }
  function serverSettings() {
    const p2p = link.isPeer();
    show('Peliyhteys', `<form id="server-form">
        <label class="mode"><input type="radio" name="mode" value="peer" ${p2p ? 'checked' : ''}>
          <span><b>PeerJS · Suora yhteys</b><small>Huoneen vetäjän selain jakaa kortit ja laskee pisteet. Pidä välilehti auki pelin ajan.</small></span></label>
        <label class="mode"><input type="radio" name="mode" value="server" ${p2p ? '' : 'checked'}>
          <span><b>Erillinen pelipalvelin</b><small>Paikallinen Pokka-palvelin tai Edgegap</small></span></label>
        <div id="server-fields" class="field" ${p2p ? 'hidden' : ''}><label for="endpoint">Palvelimen osoite ja portti</label>
          <input id="endpoint" class="control" placeholder="abc123.pr.edgegap.net:31504" value="${esc(link.custom())}" spellcheck="false" autocomplete="off">
          <p class="hint">Tyhjä kenttä käyttää sivuston omaa palvelinta. GitHub Pagesissa tarvitaan erillinen osoite. Valitsemasi pakka lähetetään palvelimelle.</p></div>
        <button class="primary" type="submit">Tallenna valinta${icon('check')}</button>
      </form>`, 'server');
    $('#server-form').onchange = e => {
      $('#server-fields').hidden = e.currentTarget.elements.mode.value === 'peer';
    };
  }
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      toast(value === code ? 'Huonekoodi kopioitu!' : 'Kutsulinkki kopioitu!');
    } catch {
      show('Kopioi kutsu', `<input class="control" id="invite-value" readonly value="${esc(value)}"><p>Valitse ja kopioi teksti kaverille.</p>`);
      $('#invite-value').select();
    }
  }
  function randomize() {
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    name = pick(['Aamu', 'Mökki', 'Nauru', 'Hupi', 'Sauna', 'Sisu', 'Juhla', 'Kettu', 'Yö', 'Kahvi', 'Disco', 'Turbo']) +
      pick(['ninja', 'nalle', 'nakki', 'pelle', 'pulla', 'peikko', 'pomo', 'pingviini', 'kissa', 'myyrä']);
    face = (face + 1 + Math.floor(Math.random() * 7)) % 8;
    $('#name').value = name;
    $('.face-button').innerHTML = UI.avatar(face);
  }
  function render() {
    top.innerHTML = UI.header(state, sound);
    bottom.hidden = !!state;
    if (!state) {
      main.innerHTML = UI.home({ name, face, deck: library.current(), join, code });
      bottom.innerHTML = UI.footer(link.label());
      $('#submit').disabled = busy;
    } else if (state.phase === 'lobby') {
      main.innerHTML = UI.lobby(state, code, !!practice, link.isPeer());
    } else {
      main.innerHTML = UI.table(state, selected, !!practice);
    }
    if (dialog.open && dialog.className === 'who' && state) {
      dialog.querySelector('.players').innerHTML = UI.playerRows(state);
    }
  }
  function setState(next) {
    const changed = !state || state.phase !== next.phase || state.round !== next.round;
    if (changed || (next.phase === 'vote' && !next.options.some(o => o.key === selected))) selected = null;
    if (changed && state) pop(true);
    state = next;
    render();
    if (changed) {
      $('.hand')?.classList.add('deal');
      window.scrollTo(0, 0);
      if (dialog.open && dialog.className === 'who') close();
    }
  }
  function home() {
    practice?.stopBots();
    practice = state = null;
    code = '';
    join = false;
    close();
    render();
  }
  function syncPractice() {
    setState(practice.view(practice.host));
    practice.syncBots(syncPractice);
  }
  function act(type, data = {}) {
    if (!state) return;
    const action = { type, round: state.round, ...data };
    if (practice) {
      try {
        practice.act(state.me, action);
        syncPractice();
      } catch (e) { toast(e.message); }
    } else link.send(action);
  }
  function enter(demo = false) {
    if (state || busy) return;
    name = $('#name').value.trim();
    if (demo && !name) randomize();
    if (!name) {
      $('#name').focus();
      return toast('Kirjoita nimimerkki tai arvo se nopasta.');
    }
    remember();
    const deck = library.current();
    if (!demo) {
      link.open(join ? { type: 'join', name, avatar: face, code } : { type: 'create', name, avatar: face, deck });
      return;
    }
    practice = new Pokka.Room(deck);
    practice.add(name, face);
    for (let i = 0; i < 3; i++) practice.act(practice.host, { type: 'addBot' });
    practice.act(practice.host, { type: 'start' });
    syncPractice();
  }

  document.addEventListener('input', event => {
    const field = event.target;
    if (field.id === 'name') name = field.value;
    if (field.id === 'code') {
      code = field.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      field.value = code;
    }
  });
  document.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.id === 'enter') {
      pop();
      enter();
    } else if (event.target.id === 'server-form') {
      try {
        link.configure(event.target.elements.mode.value, $('#endpoint').value);
        close();
        render();
        toast('Peliyhteys valittu.');
      } catch {
        toast('Tarkista osoite ja portti. Suojatulla sivulla yhteyden on oltava wss://.');
      }
    }
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const { action, value } = button.dataset;
    if (!state && busy && !dialog.open && action !== 'sound') return;
    if (action !== 'sound') pop();
    if (action.startsWith('lib-')) return library.action(action, value);
    switch (action) {
      case 'createTab':
      case 'joinTab':
        join = action === 'joinTab';
        render();
        break;
      case 'dice': randomize(); break;
      case 'face':
        face = (face + 1) % 8;
        button.innerHTML = UI.avatar(face);
        break;
      case 'sound':
        sound = !sound;
        pop();
        remember();
        top.innerHTML = UI.header(state, sound);
        break;
      case 'help': show('Näin pelaat', UI.rules, 'help'); break;
      case 'info': show('Tietoa Pokasta', UI.info, 'info'); break;
      case 'decks': library.list(); break;
      case 'server': serverSettings(); break;
      case 'close': close(); break;
      case 'yes': close(); accept(); break;
      case 'no': cancel(); break;
      case 'demo': enter(true); break;
      case 'code': copy(code); break;
      case 'invite': copy(link.invitation()); break;
      case 'bot': act('addBot'); break;
      case 'rounds': act('setRounds', { rounds: Number(value) }); break;
      case 'players': show('Pelaajat', `<ul class="players">${UI.playerRows(state)}</ul>`, 'who'); break;
      case 'leave':
        ask('Poistutaanko pelistä?', practice ? 'Bottipeli päättyy.' :
          link.isPeer() && state.me === state.host ? 'Olet huoneen vetäjä. Peli päättyy kaikilta.' :
            'Luovut paikastasi tässä huoneessa.', 'Poistu',
          () => practice ? home() : link.send({ type: 'leave' }));
        break;
      case 'remove': {
        const player = state.players.find(p => p.id === value);
        if (!player) break;
        if (player.bot && state.phase === 'lobby') act('remove', { id: value });
        else ask('Poistetaanko pelaaja?', `Poista ${player.name} huoneesta?`, 'Poista', () => act('remove', { id: value }));
        break;
      }
      case 'select':
        selected = selected === Number(value) ? null : Number(value);
        render();
        if (selected !== null) {
          if (event.detail === 0) $('.selected')?.focus({ preventScroll: true });
          $('.table-action').scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
        break;
      case 'confirmCard':
        if (selected !== null) {
          button.disabled = true;
          if (state.phase === 'play') act('play', { index: selected });
          else act('vote', { key: selected });
        }
        break;
      case 'start':
      case 'next':
      case 'again':
        act(action);
        break;
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog || dialog.className === 'editor') return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  });
  render();
  link.restore();
})();
