'use strict';

// Firebase is optional and is only contacted when the player opens Pilvipakat.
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
  return {
    user: () => auth.currentUser,
    login: () => authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider()),
    logout: () => authSdk.signOut(auth),
    async read(uid) {
      const request = dbSdk.query(collection(uid), dbSdk.orderBy('createdAt', 'desc'));
      const result = await dbSdk.getDocs(request);
      return result.docs.map(doc => {
        const { cards, createdAt } = doc.data();
        let deck;
        try { deck = Pokka.normalizeDeck(JSON.parse(cards)); } catch { /* Allow removal of invalid data. */ }
        return { id: doc.id, deck, date: createdAt?.toDate?.().toLocaleString('fi-FI') || '' };
      });
    },
    save: (uid, deck) => dbSdk.addDoc(collection(uid), {
      cards: JSON.stringify(Pokka.normalizeDeck(deck)),
      createdAt: dbSdk.serverTimestamp()
    }),
    remove: (uid, id) => dbSdk.deleteDoc(dbSdk.doc(collection(uid), id))
  };
}

function cloudLibrary({ show, toast, ask, local, back, addLocal }) {
  const { esc, icon, iconButton, deckLabel } = UI;
  const dialog = document.querySelector('#dialog');
  const emulate = ['localhost', '127.0.0.1'].includes(location.hostname) &&
    new URLSearchParams(location.search).get('firebase') === 'emulator';
  const config = emulate ? { apiKey: 'demo-pokka', projectId: 'demo-pokka', authDomain: 'demo-pokka.firebaseapp.com' } :
    window.POKKA_FIREBASE;
  let connection, store, owner, saved = [];
  const goBack = '<button class="text-button" data-action="lib-list">← Korttipakat</button>';
  function page(html) {
    show('Pilvipakat', goBack + html, 'library cloud');
  }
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
      connection ??= openDeckStore(config, emulate).catch(error => { connection = null; throw error; });
      store = await connection;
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
