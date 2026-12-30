// Segnalazioni delle carte: codice comune a matchup.html (sezione "Carte segnalate") e uscite.html (zoom delle carte LCG).
// Richiesta di Dome, 29/12/2026: modificare ed eliminare le segnalazioni da entrambe le pagine.
// - Ogni nuova segnalazione ha un Id e una chiave segreta generati nel browser: la chiave resta nel browser
//   (localStorage "vh-seg-mie"), nel foglio finisce solo il suo SHA-256 (colonna I, la scrive lo Zap).
// - Modifica/elimina: POST allo Zap con azione, id, segreto; lo Zap controlla la chiave (o quella da amministratore di Dome).
// - La chiave da amministratore si inserisce una volta per browser (localStorage "vh-seg-admin"): la pagina controlla
//   solo il suo hash, quella vera la conosce Dome.
// - Dopo una modifica il CSV pubblico di Google può restare vecchio per qualche minuto: le modifiche fatte da questo
//   browser restano applicate in locale per 15 minuti ("vh-seg-pend").
// I testi arrivano da chiunque: si mostrano solo come testo (textContent), mai come HTML.
window.VH_SEG = (() => {
  const HOOK = "https://hooks.zapier.com/hooks/catch/29723669/CxmwBpt90xlNnu3Mi/";
  const SHEET = "1DnR1ElGDyMdPvU7h4JnhxV_8b7RhPrBHXRakjdatPfA";
  const ADMIN_HASH = "e8cd3b5eb766a99d941374e98e2ef89fc51a84aea39e05fa420e60b4ecb974cd";
  const VOCI = [["forte", "💪 Troppo forte"], ["scarsa", "🪶 Troppo scarsa"], ["testare", "🧪 Da testare"], ["fix", "🔧 Suggerimento fix da fare"]];
  const ETICHETTE = { forte: "Troppo forte", scarsa: "Troppo scarsa", testare: "Da testare", fix: "Suggerimento fix da fare" };
  const PEND_MS = 15 * 60 * 1000;

  const leggi = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch (e) { return d; } };
  const scriviLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const mie = () => leggi("vh-seg-mie", {});
  const admin = () => leggi("vh-seg-admin", "");
  const chiaveDi = (id) => mie()[id] || admin() || "";
  const puoi = (id) => !!id && !!chiaveDi(id);
  const casuale = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (x) => "abcdefghijklmnopqrstuvwxyz0123456789"[x % 36]).join(""); };
  const sha256 = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (x) => x.toString(16).padStart(2, "0")).join("");
  const chiaveGiudizio = (g) => /forte/i.test(g) ? "forte" : /scars/i.test(g) ? "scarsa" : /testar/i.test(g) ? "testare" : /fix/i.test(g) ? "fix" : "";

  // costruttore di elementi (attributi on* = funzioni); testi sempre come testo, mai HTML
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "class") e.className = v; else e.setAttribute(k, v); }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return e;
  };
  const invia = (dati) => fetch(HOOK, { method: "POST", mode: "no-cors", body: new URLSearchParams(dati) });

  // ---- modifiche in attesa che il CSV si aggiorni
  const pendenti = () => { const p = leggi("vh-seg-pend", {}), ora = Date.now(); for (const k of Object.keys(p)) if (ora - p[k].t > PEND_MS) delete p[k]; return p; };
  const segnaPendente = (id, v) => { const p = pendenti(); p[id] = { ...v, t: Date.now() }; scriviLS("vh-seg-pend", p); };
  function applicaPendenti(righe) {
    const p = pendenti(), viste = new Set(righe.map((r) => r.Id));
    const out = righe.filter((r) => !(p[r.Id] && p[r.Id].del)).map((r) => p[r.Id] && p[r.Id].mod ? { ...r, ...p[r.Id].mod } : r);
    for (const [id, v] of Object.entries(p)) if (v.nuova && !viste.has(id)) out.push({ ...v.nuova, Id: id });
    return out;
  }

  // ---- lettura del foglio (CSV pubblico)
  function parseCSV(t) {
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else if (c !== "\r") f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    const h = rows.shift() || []; return rows.filter((r) => r.some((x) => x)).map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), r[i] ?? ""])));
  }
  async function carica() {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/gviz/tq?tqx=out:csv&sheet=Segnalazioni&t=${Date.now()}`);
    if (!r.ok) throw new Error("HTTP " + r.status);
    return applicaPendenti(parseCSV(await r.text()));
  }

  // ---- nuova segnalazione (usata dal modulo delle uscite)
  async function nuova({ codice, nome, giudizio, commento, autore }) {
    const id = casuale(14), segreto = casuale(24);
    await invia({ codice, nome, giudizio, commento, autore, id, segreto });
    const m = mie(); m[id] = segreto; scriviLS("vh-seg-mie", m);
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    segnaPendente(id, { nuova: { Data: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, Ora: `${p(d.getHours())}:${p(d.getMinutes())}`, Codice: codice, Nome: nome, Giudizio: ETICHETTE[giudizio], Commento: commento, Autore: autore } });
    return id;
  }

  // ---- pulsanti ✏️ 🗑 e modulo di modifica per una riga (riga = oggetto del CSV con Id, Giudizio, Commento)
  // dopo: richiamata quando la riga cambia (per ridisegnare)
  function comandi(riga, dopo) {
    if (!puoi(riga.Id)) return null;
    const box = el("span", { class: "seg-cmd" });
    const msg = (t, err) => { const m = el("span", { class: "seg-msg" + (err ? " err" : "") }, t); box.append(m); };
    const base = () => box.replaceChildren(
      el("button", { type: "button", class: "seg-btn", title: "Modifica", "aria-label": "Modifica la segnalazione", onclick: modifica }, "✏️"),
      el("button", { type: "button", class: "seg-btn", title: "Elimina", "aria-label": "Elimina la segnalazione", onclick: elimina }, "🗑"));
    function elimina() {
      box.replaceChildren(el("span", { class: "seg-msg" }, "Eliminare questa segnalazione?"),
        el("button", { type: "button", class: "seg-btn rosso", onclick: async () => {
          box.replaceChildren(el("span", { class: "seg-msg" }, "Elimino…"));
          try { await invia({ azione: "elimina", id: riga.Id, segreto: chiaveDi(riga.Id) }); segnaPendente(riga.Id, { del: true }); dopo && dopo(); }
          catch (e) { base(); msg("Non riuscito, riprova.", true); }
        } }, "Sì, elimina"),
        el("button", { type: "button", class: "seg-btn", onclick: base }, "No"));
    }
    function modifica() {
      let g = chiaveGiudizio(riga.Giudizio);
      const sel = el("div", { class: "seg-scelte" }, ...VOCI.map(([k, t]) => el("button", { type: "button", class: "seg-btn" + (k === g ? " on" : ""), "data-k": k,
        onclick: (e) => { g = k; sel.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === k)); } }, t)));
      const ta = el("textarea", { class: "seg-ta", maxlength: "600", "aria-label": "Commento" }); ta.value = (riga.Commento || "").replace(/^'/, "");
      const err = el("span", { class: "seg-msg err" });
      box.replaceChildren(el("div", { class: "seg-mod" }, sel, ta, el("div", { class: "seg-scelte" },
        el("button", { type: "button", class: "seg-btn oro", onclick: async () => {
          if (!g) { err.textContent = "Scegli una voce."; return; }
          if (ta.value.trim().length < 3) { err.textContent = "Scrivi un commento."; return; }
          err.textContent = "Salvo…";
          try { await invia({ azione: "modifica", id: riga.Id, segreto: chiaveDi(riga.Id), giudizio: g, commento: ta.value.trim() });
            segnaPendente(riga.Id, { mod: { Giudizio: ETICHETTE[g], Commento: ta.value.trim() } }); dopo && dopo(); }
          catch (e) { err.textContent = "Non riuscito, riprova."; }
        } }, "Salva"),
        el("button", { type: "button", class: "seg-btn", onclick: base }, "Annulla"), err)));
      ta.focus();
    }
    base();
    return box;
  }

  // ---- riquadro per la chiave da amministratore
  function boxAdmin(dopo) {
    const box = el("div", { class: "seg-admin" });
    const disegna = () => {
      if (admin()) { box.replaceChildren(el("span", {}, "🔑 Chiave da amministratore attiva: puoi modificare ed eliminare tutte le segnalazioni. "),
        el("button", { type: "button", class: "seg-link", onclick: () => { try { localStorage.removeItem("vh-seg-admin"); } catch (e) {} disegna(); dopo && dopo(); } }, "Togli la chiave da questo browser")); return; }
      const apri = el("button", { type: "button", class: "seg-link" }, "🔑 Ho la chiave da amministratore");
      apri.addEventListener("click", () => {
        const inp = el("input", { type: "password", class: "seg-inp", placeholder: "Chiave", autocomplete: "off", "aria-label": "Chiave da amministratore" });
        const m = el("span", { class: "seg-msg" });
        const ok = async () => { const k = inp.value.trim(); if (!k) return;
          if (await sha256(k) !== ADMIN_HASH) { m.className = "seg-msg err"; m.textContent = "Chiave sbagliata."; return; }
          scriviLS("vh-seg-admin", k); disegna(); dopo && dopo(); };
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
        box.replaceChildren(inp, el("button", { type: "button", class: "seg-btn", onclick: ok }, "Usa"), el("button", { type: "button", class: "seg-btn", onclick: disegna }, "Annulla"), m);
        inp.focus();
      });
      box.replaceChildren(apri);
    };
    disegna();
    return box;
  }

  const CSS = `.seg-cmd{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;margin-left:6px;vertical-align:middle}
.seg-btn{border:1px solid var(--line,#2a3342);background:var(--panel2,#1c2330);color:inherit;border-radius:8px;padding:4px 9px;min-height:32px;cursor:pointer;font:inherit;font-size:13px}
.seg-btn.on{border-color:var(--gold,#e2b84a);box-shadow:inset 0 0 0 1px var(--gold,#e2b84a)}
.seg-btn.oro{background:var(--gold,#e2b84a);color:#1a1408;border-color:var(--gold,#e2b84a);font-weight:700}
.seg-btn.rosso{border-color:#e0645a;color:#f0a29d}
.seg-msg{font-size:13px;color:var(--muted,#9aa3b2)}.seg-msg.err{color:#f0a29d}
.seg-mod{display:grid;gap:6px;width:100%;margin-top:6px}
.seg-scelte{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.seg-ta{width:100%;min-height:64px;border-radius:8px;border:1px solid var(--line,#2a3342);background:#0f1218;color:inherit;padding:8px;font:inherit;font-size:16px}
.seg-admin{font-size:13px;color:var(--muted,#9aa3b2);margin-top:12px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.seg-link{border:0;background:none;color:var(--gold,#e2b84a);text-decoration:underline;cursor:pointer;font:inherit;font-size:13px;padding:4px 0;min-height:32px}
.seg-inp{padding:6px 9px;border-radius:8px;border:1px solid var(--line,#2a3342);background:#0f1218;color:inherit;font-size:16px}`;
  const st = document.createElement("style"); st.textContent = CSS; document.head.append(st);

  return { VOCI, ETICHETTE, carica, nuova, comandi, boxAdmin, puoi, chiaveGiudizio, applicaPendenti };
})();
