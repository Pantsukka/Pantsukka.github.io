'use strict';

// The host owns the Room. Only the per-player view crosses the data channel.
function peerRoom(game, first, show, grace = 45000) {
  const room = new game.Room(first.deck);
  room.add(first.name, first.avatar);
  const guests = new Map();
  const waiting = new Map();
  let closed = false;

  function post(conn, message) {
    if (conn?.open) conn.send(JSON.stringify(message));
  }
  function reject(conn, reason) {
    if (!conn) return;
    clearTimeout(waiting.get(conn));
    waiting.delete(conn);
    post(conn, { type: 'left', reason });
    // Let the ordered channel deliver the reason before closing it.
    setTimeout(() => conn.close(), 500);
  }
  function publish() {
    if (closed) return;
    for (const [id, seat] of guests) {
      if (seat.conn) post(seat.conn, { type: 'state', state: room.view(id) });
    }
    room.syncBots(publish);
    show(room.view(room.host));
  }
  function remove(id, reason) {
    const seat = guests.get(id);
    if (seat) {
      guests.delete(id);
      clearTimeout(seat.timer);
      reject(seat.conn, reason);
    }
    room.remove(id);
    publish();
  }
  function hostAction(message) {
    if (message.type === 'remove' && guests.has(message.id)) {
      return remove(message.id, 'Huoneen vetäjä poisti sinut pelistä.');
    }
    room.act(room.host, message);
    publish();
  }
  function attach(conn) {
    if (closed || waiting.size >= game.MAX) return conn.close();
    let id;
    let budget = 20, last = Date.now();
    waiting.set(conn, setTimeout(() => {
      waiting.delete(conn);
      conn.close();
    }, 15000));
    conn.on('error', () => conn.close());
    conn.on('close', () => {
      clearTimeout(waiting.get(conn));
      waiting.delete(conn);
      const seat = guests.get(id);
      if (closed || seat?.conn !== conn) return;
      seat.conn = null;
      room.getPlayer(id).online = false;
      seat.timer = setTimeout(() => remove(id), grace);
      publish();
    });
    conn.on('data', raw => {
      if (closed || (id ? guests.get(id)?.conn !== conn : !waiting.has(conn))) return;
      budget = Math.min(20, budget + (Date.now() - last) / 250) - 1;
      last = Date.now();
      if (budget < 0 || typeof raw !== 'string' || raw.length > 1024) return conn.close();
      try {
        const msg = JSON.parse(raw);
        if (!id) {
          let seat;
          if (msg.type === 'resume') {
            seat = guests.get(msg.id);
            if (!seat || seat.token !== msg.token) return reject(conn, 'Paikkasi on vapautunut. Liity uudelleen.');
            id = msg.id;
            clearTimeout(seat.timer);
            reject(seat.conn, 'Paikkasi on käytössä toisella välilehdellä.');
            room.getPlayer(id).online = true;
          } else if (msg.type === 'join') {
            id = room.add(msg.name, msg.avatar).id;
            seat = { token: randomPeerKey(24) };
            guests.set(id, seat);
          } else return reject(conn, 'Liity ensin huoneeseen.');
          clearTimeout(waiting.get(conn));
          waiting.delete(conn);
          seat.conn = conn;
          post(conn, { type: 'welcome', id, token: seat.token });
        } else if (msg.type === 'leave') {
          return remove(id);
        } else {
          // Ignore any player ID supplied by the sender.
          room.act(id, msg);
        }
        publish();
      } catch (error) {
        const message = error instanceof game.GameError ? error.message : 'Virheellinen viesti.';
        if (!id) reject(conn, message);
        else post(conn, { type: 'error', message });
      }
    });
  }
  function stop() {
    closed = true;
    room.stopBots();
    for (const seat of guests.values()) {
      clearTimeout(seat.timer);
      reject(seat.conn, 'Huoneen vetäjä päätti pelin.');
    }
    for (const [conn, timer] of waiting) {
      clearTimeout(timer);
      conn.close();
    }
    guests.clear();
    waiting.clear();
  }
  return { attach, publish, hostAction, stop };
}

function randomPeerKey(size) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(size)), n => alphabet[n % 32]).join('');
}

function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
    script.integrity = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
    script.crossOrigin = 'anonymous';
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

function peerGameConnection({ onState, onEnd, onBusy, onReconnect }) {
  const storageKey = 'pokka.peer.guest.v1';
  const file = location.protocol === 'file:';
  const peerId = code => `pokka-v1-${code}`;
  let peer, host, channel, seat, code, timeout, retry, signalRetry, deadline = 0;
  let attempt = 0;

  function address(roomCode) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    if (roomCode) {
      url.searchParams.set('mode', 'peer');
      url.searchParams.set('room', roomCode);
    }
    return url;
  }
  function setRoom(roomCode) {
    if (!file) history.replaceState(null, '', address(roomCode));
  }
  function warn(event) {
    event.preventDefault();
    event.returnValue = true;
  }
  function resetPeer(flush = false) {
    ++attempt;
    clearTimeout(timeout);
    clearTimeout(retry);
    clearTimeout(signalRetry);
    const old = peer;
    peer = channel = null;
    if (!old) return;
    if (flush) setTimeout(() => old.destroy(), 600);
    else old.destroy();
  }
  function end(reason, flush = false) {
    window.removeEventListener('beforeunload', warn);
    host?.stop();
    resetPeer(flush);
    if (host || seat) setRoom('');
    host = seat = null;
    deadline = 0;
    try { sessionStorage.removeItem(storageKey); } catch { /* Optional. */ }
    onBusy(false);
    onReconnect(false);
    onEnd(reason);
  }
  function lost(reason) {
    if (!seat) return end(reason);
    resetPeer();
    deadline ||= Date.now() + 40000;
    if (Date.now() >= deadline) return end('Huoneeseen ei saatu yhteyttä. Tarkista, onko vetäjä vielä paikalla.');
    onReconnect(true);
    retry = setTimeout(() => open({ type: 'resume', ...seat }), 1500);
  }
  function guestMessage(raw) {
    if (typeof raw !== 'string' || raw.length > 32768) return end('Virheellinen peliviesti.');
    const msg = JSON.parse(raw);
    if (msg.type === 'left') return end(msg.reason);
    if (msg.type === 'error') return onEnd(msg.message, true);
    if (msg.type === 'welcome' && !channel.welcomed) {
      if (!/^p\d+$/.test(msg.id) || !/^[A-Z2-9]{24}$/.test(msg.token)) throw new Error();
      channel.welcomed = true;
      seat = { code, id: msg.id, token: msg.token };
      try { sessionStorage.setItem(storageKey, JSON.stringify(seat)); } catch { /* Optional. */ }
      setRoom(code);
    } else if (msg.type === 'state' && channel.welcomed && msg.state.me === seat.id) {
      clearTimeout(timeout);
      deadline = 0;
      onBusy(false);
      onReconnect(false);
      onState(msg.state, code);
    }
  }
  async function open(first, collisions = 0) {
    const creating = first.type === 'create';
    code = creating ? randomPeerKey(5) : first.code;
    if (!/^[A-Z0-9]{5}$/.test(code)) return end('Anna viiden merkin huonekoodi.');
    onBusy(true);
    const run = ++attempt;
    timeout = setTimeout(() => lost('Yhteys ei onnistunut. Tarkista verkko tai kokeile toista yhteyttä.'),
      deadline ? Math.max(1, Math.min(10000, deadline - Date.now())) : 16000);
    try {
      await loadPeerJS();
      if (run !== attempt) return;
      peer = new Peer(creating ? peerId(code) : `pokka-guest-${randomPeerKey(20)}`, {
        secure: true,
        config: { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] }
      });
    } catch {
      if (run === attempt) lost('PeerJS:n lataus epäonnistui. Tarkista verkkoyhteys ja selaimen WebRTC-tuki.');
      return;
    }
    const active = peer;
    active.on('open', () => {
      if (peer !== active || host || channel) return;
      if (creating) {
        try {
          host = peerRoom(Pokka, first, state => onState(state, code));
        } catch (error) { return end(error.message); }
        clearTimeout(timeout);
        window.addEventListener('beforeunload', warn);
        setRoom(code);
        onBusy(false);
        host.publish();
        return;
      }
      const conn = active.connect(peerId(code), { reliable: true });
      if (!conn) return;
      channel = conn;
      conn.on('open', () => {
        if (channel === conn) conn.send(JSON.stringify(first));
      });
      conn.on('data', raw => {
        if (channel !== conn) return;
        try { guestMessage(raw); } catch { end('Huoneesta saatiin virheelliset pelitiedot.'); }
      });
      const drop = () => {
        if (channel === conn) lost('Suora yhteys vetäjään epäonnistui. Kokeile toista verkkoa.');
      };
      conn.on('error', drop);
      conn.on('close', drop);
    });
    active.on('connection', conn => {
      if (peer === active && host) host.attach(conn);
      else conn.close();
    });
    active.on('call', call => call.close());
    active.on('error', error => {
      if (peer !== active || host || channel?.welcomed) return;
      if (creating && error.type === 'unavailable-id' && collisions < 3) {
        resetPeer();
        return open(first, collisions + 1);
      }
      lost(error.type === 'peer-unavailable' ? 'Huonetta ei löytynyt. Tarkista huonekoodi.' :
        'Yhteys ei onnistunut. Tarkista verkko ja kokeile uudelleen.');
    });
    // Losing the signaling socket must not tear down established game channels.
    active.on('disconnected', () => {
      if (peer !== active || !host) return;
      signalRetry = setTimeout(() => {
        if (peer === active && active.disconnected && !active.destroyed) active.reconnect();
      }, 4000);
    });
  }
  function send(message) {
    if (message.type === 'leave') {
      if (channel?.open) channel.send(JSON.stringify(message));
      return end(undefined, true);
    }
    if (host) {
      try { host.hostAction(message); } catch (error) { onEnd(error.message, true); }
    } else if (channel?.open && channel.welcomed && !deadline) channel.send(JSON.stringify(message));
    else onEnd('Yhdistetään uudelleen…', true);
  }
  function restore() {
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
    try {
      const old = JSON.parse(sessionStorage.getItem(storageKey));
      if (!old || (!file && old.code !== new URL(location.href).searchParams.get('room'))) return;
      seat = old;
      deadline = Date.now() + 40000;
      onReconnect(true);
      open({ type: 'resume', ...old });
    } catch { /* No saved guest. */ }
  }
  return { open, send, restore, invitation: () => file ? code : address(code).href };
}

if (typeof module !== 'undefined') module.exports = { peerRoom };
