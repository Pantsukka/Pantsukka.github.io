'use strict';

const UI = (() => {
  const paths = {
    cards: '<path d="M6 17 3 16a2 2 0 0 1-1-2L6 3a2 2 0 0 1 2-1l6 2"/><rect x="9" y="6" width="12" height="16" rx="2.4" transform="rotate(8 15 14)"/><path d="m15 11-2 3 2 3 2-3Z"/>',
    help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.7 2.5c-1.3.8-1.7 1-1.7 2M12 17v.1"/>',
    info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.1"/>',
    sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
    mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m-5 0 5-5"/>',
    add: '<path d="M12 4v16M4 12h16"/>',
    plus: '<circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/>',
    join: '<path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h13m-5-5 5 5-5 5"/>',
    exit: '<path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m-2-8h13m-5-5 5 5-5 5"/>',
    arrow: '<path d="M3 12h17M13 5l7 7-7 7"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    dice: '<g transform="rotate(12 12 12)"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.1M16 16h.1M12 12h.1M8 16h.1M16 8h.1" stroke-width="2.9"/></g>',
    robot: '<rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 7V3M11 3h2M1.5 12v3m21-3v3M9 12v2m6-2v2"/>',
    people: '<circle cx="9" cy="8" r="3.7"/><path d="M2 20v-1a7 5 0 0 1 14 0v1M16 5q6 3 0 6m2 3q4 1 4 6"/>',
    clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
    server: '<rect x="2.5" y="4" width="19" height="7" rx="2"/><rect x="2.5" y="13" width="19" height="7" rx="2"/><path d="M7 7.5h.1M7 16.5h.1"/>',
    cloud: '<path d="M6 19a5 5 0 0 1-1-9.9 7 7 0 0 1 13.6 1.2A4.4 4.4 0 0 1 18 19Z"/>',
    x: '<path d="M5 5l14 14m0-14L5 19"/>',
    upload: '<path d="M12 16V3M7 8l5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
    edit: '<path d="m15 5 4 4M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Z"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h1"/>',
    link: '<path d="M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2"/>',
    bin: '<path d="M3 6h18M9 3h6M5 6l1 14q0 1 2 1h8q2 0 2-1l1-14m-9 5v5m4-5v5"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    crown: '<path d="M5 17 2 6l6 4 4-7 4 7 6-4-3 11ZM6 21h12"/>',
    heart: '<path d="M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z"/>',
    trophy: '<path d="M6 3h12v5q0 7-6 7T6 8ZM6 5H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-4 1h8"/>',
    star: '<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>'
  };
  const icon = key => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${paths[key]}</svg>`;
  const esc = text => String(text).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  // Give long Finnish words optional line breaks on browsers without Finnish hyphenation.
  const cardText = text => esc(text).replace(/[a-zåäö]{12,}/gi, word =>
    word.replace(/([aeiouyäöå][^aeiouyäöå]*?)(?=[^aeiouyäöå][aeiouyäöå])/gi, '$1&shy;'));
  function iconButton(action, glyph, label, cls = '', value = '') {
    return `<button type="button" class="icon-button ${cls}" data-action="${action}" data-value="${esc(value)}"
      title="${esc(label)}" aria-label="${esc(label)}">${icon(glyph)}</button>`;
  }
  function avatar(n) {
    if (!Number.isInteger(n) || n < 0 || n > 7) n = 0;
    const eyes = [
      'M11 12v3m10-3v3', 'M10 14q2-4 4 0m4 0q2-4 4 0',
      'M11 12v3m8-1 4-1', 'M10 13h3m6 0h3'
    ];
    const mouths = ['M10 19q6 8 12 0', 'M11 19q5 7 10 0Z', 'M12 20q5 3 9-1', 'M13 20h6'];
    return `<svg aria-hidden="true" class="avatar av${n}" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14.6"/>
      <path d="${eyes[n % 4]}${mouths[(n + Math.floor(n / 4)) % 4]}"/></svg>`;
  }
  function header(state, sound) {
    return `<div class="brand"><img src="mark.svg" alt="" width="58" height="58">Pokka!</div>
      <nav aria-label="Päävalikko">
        ${state ? '' : `<button class="pill" data-action="decks" aria-label="Korttipakat">${icon('cards')}<span>Korttipakat</span></button>`}
        <button class="pill" data-action="help" aria-label="Peliohjeet">${icon('help')}<span>Peliohjeet</span></button>
        <button class="pill" data-action="info" aria-label="Tietoa Pokasta">${icon('info')}<span>Tietoa</span></button>
        ${iconButton('sound', sound ? 'sound' : 'mute', sound ? 'Mykistä äänet' : 'Äänet päälle', 'pill')}
        ${state ? `<button class="pill leave" data-action="leave" aria-label="Poistu pelistä">${icon('exit')}<span>Poistu</span></button>` : ''}
      </nav>`;
  }
  function deckLabel(deck) {
    const q = Number.isInteger(deck.questions) ? deck.questions : deck.questions.length;
    const a = Number.isInteger(deck.answers) ? deck.answers : deck.answers.length;
    return `<span class="deck-art">${icon('star')}</span>
      <span class="deck-name"><strong>${esc(deck.name)}</strong>
        <small>${esc(q)} ${q === 1 ? 'kysymys' : 'kysymystä'} · ${esc(a)} ${a === 1 ? 'vastaus' : 'vastausta'}</small>
      </span>`;
  }
  function deckField(deck, locked = false) {
    const tag = locked ? 'div' : 'button';
    return `<div class="field"><span>Korttipakka</span>
      <${tag} class="control deck-control" ${locked ? '' : 'type="button" data-action="decks"'}>
        ${deckLabel(deck)}${locked ? '' : icon('down')}
      </${tag}></div>`;
  }
  function home({ join, name, face, code, deck }) {
    return `<section class="home">
      <div class="splash">
        <img class="friends" src="friends.svg" alt="" width="640" height="386">
        <h1>Kestääkö <span>pokka?<svg viewBox="0 0 210 22" aria-hidden="true"><path d="M5 16Q78-2 205 11Q109 8 54 19"/></svg></span></h1>
        <p>Korttipeli, jossa hauskin vastaus voittaa.</p>
      </div>
      <section class="panel entrance" aria-label="Pelaa">
        <div class="tabs">
          <button data-action="createTab" aria-pressed="${!join}">${icon('plus')}Uusi peli</button>
          <button data-action="joinTab" aria-pressed="${join}">${icon('join')}Liity peliin</button>
        </div>
        <form id="enter">
          <div class="field"><label for="name">Nimimerkki</label>
            <div class="control name-field">
              <button type="button" class="face-button" data-action="face" aria-label="Vaihda hahmo" title="Vaihda hahmo">${avatar(face)}</button>
              <input id="name" name="name" value="${esc(name)}" placeholder="Kirjoita nimimerkki" maxlength="18" autocomplete="nickname" required>
              ${iconButton('dice', 'dice', 'Arvo nimimerkki')}
            </div>
          </div>
          ${join ? `<div class="field"><label for="code">Huonekoodi</label>
            <input id="code" class="control" name="code" value="${esc(code)}" placeholder="ABCDE" maxlength="5" minlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" required></div>` : deckField(deck)}
          <button id="submit" class="primary" type="submit">${join ? 'Liity huoneeseen' : 'Luo huone'}${icon('arrow')}</button>
          <button class="text-button demo" type="button" data-action="demo">${icon('robot')}Kokeile boteilla</button>
        </form>
      </section>
    </section>`;
  }
  function footer(label) {
    return `<div class="details"><span>${icon('people')}3–10 pelaajaa</span><i></i><span>${icon('clock')}10–20 min</span></div>
      <button class="text-button" data-action="server">${icon('server')}${esc(label)}</button>`;
  }
  function playerRows(s) {
    const list = [...s.players].sort((a, b) => b.score - a.score);
    return list.map(p => `<li>
      ${avatar(p.avatar)}<div class="player-name">${esc(p.name)}${p.id === s.me ? ' <small>(sinä)</small>' : ''}
      ${!p.online ? '<small class="absent">Yhteys katkesi</small>' : ''}</div>
      ${p.bot ? `<span class="tag">Botti</span>` : ''}
      ${p.id === s.host ? `<span class="crown" title="Huoneen vetäjä" aria-label="Huoneen vetäjä">${icon('crown')}</span>` : ''}
      ${s.phase !== 'lobby' ? `<span class="points">${esc(p.score)} p.</span>` : ''}
      ${['play','vote'].includes(s.phase) ? icon(p.ready ? 'check' : 'clock') : ''}
      ${s.me === s.host && p.id !== s.me ? iconButton('remove', 'x', `Poista ${p.name}`, 'small', p.id) : ''}
    </li>`).join('');
  }
  function lobby(s, code, practice, peer) {
    const host = s.me === s.host, n = s.players.length;
    const canStart = n >= Pokka.MIN && s.players.every(p => p.online);
    return `<section class="lobby">
      <div class="panel pane settings">
        <h1>${practice ? 'Bottipeli' : 'Pelihuone'}</h1>
        ${practice ? '' : `<div class="invite">
          <span>Huonekoodi</span>
          <button class="copy-code" data-action="code" title="Kopioi huonekoodi">${esc(code)} ${icon('copy')}</button>
          ${peer && location.protocol === 'file:' ? '' : `<button class="secondary" data-action="invite">${icon('link')}Kopioi kutsulinkki</button>`}
          ${peer && host ? '<p class="hint">Pidä tämä välilehti auki pelin ajan.</p>' : ''}
        </div>`}
        ${deckField(s.deck, !host)}
        <div class="field"><span>Kierroksia</span>
          ${host ? `<div class="rounds">${Pokka.ROUNDS.map(n => `<button data-action="rounds" data-value="${n}" aria-pressed="${s.rounds === n}">${n}</button>`).join('')}</div>` : `<strong>${esc(s.rounds)}</strong>`}
        </div>
      </div>
      <div class="panel pane attendees">
        <h2>Pelaajat <small>${n} / ${Pokka.MAX}</small></h2>
        <ul class="players">${playerRows(s)}</ul>
        ${host && n < Pokka.MAX ? `<button class="add-bot" data-action="bot">${icon('robot')}Lisää botti${icon('add')}</button>` : ''}
        ${s.notice ? `<p>${esc(s.notice)}</p>` : ''}
        <div class="lobby-action">
          ${host ? `${canStart ? '' : `<p>${n < Pokka.MIN ? 'Peliin tarvitaan vähintään 3 pelaajaa. Botitkin käyvät!' : 'Odota, että kaikki ovat taas paikalla.'}</p>`}
          <button class="primary" data-action="start" ${canStart ? '' : 'disabled'}>Aloita peli${icon('arrow')}</button>` :
          `<p>Odotetaan, että huoneen vetäjä aloittaa pelin…</p>`}
        </div>
      </div>
    </section>`;
  }
  function optionCard({ text, key, mine, votes, won, name, avatar: face, fresh }, result, selection, done) {
    const active = !result && selection === key;
    const tag = result ? 'article' : 'button';
    const attrs = result ? '' : `data-action="select" data-value="${esc(key)}" aria-pressed="${active}" ${mine || done ? 'disabled' : ''}`;
    return `<${tag} class="answer ${active ? 'selected' : ''} ${won ? 'winner' : ''} ${mine ? 'mine' : ''}" ${attrs}>
      <span class="corner">${result ? `${icon('heart')} ${esc(votes)}` : mine ? 'Oma kortti' : active ? icon('check') : esc(key + 1)}
        ${won ? `<span>${icon('trophy')} +1</span>` : ''}${fresh ? '<span class="fresh">Uusi</span>' : ''}</span>
      <span class="card-text ${text.length > 58 ? 'compact' : ''}">${cardText(text)}</span>
      ${result ? `<span class="author">${avatar(face)}${esc(name)}</span>` : '<span class="stamp">Pokka!</span>'}
    </${tag}>`;
  }
  function table(s, selected, practice) {
    const { round, rounds, players, phase, options } = s;
    const play = phase === 'play', result = phase === 'result', last = result && round === rounds;
    const ready = players.filter(p => p.ready).length;
    const done = play ? s.played !== null : s.voted !== null;
    const cards = play ? s.hand.map((text, key) => ({ text, key, fresh: key === s.drawn })) : options;
    const winners = options.filter(o => o.won);
    const leaders = players.filter(p => p.score === Math.max(...players.map(p => p.score)));
    const title = result ? (winners.length > 1 ? 'Tasapeli! Jaettu kierrosvoitto' : 'Kierroksen hauskin') :
      done ? (play ? 'Kortti pelattu!' : 'Ääni annettu!') : (play ? 'Valitse hauskin vastaus' : 'Äänestä hauskinta vastausta');
    const disabled = selected === null || done;
    const list = [...players].sort((a, b) => b.score - a.score);
    return `<section class="table">
      <div class="table-top">
        <span>${practice ? `${icon('robot')} ` : ''}Kierros ${esc(round)} / ${esc(rounds)}</span>
        <button class="pill" data-action="players">${icon('people')} Pelaajat (${players.length})</button>
      </div>
      ${last ? `<div class="podium panel">
        ${icon('trophy')}<div><p>${leaders.length > 1 ? 'Jaettu voitto!' : 'Pelin voittaja!'}</p>
        <h1>${leaders.map(p => esc(p.name)).join(' & ')} · ${leaders[0].score} p.</h1></div>
      </div>` : ''}
      <div class="question"><span>Kysymys</span><h2>${esc(s.question)}</h2></div>
      <div class="hand-top"><h2 aria-live="polite">${title}</h2>
        ${!result ? `<button class="progress" data-action="players">${icon('check')}${ready} / ${players.length} ${play ? 'valinnut' : 'äänestänyt'}</button>` : ''}
      </div>
      ${play && done ? `<p class="played">Pelasit: <strong>${esc(s.played)}</strong> Sait tilalle uuden kortin.</p>` : ''}
      <div class="hand ${result ? 'results' : ''} count-${cards.length}">
        ${cards.map(card => optionCard(card, result, done ? s.voted : selected, done)).join('')}
      </div>
      ${result ? `<div class="scores">${list.map(p => `<span>${avatar(p.avatar)}${esc(p.name)} <b>${esc(p.score)} p.</b></span>`).join('')}</div>` : ''}
      <div class="table-action">
      ${result ? (s.me === s.host ? `<button class="primary" data-action="${last || players.length < Pokka.MIN ? 'again' : 'next'}">
        ${last || players.length < Pokka.MIN ? 'Takaisin aulaan' : 'Seuraava kierros'}${icon('arrow')}</button>` : '<p>Odotetaan huoneen vetäjää…</p>') :
        done ? `<p>${icon('clock')}Odotetaan muita pelaajia…</p>` :
        `<button class="primary" data-action="confirmCard" ${disabled ? 'disabled' : ''}>${play ? 'Pelaa kortti' : 'Anna ääni'}${icon(play ? 'arrow' : 'heart')}</button>`}
      </div>
    </section>`;
  }
  const rules = `<ol class="rules">
    <li><b>Kutsu porukka.</b> Valitse pakka ja luo huone. Jaa kutsulinkki tai huonekoodi. Mukaan mahtuu 3–10 pelaajaa, myös botteja.</li>
    <li><b>Pelaa kortti.</b> Kaikki näkevät saman kysymyksen. Valitse kuudesta kortistasi hauskin ja vahvista valinta. Saat heti uuden tilalle.</li>
    <li><b>Äänestä.</b> Vastaukset sekoitetaan ja nimet piilotetaan. Äänestä suosikkiasi. Omaa korttia ei voi äänestää.</li>
    <li><b>Pokkaa pisteet.</b> Eniten ääniä saanut saa pisteen. Tasatilanteessa kaikki kärjessä saavat pisteen. Eniten pisteitä kerännyt voittaa pelin.</li>
    </ol><p class="hint">Voit tehdä omat kysymykset ja vastaukset kohdassa <b>Korttipakat</b>. Botit valitsevat korttinsa ja äänensä sattumalta.</p>`;
  const info = `<p class="hint">Pokka on suomenkielinen korttipeli, joka toimii suoraan selaimessa ilman asennusta. Tässä peliohje ja kuvaus siitä, mistä palvelu koostuu ja mihin osia tarvitaan.</p>
    <h3>Näin pelaat</h3>
    ${rules}
    <h3>Korttipakat ja tallennus</h3>
    <ul class="info-list">
      <li><b>Peruspakka</b> tulee pelin mukana. Valitse se heti tai tee oma pakka kohdassa <b>Korttipakat → Uusi pakka</b>.</li>
      <li><b>Omat pakat</b> tallentuvat omaan selaimeen (<code>localStorage</code>). Voit myös ladata ja tuoda pakkoja JSON-tiedostoina. Selaintallennus on sidottu laitteeseen ja sivuosoitteeseen.</li>
      <li><b>Yhteispakat</b> ovat kaikkien pelaajien käytettävissä milloin vain, ilman kirjautumista. Uuden pakan voi julkaista muokkausnäkymästä painamalla <b>Julkaise kaikille</b>, ja muut voivat tuoda sen omaan selaimeen. Pakat tallentuvat Firestore-kokoelmaan <code>sharedDecks</code>; niitä voi vain lisätä, ei muokata tai poistaa.</li>
      <li><b>Pilvipakat</b> ovat yksityinen kirjautumisvaihtoehto: Google-tilillä tallennetut kopiot kokoelmassa <code>pokkaUsers/{uid}/decks</code> näkyvät vain sinulle. Pelaamiseen, yhteispakkoihin tai selaintallennukseen ei tarvita tiliä.</li>
    </ul>
    <h3>Mistä palvelu koostuu</h3>
    <dl class="stack">
      <div><dt>GitHub Pages</dt><dd>Julkaisee staattisen selainsivun osoitteessa <code>https://pantsukka.github.io/</code>. Pelin jakamiseen ei tarvita omaa palvelinta.</dd></div>
      <div><dt>PeerJS Cloud + WebRTC (P2P)</dt><dd>Huoneen luonut selain varaa viisimerkkisen huonekoodin PeerJS Cloudin signaloinnista. Kortit, yksityiset kädet, äänet ja pisteet kulkevat suoraan selainten välillä WebRTC:llä — ilman 60 minuutin aikarajaa. Vetäjän välilehti pysyy auki pelin ajan; yhteyskatkon jälkeen oma paikka ja käsi palautuvat 45 sekunnin sisällä.</dd></div>
      <div><dt>Firebase Authentication (Google)</dt><dd>Tarvitaan vain yksityisiin Pilvipakkoihin. Sallittu verkkotunnus on <code>pantsukka.github.io</code>. Kirjautuminen on täysin valinnaista.</dd></div>
      <div><dt>Cloud Firestore</dt><dd>Tallentaa yhteispakat ja yksityiset pilvipakat. Käyttöoikeudet määrittää <code>firestore.rules</code>: yhteispakat ovat julkisesti luettavissa ja lisättävissä, yksityiset kopiot vain tilin omistajalle.</dd></div>
      <div><dt>Julkiset Firebase-asetukset</dt><dd><code>firebase-config.js</code> sisältää vain selaimen julkisen Web SDK -konfiguraation (projekti <code>ilonankorttipeli</code>). Salaisia avaimia tai service account -tiedostoja ei ole sivustolla.</dd></div>
      <div><dt>Erillinen pelipalvelin (varasuunnitelma)</dt><dd>Paikallinen Node.js + WebSocket -palvelin tai Edgegap. Valitse alakulmasta <b>Erillinen pelipalvelin</b>, jos suora P2P-yhteys ei synny esimerkiksi rajoittavassa yritys- tai hotelliverkossa. Edgegapin ilmaisversiossa on 60 minuutin kestoraja.</dd></div>
    </dl>
    <h3>Hyvää tietää</h3>
    <ul class="info-list">
      <li>Suora P2P-yhteys ei onnistu kaikissa verkoissa; tarvittaessa vaihda varapalvelimeen.</li>
      <li>Yhteispakat ovat kaikkien nähtävissä ja lisättävissä — älä julkaise niissä yksityisiä tietoja.</li>
      <li>Pidä tärkeimmistä omista pakoistasi JSON-kopio, jos vaihdat laitetta tai sivuosoitetta.</li>
    </ul>`;
  return { icon, esc, iconButton, avatar, header, home, footer, deckLabel, lobby, table, playerRows, rules, info };
})();
