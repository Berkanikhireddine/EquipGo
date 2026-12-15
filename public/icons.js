/* EQUIPGO — line icon set (24×24, stroke = currentColor). Original drawings. */
(function () {
  const P = {
    drill: '<path d="M3 7h11v5H3z"/><path d="M14 8.5h3M17 9.5h4"/><path d="M7 12l-1.5 7h4L11 12"/><path d="M5 19h6"/>',
    sds: '<rect x="2" y="6" width="13" height="6" rx="1.5"/><path d="M15 8h3v2h-3M18 9h4"/><path d="M6 12l-1 7h4l1-7"/><circle cx="11.5" cy="9" r="1"/>',
    breaker: '<path d="M7 2h10v3H7z"/><rect x="9" y="5" width="6" height="9" rx="1"/><path d="M4 3.5h3M17 3.5h3"/><path d="M12 14v8M10.5 18h3"/>',
    grinder: '<rect x="2" y="9" width="12" height="5" rx="2.5"/><path d="M14 11.5h1.5"/><circle cx="19" cy="11.5" r="3.5"/><path d="M15.8 7.2a4.6 4.6 0 0 1 6.4 0"/><path d="M6 9V6.5"/>',
    saw: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    sander: '<path d="M4 14h16v4H4z"/><path d="M7 14V9a5 5 0 0 1 10 0v5"/><path d="M12 4V2"/>',
    router: '<rect x="7" y="3" width="10" height="11" rx="2"/><path d="M4 14h16v3H4z"/><path d="M12 17v4"/>',
    laser: '<rect x="8" y="9" width="8" height="8" rx="1.5"/><path d="M12 9V3M12 17v4M2 13h6M16 13h6"/><circle cx="12" cy="13" r="1.4"/>',
    measure: '<rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 12h6M18 10v4"/><circle cx="9" cy="12" r="2.5"/>',
    impact: '<rect x="3" y="5" width="10" height="7" rx="2"/><path d="M13 7.5h3v2h-3"/><rect x="16" y="7" width="3.5" height="3"/><path d="M6 12l-1 7h4l1-7"/>',
    mixer: '<path d="M6 5.5 15 3l3.5 8.5-9 3z"/><path d="M8 14l-2.5 6M14.5 12.5 18 20"/><path d="M3 20h18"/>',
    plate: '<path d="M3 17h18v3H3z"/><rect x="7" y="10" width="10" height="7" rx="1"/><path d="M12 10V5l6-2"/>',
    tile: '<path d="M3 15h18v4H3z"/><circle cx="12" cy="10" r="5"/><circle cx="12" cy="10" r="1.2"/>',
    welder: '<rect x="3" y="7" width="14" height="10" rx="1.5"/><circle cx="8" cy="12" r="2"/><path d="M13 10h2M13 14h2"/><path d="M17 12h2l2 4"/><path d="M8 7V5h4v2"/>',
    generator: '<rect x="3" y="6" width="18" height="11" rx="2"/><path d="M12.5 8.5 10 12.5h4l-2.5 4"/><path d="M5 17v2M19 17v2"/>',
    compressor: '<rect x="3" y="10" width="18" height="7" rx="3.5"/><circle cx="7" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/><path d="M8 10V6h6v4"/>',
    washer: '<rect x="3" y="9" width="8" height="11" rx="2"/><path d="M11 13h4l6-4"/><path d="M19 5.5l1.2 2M21.5 4.5l.8 1.6"/>',
    scaffold: '<path d="M5 3v18M19 3v18M5 3h14M5 9h14M5 15h14M5 9l14 6"/>',
    ladder: '<path d="M7 2 5 22M17 2l2 20M6.5 7h11M6 12h12M5.5 17h13"/>',
    wrench: '<path d="M14.5 6.5a4 4 0 0 0-5.4 5.4L3 18l3 3 6.1-6.1a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>',
    loader: '<path d="M3 16h11v-6H8l-2 3H3z"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><path d="M14 11l4-4h3v6l-3 1"/>',
    truck: '<path d="M2 6h11v10H2zM13 9h4l3 3v4h-7"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="16" cy="17.5" r="1.8"/>',
    store: '<path d="M3 9l2-5h14l2 5M4 9v11h16V9M3 9h18M9 20v-6h6v6"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    gps: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    id: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M6 16c.8-1.6 1.8-2.2 3-2.2s2.2.6 3 2.2M14 10h4M14 13h3"/>',
    money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9v.01M18 15v.01"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c.8-3.5 3-5 6-5s5.2 1.5 6 5"/><circle cx="17" cy="9" r="2.3"/><path d="M16 14.2c2.6.2 4.2 1.8 5 4.8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    repeat: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    building: '<path d="M4 21V5l8-2v18M12 8h8v13M2 21h20M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2"/>',
    factory: '<path d="M2 21V10l6 4v-4l6 4V6h6v15z"/><path d="M2 21h20"/>',
    handshake: '<path d="M2 11l4-4 4 2 3-2 3 2 6 2"/><path d="M6 7v6l5 5 3-1 4-4"/><path d="M11 13l2 2"/>',
    rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 12a12 12 0 0 1 11-9 12 12 0 0 1-9 11z"/><path d="M9 12l3 3"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    gift: '<rect x="3" y="8" width="18" height="5"/><path d="M5 13v8h14v-8M12 8v13M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1z"/>',
    dashboard: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    toolbox: '<rect x="2" y="8" width="20" height="12" rx="2"/><path d="M8 8V5h8v3M2 13h20M10 13v2h4v-2"/>',
    megaphone: '<path d="M3 10v4l13 5V5zM16 9a3 3 0 0 1 0 6M7 15l1 5h3l-1-4"/>',
    map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
    doc: '<path d="M6 2h9l5 5v15H6z"/><path d="M15 2v5h5M9 13h8M9 17h6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    click: '<path d="M9 3v11l3-3 3 6 2-1-3-6h4z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M5 10v4M8 10v4"/>',
    speed: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    print: '<path d="M6 9V3h12v6M6 18H3v-7h18v7h-3M6 14h12v7H6z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
    fire: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', reset: '<path d="M4 12a8 8 0 1 0 3-6.2L4 8M4 3v5h5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 2h6l1-2h5"/>',
    search2: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'
  };
  window.ICON = function (name, size, cls) {
    const p = P[name] || P.wrench;
    return `<svg class="ico ${cls || ''}" width="${size || 18}" height="${size || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  };
  window.ICON.names = Object.keys(P);
  // emoji → icon mapping used to keep every screen free of emoji glyphs
  const E = { '🔧': 'wrench', '🔩': 'wrench', '🛠️': 'sds', '🛠': 'sds', '⛏️': 'breaker', '⚙️': 'gear', '🪚': 'saw', '🔲': 'tile', '🧱': 'mixer', '〰️': 'plate', '🟫': 'plate', '🔥': 'fire', '⚡': 'bolt', '🎈': 'compressor', '💧': 'washer', '🌀': 'washer', '🌿': 'wrench', '🏗️': 'scaffold', '🪜': 'ladder', '📐': 'laser', '🚜': 'loader',
    '🚚': 'truck', '🏪': 'store', '🛡️': 'shield', '📡': 'gps', '📍': 'gps', '🔐': 'lock', '🔒': 'lock', '🪪': 'id', '💰': 'money', '💵': 'money', '💳': 'card', '🟨': 'card', '📱': 'phone', '✍️': 'pen', '👥': 'users', '👤': 'user', '⭐': 'star', '⚖️': 'scale', '📦': 'box', '🔁': 'repeat', '📊': 'chart', '📈': 'chart', '🔔': 'bell', '🏢': 'building', '🏭': 'factory', '🤝': 'handshake', '🚀': 'rocket', '✔': 'check', '✅': 'check', '✖': 'x', '⚠️': 'alert', '⚠': 'alert', '🚨': 'alert', '🎁': 'gift', '📋': 'list', '🧰': 'toolbox', '📣': 'megaphone', '🗺️': 'map', '🧾': 'doc', '📄': 'doc', '📜': 'doc', '🖨': 'print', '⬇': 'download', '👁': 'eye', '🖱': 'click', '⏱': 'clock', '🔋': 'battery', '🎯': 'target', '🧭': 'map', '🔍': 'search', '📥': 'inbox', '📞': 'phone', '📩': 'inbox', '✉': 'inbox', '👑': 'user', '💡': 'star', '🤳': 'user', '🏠': 'building', '🔴': 'alert', '🟡': 'clock', '🟠': 'clock', '⏸': 'pause', '▶': 'play', '↺': 'reset', '☰': 'menu', '👋': '', '🎉': '', '🌱': '', '⏳': 'clock', '📷': 'image' };
  const re = new RegExp(Object.keys(E).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  window.DEEMOJI = function (html) {
    return html.replace(re, m => E[m] ? ICON(E[m], 16, 'inl') : '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{2604}\u{2606}-\u{27BF}]️?/gu, '');
  };
})();
