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
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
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
function render(s) {
  const previous = state;
  state = s;
  $("recstop").hidden = !s.downloads.some((d) => d.status === "recording");
  const t = active();
  document.body.classList.toggle("low-motion", s.lowMotion);
  $("motion").setAttribute("aria-pressed", String(s.lowMotion));
  $("tabs").replaceChildren();
  for (const a of s.tabs) {
    const row = node("div", null, "tab" + (a.id === s.active ? " active" : "") + (a.loading ? " loading" : ""));
    const label = button(a.title, () => cmd("select", a.id), "tab-label");
    label.title = a.title;
    label.setAttribute("role", "tab");
    label.setAttribute("aria-selected", String(a.id === s.active));
    label.setAttribute("aria-pressed", String(a.id === s.active));
    const close = button("", () => cmd("close", a.id), "tab-close");
    close.append(icon("close"));
    close.setAttribute("aria-label", "Zamknij kartę " + a.title);
    row.append(label, close);
    $("tabs").append(row);
  }
  if (document.activeElement !== $("address") || previous?.active !== s.active) $("address").value = t?.url || "";
  $("secure").replaceChildren(icon(t?.url.startsWith("https:") ? "lock" : "globe"));
  $("back").disabled = !s.canBack;
  $("forward").disabled = !s.canForward;
  $("reload").replaceChildren(icon(t?.loading ? "stop" : "reload"));
  $("count").textContent = t?.count || "";
  $("mcount").textContent = t?.media || "";
  $("shield").style.opacity = t?.allowed ? ".45" : "1";
  $("star").style.color = s.bookmarks.some((x) => x.url === t?.url) ? "var(--accent)" : "";
  $("dcount").textContent = s.downloads.filter((d) => ["progress", "progressing", "queued", "paused"].includes(d.status)).length || "";
  $("side").hidden = !s.panel;
  $("homeview").style.right = s.panel ? "352px" : "12px";
  $("homeview").hidden = !!t?.url && !t?.error;
  $("home-message").textContent = t?.error || "";
  $("home-message").style.display = t?.error ? "block" : "none";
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
  }[p];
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
api.focus(() => {
  $("address").focus();
  $("address").select();
});
cmd("state");

$("address").addEventListener("focus", () => $("address").select());

$("more").onclick = () => cmd("menu");

$("recstop").onclick = () => cmd("record-stop");
