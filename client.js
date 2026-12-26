'use strict';

function gameConnection(callbacks) {
  const server = serverConnection(callbacks);
  const peer = typeof peerGameConnection === 'function' && peerGameConnection(callbacks);
  const params = new URLSearchParams(location.search);
  let mode = params.get('mode');
  if (!mode && (params.has('server') || location.hostname.endsWith('.edgegap.net'))) mode = 'server';
  if (!mode && !params.has('room')) {
    try { mode = sessionStorage.getItem('pokka.mode'); } catch { /* Optional. */ }
  }
  let current = peer && mode !== 'server' ? peer : server;
  return {
    open: first => current.open(first),
    restore: () => current.restore(),
    send: msg => current.send(msg),
    invitation: () => current.invitation(),
    isPeer: () => current === peer,
    label: () => current === peer ? 'PeerJS · P2P' : server.label(),
    custom: server.custom,
    endpoint: server.endpoint,
    roomCode: server.roomCode,
    configure(next, value) {
      if (next === 'server') server.setServer(value);
      current = peer && next === 'peer' ? peer : server;
      try { sessionStorage.setItem('pokka.mode', next); } catch { /* Optional. */ }
      if (location.protocol !== 'file:') {
        const url = new URL(location.href);
        url.searchParams.set('mode', next);
        if (next === 'peer') url.searchParams.delete('server');
        history.replaceState(null, '', url);
      }
    }
  };
}

function serverConnection({ onState, onEnd, onBusy, onReconnect }) {
  const file = location.protocol === 'file:';
  const defaultServer = file ? 'ws://localhost:7777' : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  const query = new URLSearchParams(location.search);
  const loopback = name => ['localhost', '127.0.0.1', '[::1]'].includes(name);
  const isEdge = name => name.endsWith('.edgegap.net');
  let endpoint = defaultServer, socket, seat, lan, deadline, retry, watchdog;
  const seatKey = 'pokka.seat.v1';
  function parseServer(raw) {
    if (!raw.trim()) return defaultServer;
    const url = new URL(raw.trim().replace(/^http/i, 'ws').replace(/^(?!wss?:\/\/)/i, 'wss://'));
    if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) throw new Error();
    if (location.protocol === 'https:' && url.protocol === 'ws:') throw new Error();
    if (isEdge(url.hostname)) url.protocol = 'wss:';
    return url.origin;
  }
  // Only accept Edgegap hosts from shared links. Other overrides require a manual choice.
  try {
    const supplied = query.get('server');
    const manual = sessionStorage.getItem('pokka.endpoint');
    if (supplied && isEdge(new URL(parseServer(supplied)).hostname)) endpoint = parseServer(supplied);
    else if (!supplied && manual) endpoint = parseServer(manual);
  } catch { /* Storage is optional in private windows. */ }
  function setServer(raw) {
    endpoint = parseServer(raw);
    try { sessionStorage.setItem('pokka.endpoint', endpoint); } catch { /* In-memory only. */ }
    updateURL(query.get('room'));
  }
  function updateURL(code) {
    if (file) return;
    const url = new URL(location.href);
    if (code) url.searchParams.set('room', code);
    else url.searchParams.delete('room');
    url.searchParams.set('mode', 'server');
    if (endpoint !== defaultServer && isEdge(new URL(endpoint).hostname)) url.searchParams.set('server', new URL(endpoint).host);
    else url.searchParams.delete('server');
    history.replaceState(null, '', url);
  }
  function invitation() {
    const target = new URL(endpoint.replace(/^ws/, 'http'));
    const remoteFromLocal = endpoint !== defaultServer && (loopback(location.hostname) || !isEdge(target.hostname));
    const url = file || remoteFromLocal ? target : new URL(location.href);
    url.hash = '';
    url.search = '';
    if (url !== target && endpoint !== defaultServer) url.searchParams.set('server', target.host);
    if (loopback(url.hostname) && lan) url.hostname = lan;
    url.searchParams.set('mode', 'server');
    url.searchParams.set('room', seat.code);
    return url.href;
  }
  function finish(reason) {
    clearTimeout(watchdog);
    clearTimeout(retry);
    const old = socket;
    socket = null;
    if (old) old.close();
    if (seat) {
      try { sessionStorage.removeItem(seatKey); } catch { /* No session storage. */ }
      updateURL('');
    }
    seat = null;
    onReconnect(false);
    onBusy(false);
    onEnd(reason);
  }
  function open(first) {
    onBusy(true);
    let ws;
    try {
      ws = new WebSocket(`${endpoint}/play`);
    } catch {
      return finish('Selain ei sallinut yhteyttä. Tarkista palvelimen osoite ja TLS-asetus.');
    }
    socket = ws;
    watchdog = setTimeout(() => {
      if (socket === ws) ws.close();
    }, 7500);
    ws.onopen = () => {
      if (socket === ws) ws.send(JSON.stringify(first));
    };
    ws.onmessage = event => {
      if (socket !== ws) return;
      const msg = JSON.parse(event.data);
      if (msg.type === 'welcome') {
        clearTimeout(watchdog);
        lan = msg.lan;
        seat = { code: msg.code, token: msg.token, id: msg.id };
        deadline = 0;
        try { sessionStorage.setItem(seatKey, JSON.stringify({ endpoint, seat })); } catch { /* Optional. */ }
        updateURL(seat.code);
        onReconnect(false);
        onBusy(false);
      } else if (msg.type === 'state' && seat) {
        onState(msg.state, seat.code);
      } else if (msg.type === 'left') {
        finish(msg.reason);
      } else if (msg.type === 'error') {
        if (!seat || deadline) finish(msg.message);
        else onEnd(msg.message, true);
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      clearTimeout(watchdog);
      if (!seat) return finish('Palvelimeen ei saatu yhteyttä. Tarkista osoite tai kokeile boteilla.');
      if (!deadline) deadline = Date.now() + 40000;
      if (Date.now() >= deadline) return finish('Yhteys katkesi. Tarkista, onko palvelin vielä käynnissä.');
      onReconnect(true);
      retry = setTimeout(() => open({ type: 'resume', ...seat }), 1400);
    };
  }
  function restore() {
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
    try {
      const old = JSON.parse(sessionStorage.getItem(seatKey));
      if (old?.endpoint !== endpoint || (!file && old.seat.code !== query.get('room'))) return;
      seat = old.seat;
      deadline = Date.now() + 40000;
      open({ type: 'resume', ...seat });
    } catch { /* Start on the home screen. */ }
  }
  function send(message) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    else if (message.type !== 'leave') return onEnd('Yhdistetään uudelleen…', true);
    if (message.type === 'leave') finish();
  }
  function label() {
    const host = new URL(endpoint).hostname;
    if (isEdge(host)) return 'Edgegap';
    if (loopback(host)) return file ? 'Valitse palvelin' : 'Paikallinen palvelin';
    return 'Pelipalvelin';
  }
  return {
    open, restore, send, label, setServer, invitation,
    custom: () => endpoint === defaultServer ? '' : endpoint,
    endpoint: () => endpoint,
    roomCode: () => (query.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)
  };
}
