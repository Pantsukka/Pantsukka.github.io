'use strict';

function deckLibrary({ show, close, toast, ask, onSelect }) {
  const { esc, icon, iconButton, deckLabel } = UI;
  const storageKey = 'pokka.decks.v1';
  const file = document.querySelector('#import-file');
  const dialog = document.querySelector('#dialog');
  let items = [baseDeck], selected = 0, persistent = true;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    items.push(...saved.map(Pokka.normalizeDeck));
  } catch {
    persistent = false;
  }
  function store() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items.slice(1)));
      persistent = true;
    } catch {
      persistent = false;
    }
  }
  const addLocal = deck => {
    items.push(Pokka.normalizeDeck(deck));
    store();
    list();
    dialog.scrollTop = dialog.scrollHeight;
    if (persistent) toast('Pakka tuotu selaimeen. Voit valita sen peliin tai muokata sitä.');
  };
  const online = !!window.POKKA_FIREBASE && location.protocol !== 'file:';
  const cloud = typeof cloudLibrary === 'function' && online && cloudLibrary({
    show, toast, ask, back: list, local: () => items.slice(1), addLocal
  });
  const shared = typeof sharedDeckLibrary === 'function' && online && sharedDeckLibrary({ show, toast, addLocal });
  function list() {
    show('Korttipakat', `<div class="pack-actions">
        <button class="primary" data-action="lib-new">${icon('add')}Uusi pakka</button>
        <button class="secondary" data-action="lib-import">${icon('upload')}Tuo JSON</button>
        ${shared ? `<button class="secondary" data-action="lib-shared">${icon('cloud')}Yhteispakat</button>` : ''}
        ${cloud ? `<button class="secondary" data-action="lib-cloud">${icon('cloud')}Pilvipakat</button>` : ''}
      </div>
      <p class="hint ${persistent ? '' : 'warning'}">${persistent ?
        'Omat pakat tallentuvat tähän selaimeen. Voit julkaista pakan kaikille yhteispakkoihin, tallentaa yksityisen kopion pilveen tai ladata JSON-tiedoston.' :
        'Selaintallennus ei onnistunut. Lataa oma pakka JSON-tiedostona ennen kuin suljet sivun.'}</p>
      <div class="pack-list">${items.map((deck, i) => {
        const ready = Pokka.playable(deck);
        return `<article class="pack ${selected === i ? 'current' : ''}">
          <div class="pack-info">${deckLabel(deck)}</div>
          <div class="pack-buttons">
            <button type="button" class="export" data-action="lib-export" data-value="${i}" aria-label="Lataa JSON" title="Lataa JSON">${icon('download')}<span>Lataa JSON</span></button>
            ${iconButton('lib-duplicate', 'copy', 'Kopioi muokattavaksi', '', i)}
            ${i === 0 ? '' : iconButton('lib-edit', 'edit', 'Muokkaa', '', i) + iconButton('lib-delete', 'bin', 'Poista pakka', '', i)}
            <button class="secondary" data-action="lib-select" data-value="${i}" ${ready ? '' : 'disabled'}>
              ${ready ? (selected === i ? `${icon('check')}Käytä` : 'Valitse') : 'Luonnos'}
            </button>
          </div>
        </article>`;
      }).join('')}</div>`, 'library');
  }
  function editor(index, duplicate = false) {
    const original = items[index] || { name: '', questions: [], answers: [] };
    const target = duplicate ? -1 : index;
    const name = duplicate ? `${original.name.slice(0, 33)} – kopio` : original.name;
    show(target < 0 ? 'Uusi pakka' : 'Muokkaa pakkaa', `
      <form id="edit-pack">
        <div class="field"><label for="pack-name">Pakan nimi</label>
          <input class="control" id="pack-name" placeholder="Esim. Mökkiporukka" maxlength="42" value="${esc(name)}" required></div>
        <p class="hint">Yksi kortti per rivi, enintään 180 merkkiä. Tyhjät rivit ja samanlaiset kortit poistetaan.</p>
        <div class="field"><label for="questions">Kysymyskortit <small id="q-count"></small></label>
          <textarea class="control" id="questions" rows="3" placeholder="Mikä on paras baari?&#10;Mikä pelasti juhannuksen?">${esc(original.questions.join('\n'))}</textarea></div>
        <div class="field"><label for="answers">Vastauskortit <small id="a-count"></small></label>
          <textarea class="control" id="answers" rows="6" placeholder="Kello neljän yöbussi&#10;Naapurin palju&#10;Kilohintaista karaokea">${esc(original.answers.join('\n'))}</textarea></div>
        <p class="hint" id="pack-info" aria-live="polite"></p>
        <div class="form-actions"><button type="button" class="secondary" data-action="lib-list">Peruuta</button>
          ${shared ? `<button type="button" class="secondary" id="publish-shared">${icon('upload')}Julkaise kaikille</button>` : ''}
          <button type="submit" class="primary">${icon('check')}Tallenna pakka</button></div>
      </form>`, 'editor');
    const form = dialog.querySelector('#edit-pack');
    const lines = id => form.querySelector(id).value.split('\n').map(s => s.trim()).filter(Boolean);
    const info = form.querySelector('#pack-info');
    function preview() {
      const questions = lines('#questions'), answers = lines('#answers');
      form.querySelector('#q-count').textContent = `${questions.length} / 150`;
      form.querySelector('#a-count').textContent = `${answers.length} / 600`;
      const save = form.querySelector('[type=submit]');
      const publish = form.querySelector('#publish-shared');
      try {
        const deck = Pokka.normalizeDeck({ name: form.querySelector('#pack-name').value.trim() || '–', questions, answers });
        const ok = Pokka.playable(deck);
        info.textContent = ok
          ? `Pakka on pelivalmis. ${deck.answers.length < 60 ? 'Pienessä pakassa eri pelaajilla voi olla samoja vastauksia.' : ''}`
          : `${Pokka.minimum} Voit tallentaa keskeneräisen pakan luonnoksena.`;
        save.disabled = false;
        if (publish) publish.disabled = !ok || !form.querySelector('#pack-name').value.trim();
        return deck;
      } catch (error) {
        info.textContent = error.message;
        save.disabled = true;
        if (publish) publish.disabled = true;
      }
    }
    preview();
    form.addEventListener('input', preview);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const deck = preview();
      if (!deck) return;
      if (!form.querySelector('#pack-name').value.trim()) {
        info.textContent = 'Anna pakalle nimi.';
        return;
      }
      const id = target === -1 ? items.length : target;
      items[id] = deck;
      if (selected === id && !Pokka.playable(deck)) selected = 0;
      store();
      onSelect(items[selected], false);
      if (persistent && Pokka.playable(deck)) {
        choose(id);
        toast('Pakka tallennettu ja valittu peliin.');
      } else {
        list();
      }
    });
    form.querySelector('#publish-shared')?.addEventListener('click', async event => {
      const deck = preview();
      if (!deck || !Pokka.playable(deck) || !form.querySelector('#pack-name').value.trim()) return;
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Julkaistaan…';
      try {
        await publishSharedDeck(deck);
        const id = target === -1 ? items.length : target;
        items[id] = deck;
        store();
        toast('Pakka julkaistu yhteispakkoihin ja tallennettu tähän selaimeen.');
        choose(id);
      } catch {
        button.innerHTML = `${icon('upload')}Julkaise kaikille`;
        toast('Julkaisu ei onnistunut. Tarkista Firestore-asetukset tai yritä myöhemmin uudelleen.');
        preview();
      }
    });
  }
  function choose(id) {
    if (!Pokka.playable(items[id])) return;
    selected = id;
    close();
    onSelect(items[id], true);
  }
  function download(i) {
    const deck = items[i];
    const blob = new Blob([JSON.stringify(deck, null, 2) + '\n'], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${deck.name.replace(/[^\p{L}\d_-]+/gu, '-').toLowerCase()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  file.addEventListener('change', async () => {
    const upload = file.files[0];
    if (!upload) return;
    file.value = '';
    try {
      if (upload.size > 614400) throw new Error('Tiedosto on liian suuri. Enimmäiskoko on 600 kt.');
      const deck = Pokka.normalizeDeck(JSON.parse((await upload.text()).replace(/^\uFEFF/, '')));
      items.push(deck);
      store();
      list();
      toast('Pakka tuotu. Valitse se peliin tai muokkaa kortteja.');
      dialog.scrollTop = dialog.scrollHeight;
    } catch (e) {
      dialog.querySelector('.import-error')?.remove();
      const error = document.createElement('p');
      error.className = 'warning import-error';
      error.textContent = e instanceof SyntaxError ? 'Tiedosto ei ole kelvollista JSONia.' : e.message;
      dialog.querySelector('.pack-actions')?.after(error);
    }
  });
  function action(key, value) {
    const index = Number(value);
    if (key.startsWith('lib-cloud')) return cloud(key, index);
    if (key.startsWith('lib-shared')) return shared?.(key, index);
    switch (key) {
      case 'lib-new': return editor(-1);
      case 'lib-edit': return editor(index);
      case 'lib-duplicate': return editor(index, true);
      case 'lib-select': return choose(index);
      case 'lib-import': return file.click();
      case 'lib-export': return download(index);
      case 'lib-list': return list();
      case 'lib-delete':
        if (index > 0) ask('Poistetaanko pakka?', `Pakka ”${items[index].name}” poistetaan tästä selaimesta.`, 'Poista', () => {
          items.splice(index, 1);
          if (selected === index) selected = 0;
          else if (selected > index) selected--;
          store();
          onSelect(items[selected], false);
          list();
        }, list);
        break;
    }
  }
  return { list, action, current: () => items[selected] };
}
