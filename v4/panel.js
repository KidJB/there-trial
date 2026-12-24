/* There Trial: the list and buttons shown over There's "Product Submission Review" page.
   Pages of There it uses: /review.py/reviewables (the list), /review.py/getReviewCopy?pid=N (one trial copy) and, for the Approve
   section, /review.py/review?pid=N (one item's page, read only) and /review.py/myReview (There's review form, sent with the comment
   in the box, "Approve" unless the person changes it, and no boxes ticked = an approval): one item by hand, or
   all items the person marked "Tried, OK" one by one. There is no approve-everything on purpose: There's peer review rules want every
   item tried. Never for the person's own items or anything with TEST in it. When There says signed out, its sign-in page opens. It never uses the designer's own
   "approve this submission" link, and never rejects or cancels anything.
   Items the person approved already are hidden ("Show approved" brings them back); ones approved on There's own page are found by reading
   each item's page once, slowly. */
(() => {
  "use strict";
  if (window.top !== window || window.__thereTrial) return;
  if (location.hostname !== "webapps.prod.there.com" && !window.__thereTrialTest) return;
  window.__thereTrial = true;

  const BASE = "/wsgi-scripts/review.py/", LIFE = 15 * 60e3, PAUSE = window.__thereTrialTest ? 60 : 700, DAY = 24 * 3600e3;
  const onList = /\/review\.py\/reviewables\/?$/.test(location.pathname);
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem("thereTrial." + k)); return v === null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem("thereTrial." + k, JSON.stringify(v)); } catch {} };
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const copyUrl = pid => location.origin + BASE + "getReviewCopy?pid=" + pid;

  /* ---------- There's page -> [{pid, name, type, desc, date, submit, img}], newest first as There lists them */
  function readList() {
    const out = [], seen = new Set();
    for (const a of document.querySelectorAll('a[href*="review.py/review?pid="]')) {
      const pid = (a.getAttribute("href").match(/[?&]pid=(\d+)/) || [])[1], box = a.closest("table");
      if (!pid || !box || seen.has(pid)) continue;
      const f = {};
      for (const td of box.querySelectorAll("td")) {
        const m = td.textContent.replace(/\s+/g, " ").trim().match(/^(Name|Type|Desc|Date|SubmitId): ?(.*)$/);
        if (m) f[m[1]] = m[2];
      }
      if (!f.Name) continue;
      seen.add(pid);
      const row = box.closest("td") && box.closest("td").parentElement, img = row && row.querySelector("img");
      out.push({ pid, name: f.Name, type: f.Type || "", desc: f.Desc || "", date: (f.Date || "").slice(0, 16), submit: f.SubmitId || "", img: img ? img.src : "" });
    }
    const newest = new Set();
    for (const it of out) { const k = it.name.toLowerCase(); it.older = newest.has(k) && !/^test/i.test(it.name); newest.add(k); }
    return out;
  }

  /* ---------- asking There. Signed out, There answers with a jump to its sign-in page over http, which a browser blocks inside a page
     ("Failed to fetch"), so jumps are not followed: a jump means signed out. Reading is tried twice, sending a review never */
  class SignedOut extends Error {}
  const LOGIN = "/login/login?redirect=" + encodeURIComponent("http://" + location.host + BASE + "reviewables");
  const plain = t => new DOMParser().parseFromString(t, "text/html").body.textContent.replace(/\s+/g, " ").trim();
  async function ask(what, query, sending) {
    const go = () => fetch(BASE + what + "?" + query, { credentials: "same-origin", cache: "no-store", redirect: "manual" });
    const r = await (sending ? go() : go().catch(() => new Promise(z => setTimeout(z, 2 * PAUSE)).then(go)));
    if (r.type === "opaqueredirect") { if (sending) return ""; throw new SignedOut("signed out"); }
    const t = await r.text();
    if (/type=["']?password/i.test(t)) throw new SignedOut("signed out");
    if (!r.ok) throw new Error("There answered with error " + r.status);
    return t;
  }

  /* ---------- one trial copy */
  async function getCopy(pid) {
    const t = await ask("getReviewCopy", "pid=" + encodeURIComponent(pid));
    if (!/should be in your inventory/i.test(t)) throw new Error("There said: " + (plain(t).slice(0, 140) || "nothing"));
  }

  /* ---------- There's own page for one item, read only */
  async function readPage(pid) {
    const d = new DOMParser().parseFromString(await ask("review", "pid=" + encodeURIComponent(pid)), "text/html"), all = d.body.textContent.replace(/\s+/g, " ");
    const cell = n => { const c = [...d.querySelectorAll("td")].find(x => x.textContent.trim() === n); return c && c.nextElementSibling ? c.nextElementSibling.textContent.trim() : ""; };
    const form = [...d.forms].find(f => /\/review\.py\/myReview$/.test(f.getAttribute("action") || "") && f.elements.comment), num = re => { const m = all.match(re); return m ? +m[1] : null; };
    return { designer: cell("Designer:"), isDesigner: /you are the designer/i.test(all), form, mine: form ? form.elements.comment.value.trim() : "",
      boxes: form ? [...form.elements].some(e => e.type === "checkbox" && e.checked) : false, yes: num(/Total Approval Points: ?(\d+)/), no: num(/Total Rejection Points: ?(\d+)/) };
  }
  /* ---------- There's review form: the comment, no boxes ticked. Sent once, never repeated; then the page is read again to see that it was saved */
  async function sendApproval(pid, comment) {
    const p = await readPage(pid), q = new URLSearchParams();
    if (!p.form) throw new Error("There shows no review form for this item.");
    if (p.mine === comment && !p.boxes) return;                  // There has exactly this approval already
    for (const e of p.form.elements) if (e.type === "hidden" && e.name) q.append(e.name, e.value);
    if (q.get("pid") !== pid) throw new Error("There's form looks different than expected, so nothing was sent. Use the review page.");
    q.append("comment", comment); q.append("x", "1"); q.append("y", "1");
    let said; try { said = plain(await ask("myReview", q, true)); } catch (e) { if (!(e instanceof TypeError)) throw e; said = "nothing, the connection dropped"; }
    const now = await readPage(pid); if (now.mine === comment && !now.boxes) return;
    throw new Error("Sent, but There doesn't show your comment. Check the review page. There said: " + (said.slice(0, 200) || "nothing"));
  }
  /* TEST anywhere in the name (TEST12, TESTHOUSE, My TEST Hat), or a description that says it is a test */
  const isTest = it => /TEST|Test|(^|[^a-z])test/.test(it.name) || /\bTEST|^\s*test\b|\btest (item|submission|only|model|product|upload)\b/.test(it.desc || "") || /^\s*test\b/i.test(it.desc || "");
  /* There has this person's review of it already, and it is an approval: a comment, no boxes ticked, and not one that reads like a no */
  const approvedIt = p => !!p.mine && !p.boxes && !isNo(p.mine);
  /* "I can't approve this" must never go out as an approval; "no problems, approved" may */
  const isNo = text => /\b(not|never|cannot|cant|dont|wont|\w+n['\u2019]t|un\w*approv\w*|disapprov\w*)\b|\bno\b(?!\s+(issues?|problems?|errors?|complaints?|violations?|bugs?|faults?)\b)/i.test(text);

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    .page { position: fixed; inset: 0; z-index: 2147483000; background: #16201f; color: #f3ede0; display: flex; flex-direction: column; font-size: 15px; }
    header { padding: 16px 22px 12px; background: #1d2b29; border-bottom: 1px solid #35504b; }
    .top { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    h1 { margin: 0; font-size: 21px; font-weight: 650; }
    .look { font-size: 14px; color: #a9bbb5; font-variant-numeric: tabular-nums; }
    .user { display: flex; gap: 10px; align-items: center; color: #cfd9d3; overflow-wrap: anywhere; } .user b { color: #f3ede0; font-weight: 650; }
    .bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    input[type=text] { flex: 1 1 240px; min-width: 180px; max-width: 420px; padding: 9px 12px; font-size: 15px; color: #f3ede0; background: #0f1716; border: 1px solid #4a6b65; border-radius: 6px; }
    button { padding: 9px 14px; font-size: 14px; color: #f3ede0; background: #2a3f3b; border: 1px solid #4a6b65; border-radius: 6px; cursor: pointer; white-space: nowrap; }
    button:hover:not(:disabled) { background: #35504b; }
    button:disabled { opacity: .45; cursor: default; }
    button.main { background: #f0a43a; border-color: #f0a43a; color: #1b1406; font-weight: 650; }
    button.main:hover:not(:disabled) { background: #ffb851; }
    button.link { background: none; border: 0; padding: 4px 6px; color: #8fd6c8; text-decoration: underline; }
    button.link:hover:not(:disabled) { background: none; color: #c3f0e7; }
    :focus-visible { outline: 2px solid #ffd58a; outline-offset: 2px; }
    .note { min-height: 21px; margin-top: 11px; color: #cfd9d3; }
    .note.bad { color: #ffb3a1; }
    main { flex: 1; overflow: auto; padding: 6px 22px 30px; }
    .row { display: grid; grid-template-columns: 26px 96px minmax(180px, 1fr) 215px auto; gap: 14px; align-items: center; padding: 9px 0; border-bottom: 1px solid #263836; }
    .row input { width: 18px; height: 18px; accent-color: #f0a43a; }
    .row img { width: 96px; height: 68px; object-fit: cover; border-radius: 4px; background: #0f1716; }
    .name { font-weight: 600; overflow-wrap: anywhere; }
    .sub { margin-top: 3px; font-size: 13px; color: #a9bbb5; }
    .old { color: #ffcf8a; }
    .state { font-size: 14px; color: #a9bbb5; font-variant-numeric: tabular-nums; }
    .state.ok { color: #8fe3a8; } .state.gone { color: #ffcf8a; } .state.bad { color: #ffb3a1; }
    .acts { display: flex; gap: 6px; align-items: center; justify-content: flex-end; }
    .rev { margin: 0; padding: 12px 14px 14px; background: #1d2b29; border-bottom: 1px solid #263836; border-left: 3px solid #f0a43a; }
    .rev .bar { margin-top: 9px; } .rev .msg { margin-top: 9px; color: #cfd9d3; } .rev .msg.bad { color: #ffb3a1; } .rev .msg.ok { color: #8fe3a8; }
    .rev label { font-size: 14px; } .done { color: #8fe3a8; }
    button.on { background: #24543a; border-color: #8fe3a8; }
    .note button { margin-left: 10px; padding: 5px 12px; }
    .empty { padding: 40px 0; color: #a9bbb5; }
    .back { position: fixed; right: 18px; bottom: 18px; z-index: 2147483000; box-shadow: 0 2px 10px #0008; }
    @media (max-width: 820px) { .row { grid-template-columns: 26px 72px 1fr; } .row img { width: 72px; height: 51px; } .state, .acts { grid-column: 3; justify-content: flex-start; } }`;

  function start() {
    const host = el("div", { id: "there-trial" }), root = host.attachShadow({ mode: "open" });
    root.append(el("style", { textContent: CSS }));
    document.body.append(host);
    const USER = window.__thereTrialUser || ""; if (USER) document.title = USER + " - There Trial v" + window.__thereTrialVersion;      // so two people's windows can be told apart on the taskbar
    const back = el("button", { className: "main back", textContent: "Back to my trial list" });
    if (!onList) {
      if (!document.querySelector('input[type="password"]')) { back.onclick = () => { location.href = BASE + "reviewables"; }; root.append(back); }
      return;
    }
    const items = readList(), got = load("got", {}), done = load("done", {}), tried = load("tried", {}), own = load("own", {}), checked = load("checked", {}), why = {}, bad = {}, unticked = new Set(items.filter(i => i.older).map(i => i.pid)), rows = new Map();
    for (const [pid, t] of Object.entries(got)) if (Date.now() - t > 14 * DAY) delete got[pid];
    const listed = new Set(items.map(i => i.pid)); if (items.length) for (const pid in checked) if (!listed.has(pid)) delete checked[pid];
    let running = false, stop = false, shown = [], open = true, match = [], showDone = load("showDone", false), looking = false;

    const search = el("input", { type: "text", value: load("filter", "Club Mahalo"), placeholder: "Part of the name, or several with commas", spellcheck: false });
    search.setAttribute("aria-label", "Show items with this in the name");
    const all = el("button", { className: "main" }), next = el("button"), okAll = el("button"), halt = el("button", { textContent: "Stop", hidden: true });
    const tick = el("button"), links = el("button", { textContent: "Copy the links" }), again = el("button", { textContent: "Refresh list" }), site = el("button", { textContent: "Show There's page" }), hid = el("button"), look = el("span", { className: "look" });
    const note = el("div", { className: "note" }), list = el("main"), title = el("h1");
    note.setAttribute("role", "status");
    const swap = el("button", { textContent: "Switch or add user", title: "Opens the list of people. This window stays open." }); swap.onclick = () => { if (window.thereTrialUsers) window.thereTrialUsers("open"); };
    const user = el("div", { className: "user" }, el("span", {}, "Using it now: ", el("b", { textContent: USER })), swap); if (!USER) user.style.display = "none";
    const page = el("div", { className: "page" }, el("header", {}, el("div", { className: "top" }, title, look, user), el("div", { className: "bar" }, search, all, next, okAll, halt, tick, hid, links, again, site), note), list);
    root.append(page);
    back.hidden = true; root.append(back);

    const say = (t, isBad) => { note.textContent = t; note.className = "note" + (isBad ? " bad" : ""); };
    /* signed out: open There's sign-in page, which comes back to this list. Only once by itself: if There still says signed out right after, ask */
    const tab = (k, v) => { try { if (v === undefined) return sessionStorage.getItem("thereTrial." + k); v === null ? sessionStorage.removeItem("thereTrial." + k) : sessionStorage.setItem("thereTrial." + k, v); } catch {} return null; };
    const toLogin = () => { tab("login", "1"); location.href = LOGIN; };
    function signedOut(before, pid) {
      if (pid) tab("resume", pid);
      if (!tab("login")) { say(before + "There says you are signed out. Opening the sign-in page...", true); setTimeout(toLogin, window.__thereTrialTest ? 150 : 1200); return; }
      const b = el("button", { textContent: "Sign in again" }); b.onclick = toLogin; say(before + "There still says you are signed out.", true); note.append(b);
    }
    const isOwn = (it, p) => { if (p.isDesigner && p.designer) save("me", p.designer); const y = p.isDesigner || !!p.designer && (load("me", "") || "").toLowerCase() === p.designer.toLowerCase(); if (y) { own[it.pid] = 1; delete tried[it.pid]; save("own", own); save("tried", tried); } return y; };
    const toApprove = () => shown.filter(i => tried[i.pid] && !done[i.pid] && !own[i.pid] && !isTest(i));
    function askName(where, before, then) {                      // asked once: There's page only says "you are the designer" on some of a person's own items
      const who = el("input", { type: "text", placeholder: "Your avatar name", spellcheck: false }), ok = el("button", { textContent: "Save" }); who.setAttribute("aria-label", "Your avatar name");
      ok.onclick = () => { if (who.value.trim()) { save("me", who.value.trim()); then(); } }; who.onkeydown = e => { if (e.key === "Enter") ok.onclick(); };
      where.replaceChildren(...before, el("div", { className: "msg", textContent: "What is your avatar name? Asked once, so your own items are left out." }), el("div", { className: "bar" }, who, ok)); who.focus();
    }
    const left = pid => got[pid] ? got[pid] + LIFE - Date.now() : 0;
    const ticked = () => shown.filter(i => !unticked.has(i.pid));
    const fresh = () => ticked().filter(i => !(got[i.pid] && Date.now() - got[i.pid] < DAY));

    function draw() {
      const words = search.value.split(",").map(w => w.trim().toLowerCase()).filter(Boolean);
      match = items.filter(i => !words.length || words.some(w => i.name.toLowerCase().includes(w))); shown = match.filter(i => showDone || !done[i.pid]);
      list.textContent = ""; rows.clear();
      for (const it of shown) {
        const box = el("input", { type: "checkbox", checked: !unticked.has(it.pid) }); box.setAttribute("aria-label", "Tick " + it.name);
        box.onchange = () => { box.checked ? unticked.delete(it.pid) : unticked.add(it.pid); refresh(); };
        const state = el("div", { className: "state" }), one = el("button", { textContent: "Get copy" });
        one.onclick = () => run([it]);
        const url = el("button", { className: "link", textContent: "Copy link" }); url.onclick = () => clip(copyUrl(it.pid), "Link copied: " + it.name);
        const rev = el("button", { textContent: "Approve..." }), box2 = el("div", { className: "rev", hidden: true }); rev.setAttribute("aria-expanded", "false");
        rev.onclick = () => { box2.hidden = !box2.hidden; rev.setAttribute("aria-expanded", String(!box2.hidden)); if (!box2.hidden) review(it, box2); };
        const good = el("button"); good.title = "Mark this after you tried it in There. The Approve button at the top sends all marked items."; good.onclick = () => { tried[it.pid] ? delete tried[it.pid] : tried[it.pid] = Date.now(); save("tried", tried); refresh(); };
        const mark = el("span", { className: "done" });
        const pic = el("img", { src: it.img, alt: "", loading: "lazy" });
        const sub = el("div", { className: "sub", textContent: it.type + " · sent in " + it.date }); if (it.older) sub.append(el("span", { className: "old", textContent: " · older version, a newer one is listed" })); sub.append(mark);
        const row = el("div", { className: "row" }, box, pic, el("div", {}, el("div", { className: "name", textContent: it.name, title: it.desc }), sub), state, el("div", { className: "acts" }, one, url, good, rev));
        list.append(row, box2); rows.set(it.pid, { row, state, one, box, box2, good, mark, rev });
      }
      if (!shown.length) list.append(el("div", { className: "empty", textContent: match.length ? "You approved everything here already. Click \"Show approved\" to see it." : items.length ? "Nothing on There's list has that in its name." : "There's list is empty, or the page looks different than expected. Click \"Show There's page\" to check." }));
      refresh();
    }
    /* take what is approved out of the list without touching the other rows (a comment may be half typed in one) */
    function tidy() {
      if (!showDone) {
        for (const i of shown) if (done[i.pid] && rows.has(i.pid)) { const r = rows.get(i.pid); r.row.remove(); r.box2.remove(); rows.delete(i.pid); }
        shown = shown.filter(i => !done[i.pid]); if (!shown.length) return draw();
      }
      refresh();
    }
    /* items approved earlier on There's own page: read each listed item's page once (again after 6 hours), one at a time; they go all together at the end */
    async function lookUp() {
      if (looking) return; looking = true; const failed = new Set(); let n = 0, inRow = 0;
      const need = i => !done[i.pid] && !own[i.pid] && !isTest(i) && !failed.has(i.pid) && !(Date.now() - checked[i.pid] < 6 * 3600e3), nap = ms => new Promise(z => setTimeout(z, ms));
      for (let it; it = shown.find(need);) {
        if (running) { await nap(300); continue; }
        look.textContent = "Looking for items you approved already: " + (n + 1) + " of " + (n + shown.filter(need).length); n++;
        try { const p = await readPage(it.pid); isOwn(it, p); if (approvedIt(p)) { done[it.pid] = Date.now(); delete tried[it.pid]; save("done", done); save("tried", tried); } checked[it.pid] = Date.now(); save("checked", checked); inRow = 0; }
        catch (e) { failed.add(it.pid); if (e instanceof SignedOut || ++inRow === 3) break; }
        await nap(PAUSE);
      }
      look.textContent = ""; looking = false; if (n) tidy();
    }
    function refresh() {
      const n = ticked().length, f = fresh().length;
      title.textContent = "There Trial: " + shown.length + " of " + items.length + " items";
      all.textContent = n === 1 ? "Get 1 copy" : "Get all " + n + " copies"; all.disabled = running || !n;
      next.textContent = "Get next " + Math.min(10, f || 10); next.title = "The next ticked items you haven't had a copy of today"; next.disabled = running || !f;
      tick.textContent = n ? "Untick all" : "Tick all"; links.disabled = !n; halt.hidden = !running; again.disabled = running;
      const k = match.filter(i => done[i.pid]).length; hid.hidden = !k; hid.disabled = running; hid.textContent = showDone ? "Hide approved" : "Show approved (" + k + ")";
      const a = toApprove().length; okAll.textContent = a ? "Approve the " + a + " I tried" : "Approve all I tried"; okAll.disabled = running || !a; okAll.title = "Approves every item in this list you marked \"Tried, OK\". Items with TEST in them and your own are left out.";
      for (const [pid, r] of rows) {
        const ms = left(pid); r.one.disabled = running; r.box.disabled = running;
        if (bad[pid]) { r.state.textContent = bad[pid]; r.state.className = "state bad"; }
        else if (ms > 0) { const s = Math.ceil(ms / 1000); r.state.textContent = "In inventory, about " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " left"; r.state.className = "state ok"; }
        else if (got[pid]) { r.state.textContent = "Copy has run out"; r.state.className = "state gone"; }
        else { r.state.textContent = "No copy yet"; r.state.className = "state"; }
        if (r.box2.check && !r.box2.hidden) r.box2.check();
        const it = items.find(i => i.pid === pid); r.good.hidden = isTest(it) || !!own[pid] || !!done[pid]; r.good.disabled = running; r.good.className = tried[pid] ? "on" : ""; r.good.textContent = tried[pid] ? "\u2713 Tried, OK" : "Tried, OK"; r.good.setAttribute("aria-pressed", String(!!tried[pid]));
        r.mark.textContent = done[pid] ? " \u00b7 you approved it" : own[pid] ? " \u00b7 your own item" : isTest(it) ? " \u00b7 TEST item" : why[pid] ? " \u00b7 " + why[pid] : "";
      }
    }
    /* the Approve section under one item */
    async function review(it, box) {
      const msg = el("div", { className: "msg" }), tell = (t, c) => { msg.textContent = t; msg.className = "msg" + (c ? " " + c : ""); }; msg.setAttribute("role", "status");
      const site = el("button", { className: "link", textContent: "Open There's review page" }); site.onclick = () => { delete checked[it.pid]; window.open(BASE + "review?pid=" + it.pid, "_blank"); };     // looked up again when this window is back in front
      const info = el("div", { textContent: "Reading There's page..." }); box.check = null; box.replaceChildren(info);
      let p; try { p = await readPage(it.pid); } catch (e) {
        if (e instanceof SignedOut) { info.textContent = "There says you are signed out."; signedOut("", it.pid); return; }
        const more = el("button", { textContent: "Try again" }), log = el("button", { textContent: "Sign in" }); more.onclick = () => review(it, box); log.onclick = () => { tab("resume", it.pid); toLogin(); };
        info.textContent = e instanceof TypeError ? "No answer from There. Is the internet connection working?" : e.message; box.append(el("div", { className: "bar" }, more, log, site)); return;
      }
      if (approvedIt(p) && !done[it.pid]) { done[it.pid] = Date.now(); save("done", done); refresh(); }
      info.textContent = "Made by " + (p.designer || "unknown") + ". Approval points: " + (p.yes ?? "?") + ", rejection points: " + (p.no ?? "?") + "." + (p.mine ? " You already reviewed it: \"" + p.mine + "\"." : ""); if (it.desc) info.append(el("div", { className: "sub", textContent: it.desc }));
      const no = t => box.replaceChildren(info, el("div", { className: "msg", textContent: t }), site);
      if (isOwn(it, p)) return no("This is your own item. There doesn't allow designers to approve their own designs in peer review.");
      if (isTest(it)) return no("This is a TEST item. There's rules say not to approve those.");
      if (!p.form) return no("There shows no review form for this item.");
      if (!load("me", "")) return askName(box, [info], () => review(it, box));
      const word = el("input", { type: "text", value: p.mine ? "" : "Approve", placeholder: "Write approve", spellcheck: false, maxLength: 200 }), send = el("button", { className: "main", textContent: "Send approval" }); let busy = false; word.setAttribute("aria-label", "Your review comment for " + it.name);
      const ASK = p.mine ? "Write approve, or a comment with that word in it, to review it again." : "Press Enter or click Send approval. You can change the comment first.", NO = "That reads like a no, so it can't be sent as an approval. To reject, use There's review page.";
      const ready = () => !busy && /approv/i.test(word.value) && !isNo(word.value);
      box.check = () => { word.disabled = busy; send.disabled = !ready(); if (!busy && isNo(word.value)) tell(NO, "bad"); else if (msg.textContent === NO) tell(ASK); };
      const go = async () => {
        if (!ready()) return; const text = word.value.replace(/\s+/g, " ").trim(); busy = true; box.check(); tell("Sending...");
        try { await sendApproval(it.pid, text); done[it.pid] = Date.now(); save("done", done); word.value = ""; tell("Approved. There saved your comment: " + text, "ok"); setTimeout(tidy, 2500); }
        catch (e) { tell(e instanceof SignedOut ? "There says you are signed out." : e instanceof TypeError ? "The connection dropped. Open There's review page to see whether it was saved." : e.message, "bad"); if (e instanceof SignedOut) signedOut("", it.pid); }
        busy = false; refresh();
      };
      word.oninput = box.check; word.onkeydown = e => { if (e.key === "Enter" && !e.repeat) go(); }; send.onclick = go;   // a held key must not send
      tell(ASK);
      const who = el("button", { className: "link", textContent: "Reviewing as " + load("me", "") + " (change)" }); who.onclick = () => { save("me", ""); for (const k in own) delete own[k]; save("own", own); review(it, box); };
      box.replaceChildren(info, el("div", { className: "bar" }, word, send, site, who), msg); box.check(); word.focus(); word.select();
    }
    /* every item marked "Tried, OK", one after the other */
    async function approveTried() {
      const todo = toApprove(); if (running || !todo.length) return;
      if (!load("me", "")) { const spot = el("div", { className: "rev" }); list.prepend(spot); list.scrollTop = 0; askName(spot, [], () => { spot.remove(); approveTried(); }); return; }
      running = true; stop = false; let ok = 0, had = 0, skipped = 0, failed = 0, inRow = 0, out = false; refresh();
      for (const [n, it] of todo.entries()) {
        if (stop) break;
        say("Approving " + (n + 1) + " of " + todo.length + ": " + it.name); rows.get(it.pid)?.one.scrollIntoView({ block: "nearest" }); delete why[it.pid];
        try {
          const p = await readPage(it.pid);
          if (isOwn(it, p)) skipped++;
          else if (p.mine) { had++; why[it.pid] = "you reviewed it before: \"" + p.mine + "\""; delete tried[it.pid]; if (approvedIt(p)) { done[it.pid] = Date.now(); save("done", done); } }
          else { await sendApproval(it.pid, "Approve"); ok++; done[it.pid] = Date.now(); delete tried[it.pid]; save("done", done); }
          save("tried", tried); inRow = 0;
        } catch (e) {
          if (e instanceof SignedOut) { out = true; break; }
          why[it.pid] = "not approved: " + (e instanceof TypeError ? "no answer from There" : e.message); failed++; if (++inRow === 3) break;
        }
        refresh();
        if (n + 1 < todo.length) await new Promise(z => setTimeout(z, PAUSE));
      }
      running = false; tidy();
      const sum = "Approved " + ok + (ok === 1 ? " item." : " items.") + (skipped ? " Left out " + skipped + " of your own." : "") + (had ? " Left out " + had + " you reviewed before." : "") + (failed ? " " + failed + " failed: see the list." : "");
      if (out) signedOut(ok ? sum + " " : ""); else say((inRow === 3 ? "Stopped after 3 failures in a row. " : stop ? "Stopped. " : "") + sum, failed > 0);
    }
    async function clip(text, done) {
      try { await navigator.clipboard.writeText(text); }
      catch { const t = el("textarea", { value: text }); root.append(t); t.select(); document.execCommand("copy"); t.remove(); }
      say(done);
    }
    async function run(todo) {
      if (running || !todo.length) return;
      running = true; stop = false; let ok = 0, failed = 0, inRow = 0, out = false; refresh();
      for (const [n, it] of todo.entries()) {
        if (stop) break;
        say("Getting " + (n + 1) + " of " + todo.length + ": " + it.name);
        const r = rows.get(it.pid); if (r && todo.length > 1) r.one.scrollIntoView({ block: "nearest" });
        try { await getCopy(it.pid); got[it.pid] = Date.now(); save("got", got); delete bad[it.pid]; ok++; inRow = 0; }
        catch (e) {
          if (e instanceof SignedOut) { out = true; break; }
          bad[it.pid] = e instanceof TypeError ? "No answer from There" : e.message; failed++;
          if (++inRow === 3) break;
        }
        refresh();
        if (n + 1 < todo.length) await new Promise(z => setTimeout(z, PAUSE));
      }
      running = false; refresh();
      const have = ok === 1 ? "1 new copy is" : ok + " new copies are";
      if (out) signedOut(ok ? have + " in your There inventory. " : "");
      else if (inRow === 3 && todo.length > 2) say("Stopped after 3 failures in a row. " + (ok ? have + " in your There inventory." : "No copies were made."), true);
      else if (failed) say((ok ? have + " in your There inventory. " : "") + failed + " failed: see the list.", true);
      else say((stop ? "Stopped. " : "") + have + " in your There inventory. They last about 15 minutes.");
    }
    let typing; search.oninput = () => { save("filter", search.value); draw(); clearTimeout(typing); typing = setTimeout(lookUp, 800); };
    hid.onclick = () => { showDone = !showDone; save("showDone", showDone); draw(); };
    window.addEventListener("focus", () => { if (signedIn) lookUp(); });
    all.onclick = () => {
      const t = ticked(), need = t.filter(i => left(i.pid) < 5 * 60e3);        // a double click must not fill the inventory with doubles
      if (need.length) run(need); else say("You already have fresh copies of all of these. For another one, use its own \"Get copy\" button.");
    };
    okAll.onclick = approveTried;
    next.onclick = () => run(fresh().slice(0, 10));
    halt.onclick = () => { stop = true; say("Stopping after this one..."); };
    tick.onclick = () => { const on = !ticked().length; for (const i of shown) on ? unticked.delete(i.pid) : unticked.add(i.pid); draw(); };
    links.onclick = () => { const t = ticked(); clip(t.map(i => i.name + "\t" + copyUrl(i.pid)).join("\r\n"), t.length + (t.length === 1 ? " link" : " links") + " copied. Paste them anywhere."); };
    again.onclick = () => location.reload();
    const flip = () => { open = !open; page.hidden = !open; page.style.display = open ? "" : "none"; back.hidden = open; document.documentElement.style.overflow = open ? "hidden" : ""; };
    site.onclick = flip; back.onclick = flip;
    let signedIn = false; document.documentElement.style.overflow = "hidden"; draw(); setInterval(refresh, 1000);
    say("Stay logged in to There while you get copies. They go straight to your inventory and last about 15 minutes.");
    /* at the start: is this sign-in still good? If not, straight to the sign-in page; if so, reopen what a sign-in interrupted */
    if (items.length) readPage(items[0].pid).then(() => { tab("login", null); const r = rows.get(tab("resume")); tab("resume", null); if (r && r.box2.hidden) { r.rev.click(); r.rev.scrollIntoView({ block: "center" }); } signedIn = true; lookUp(); }, e => { if (e instanceof SignedOut) signedOut(""); });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
