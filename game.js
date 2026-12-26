'use strict';

// The same rules run on the server and in the browser's offline practice game.
const Pokka = (() => {
  const HAND = 6, MIN = 3, MAX = 10;
  const ROUNDS = [3, 5, 10, 15];
  const BOT_NAMES = ['Siru', 'Pena', 'Lyyli', 'Onni', 'Rane', 'Helmi', 'Ukko', 'Lumi', 'Aatos', 'Kaneli'];
  const pick = list => list[Math.floor(Math.random() * list.length)];
  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  class GameError extends Error {}
  function check(condition, message) {
    if (!condition) throw new GameError(message);
  }
  function clean(value, max, label) {
    check(typeof value === 'string', `${label}: käytä tekstiä.`);
    const text = value.normalize().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim();
    check(text && text.length <= max, `${label}: pituuden pitää olla 1–${max} merkkiä.`);
    return text;
  }
  function cards(list, max, label) {
    check(Array.isArray(list) && list.length <= max, `${label}: anna lista, jossa on enintään ${max} korttia.`);
    const unique = new Map();
    for (const item of list) {
      const text = clean(item, 180, label);
      unique.set(text.toLocaleLowerCase('fi'), text);
    }
    return [...unique.values()];
  }
  function normalizeDeck(data) {
    check(data && typeof data === 'object', 'Pakan JSON-muoto ei kelpaa.');
    return {
      name: clean(data.name, 42, 'Pakan nimi'),
      questions: cards(data.questions, 150, 'Kysymykset'),
      answers: cards(data.answers, 600, 'Vastaukset')
    };
  }
  const playable = d => d.questions.length >= 1 && d.answers.length > HAND;
  const minimum = 'Peliin tarvitaan vähintään 1 kysymys ja 7 erilaista vastausta.';
  function playingDeck(data) {
    const deck = normalizeDeck(data);
    check(playable(deck), minimum);
    return deck;
  }

  class Room {
    constructor(deck) {
      this.deck = playingDeck(deck);
      this.rounds = 5;
      this.players = [];
      this.nextId = 1;
      this.botTimers = new Map();
      this.reset();
    }
    reset() {
      this.phase = 'lobby';
      this.round = 0;
      this.notice = '';
      this.question = '';
      this.options = [];
      this.drawPile = [];
      this.questions = [];
      this.players.forEach(p => Object.assign(p, { hand: [], drawn: null, play: null, vote: null, score: 0 }));
    }
    getPlayer(id) {
      return this.players.find(p => p.id === id);
    }
    add(name, avatar, bot = false) {
      check(this.phase === 'lobby', 'Peli on jo käynnissä. Liity, kun porukka palaa aulaan.');
      check(this.players.length < MAX, 'Huone on täynnä.');
      name = clean(name, 18, 'Nimimerkki');
      check(!this.players.some(p => p.name.toLocaleLowerCase('fi') === name.toLocaleLowerCase('fi')),
        'Nimimerkki on jo käytössä. Valitse toinen.');
      const p = {
        id: `p${this.nextId++}`, name, bot, online: true,
        avatar: Number.isInteger(avatar) && avatar >= 0 && avatar < 8 ? avatar : 0,
        score: 0, hand: [], drawn: null, play: null, vote: null
      };
      this.players.push(p);
      if (!bot && !this.host) this.host = p.id;
      return p;
    }
    remove(id) {
      const gone = this.getPlayer(id);
      if (!gone) return;
      this.players.splice(this.players.indexOf(gone), 1);
      if (this.host === id) {
        this.host = (this.players.find(p => !p.bot && p.online) || this.players.find(p => !p.bot))?.id;
      }
      if (this.phase === 'lobby' || this.phase === 'result') return;
      if (this.players.length < MIN) {
        this.reset();
        this.notice = `${gone.name} poistui. Pelaajia jäi liian vähän, joten palasitte aulaan.`;
        return;
      }
      if (this.phase === 'vote') {
        // Keep the remaining option IDs stable, even if a vote is already in transit.
        const key = this.options.find(o => o.owner === id).key;
        this.options = this.options.filter(o => o.key !== key);
        for (const p of this.players) if (p.vote === key) p.vote = null;
      }
      this.advance();
    }
    draw(player) {
      // Recycle discarded cards first. Tiny packs may overlap between players,
      // but never repeat within a hand or give back the card just played.
      if (this.drawPile.length === 0) {
        const used = new Set(this.players.flatMap(p => [...p.hand, p.play]));
        this.drawPile = shuffle(this.deck.answers.filter(card => !used.has(card)));
      }
      return this.drawPile.pop() ?? pick(this.deck.answers.filter(c => !player.hand.includes(c)));
    }
    beginRound() {
      this.phase = 'play';
      this.round++;
      if (!this.questions.length) {
        this.questions = shuffle(this.deck.questions);
        if (this.questions.length > 1 && this.questions.at(-1) === this.question) {
          this.questions.unshift(this.questions.pop());
        }
      }
      this.question = this.questions.pop();
      this.options = [];
      for (const p of this.players) {
        p.play = null;
        p.vote = null;
        while (p.hand.length < HAND) p.hand.push(this.draw(p));
      }
    }
    advance() {
      if (this.phase === 'play' && this.players.every(p => p.play !== null)) {
        this.phase = 'vote';
        this.options = shuffle(this.players).map((p, key) => ({ key, text: p.play, owner: p.id }));
      } else if (this.phase === 'vote' && this.players.every(p => p.vote !== null)) {
        this.phase = 'result';
        for (const option of this.options) {
          option.votes = this.players.filter(p => p.vote === option.key).length;
          const owner = this.getPlayer(option.owner);
          option.name = owner.name;
          option.avatar = owner.avatar;
        }
        const best = Math.max(...this.options.map(o => o.votes));
        for (const option of this.options) {
          option.won = option.votes === best;
          if (option.won) this.getPlayer(option.owner).score++;
        }
        this.options.sort((a, b) => b.votes - a.votes);
      }
    }
    act(id, msg) {
      const p = this.getPlayer(id);
      check(p?.online, 'Et ole huoneessa.');
      if (msg.type === 'play') {
        check(this.phase === 'play' && msg.round === this.round && !p.play, 'Korttia ei voi enää pelata.');
        check(Number.isInteger(msg.index) && p.hand[msg.index], 'Valitse kortti kädestäsi.');
        p.play = p.hand[msg.index];
        p.hand[msg.index] = this.draw(p);
        p.drawn = msg.index;
        this.advance();
        return;
      }
      if (msg.type === 'vote') {
        check(this.phase === 'vote' && msg.round === this.round && p.vote === null, 'Ääntä ei voi enää antaa.');
        const option = this.options.find(o => o.key === msg.key);
        check(option && option.owner !== id, 'Valitse toisen pelaajan vastaus.');
        p.vote = option.key;
        this.advance();
        return;
      }
      check(this.host === id, 'Vain huoneen vetäjä voi tehdä tämän.');
      if (msg.type === 'remove') {
        check(id !== msg.id && this.getPlayer(msg.id), 'Pelaajaa ei löytynyt.');
        this.remove(msg.id);
        return;
      }
      if (msg.type === 'again') {
        check(this.phase === 'result', 'Kierros on kesken.');
        this.reset();
        return;
      }
      if (msg.type === 'next') {
        check(this.phase === 'result' && this.round < this.rounds && this.players.length >= MIN, 'Palaa ensin aulaan.');
        this.beginRound();
        return;
      }
      check(this.phase === 'lobby', 'Peli on jo käynnissä.');
      switch (msg.type) {
        case 'setDeck':
          this.deck = playingDeck(msg.deck);
          break;
        case 'setRounds':
          check(ROUNDS.includes(msg.rounds), 'Virheellinen kierrosmäärä.');
          this.rounds = msg.rounds;
          break;
        case 'addBot': {
          const names = BOT_NAMES.filter(n => !this.players.some(p => p.name.toLowerCase() === n.toLowerCase()));
          check(names.length, 'Huone on täynnä.');
          this.add(pick(names), this.nextId % 8, true);
          break;
        }
        case 'start':
          check(this.players.length >= MIN, 'Tarvitsette vähintään kolme pelaajaa. Botitkin käyvät!');
          check(this.players.every(player => player.online), 'Odota paluuta tai poista poissa oleva pelaaja.');
          this.notice = '';
          this.beginRound();
          break;
        default:
          throw new GameError('Tuntematon toiminto.');
      }
    }
    ready(p) {
      if (this.phase === 'play') return p.play !== null;
      if (this.phase === 'vote') return p.vote !== null;
      return true;
    }
    view(id) {
      const me = this.getPlayer(id);
      return {
        me: id, host: this.host, phase: this.phase, round: this.round, rounds: this.rounds,
        deck: { name: this.deck.name, questions: this.deck.questions.length, answers: this.deck.answers.length },
        question: this.question, hand: [...me.hand], drawn: me.drawn, played: me.play, voted: me.vote, notice: this.notice,
        players: this.players.map(p => ({
          id: p.id, name: p.name, avatar: p.avatar, online: p.online, bot: p.bot,
          score: p.score, ready: this.ready(p)
        })),
        options: this.options.map(o => this.phase === 'result' ? { ...o } :
          { key: o.key, text: o.text, mine: o.owner === id })
      };
    }
    stopBots() {
      for (const timer of this.botTimers.values()) clearTimeout(timer);
      this.botTimers.clear();
    }
    syncBots(onChange) {
      if (!this.players.some(p => p.online && !p.bot) || !['play', 'vote'].includes(this.phase)) {
        this.stopBots();
        return;
      }
      for (const p of this.players) {
        if (!p.bot || this.ready(p) || this.botTimers.has(p.id)) continue;
        const timer = setTimeout(() => {
          this.botTimers.delete(p.id);
          if (!this.getPlayer(p.id) || this.ready(p)) return;
          const action = this.phase === 'play'
            ? { type: 'play', index: Math.floor(Math.random() * HAND) }
            : { type: 'vote', key: pick(this.options.filter(o => o.owner !== p.id)).key };
          this.act(p.id, { ...action, round: this.round });
          onChange();
        }, 1200 + Math.random() * 2600);
        this.botTimers.set(p.id, timer);
      }
    }
  }
  return { Room, GameError, normalizeDeck, playable, minimum, HAND, MIN, MAX, ROUNDS };
})();

if (typeof module !== 'undefined') module.exports = Pokka;
