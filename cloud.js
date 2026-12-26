'use strict';

// Firebase is optional and is only contacted when the player opens Pilvipakat or Yhteispakat.
async function openDeckStore(config, emulate) {
  const cdn = 'https://www.gstatic.com/firebasejs/13.5.1/';
  const [appSdk, authSdk, dbSdk] = await Promise.all([
    import(cdn + 'firebase-app.js'),
    import(cdn + 'firebase-auth.js'),
    import(cdn + 'firebase-firestore-lite.js')
  ]);
  const app = appSdk.initializeApp(config);
  const auth = authSdk.getAuth(app);
  const db = dbSdk.getFirestore(app);
  if (emulate) {
    authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    dbSdk.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  await auth.authStateReady();

  function collection(uid) {
    if (!uid || auth.currentUser?.uid !== uid) throw new Error('Kirjaudu uudelleen.');
    return dbSdk.collection(db, 'pokkaUsers', uid, 'decks');
  }
  function decode(doc) {
    const { cards, createdAt } = doc.data();
    let deck;
    try { deck = Pokka.normalizeDeck(JSON.parse(cards)); } catch { /* Allow removal of invalid data. */ }
    return { id: doc.id, deck, date: createdAt?.toDate?.().toLocaleString('fi-FI') || '' };
  }
  function encode(deck) {
    return { cards: JSON.stringify(Pokka.normalizeDeck(deck)), createdAt: dbSdk.serverTimestamp() };
  }
  return {
    user: () => auth.currentUser,
    login: () => authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider()),
    logout: () => authSdk.signOut(auth),
    async read(uid) {
      const request = dbSdk.query(collection(uid), dbSdk.orderBy('createdAt', 'desc'));
      const result = await dbSdk.getDocs(request);
      return result.docs.map(decode);
    },
    save: (uid, deck) => dbSdk.addDoc(collection(uid), encode(deck)),
    remove: (uid, id) => dbSdk.deleteDoc(dbSdk.doc(collection(uid), id)),
    async sharedRead() {
      const request = dbSdk.query(dbSdk.collection(db, 'sharedDecks'), dbSdk.orderBy('createdAt', 'desc'));
      const result = await dbSdk.getDocs(request);
      return result.docs.map(decode);
    },
    sharedSave: deck => dbSdk.addDoc(dbSdk.collection(db, 'sharedDecks'), encode(deck))
  };
}

let deckStoreConnection;
function deckSettings() {
  const emulate = ['localhost', '127.0.0.1'].includes(location.hostname) &&
    new URLSearchParams(location.search).get('firebase') === 'emulator';
  const config = emulate ? { apiKey: 'demo-pokka', projectId: 'demo-pokka', authDomain: 'demo-pokka.firebaseapp.com' } :
    window.POKKA_FIREBASE;
  return { config, emulate, enabled: !!config && location.protocol !== 'file:' };
}
function deckStore(config, emulate) {
  deckStoreConnection ??= openDeckStore(config, emulate).catch(error => {
    deckStoreConnection = null;
    throw error;
  });
  return deckStoreConnection;
}
async function publishSharedDeck(deck) {
  const { config, emulate, enabled } = deckSettings();
  if (!enabled) throw new Error('Pilvipalvelu ei ole käytettävissä tässä sivussa.');
  const store = await deckStore(config, emulate);
  return store.sharedSave(deck);
}

function cloudLibrary({ show, toast, ask, local, back, addLocal }) {
  const { esc, icon, iconButton, deckLabel } = UI;
  const dialog = document.querySelector('#dialog');
  const { config, emulate } = deckSettings();
  let store, owner, saved = [];
  function page(html) {
    show('Pilvipakat', goBack + html, 'library cloud');
  }
  const goBack = '<button class="text-button" data-action="lib-list">← Korttipakat</button>';
  function visible() {
    return dialog.open && dialog.classList.contains('cloud');
  }
  function failure(error) {
    const messages = {
      'auth/unauthorized-domain': 'Lisää sivuston verkkotunnus Firebase Authenticationin sallittuihin verkkotunnuksiin.',
      'auth/popup-blocked': 'Salli kirjautumisikkuna selaimen asetuksissa ja yritä uudelleen.',
      'auth/popup-closed-by-user': 'Kirjautuminen keskeytyi.',
      'auth/operation-not-allowed': 'Ota Google-kirjautuminen käyttöön Firebase Authenticationissa.',
      'auth/configuration-not-found': 'Firebase-kirjautumista ei ole vielä määritetty.',
      'permission-denied': 'Tallennukseen ei ole oikeutta. Tarkista Firestoren käyttöoikeussäännöt.'
    };
    const message = messages[error.code] || 'Pilvipakkoihin ei saatu yhteyttä. Tarkista verkkoyhteys ja Firebase-asetukset.';
    page(`<p class="warning" role="alert">${esc(message)}</p>
      <button class="secondary" data-action="lib-cloud">Yritä uudelleen</button>
      ${store?.user() ? '<button class="text-button" data-action="lib-cloud-logout">Kirjaudu ulos</button>' : ''}`);
  }
  function display(user) {
    const decks = local();
    page(`<div class="cloud-user"><strong>${esc(user.email || user.displayName || 'Oma tili')}</strong>
        <button class="text-button" data-action="lib-cloud-logout">Kirjaudu ulos</button></div>
      ${decks.length ? `<label class="field"><span>Tallenna kopio selaimesta pilveen</span>
        <select class="control" id="cloud-source">${decks.map((deck, i) =>
          `<option value="${i}">${esc(deck.name)} (${deck.questions.length} + ${deck.answers.length})</option>`).join('')}</select></label>
        <button class="primary" data-action="lib-cloud-save">${icon('upload')}Tallenna kopio</button>` :
        '<p class="hint">Luo tai tuo ensin oma pakka kohdassa Korttipakat.</p>'}
      <h3>Pilveen tallennetut pakat</h3>
      <p class="hint">Jokainen tallennus on erillinen kopio. Voit tuoda pakan tähän selaimeen pelaamista ja muokkaamista varten.</p>
      <div class="pack-list">${saved.map(({ deck, date }, i) => `<article class="pack">
        <div class="pack-info">${deck ? deckLabel(deck) : 'Virheellinen pakka'}</div>
        <small>${esc(date)}</small>
        <div class="pack-buttons">${iconButton('lib-cloud-delete', 'bin', 'Poista pilvikopio', '', i)}
          ${deck ? `<button class="secondary" data-action="lib-cloud-get" data-value="${i}">Tuo selaimeen</button>` : ''}</div>
      </article>`).join('') || '<p>Et ole vielä tallentanut pakkoja pilveen.</p>'}</div>`);
  }
  async function run(task, success) {
    if (!config || location.protocol === 'file:') {
      page(`<p>${!config ? 'Pilvitallennus odottaa sivuston Firebase-asetuksia.' :
        'Avaa peli verkkosivulta käyttääksesi pilvipakkoja.'} Voit edelleen käyttää selaimeen tallennettuja pakkoja ja JSON-tiedostoja.</p>`);
      return;
    }
    page('<p id="cloud-loading" role="status">Odotetaan yhteyttä…</p>');
    const loading = dialog.querySelector('#cloud-loading');
    const current = () => visible() && loading.isConnected;
    try {
      if (task) await task();
      store = await deckStore(config, emulate);
      if (!current()) return;
      const user = store.user();
      owner = user?.uid;
      saved = [];
      if (!user) {
        page(`<p>Kirjaudu, kun haluat tallentaa oman pakan tai avata sen toisella laitteella.
            Vain sinä pääset omiin pilvipakkoihisi.</p>
          <button class="primary" data-action="lib-cloud-login">Kirjaudu Google-tilillä${icon('arrow')}</button>
          <p class="hint">Pelaamiseen ja selaintallennukseen ei tarvita tiliä.</p>`);
        return;
      }
      const rows = await store.read(owner);
      if (!current()) return;
      if (store.user()?.uid !== user.uid) return run();
      saved = rows;
      display(user);
      if (success) toast(success);
    } catch (error) {
      if (current()) failure(error);
    }
  }
  return function action(key, index) {
    switch (key) {
      case 'lib-cloud': return run();
      case 'lib-cloud-login': return run(() => store.login());
      case 'lib-cloud-logout': return run(() => store.logout());
      case 'lib-cloud-save': {
        const deck = local()[Number(dialog.querySelector('#cloud-source').value)];
        return run(() => store.save(owner, deck), 'Pakka tallennettu pilveen.');
      }
      case 'lib-cloud-get': return addLocal(saved[index].deck);
      case 'lib-cloud-delete': {
        const item = saved[index];
        return ask('Poistetaanko pilvikopio?', `Poista ”${item.deck?.name || 'Virheellinen pakka'}” pilvestä? Selaimen kopiot säilyvät.`,
          'Poista', () => run(() => store.remove(owner, item.id), 'Pilvikopio poistettu.'), () => run());
      }
    }
  };
}

function sharedDeckLibrary({ show, toast, addLocal }) {
  const { esc, icon, deckLabel } = UI;
  const dialog = document.querySelector('#dialog');
  const { config, emulate } = deckSettings();
  let saved = [];
  const back = '<button class="text-button" data-action="lib-list">← Korttipakat</button>';
  function page(html) {
    show('Yhteispakat', back + html, 'library shared');
  }
  function visible() {
    return dialog.open && dialog.classList.contains('shared');
  }
  function failure(error) {
    page(`<p class="warning" role="alert">Yhteispakkoihin ei saatu yhteyttä: ${esc(error.message || 'tarkista verkkoyhteys ja Firestore-asetukset')}</p>
      <button class="secondary" data-action="lib-shared">Yritä uudelleen</button>`);
  }
  function display() {
    page(`<div class="pack-actions">
        <button class="primary" data-action="lib-new">${icon('add')}Uusi pakka</button>
        <button class="secondary" data-action="lib-shared">${icon('cloud')}Päivitä listaa</button>
      </div>
      <p class="hint">Yhteispakat ovat kaikkien pelaajien käytettävissä ilman kirjautumista. Uuden pakan voi julkaista korttipakan muokkausnäkymästä painamalla <b>Julkaise kaikille</b>. Julkaistuja pakkoja ei voi muokata tai poistaa.</p>
      <div class="pack-list">${saved.map(({ deck, date }, i) => `<article class="pack">
        <div class="pack-info">${deck ? deckLabel(deck) : 'Virheellinen pakka'}</div>
        ${date ? `<small>${esc(date)}</small>` : ''}
        <div class="pack-buttons">${deck ? `<button class="secondary" data-action="lib-shared-get" data-value="${i}">Tuo selaimeen</button>` : ''}</div>
      </article>`).join('') || '<p>Yhteispakat ovat vielä tyhjät. Julkaise ensimmäinen pakka!</p>'}</div>`);
  }
  async function load(success) {
    if (!config || location.protocol === 'file:') {
      page(`<p>${!config ? 'Yhteispakat odottavat sivuston Firebase-asetuksia.' :
        'Avaa peli verkkosivulta käyttääksesi yhteispakkoja.'}</p>`);
      return;
    }
    page('<p id="shared-loading" role="status">Ladataan yhteispakkoja…</p>');
    const loading = dialog.querySelector('#shared-loading');
    const current = () => visible() && loading.isConnected;
    try {
      const store = await deckStore(config, emulate);
      const rows = await store.sharedRead();
      if (!current()) return;
      saved = rows;
      display();
      if (success) toast(success);
    } catch (error) {
      if (current()) failure(error);
    }
  }
  return function action(key, index) {
    switch (key) {
      case 'lib-shared': return load();
      case 'lib-shared-get': {
        const item = saved[index];
        if (item?.deck) addLocal(item.deck);
        return;
      }
    }
  };
}
