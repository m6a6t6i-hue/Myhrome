"use strict";
const $ = (id) => document.getElementById(id),
  api = window.myhrome;
let state,
  rows = [],
  scanId = 0,
  toastTimer,
  scanTimer;
const selections = new Map();
const paths = {
  plus: "M12 5v14M5 12h14",
  back: "m15 18-6-6 6-6",
  forward: "m9 18 6-6-6-6",
  reload: "M20 11a8 8 0 1 0-2 6M20 4v7h-7",
  home: "m3 10 9-7 9 7v10H3zM9 20v-7h6v7",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v6l4 2",
  leaf: "M20 3C9 2 3 8 5 15c3 8 14 7 15-12ZM5 21l10-12",
  shield: "m12 3 8 3v7c0 4-8 8-8 8s-8-4-8-8V6zM8 12l3 3 5-6",
  close: "m6 6 12 12M6 18 18 6",
  search: "M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  globe: "M21 12H3M12 3c5 5 5 13 0 18-5-5-5-13 0-18ZM21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  lock: "M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3",
  film: "M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4",
  audio: "M4 15v-3a8 8 0 0 1 16 0v3M4 13h3v7H4zM17 13h3v7h-3z",
  stop: "M6 6h12v12H6z",
  more: "M12 5.5h.01M12 12h.01M12 18.5h.01",
  priv: "M3.5 11h17M6.5 11l1.8-6.2h7.4l1.8 6.2M7.8 16.3m-2.7 0a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M16.2 16.3m-2.7 0a2.7 2.7 0 1 0 5.4 0 2.7 2.7 0 1 0-5.4 0M10.5 16h3",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", name === "more" ? "3" : "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(svg.namespaceURI, "path");
  p.setAttribute("d", paths[name] || paths.globe);
  svg.append(p);
  return svg;
}
document.querySelectorAll("[data-icon]").forEach((e) => e.append(icon(e.dataset.icon)));
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn, cls = "secondary") {
  const n = node("button", text, cls);
  n.type = "button";
  n.onclick = fn;
  return n;
}
function entry(title, sub) {
  const n = node("div", null, "entry");
  n.append(node("strong", title), node("small", sub));
  return n;
}
function error(message) {
  $("status").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("status").textContent = "";
  }, 7000);
}
const libraryQuery = {};
async function cmd(c, a) {
  try {
    return await api.command(c, a);
  } catch (e) {
    error(e.message.replace(/^Error invoking remote method '[^']+': Error: /, ""));
    return null;
  }
}
function active() {
  return state?.tabs.find((t) => t.id === state.active);
}
function formatBytes(bytes) {
  return bytes >= 1073741824
    ? (bytes / 1073741824).toFixed(1) + " GB"
    : bytes >= 1048576
      ? (bytes / 1048576).toFixed(1) + " MB"
      : bytes >= 1024
        ? Math.round(bytes / 1024) + " KB"
        : bytes + " B";
}
// tabs are kept as elements between updates, so they can grow in, shrink out and keep hover state
const tabEls = new Map();
function makeTab(id) {
  const el = node("div", null, "tab");
  const main = button("", () => cmd("select", id), "tab-main");
  main.setAttribute("role", "tab");
  const close = button("", (e) => {
    e.stopPropagation();
    cmd("close", id);
  }, "tab-close");
  close.append(icon("close"));
  el.append(main, close);
  el.addEventListener("auxclick", (e) => {
    if (e.button === 1) cmd("close", id);
  });
  el.addEventListener("mousedown", (e) => {
    if (e.button === 1) e.preventDefault();
  });
  return el;
}
function faviconOf(a) {
  if (a.loading) return node("span", null, "spin");
  if (a.priv) {
    const f = node("span", null, "fav");
    f.append(icon("priv"));
    return f;
  }
  if (a.favicon) {
    const img = node("img", null, "fav");
    img.src = a.favicon;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => img.replaceWith(letterOf(a));
    return img;
  }
  if (!a.url) {
    const f = node("span", null, "fav");
    f.append(icon("plus"));
    return f;
  }
  return letterOf(a);
}
function letterOf(a) {
  let host = "";
  try {
    host = new URL(a.url).hostname.replace(/^www\./, "");
  } catch {}
  return node("span", (host[0] || "•").toUpperCase(), "fav letter");
}
function renderTabs(s) {
  const strip = $("tabs"),
    seen = new Set();
  s.tabs.forEach((a, i) => {
    let el = tabEls.get(a.id);
    if (!el) {
      el = makeTab(a.id);
      tabEls.set(a.id, el);
      if (!s.lowMotion) {
        el.classList.add("enter");
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("enter")));
      }
    }
    seen.add(a.id);
    el.classList.toggle("active", a.id === s.active);
    el.classList.toggle("priv", !!a.priv);
    const main = el.firstChild,
      key = [a.loading, a.favicon, a.priv, !!a.url].join("|");
    const title = a.title || (a.url ? a.url : "Nowa karta");
    if (main.dataset.key !== key) {
      main.dataset.key = key;
      main.replaceChildren(faviconOf(a), node("span", title, "ttl"));
    } else if (main.lastChild.textContent !== title) main.lastChild.textContent = title;
    main.title = title;
    main.setAttribute("aria-selected", String(a.id === s.active));
    el.lastChild.setAttribute("aria-label", "Zamknij kartę " + title);
    const live = [...strip.children].filter((c) => !c.classList.contains("leave"));
    if (live[i] !== el) strip.insertBefore(el, live[i] || null);
  });
  for (const [id, el] of tabEls)
    if (!seen.has(id)) {
      tabEls.delete(id);
      if (s.lowMotion) {
        el.remove();
        continue;
      }
      el.classList.add("leave");
      setTimeout(() => el.remove(), 220);
    }
}
function render(s) {
  const previous = state;
  state = s;
  $("recstop").hidden = !s.downloads.some((d) => d.status === "recording");
  const t = active();
  document.body.classList.toggle("low-motion", s.lowMotion);
  $("motion").setAttribute("aria-pressed", String(s.lowMotion));
  renderTabs(s);
  if (document.activeElement !== $("address") || previous?.active !== s.active) $("address").value = t?.url || "";
  $("secure").replaceChildren(icon(t?.url.startsWith("https:") ? "lock" : "globe"));
  $("back").disabled = !s.canBack;
  $("forward").disabled = !s.canForward;
  $("reload").replaceChildren(icon(t?.loading ? "stop" : "reload"));
  $("count").textContent = t?.count || "";
  $("mcount").textContent = t?.media || "";
  $("shield").style.opacity = t?.allowed ? ".45" : "1";
  $("star").classList.toggle("on", s.bookmarks.some((x) => x.url === t?.url));
  $("star").hidden = !t?.url;
  document.body.classList.toggle("loading", !!t?.loading);
  // always there; a ring shows the progress of everything being downloaded
  const running = s.downloads.filter((d) => ["progress", "progressing", "queued", "paused"].includes(d.status));
  const dl = $("downloads");
  const known = running.filter((d) => d.total > 0);
  const share = known.length ? known.reduce((a, d) => a + d.received, 0) / known.reduce((a, d) => a + d.total, 0) : 0;
  const wasBusy = dl.classList.contains("busy");
  dl.classList.toggle("busy", running.length > 0);
  dl.classList.toggle("unknown", running.length > 0 && !known.length);
  dl.querySelector(".ring-arc").style.strokeDashoffset = String(100 - Math.round(Math.min(1, share) * 100));
  dl.title = running.length ? "Pobieranie: " + (known.length ? Math.round(share * 100) + "%" : running.length + " w toku") : "Pobrane";
  if (wasBusy && !running.length) {
    dl.classList.remove("done");
    void dl.offsetWidth;
    dl.classList.add("done");
  }
  $("blend").style.right = s.panel ? "340px" : "0";
  $("dcount").textContent = s.downloads.filter((d) => ["progress", "progressing", "queued", "paused"].includes(d.status)).length || "";
  $("side").hidden = !s.panel;
  $("homeview").style.right = s.panel ? "340px" : "0";
  $("homeview").classList.toggle("error", !!t?.error);
  $("homeview").hidden = !!t?.url && !t?.error;
  $("home-message").textContent = t?.error || "";
  $("home-message").style.display = t?.error ? "block" : "none";
  $("insecure").hidden = !s.insecure;
  $("protection").textContent =
    s.shield === "lists"
      ? "Bez reklam, wyskakujących okien i pytań o cookies"
      : s.shield === "starter"
        ? "Podstawowe blokowanie aktywne"
        : "Przygotowuję filtry…";
  if (s.panel === "media" && (previous?.active !== s.active || previous?.panel !== "media")) {
    rows = [];
    clearTimeout(scanTimer);
    scanTimer = setTimeout(refreshMedia, 50);
  }
  renderPanel();
}
async function refreshMedia() {
  const id = ++scanId;
  const result = await cmd("scan");
  if (id === scanId && Array.isArray(result)) {
    rows = result;
    if (state?.panel === "media") renderPanel();
  }
}
function renderPanel() {
  if (!state?.panel) return;
  const body = $("sidebody"),
    p = state.panel,
    t = active();
  if (p === "find" && body.querySelector(".find-input")) return;
  // the about panel refreshes itself; state updates must not rebuild it
  if (p === "about" && body.querySelector(".about-head")) return;
  if (p === "settings" && document.activeElement?.tagName === "SELECT" && body.contains(document.activeElement)) return;
  // keep typing in the library search while state updates arrive
  if ((p === "bookmarks" || p === "history") && document.activeElement?.classList?.contains("find-input") && body.contains(document.activeElement)) return;
  body.replaceChildren();
  $("sideTitle").textContent = {
    media: "Zapisz na później.",
    downloads: "Pobieranie",
    bookmarks: "Zakładki",
    history: "Historia",
    shield: "Ochrona witryny",
    find: "Znajdź na stronie",
    passwords: "Hasła",
    settings: "Ustawienia",
    about: "O Myhrome",
  }[p];
  if (p === "settings") renderSettings(body);
  if (p === "about") renderAbout(body);
  if (p === "passwords") {
    if (!state.passwords?.length) body.append(node("p", "Nie masz zapisanych haseł. Myhrome zapyta o zapis po zalogowaniu na stronie. Hasła są szyfrowane kontem Windows.", "muted"));
    for (const l of state.passwords || []) {
      const e = entry(new URL(l.origin).hostname, l.username || "(bez nazwy użytkownika)");
      const actions = node("div", null, "actions");
      actions.append(
        button("Kopiuj hasło", () => cmd("copy-password", l.id)),
        button("Usuń", () => confirm("Usunąć zapisane hasło dla " + new URL(l.origin).hostname + "?") && cmd("delete-password", l.id)),
      );
      e.append(actions);
      body.append(e);
    }
  }
  if (p === "media") {
    const grab = node("div", null, "actions");
    grab.append(
      button("Pobierz wideo z tej strony", () => cmd("grab-page", "video"), "primary small"),
      button("Pobierz dźwięk (MP3)", () => cmd("grab-page", "audio")),
    );
    body.append(grab);
    body.append(node("p", "Najprościej: kliknij film prawym przyciskiem i wybierz Pobierz, Pełny ekran lub Nagraj.", "muted"));
    body.append(button("Wyszukaj pliki i strumienie na stronie", refreshMedia));
    if (!rows.length)
      body.append(node("p", "Uruchom odtwarzanie i ponów wyszukiwanie. Strona może udostępniać materiał jako plik lub strumień.", "muted"));
    for (const r of rows) {
      const e = entry(
        r.label ? `${r.name} · ${r.label}` : r.name,
        r.kind === "stream" ? "Strumień HLS / DASH" : r.kind === "audio" ? "Plik audio" : "Plik wideo",
      );
      if (r.bytes > 0) e.append(node("small", formatBytes(r.bytes)));
      const field = node("label", null, "field");
      field.append(node("span", "Zapisz jako"));
      const select = node("select");
      select.setAttribute("aria-label", "Format dla " + r.name);
      const options = [
        ["original", r.kind === "stream" ? "Wideo MP4 · bez kompresji" : "Plik oryginalny"],
        ...(state.ffmpeg
          ? [
              ["audio", "Tylko audio · AAC 192 kb/s"],
              ["mp3", "Tylko audio · MP3 320 kb/s"],
            ]
          : []),
      ];
      for (const [value, label] of options) {
        const option = node("option", label);
        option.value = value;
        select.append(option);
      }
      select.value = selections.get(r.url) || "original";
      select.onchange = () => selections.set(r.url, select.value);
      field.append(select);
      e.append(field);
      const actions = node("div", null, "actions");
      actions.append(
        button(
          "Zapisz",
          () => {
            const mode = select.value;
            if (mode === "original" && r.kind !== "stream") cmd("download", r.url);
            else cmd("convert", { url: r.url, mode });
          },
          "primary small",
        ),
      );
      if (r.kind === "stream")
        actions.append(
          button("Warianty jakości", async () => {
            const result = await cmd("variants", r.url);
            if (Array.isArray(result)) {
              rows = result;
              renderPanel();
            }
          }),
        );
      e.append(actions);
      body.append(e);
    }
    body.append(
      node(
        "small",
        "Konwersja bitrate nie poprawia jakości źródła. Materiały DRM i transmisje na żywo są poza zakresem tej wersji.",
        "muted",
      ),
    );
  }
  if (p === "downloads") {
    if (!state.downloads.length) body.append(node("p", "Zapisane materiały pojawią się tutaj.", "muted"));
    else if (state.downloads.some((d) => ["completed", "cancelled", "interrupted"].includes(d.status))) body.append(button("Wyczyść listę zakończonych", () => cmd("forget-finished")));
    const labels = {
      progress: "Zapisywanie",
      progressing: "Pobieranie",
      paused: "Wstrzymano",
      queued: "W kolejce",
      completed: "Gotowe",
      cancelled: "Anulowano",
      interrupted: "Przerwano",
    };
    for (const d of [...state.downloads].reverse()) {
      const status = labels[d.status] || d.status;
      const e = entry(d.name, d.detail && !["completed", "cancelled", "interrupted"].includes(d.status) ? d.detail : status + " · " + formatBytes(d.received));
      const bar = node("progress");
      bar.setAttribute("aria-label", "Postęp pobierania");
      if (d.total > 0) {
        bar.max = d.total;
        bar.value = d.received;
      } else if (d.status === "completed") {
        bar.max = 1;
        bar.value = 1;
      }
      e.append(bar);
      if (d.error) e.append(node("p", d.error, "error"));
      const actions = node("div", null, "actions");
      if (d.status === "completed") {
        actions.append(button("Pokaż w folderze", () => cmd("reveal", d.id)));
        actions.append(button("Usuń plik", () => confirm("Przenieść „" + d.name + "” do kosza?") && cmd("delete-file", d.id)));
        actions.append(button("Usuń z listy", () => cmd("forget", d.id)));
      } else if (["cancelled", "interrupted"].includes(d.status)) actions.append(button("Usuń z listy", () => cmd("forget", d.id)));
      else {
        if (d.pausable) actions.append(button(d.status === "paused" ? "Wznów" : "Wstrzymaj", () => cmd("pause", d.id)));
        actions.append(button("Anuluj", () => cmd("cancel", d.id)));
      }
      e.append(actions);
      body.append(e);
    }
  }
  if (p === "bookmarks" || p === "history") {
    if (p === "history") body.append(button("Wyczyść historię", () => cmd("clear-history")));
    const search = node("input");
    search.className = "find-input";
    search.placeholder = p === "history" ? "Szukaj w historii" : "Szukaj w zakładkach";
    search.value = libraryQuery[p] || "";
    const list = node("div");
    list.style.cssText = "display:grid;gap:13px";
    const fill = () => {
      libraryQuery[p] = search.value;
      const q = search.value.trim().toLowerCase();
      list.replaceChildren();
      let n = 0;
      for (const r of state[p]) {
        if (q && !(r.title || "").toLowerCase().includes(q) && !r.url.toLowerCase().includes(q)) continue;
        if (++n > 300) break;
        const e = entry(r.title, r.url);
        const actions = node("div", null, "actions");
        actions.append(button("Otwórz", () => cmd("open", r.url)), button("Usuń", () => cmd(p === "history" ? "forget-history" : "forget-bookmark", r.url)));
        e.append(actions);
        list.append(e);
      }
      if (!n) list.append(node("p", q ? "Nic nie pasuje." : "Brak zapisanych pozycji.", "muted"));
    };
    search.oninput = fill;
    body.append(search, list);
    fill();
  }
  if (p === "shield") {
    const badge = node("div", null, "media-label");
    badge.append(
      icon("shield"),
      node("span", state.shield === "lists" ? "Reklamy, trackery, cookies, powiadomienia i nakładki" : "Filtry podstawowe"),
    );
    body.append(badge);
    const card = entry(t?.url ? new URL(t.url).hostname : "Nowa karta", "Zablokowane żądania na bieżącej stronie");
    card.prepend(node("span", String(t?.count || 0), "stat"));
    body.append(card);
    if (t?.url)
      body.append(button(t.allowed ? "Włącz ochronę tej strony" : "Wyłącz ochronę tej strony", () => cmd("toggle-site"), "primary"));
    body.append(
      button(
        state.consentMode === "reject" ? "Zgody cookies: odrzucaj (tylko niezbędne)" : "Zgody cookies: akceptuj w tle",
        () => cmd("consent-mode"),
      ),
    );
    if (t?.url)
      body.append(button(state.manual ? "Na tej stronie: obsługuj cookies automatycznie" : "Na tej stronie: pokaż okno cookies", () => cmd("cookies")));
    body.append(
      button("Aktualizuj listy filtrów", async () => {
        const b = body.lastElementChild;
        b.disabled = true;
        await cmd("refresh-lists");
        b.disabled = false;
      }),
    );
    body.append(
      node(
        "p",
        "Blokowanie sieciowe, filtry wyglądu, reguły skryptów, automatyczne zgody cookies i zwijanie pustych miejsc po reklamach. Gdy strona działa źle, wyłącz ochronę tylko dla niej.",
        "muted",
      ),
    );
  }
  if (p === "find") {
    const input = node("input", null, "find-input");
    input.placeholder = "Wpisz szukany tekst";
    input.setAttribute("aria-label", "Znajdź na stronie");
    input.oninput = () => cmd("find", input.value);
    body.append(input);
    setTimeout(() => input.focus(), 50);
  }
}
// --- settings and about ---------------------------------------------------------------
function group(body, title) {
  body.append(node("div", title, "group"));
  const card = node("div", null, "card");
  body.append(card);
  return card;
}
function row(card, title, hint, right, onclick) {
  const r = node(onclick ? "button" : "div", null, "row");
  if (onclick) {
    r.type = "button";
    r.onclick = onclick;
  }
  const t = node("span", null, "t");
  t.append(node("b", title));
  if (hint) t.append(node("small", hint));
  r.append(t);
  if (right != null) r.append(typeof right === "string" ? node("span", right, "v") : right);
  card.append(r);
  return r;
}
function choice(card, title, options, value, set) {
  const sel = node("select");
  sel.setAttribute("aria-label", title);
  options.forEach(([v, label]) => {
    const o = node("option", label);
    o.value = String(v);
    sel.append(o);
  });
  sel.value = String(value);
  sel.onchange = () => set(sel.value);
  return row(card, title, null, sel);
}
function toggle(card, title, hint, on, set) {
  const r = row(card, title, hint, node("span", null, "switch"), () => {
    const next = !r.classList.contains("on");
    r.classList.toggle("on", next);
    r.setAttribute("aria-checked", String(next));
    set(next);
  });
  r.setAttribute("role", "switch");
  r.setAttribute("aria-checked", String(on));
  r.classList.toggle("on", on);
  return r;
}
function when(iso) {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d) ? d.toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" }) : "wbudowane";
}
function renderSettings(body) {
  const t = active();
  if (t?.url) {
    let host = "";
    try {
      host = new URL(t.url).hostname;
    } catch {}
    const site = group(body, "Ta strona");
    const head = node("div", null, "site");
    const label = node("span", null, "t");
    label.append(node("b", host), node("small", state.shield === "lists" ? "zablokowane: reklamy, trackery, nakładki" : "zablokowane (filtry podstawowe)"));
    head.append(node("span", String(t.count || 0), "stat"), label);
    site.append(head);
    toggle(site, "Ochrona", "Blokowanie reklam i trackerów na tej stronie", !t.allowed, () => cmd("toggle-site"));
    toggle(site, "Okno cookies", "Pokazuj okno zgód zamiast obsługi w tle", !!state.manual, () => cmd("cookies"));
  }
  const look = group(body, "Wygląd");
  choice(look, "Motyw", [["system", "Jak w systemie"], ["light", "Jasny"], ["dark", "Ciemny"]], state.theme, (v) => cmd("set", { key: "theme", value: v }));
  toggle(look, "Animacje", "Przejścia między kartami i panelami", !state.lowMotion, (on) => cmd("set", { key: "lowMotion", value: !on }));
  const search = group(body, "Wyszukiwanie");
  choice(search, "Wyszukiwarka", state.engines.map((n, i) => [i, n]), state.engine, (v) => cmd("set", { key: "engine", value: Number(v) }));
  const safe = group(body, "Prywatność i ochrona");
  toggle(safe, "Tylko HTTPS", "Strony bez szyfrowania otwierają się dopiero po ostrzeżeniu", state.httpsOnly, (on) => cmd("set", { key: "httpsOnly", value: on }));
  choice(
    safe,
    "Windows Hello",
    [["off", "Wyłączone"], ["passwords", "Hasła"], ["start", "Hasła i start"]],
    state.lock,
    async (v) => {
      await cmd("set", { key: "lock", value: v });
      renderPanel();
    },
  );
  if (state.helloMissing) safe.append(node("div", "Windows Hello nie jest skonfigurowane (PIN, odcisk palca lub twarz), więc blokada nie działa. Ustaw je w ustawieniach Windows: Konta, Opcje logowania.", "row muted"));
  choice(safe, "Banery cookies", [["reject", "Odrzucaj"], ["accept", "Akceptuj"]], state.consentMode, (v) => cmd("set", { key: "consentMode", value: v }));
  const lists = row(safe, "Filtry reklam", "Aktualizują się same co tydzień. Kliknij, żeby teraz.", when(state.listsDate), async () => {
    lists.disabled = true;
    lists.querySelector(".v").textContent = "pobieram…";
    await cmd("refresh-lists");
    lists.disabled = false;
    lists.querySelector(".v").textContent = when(state.listsDate);
  });
  row(safe, "Hasła", null, String(state.passwords.length) + "  ›", () => cmd("panel", "passwords"));
  const wipe = group(body, "Czyszczenie");
  row(wipe, "Historia", null, String(state.history.length) + "  ›", () => confirm("Wyczyścić historię?") && cmd("clear-history"));
  row(wipe, "Uprawnienia stron", "Kamera, mikrofon i lokalizacja zapytają ponownie", "›", () => confirm("Wyczyścić uprawnienia stron?") && cmd("clear-permissions"));
  row(wipe, "Cookies i dane stron", "Wylogujesz się ze wszystkich stron", "›", async () => {
    if (!confirm("Wyczyścić cookies i dane stron? Zostaniesz wylogowany ze wszystkich stron.")) return;
    await cmd("clear-data");
    error("Dane stron wyczyszczone.");
  });
  const app = group(body, "Myhrome");
  row(app, "Domyślna przeglądarka", "Otwiera ustawienia aplikacji domyślnych Windows", "›", () => cmd("make-default"));
  row(app, "O aplikacji", null, "›", () => cmd("panel", "about"));
}
function mb(bytes) {
  const m = bytes / 1048576;
  return m >= 1024 ? (m / 1024).toFixed(1) + " GB" : Math.round(m) + " MB";
}
function duration(s) {
  return s >= 3600 ? Math.floor(s / 3600) + " h " + Math.floor((s % 3600) / 60) + " min" : s >= 60 ? Math.floor(s / 60) + " min " + (s % 60) + " s" : s + " s";
}
let aboutTimer;
async function renderAbout(body) {
  clearTimeout(aboutTimer);
  const head = node("div", null, "about-head");
  const logo = node("img");
  logo.src = "icon.png";
  logo.alt = "";
  const name = node("div");
  name.append(node("b", "Myhrome"), node("small", "Przeglądarka bez reklam"));
  head.append(logo, name);
  body.append(head);
  const prog = group(body, "Program"),
    live = group(body, "Teraz"),
    mine = group(body, "Twoje dane");
  const foot = node("div", "© " + new Date().getFullYear() + " Mateusz Kanik · kanik.dev", "foot");
  body.append(foot);
  const cells = {};
  const tick = async () => {
    if (state?.panel !== "about" || !body.contains(head)) return;
    const a = await cmd("about");
    if (!a || state?.panel !== "about") return;
    if (!prog.childElementCount) {
      row(prog, "Wersja", null, a.version);
      row(prog, "Autor", null, "Mateusz Kanik");
      row(prog, "Strona", null, "kanik.dev  ›", () => cmd("open-new", "https://kanik.dev"));
      row(prog, "Silnik", null, "Chromium " + a.chrome.split(".")[0] + " · Electron " + a.electron.split(".")[0]);
      row(prog, "Ochrona", null, "filtry z " + when(a.filters));
      row(prog, "System", null, a.os);
      for (const k of ["Otwarte karty", "Pamięć przeglądarki", "Pamięć komputera", "Dane na dysku", "Działa od"]) cells[k] = row(live, k, null, "").querySelector(".v");
      for (const k of ["Zakładki", "Historia", "Pobrane", "Hasła"]) cells[k] = row(mine, k, null, "").querySelector(".v");
    }
    cells["Otwarte karty"].textContent = a.tabs + (a.privateTabs ? " (prywatne: " + a.privateTabs + ")" : "");
    cells["Pamięć przeglądarki"].textContent = mb(a.memory) + " · procesy: " + a.processes;
    cells["Pamięć komputera"].textContent = "wolne " + mb(a.freeMem) + " z " + mb(a.totalMem);
    cells["Dane na dysku"].textContent = mb(a.disk);
    cells["Działa od"].textContent = duration(a.uptime);
    cells["Zakładki"].textContent = a.bookmarks;
    cells["Historia"].textContent = a.history;
    cells["Pobrane"].textContent = a.downloads;
    cells["Hasła"].textContent = a.passwords;
    aboutTimer = setTimeout(tick, 2000);
  };
  tick();
}
for (const c of ["new", "back", "forward", "reload", "home", "bookmark", "motion"]) $(c === "bookmark" ? "star" : c).onclick = () => cmd(c);
for (const panel of ["shield", "media", "downloads", "bookmarks", "history"]) $(panel).onclick = () => cmd("panel", panel);
$("dismiss").onclick = () => {
  if (state?.panel === "find") cmd("find", "");
  cmd("panel", "");
};
$("nav").onsubmit = (e) => {
  e.preventDefault();
  cmd("go", $("address").value);
  $("address").blur();
};
$("search").onsubmit = (e) => {
  e.preventDefault();
  cmd("go", $("query").value);
};
for (const [name, url, letter] of [
  ["YouTube", "https://www.youtube.com", "Y"],
  ["Wikipedia", "https://pl.wikipedia.org", "W"],
  ["DuckDuckGo", "https://duckduckgo.com", "D"],
  ["GitHub", "https://github.com", "G"],
]) {
  const b = button("", () => cmd("open", url), "shortcut");
  b.append(node("b", letter), node("span", name));
  $("shortcuts").append(b);
}
api.subscribe(render);
// tab switch: the snapshots cross-fade, the live page then takes over above this layer
api.blend(
  (m) => {
    const b = $("blend"),
      from = b.querySelector(".from"),
      to = b.querySelector(".to");
    b.classList.remove("go");
    b.classList.toggle("page", !!m.page);
    from.hidden = !m.from;
    to.hidden = !m.to;
    if (m.from) from.src = m.from;
    if (m.to) to.src = m.to;
    b.classList.add("on");
    void b.offsetWidth;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        b.classList.add("go");
        cmd("blend-ready", m.n);
      }),
    );
  },
  () => {
    const b = $("blend");
    b.classList.remove("on", "go");
    b.querySelector(".from").removeAttribute("src");
    b.querySelector(".to").removeAttribute("src");
  },
);
api.focus(() => {
  // already typing there: leave the text and the caret alone
  if (document.activeElement === $("address") && document.hasFocus()) return;
  $("address").focus();
  $("address").select();
});
cmd("state");

$("address").addEventListener("focus", () => $("address").select());
$("address").addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    $("address").value = active()?.url || "";
    $("address").select();
  }
});

$("more").onclick = () => cmd("menu");

$("recstop").onclick = () => cmd("record-stop");
$("insecure").onclick = () => cmd("insecure");
