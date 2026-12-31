/* There Trial: the list and buttons shown over There's "Product Submission Review" page.
   Pages of There it uses: /review.py/reviewables (the list), /review.py/getReviewCopy?pid=N (one trial copy) and, for the Approve
   section, /review.py/review?pid=N (one item's page, read only) and /review.py/myReview (There's review form, sent with the comment
   in the box, "Approve" unless the person changes it, and no boxes ticked = an approval): one item by hand, or
   all items the person marked "Tried, OK" one by one. There is no approve-everything on purpose: There's peer review rules want every
   item tried. Never for the person's own items or anything with TEST in it. When There says signed out, its sign-in page opens. It never uses the designer's own
   "approve this submission" link, and never rejects anything. It cancels only the person's own submission, one at a time, after they confirmed it.
   Items the person approved already are hidden ("Show approved" brings them back); ones approved on There's own page are found by reading
   each item's page once, slowly. Everything by one person can be hidden for now (right mouse button on their @name); "Hidden people" brings it back. /submissions.py/submissions (the person's own submissions) is read as well. That is also how it knows who made an item (There's list doesn't say), for searching with @name. */
(() => {
  "use strict";
  /* Chrome gives a window that is opened from here tabs and an address bar, unless it is asked for a plain one. So: always ask, also for links
     that open a new window (or are clicked with Ctrl, Shift or the middle button), here and on There's own pages. Links that do something of their own are left alone */
  if (!document.__thereTrialPlain) {
    document.__thereTrialPlain = true; const openIt = window.open;
    window.open = function (url, name, how) { return openIt.call(window, url, name, "popup," + (how || "width=" + Math.min(1100, screen.availWidth - 80) + ",height=" + Math.min(860, screen.availHeight - 80))); };
    const onLink = e => {
      const a = e.composedPath().find(n => n instanceof HTMLAnchorElement && n.href); if (!a || e.defaultPrevented || e.button > 1 || !/^https?:$/.test(a.protocol) || a.hasAttribute("download")) return;
      const extra = e.ctrlKey || e.shiftKey || e.metaKey || e.button === 1, name = a.target && !/^_(self|top|parent)$/i.test(a.target) ? a.target : "";
      if (extra || name) { e.preventDefault(); setTimeout(() => window.open(a.href, extra ? "_blank" : name)); }      // a moment later: during a Ctrl or middle click Chrome opens a tab whatever is asked for
    };
    document.addEventListener("click", onLink); document.addEventListener("auxclick", onLink);
  }
  if (window.top !== window || document.__thereTrial) return;
  if (location.hostname !== "webapps.prod.there.com" && !window.__thereTrialTest) return;
  document.__thereTrial = true;

  const BASE = "/wsgi-scripts/review.py/", LIFE = 15 * 60e3, PAUSE = window.__thereTrialTest ? 60 : 700, DAY = 24 * 3600e3, MANY = 40;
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
    const go = () => fetch((what[0] === "/" ? "" : BASE) + what + "?" + query, { credentials: "same-origin", cache: "no-store", redirect: "manual" });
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

  /* ---------- There's "My Submissions" page: one page of it (50 items) at a time. There calls approved items "Closed" in the address */
  const SUBS = "/wsgi-scripts/submissions.py/submissions", KNOWN = ["Submission Fee", "Wholesale Price", "Submission ID", "Product ID", "Product Type"];
  async function readSubs(status, from) {
    const d = new DOMParser().parseFromString(await ask(SUBS, "status=" + status + (from ? "&offset=" + from : "")), "text/html"), one = n => n ? n.textContent.replace(/\s+/g, " ").trim() : "";
    const box = d.querySelector(".subWrapper"); if (!box) throw new Error("There's submissions page looks different than expected. Use \"Open on There's site\".");
    const items = [...box.querySelectorAll('[id^="s-"]')].filter(r => /^s-\d+$/.test(r.id)).map(r => {
      const f = {}, said = [], img = r.querySelector(".devImg img");
      for (const c of r.querySelectorAll(".subMessages > *")) { const b = c.querySelector("strong"), k = one(b).replace(/:$/, ""), t = one(c); if (KNOWN.includes(k)) f[k] = t.slice(one(b).length).trim(); else if (t && !/^There are no messages/i.test(t)) said.push(t); }
      return { id: r.id.slice(2), pid: /^\d+$/.test(f["Product ID"] || "") ? f["Product ID"] : "", name: one(r.querySelector(".subProductName")) || "(no name) " + r.id.slice(2), made: one(r.querySelector(".subCreation")), last: one(r.querySelector(".subUpdate")), status: one(r.querySelector(".subProductStatus")), type: f["Product Type"] || "", price: /\d/.test(f["Wholesale Price"] || "") ? f["Wholesale Price"] : "", fee: f["Submission Fee"] || "", can: !!r.querySelector('a[onclick^="cancel("]'), said: said.join(" ").slice(0, 400), img: img ? img.getAttribute("src") : "" };
    });
    const pages = [...d.querySelectorAll('a[href*="offset="]')].map(a => [a.textContent.trim(), +(a.getAttribute("href").match(/[?&]offset=(\d+)/) || [])[1]]).filter(a => a[1] >= 0), next = pages.find(a => a[0] === "Next");
    return { items, next: next && next[1] > from && items.length ? next[1] : 0, far: Math.max(0, ...pages.map(a => a[1])) };
  }

  /* cancels one submission the way There's own page does. Sent once, never repeated. Without a clear yes from There it looks whether the item is still waiting.
     true: There says it is cancelled; false: no clear answer, but it is not waiting any more */
  async function cancelSub(id) {
    let t = ""; try { t = await ask("/wsgi-scripts/submissions.py/cancel", "subId=" + encodeURIComponent(id), true); } catch (e) { if (e instanceof SignedOut) throw e; }
    const d = new DOMParser().parseFromString(t || "<none/>", "text/xml"), tag = n => { const e = d.getElementsByTagName(n)[0]; return e ? e.textContent.trim() : ""; };
    if (tag("Result") === "1" && tag("SubmissionId") === id) return true;
    for (let from = 0; ;) {
      let p; try { p = await readSubs("Pending", from); } catch (e) { if (e instanceof SignedOut) throw e; throw Object.assign(new Error("There gave no answer, so it is not clear whether it was cancelled. Load the list again in a moment to see."), { unclear: true }); }
      if (p.items.some(r => r.id === id)) throw new Error("There did not cancel it. It is still in review.");
      if (!p.next) return false; from = p.next; await new Promise(z => setTimeout(z, PAUSE));
    }
  }

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }
    [hidden] { display: none !important; }
    .page { --win: #1b1d1f; --bar: #24272a; --field: #141618; --ctl: #30353a; --ctl2: #3b4147; --line: #33383d; --edge: #4a5258; --text: #eceff1; --soft: #a5afb5; --gold: #f0a43a; --ok: #7ed6a0; --warn: #f2c078; --bad: #ff9d8b;
      position: fixed; inset: 0; z-index: 2147483000; background: var(--win); color: var(--text); display: flex; flex-direction: column; font-size: 14px; line-height: 1.4; user-select: none; }
    .ico { display: inline-flex; flex: none; } .ico svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }

    header { display: grid; grid-template-columns: 1fr minmax(240px, 440px) 1fr; gap: 20px; align-items: center; padding: 10px 20px; background: var(--bar); }
    .brand { display: flex; gap: 10px; align-items: center; } .brand svg { width: 26px; height: 26px; flex: none; }
    h1 { margin: 0; font-size: 16px; font-weight: 600; white-space: nowrap; }
    .find { position: relative; } .find .ico { position: absolute; left: 11px; top: 9px; color: var(--soft); pointer-events: none; }
    .user { display: flex; gap: 10px; align-items: center; justify-content: flex-end; min-width: 0; } .user b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .face { flex: none; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 12px; font-weight: 600; }

    .me { height: 36px; padding: 0 8px 0 4px; gap: 9px; background: none; font-size: 14px; min-width: 0; } .me .ico { color: var(--soft); } .me .ico svg { width: 12px; height: 12px; } .me[aria-expanded=true] { background: var(--ctl); }
    .drop { position: relative; min-width: 0; } .menu { position: absolute; right: 0; top: 42px; z-index: 5; min-width: 236px; padding: 5px; background: #2b2f33; border: 1px solid #454c52; border-radius: 8px; box-shadow: 0 10px 28px #0009; }
    .menu button { width: 100%; height: 36px; padding: 0 10px; justify-content: flex-start; gap: 10px; background: none; } .menu button .ico { color: var(--soft); }
    .menu.at { position: fixed; right: auto; display: flex; flex-direction: column; max-height: 60vh; overflow: auto; } .menu.at button { flex: none; }

    dialog { flex-direction: column; width: min(1020px, calc(100vw - 48px)); max-width: none; height: min(760px, calc(100vh - 48px)); max-height: none; padding: 0; overflow: hidden; color: var(--text); background: var(--win); border: 1px solid #454c52; border-radius: 10px; box-shadow: 0 24px 70px #000b; } dialog[open] { display: flex; } dialog::backdrop { background: #0009; }
    .top { display: flex; gap: 12px; align-items: center; padding: 12px 14px 12px 20px; background: var(--bar); } h2 { flex: 1; margin: 0; font-size: 16px; font-weight: 600; white-space: nowrap; } .top .find { flex: 0 1 280px; }
    .tabs { display: flex; gap: 4px; align-items: center; padding: 0 20px; background: var(--bar); border-bottom: 1px solid #101214; } .tabs button { height: 38px; padding: 0 12px; background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 0; color: var(--soft); } .tabs button:hover:not(:disabled) { background: none; color: var(--text); }
    .tabs button[aria-selected=true] { color: var(--text); font-weight: 600; border-bottom-color: var(--gold); } .tabs .n { min-width: 22px; padding: 0 6px; font-size: 12px; font-weight: 400; line-height: 18px; text-align: center; border-radius: 9px; background: #33393e; color: #d3dade; } .tabs .n:empty { display: none; }
    .subs { flex: 1; } .subs .head, .subs .row { grid-template-columns: 76px minmax(180px, 1fr) 116px 116px 84px 92px 122px; } .subs .head .item { grid-column: 1 / 3; } .subs .tag { margin: 0; justify-self: start; } .subs .said { margin-top: 4px; font-size: 13px; color: var(--warn); }
    .subs button.no { background: transparent; border-color: #454c52; } .subs button.no:hover:not(:disabled) { background: #4d2a24; border-color: #7a4438; color: #ffc3b7; }
    dialog.sure { width: min(470px, calc(100vw - 48px)); height: fit-content; padding: 20px 22px 18px; background: var(--bar); } .sure h2 { flex: none; } .sure p { margin: 10px 0 0; color: #d3dade; user-select: text; } .sure b { font-weight: 600; color: var(--text); overflow-wrap: anywhere; } .sure .msg { color: var(--bad); } .sure .msg:empty { display: none; }
    .sure .bar { display: flex; gap: 8px; justify-content: flex-end; margin-top: 20px; } button.danger { background: #b5402f; color: #fff; font-weight: 600; } button.danger:hover:not(:disabled) { background: #cb4d3b; } button.danger:active:not(:disabled) { background: #963425; } button.danger:disabled { background: #57332d; color: #c9a39c; }
    .foot { display: flex; gap: 12px; align-items: center; min-height: 40px; padding: 4px 20px; background: var(--bar); border-top: 1px solid #101214; font-size: 13px; color: #d3dade; font-variant-numeric: tabular-nums; } .foot button { height: 28px; } .foot.bad { background: #4a2822; border-top-color: #6b3a31; color: #ffe3dc; }

    input[type=text] { height: 34px; padding: 0 12px; font-size: 14px; color: var(--text); background: var(--field); border: 1px solid var(--edge); border-radius: 6px; user-select: text; }
    input[type=text]::placeholder { color: #8b959b; } .find input { width: 100%; padding-left: 36px; }
    input[type=checkbox] { width: 16px; height: 16px; margin: 0; accent-color: var(--gold); color-scheme: dark; cursor: pointer; }
    button { display: inline-flex; gap: 7px; align-items: center; justify-content: center; height: 32px; padding: 0 12px; font-size: 13.5px; color: var(--text); background: var(--ctl); border: 1px solid transparent; border-radius: 6px; cursor: pointer; white-space: nowrap; transition: background-color .12s; }
    button:hover:not(:disabled) { background: var(--ctl2); } button:active:not(:disabled) { background: #282d31; }
    button:disabled { color: #798288; background: #292d30; cursor: default; }
    button.main { background: var(--gold); color: #1f1504; font-weight: 600; } button.main:hover:not(:disabled) { background: #ffb851; } button.main:active:not(:disabled) { background: #d98f28; }
    button.main:disabled { background: #4b3d27; color: #a8967a; }
    button.ghost { background: transparent; color: #cdd4d8; } button.ghost:hover:not(:disabled) { background: var(--ctl); } button.ghost:disabled { color: #6d767c; }
    button.link { height: auto; padding: 4px 2px; background: none; border: 0; color: #8cc4e8; } button.link:hover:not(:disabled) { background: none; color: #b9def6; text-decoration: underline; }
    button.icon { width: 32px; padding: 0; }
    :focus-visible { outline: 2px solid #ffcf86; outline-offset: 1px; }

    .tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 8px 20px 10px; background: var(--bar); border-bottom: 1px solid #101214; }
    .tools .gap { flex: 1; } .tools .split { width: 1px; height: 20px; margin: 0 4px; background: var(--edge); }
    button.ready { background: #23513a; color: #d9f5e4; } button.ready:hover:not(:disabled) { background: #2c6548; }

    button.ready:disabled, .acts button.on:disabled { background: #223029; color: #7f9a8b; }

    main { flex: 1; overflow: auto; scrollbar-gutter: stable; } main::-webkit-scrollbar { width: 14px; } main::-webkit-scrollbar-thumb { background: #4a5258; border: 4px solid var(--win); border-radius: 8px; } main::-webkit-scrollbar-thumb:hover { background: #69737a; }
    .head, .row { display: grid; grid-template-columns: 16px 76px minmax(180px, 1fr) 128px 206px 336px; gap: 0 14px; align-items: center; padding: 0 20px; }
    .head { position: sticky; top: 0; z-index: 1; height: 34px; background: var(--win); border-bottom: 1px solid var(--line); color: var(--soft); font-size: 12.5px; } .head .item { grid-column: 2 / 4; }
    .row { min-height: 72px; padding-top: 8px; padding-bottom: 8px; border-bottom: 1px solid #282c30; } .row:hover { background: #212427; }
    .row img, .row .none { width: 76px; height: 54px; object-fit: cover; border-radius: 5px; background: var(--field); }
    .name { font-weight: 600; overflow-wrap: anywhere; user-select: text; }
    .sub { margin-top: 2px; font-size: 13px; color: var(--soft); user-select: text; }
    .tag { display: inline-block; margin-left: 8px; padding: 0 7px; font-size: 12px; line-height: 18px; border-radius: 4px; background: #33393e; color: #d3dade; } .tag::first-letter { text-transform: uppercase; } .tag:empty { display: none; }
    .tag.ok { background: #21402f; color: #a5e6be; } .tag.old, .tag.test { background: #45371f; color: #f6d3a0; } .tag.bad { background: #4d2a24; color: #ffc3b7; }
    button.by { margin-left: 8px; padding: 0; font-size: 13px; }
    .date { font-size: 13px; color: var(--soft); font-variant-numeric: tabular-nums; }
    .state { font-size: 13px; color: #8b959b; font-variant-numeric: tabular-nums; } .state.ok { color: var(--ok); } .state.gone { color: var(--warn); } .state.bad { color: var(--bad); }
    .life { height: 3px; margin-top: 5px; border-radius: 2px; background: #33393e; overflow: hidden; } .life i { display: block; height: 100%; background: var(--ok); } .life.low i { background: var(--warn); }
    .acts { display: flex; gap: 6px; align-items: center; justify-content: flex-end; } .row > .acts button[hidden] { display: inline-flex !important; visibility: hidden; }
    .acts button.on { background: #23513a; color: #d9f5e4; } .acts button.on:hover:not(:disabled) { background: #2c6548; } .acts button .ico { color: #8b959b; } .acts button.on .ico { color: #a5e6be; }

    .rev { padding: 14px 20px 16px 140px; background: #202326; border-bottom: 1px solid #282c30; user-select: text; } .rev > .sub { max-width: 80ch; }
    .rev .bar { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; margin-top: 10px; } .rev input { flex: 1 1 240px; max-width: 380px; height: 32px; }
    .rev .msg { margin-top: 9px; font-size: 13px; color: var(--soft); } .rev .msg.bad { color: var(--bad); } .rev .msg.ok { color: var(--ok); }
    .empty { display: grid; justify-items: center; gap: 14px; padding: 90px 20px; color: var(--soft); text-align: center; } .empty svg { width: 44px; height: 44px; opacity: .55; filter: grayscale(1); } .empty p { margin: 0; max-width: 46ch; }

    footer { display: flex; gap: 14px; align-items: center; min-height: 38px; padding: 4px 20px; background: var(--bar); border-top: 1px solid #101214; font-size: 13px; color: var(--soft); font-variant-numeric: tabular-nums; }
    .note { flex: 1; min-width: 0; color: #d3dade; user-select: text; } .note button { margin-left: 12px; height: 28px; }
    footer:has(.note.bad) { background: #4a2822; border-top-color: #6b3a31; color: #f3cdc4; } .note.bad { color: #ffe3dc; }
    .prog { flex: none; width: 160px; height: 4px; border-radius: 2px; background: #3b4147; overflow: hidden; } .prog i { display: block; width: 0; height: 100%; background: var(--gold); transition: width .2s; }
    footer button { height: 28px; } .count { white-space: nowrap; }
    .back { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; height: 38px; padding: 0 16px; background: #f0a43a; color: #1f1504; font-weight: 600; box-shadow: 0 4px 16px #0007; } .back:hover:not(:disabled) { background: #ffb851; }
    @media (max-width: 1120px) { .head, .row { grid-template-columns: 16px 76px minmax(160px, 1fr) 190px 336px; } .date, .head .when { display: none; } .subs .date, .subs .head .when { display: block; } .tools .word { width: 34px; padding: 0; } .tools .word span:not(.ico) { display: none; } }
    @media (max-width: 860px) { header { grid-template-columns: 1fr auto; } .find { grid-column: 1 / 3; grid-row: 2; } .head .copy { display: none; } .row { grid-template-columns: 16px 76px 1fr; row-gap: 8px; } .state, .acts { grid-column: 3; justify-content: flex-start; } .rev { padding-left: 20px; } .me b { max-width: 110px; } .top { flex-wrap: wrap; } .top .word { display: none; } .subs .head { display: none; } .subs .row { grid-template-columns: 76px 1fr 92px 122px; } .subs .row .date { display: none; } .subs .row .acts { grid-column: auto; justify-content: flex-end; } }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }`;

  /* line icons, the app's own mark (a box: an item to try) and buttons with an icon and a text that can change */
  const ICON = { search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4 14 14"/>', get: '<path d="M8 2v8M4.8 7 8 10.2 11.2 7M2.5 11v2.5h11V11"/>', check: '<path d="m3 8.5 3.2 3.2L13 4.8"/>',
    link: '<path d="M6.6 9.4 9.4 6.6M7.5 4.6 9 3.1A2.7 2.7 0 0 1 12.9 7l-1.5 1.5M8.5 11.4 7 12.9A2.7 2.7 0 0 1 3.1 9l1.5-1.5"/>', again: '<path d="M13 8a5 5 0 1 1-1.5-3.6M13.2 2v3h-3"/>', site: '<path d="M9.5 2.5h4v4M13.5 2.5 7.8 8.2M11.5 9.5v4h-9v-9h4"/>',
    eye: '<path d="M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="1.9"/>',
    off: '<path d="M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8Z"/><path d="M3 13.2 13 2.8"/>',
    down: '<path d="m3.5 6 4.5 4.5L12.5 6"/>', mine: '<path d="M8 1.8 13.8 4.8v6.4L8 14.2l-5.8-3V4.8zM2.4 5 8 7.9 13.6 5M8 7.9v6"/>', close: '<path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/>' };
  const MARK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#ffd08a" d="M16 2.5 28.5 9.2 16 16 3.5 9.2Z"/><path fill="#f0a43a" d="M3.5 9.2 16 16v13.5L3.5 22.8Z"/><path fill="#b56c16" d="M28.5 9.2 16 16v13.5l12.5-6.7Z"/></svg>';
  const html = (cls, code) => { const s = el("span", { className: cls, innerHTML: code }); s.setAttribute("aria-hidden", "true"); return s; }, ico = n => html("ico", '<svg viewBox="0 0 16 16">' + ICON[n] + "</svg>");
  const tool = (icon, text = "", props = {}) => { const t = el("span", { textContent: text }), b = el("button", props, ...(icon ? [ico(icon)] : []), t); b.t = t; return b; };
  const face = name => { const f = el("span", { className: "face", textContent: name.split(" ").map(w => [...w][0] || "").slice(0, 2).join("").toUpperCase() }); f.style.background = ["#4d7c8a", "#8a5a83", "#5f7d4f", "#a0653a", "#4f6aa8", "#9a4f5c"][[...name].reduce((n, c) => n + c.codePointAt(0), 0) % 6]; f.setAttribute("aria-hidden", "true"); return f; };
  const when = d => { const m = d.match(/^(\d+)-(\d+)-(\d+) (\d+):(\d+)/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : d; };

  /* the list page stays dark and empty until the list is ready, instead of flashing There's page first */
  const cover = el("style", { textContent: "html { background: #1b1d1f !important; } body { visibility: hidden !important; }" });
  let ready = false;                                           // a short page can be done before the cover is even asked for: then it must stay away
  if (onList && document.readyState === "loading") {
    const hide = () => ready || document.documentElement && (document.documentElement.append(cover), true);
    if (!hide()) new MutationObserver((_, o) => { if (hide()) o.disconnect(); }).observe(document, { childList: true });
  }

  function start() { try { build(); } finally { ready = true; cover.remove(); } }
  function build() {
    const host = el("div", { id: "there-trial" }), root = host.attachShadow({ mode: "open" });
    root.append(el("style", { textContent: CSS }));
    document.body.append(host);
    const USER = window.__thereTrialUser || ""; if (USER) document.title = USER + " - There Trial v" + window.__thereTrialVersion;      // so two people's windows can be told apart on the taskbar
    for (const l of document.querySelectorAll('link[rel~="icon"]')) l.remove(); document.head.append(el("link", { rel: "icon", type: "image/svg+xml", href: "data:image/svg+xml," + encodeURIComponent(MARK) }));      // the window's own icon
    const back = el("button", { className: "back", textContent: "Back to my trial list" });
    if (!onList) {
      if (!document.querySelector('input[type="password"]')) { if (window.opener) back.textContent = "Close this window"; back.onclick = () => { if (window.opener) window.close(); else location.href = BASE + "reviewables"; }; root.append(back); }
      return;
    }
    const items = readList(), got = load("got", {}), done = load("done", {}), tried = load("tried", {}), own = load("own", {}), checked = load("checked", {}), by = load("by", {}), why = {}, bad = {}, unticked = new Set(items.filter(i => i.older).map(i => i.pid)), rows = new Map();
    for (const [pid, t] of Object.entries(got)) if (Date.now() - t > 14 * DAY) delete got[pid];
    const listed = new Set(items.map(i => i.pid)); if (items.length) for (const o of [checked, by]) for (const pid in o) if (!listed.has(pid)) delete o[pid];
    let running = false, stop = false, shown = [], open = true, match = [], showDone = load("showDone", false), looking = false;

    const search = el("input", { type: "text", value: load("search", ""), placeholder: "Search by name, or @developer", spellcheck: false });
    search.setAttribute("aria-label", "Search: part of a name, or @ and the name of who made it");
    const all = tool("get", "", { className: "main" }), next = tool("get"), okAll = tool("check"), halt = el("button", { textContent: "Stop", hidden: true });
    const tick = el("input", { type: "checkbox" }), links = tool("link", "Copy the links", { className: "ghost word" }), again = tool("again", "Refresh list", { className: "ghost word" }), site = tool("site", "Show There's page", { className: "ghost word" }), hid = tool("eye", "", { className: "ghost" }), gone = tool("off", "", { className: "ghost", title: "Brings back people you hid" }), look = el("span", { className: "look" });
    links.title = "Copies the names and links of all ticked items"; again.title = "Loads There's list again"; site.title = "Shows There's normal list";
    const note = el("div", { className: "note" }), rowsBox = el("div"), list = el("main"), count = el("span", { className: "count" }), fill = el("i"), prog = el("div", { className: "prog", hidden: true }, fill);
    note.setAttribute("role", "status");
    const swap = el("button", { textContent: "Switch user", title: "Opens the list of people, to switch or add someone. This window stays open." }); swap.onclick = () => { if (window.thereTrialUsers) window.thereTrialUsers("open"); };
    const me = el("button", { className: "me", title: "Your submissions" }, face(USER), el("b", { textContent: USER }), ico("down")), mine = tool("mine", "My Submissions"), menu = el("div", { className: "menu", hidden: true }, mine), drop = el("div", { className: "drop" }, me, menu);
    me.setAttribute("aria-haspopup", "menu"); me.setAttribute("aria-expanded", "false"); menu.setAttribute("role", "menu"); mine.setAttribute("role", "menuitem");
    const user = el("div", { className: "user" }, drop, swap); if (!USER) user.style.visibility = "hidden";
    list.append(el("div", { className: "head" }, tick, el("span", { className: "item", textContent: "Item" }), el("span", { className: "when", textContent: "Sent in" }), el("span", { className: "copy", textContent: "Trial copy" })), rowsBox);
    const page = el("div", { className: "page" }, el("header", {}, el("div", { className: "brand" }, ...html("", MARK).childNodes, el("h1", { textContent: "There Trial" })), el("div", { className: "find" }, ico("search"), search), user),
      el("div", { className: "tools" }, all, next, el("span", { className: "split" }), okAll, el("span", { className: "gap" }), gone, hid, links, again, site), list, el("footer", {}, note, look, prog, halt, count));
    root.append(page);

    /* ---------- the badge's menu, and My Submissions */
    const showMenu = on => { menu.hidden = !on; me.setAttribute("aria-expanded", String(on)); if (on) mine.focus(); };
    me.onclick = () => showMenu(menu.hidden); root.addEventListener("pointerdown", e => { if (!menu.hidden && !drop.contains(e.target)) showMenu(false); }); drop.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { showMenu(false); me.focus(); } });
    const KINDS = [["Pending", "Pending", "pending"], ["Closed", "Approved", "approved"]], empty = () => ({ rows: new Map(), next: 0, far: 0, all: false, err: "", at: 0 }), subs = { Pending: empty(), Closed: empty() }; let kind = "Pending", reading = false;
    const dlg = el("dialog"), subFind = el("input", { type: "text", placeholder: "Search your submissions", spellcheck: false }), subSite = tool("site", "Open on There's site", { className: "ghost word" }), subAgain = tool("again", "", { className: "ghost icon", title: "Load again" }), shut = tool("close", "", { className: "ghost icon", title: "Close" }), subRows = el("div"), foot = el("div", { className: "foot" });
    const tabs = KINDS.map(([k, label]) => { const n = el("span", { className: "n" }), b = el("button", { onclick: () => { kind = k; told = ""; showSubs(true); subMain.scrollTop = 0; loadSubs(); } }, el("span", { textContent: label }), n); b.setAttribute("role", "tab"); b.k = k; b.n = n; return b; }), tabBox = el("div", { className: "tabs" }, ...tabs); tabBox.setAttribute("role", "tablist");
    const subMain = el("main", { className: "subs" }, el("div", { className: "head" }, el("span", { className: "item", textContent: "Item" }), ...["Sent in", "Last update", "Wholesale", "Status"].map(t => el("span", { className: "when", textContent: t }))), subRows);
    foot.setAttribute("role", "status"); subFind.setAttribute("aria-label", "Search your submissions"); for (const b of [subAgain, shut]) b.setAttribute("aria-label", b.title); dlg.setAttribute("aria-label", "My Submissions");
    dlg.append(el("div", { className: "top" }, el("h2", { textContent: "My Submissions" }), el("div", { className: "find" }, ico("search"), subFind), subSite, subAgain, shut), tabBox, subMain, foot);
    const sure = el("dialog", { className: "sure" }), sureText = el("p"), sureNote = el("p", { className: "msg" }), yes = el("button", { className: "danger" }), keep = el("button", { textContent: "Keep it" }); let sending = false, told = "";
    sure.append(el("h2", { textContent: "Cancel this submission?" }), sureText, sureNote, el("div", { className: "bar" }, keep, yes)); sureNote.setAttribute("role", "alert"); sure.setAttribute("aria-label", "Cancel this submission?"); page.append(dlg, sure);
    keep.onclick = () => sure.close(); sure.addEventListener("cancel", e => { if (sending) e.preventDefault(); });
    function askCancel(r) {
      if (sending) return;
      sureText.replaceChildren(el("b", { textContent: r.name }), " will be taken out of review." + (r.fee ? " There refunds your full submission fee, " + r.fee + "." : "") + " This can't be undone: to have it reviewed after all, you would have to submit it again.");
      sureNote.textContent = ""; yes.textContent = "Yes, cancel it"; yes.disabled = keep.disabled = false; keep.textContent = "Keep it"; yes.onclick = () => doCancel(r); sure.showModal(); keep.focus();
    }
    async function doCancel(r) {
      if (sending) return; sending = true; sureNote.textContent = ""; yes.disabled = keep.disabled = true; yes.textContent = "Cancelling...";
      try {
        const clear = await cancelSub(r.id); sending = false; sure.close();
        if (subs.Pending.all) subs.Pending.rows.delete(r.id); else subs.Pending = empty();          // half loaded: the pages have moved, so start again
        const i = items.findIndex(i => i.pid === r.pid); if (i >= 0) { items.splice(i, 1); draw(); }      // it is not on There's review list any more either
        told = clear ? "Cancelled: " + r.name + "." + (r.fee ? " There refunds " + r.fee + "." : "") : r.name + " is not in review any more."; showSubs(true); loadSubs();
      } catch (e) {
        sending = false; if (e instanceof SignedOut) { sure.close(); dlg.close(); return signedOut(""); }
        sureNote.textContent = e.message; yes.textContent = "Yes, cancel it"; yes.disabled = !!e.unclear; keep.disabled = false; if (e.unclear) keep.textContent = "Close"; keep.focus();
      }
    }
    const day = t => { const m = t.match(/^(\d+)\/(\d+)\/(\d{4})$/); return m ? new Date(+m[3], m[1] - 1, +m[2]).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : t; };
    function subRow(r) {
      if (r.el) return r.el;
      const img = r.img ? el("img", { src: r.img, alt: "", loading: "lazy" }) : el("div", { className: "none" }), go = tool("site", "", { className: "ghost icon", title: "Open There's review page for this item", hidden: !r.pid }), no = el("button", { className: "no", textContent: "Cancel\u2026", title: "Take this item out of review", hidden: !r.can || r.status !== "New" }); no.onclick = () => askCancel(r); if (r.img) img.onerror = () => { img.replaceWith(el("div", { className: "none" })); };
      go.setAttribute("aria-label", go.title); go.onclick = () => window.open(BASE + "review?pid=" + r.pid, "_blank");
      return r.el = el("div", { className: "row" }, img, el("div", {}, el("div", { className: "name", textContent: r.name }), el("div", { className: "sub", textContent: r.type }), ...(r.said ? [el("div", { className: "said", textContent: "Message: " + r.said })] : [])),
        el("div", { className: "date", textContent: day(r.made) }), el("div", { className: "date", textContent: day(r.last) }), el("div", { className: "date", textContent: r.price }), el("span", { className: "tag" + (r.status === "Available" ? " ok" : r.status === "New" ? " old" : ""), textContent: r.status }), el("div", { className: "acts" }, no, go));
    }
    /* anew: other tab or other search. Otherwise only new rows are added, so the list stays where it was scrolled to */
    function showSubs(anew) {
      const s = subs[kind], word = KINDS.find(k => k[0] === kind)[2], parts = subFind.value.toLowerCase().split(",").map(t => t.trim()).filter(Boolean), want = [...s.rows.values()].filter(r => !parts.length || parts.some(t => r.name.toLowerCase().includes(t)));
      for (const b of tabs) { const o = subs[b.k]; b.setAttribute("aria-selected", String(b.k === kind)); b.n.textContent = o.all ? o.rows.size : o.rows.size ? o.rows.size + "+" : ""; }
      const els = want.map(subRow); if (anew) subRows.replaceChildren(...els); else { for (const e of subRows.querySelectorAll(".empty")) e.remove(); const have = new Set(subRows.children); subRows.append(...els.filter(e => !have.has(e))); }
      if (!want.length) subRows.replaceChildren(el("div", { className: "empty" }, ...html("", MARK).childNodes, el("p", { textContent: s.err ? "Your submissions could not be loaded." : !s.all ? "Loading..." : parts.length && s.rows.size ? "None of your " + word + " items has that in its name." : "You have no " + word + " items." })));
      foot.className = "foot" + (s.err ? " bad" : ""); foot.textContent = s.err || (told ? told + " " : "") + (s.all ? (parts.length ? want.length + " of " : "") + s.rows.size + " " + word + (s.rows.size === 1 ? " item" : " items") : s.rows.size ? "Loading your " + word + " items: " + s.rows.size + (s.far ? " of about " + (s.far + 25) : "") : "Asking There...");
      if (s.err) { const b = el("button", { textContent: "Try again" }); b.onclick = () => { s.err = ""; showSubs(); loadSubs(); }; foot.append(b); }
    }
    async function loadSubs() {                                  // the tab that is open, page after page; pauses when the panel is closed
      if (reading) return; reading = true;
      while (dlg.open && !subs[kind].all && !subs[kind].err) {
        const s = subs[kind];
        try { const p = await readSubs(kind, s.next); for (const r of p.items) if (!s.rows.has(r.id)) s.rows.set(r.id, r); s.far = Math.max(s.far, p.far); if (p.next) s.next = p.next; else { s.all = true; s.at = Date.now(); } }
        catch (e) { if (e instanceof SignedOut) { dlg.close(); signedOut(""); break; } s.err = e instanceof TypeError ? "No answer from There." : e.message; }
        showSubs(); if (dlg.open && !subs[kind].all && !subs[kind].err) await new Promise(z => setTimeout(z, PAUSE));
      }
      reading = false;
    }
    const anew = k => { subs[k] = empty(); told = ""; };
    mine.onclick = () => { showMenu(false); for (const [k] of KINDS) if (subs[k].err || subs[k].all && Date.now() - subs[k].at > 5 * 60e3) anew(k); told = ""; dlg.showModal(); showSubs(true); loadSubs(); };
    subAgain.onclick = () => { anew(kind); showSubs(true); loadSubs(); }; shut.onclick = () => dlg.close(); dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener("close", () => me.focus());
    subFind.oninput = () => showSubs(true); subSite.onclick = () => window.open(SUBS, "_blank");

    back.hidden = true; root.append(back);

    const say = (t, isBad) => { note.textContent = t; note.className = "note" + (isBad ? " bad" : ""); };
    const step = (n, of) => { prog.hidden = !of; fill.style.width = of ? 100 * n / of + "%" : 0; };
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

    /* what is typed: parts with commas, any of them may fit. "@name" is who made it, and may go with a part of the item's name: @Someone lamp */
    const asked = () => search.value.toLowerCase().split(",").map(t => t.trim()).filter(t => t && t !== "@").map(t => { const m = t.match(/^(.*?)@\s*(\S+)(.*)$/); return m ? { who: m[2], whole: (m[2] + m[3]).trim(), text: (m[1] + m[3]).replace(/\s+/g, " ").trim() } : { text: t }; });
    function fits(it, parts) {
      const name = it.name.toLowerCase(), who = (by[it.pid] || "").toLowerCase();
      return !parts.length || parts.some(p => p.who ? !!who && (who === p.whole || (p.exact ? who === p.who : who.startsWith(p.who)) && name.includes(p.text)) : name.includes(p.text));
    }
    const nobody = i => !by[i.pid];                                // who made it is not known yet

    /* ---------- people hidden for now: the right mouse button on a name hides everything they have in the list, "Hidden people" at the top brings it back.
       Only for this window: loading the list again or signing in again keeps it, closing the window ends it */
    const low = n => (n || "").toLowerCase(), away = new Map(), isAway = i => away.has(low(by[i.pid]));      // name in lower case -> the name as There writes it
    try { for (const n of JSON.parse(tab("away") || "[]")) away.set(low(n), n); } catch {}
    const pop = el("div", { className: "menu at", hidden: true }); let popFrom = null; pop.setAttribute("role", "menu"); gone.setAttribute("aria-haspopup", "menu"); page.append(pop);
    const closePop = back => { if (pop.hidden) return; pop.hidden = true; gone.setAttribute("aria-expanded", "false"); if (back) popFrom.focus(); };
    function openPop(from, x, y, choices) {
      pop.replaceChildren(...choices.map(([icon, text, act]) => { const b = tool(icon, text, { disabled: running, onclick: () => { closePop(); act(); } }); b.setAttribute("role", "menuitem"); return b; }));
      popFrom = from; pop.hidden = false; pop.scrollTop = 0; gone.setAttribute("aria-expanded", String(from === gone)); const r = pop.getBoundingClientRect();
      pop.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px"; pop.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px"; pop.firstChild.focus();
    }
    const keepAway = () => { tab("away", away.size ? JSON.stringify([...away.values()]) : null); draw(); };
    function hide(who) {
      if (running) return; away.set(low(who), who); keepAway();
      const b = el("button", { textContent: "Unhide" }); b.onclick = () => unhide([who]); say("Everything by " + who + " is hidden until you unhide it or close this window."); note.append(b); lookUp();      // items nobody looked up yet can be theirs too
    }
    function unhide(names) {
      if (running) return; const was = names.map(n => away.get(low(n))).filter(Boolean); for (const n of was) away.delete(low(n));
      keepAway(); say(was.length === 1 ? "Items by " + was[0] + " are back in the list." : away.size ? "Their items are back in the list." : "Everyone you hid is back in the list."); lookUp();
    }
    gone.onclick = () => {
      if (!pop.hidden && popFrom === gone) return closePop();
      const r = gone.getBoundingClientRect(), L = [...away.values()].sort((a, b) => a.localeCompare(b)), many = n => items.filter(i => low(by[i.pid]) === low(n) && (showDone || !done[i.pid])).length;
      openPop(gone, r.left, r.bottom + 6, [...L.map(n => ["eye", "Unhide @" + n + " (" + many(n) + ")", () => unhide([n])]), ...(L.length > 1 ? [["eye", "Unhide everyone", () => unhide(L)]] : [])]);
    };
    root.addEventListener("pointerdown", e => { if (!pop.contains(e.target) && !gone.contains(e.target)) closePop(); }); root.addEventListener("keydown", e => { if (e.key === "Escape") closePop(true); });
    pop.oncontextmenu = e => e.preventDefault(); list.addEventListener("scroll", () => closePop()); window.addEventListener("resize", () => closePop());
    function row(it) {
      const box = el("input", { type: "checkbox", checked: !unticked.has(it.pid) }); box.setAttribute("aria-label", "Tick " + it.name);
      box.onchange = () => { box.checked ? unticked.delete(it.pid) : unticked.add(it.pid); refresh(); };
      const text = el("span"), left = el("i"), life = el("div", { className: "life", hidden: true }, left), state = el("div", { className: "state" }, text, life), one = el("button", { textContent: "Get copy" });
      one.onclick = () => run([it]);
      const url = el("button", { className: "icon ghost", title: "Copy the link to this trial copy" }, ico("link")); url.setAttribute("aria-label", "Copy link"); url.onclick = () => clip(copyUrl(it.pid), "Link copied: " + it.name);
      const rev = el("button", { textContent: "Approve\u2026" }), box2 = el("div", { className: "rev", hidden: true }); rev.setAttribute("aria-expanded", "false");
      rev.onclick = () => { box2.hidden = !box2.hidden; rev.setAttribute("aria-expanded", String(!box2.hidden)); if (!box2.hidden) review(it, box2); };
      const good = tool("check", "Tried, OK"); good.title = "Mark this after you tried it in There. The Approve button at the top sends all marked items."; good.onclick = () => { tried[it.pid] ? delete tried[it.pid] : tried[it.pid] = Date.now(); save("tried", tried); refresh(); };
      const mark = el("span", { className: "tag" });
      const pic = el("img", { src: it.img, alt: "", loading: "lazy" }); pic.onerror = () => pic.replaceWith(el("div", { className: "none" }));
      const sub = el("div", { className: "sub", textContent: it.type }), maker = el("button", { className: "link by", hidden: true }); maker.onclick = () => { search.value = "@" + by[it.pid]; search.oninput(); list.scrollTop = 0; }; sub.append(maker);
      maker.oncontextmenu = e => { e.preventDefault(); const who = by[it.pid]; openPop(maker, e.clientX, e.clientY, [["off", "Hide everything by @" + who, () => hide(who)]]); };
      if (it.older) sub.append(el("span", { className: "tag old", textContent: "older version", title: "A newer one with this name is in the list" })); sub.append(mark);
      const row = el("div", { className: "row" }, box, pic, el("div", {}, el("div", { className: "name", textContent: it.name, title: it.desc }), sub), el("div", { className: "date", textContent: when(it.date), title: "Sent in " + it.date }), state, el("div", { className: "acts" }, one, url, good, rev));
      rows.set(it.pid, { row, state, text, life, left, one, box, box2, good, mark, rev, maker });
    }
    /* brings the list in line with the search. Rows that stay are left alone: a comment may be half typed in one */
    function draw() {
      const parts = asked(), names = new Set(Object.values(by).map(n => n.toLowerCase())); for (const p of parts) p.exact = names.has(p.who);      // @Jay is only Jay if there is a Jay, otherwise everybody starting with Jay
      const found = items.filter(i => fits(i, parts)); match = found.filter(i => !isAway(i)); shown = match.filter(i => showDone || !done[i.pid]);
      const keep = new Set(shown.map(i => i.pid)); for (const [pid, r] of rows) if (!keep.has(pid)) { r.row.remove(); r.box2.remove(); rows.delete(pid); }
      for (const e of rowsBox.querySelectorAll(".empty")) e.remove();
      let at = rowsBox.querySelector(".row");
      for (const it of shown) { let r = rows.get(it.pid); if (!r) { row(it); r = rows.get(it.pid); at ? at.before(r.row, r.box2) : rowsBox.append(r.row, r.box2); } else { at = r.box2.nextElementSibling; } }
      if (!shown.length) {
        const lost = match.length ? [] : [...new Set(found.map(i => low(by[i.pid])))].map(k => away.get(k));      // all that fits is from people hidden for now
        const act = tool("", lost.length ? "Unhide " + (lost.length === 1 ? "@" + lost[0] : "them") : match.length ? "Show approved items" : items.length ? "Show all items" : "Open There's list"); act.onclick = () => { if (lost.length) unhide(lost); else if (match.length) hid.onclick(); else if (items.length) { search.value = ""; search.oninput(); } else site.onclick(); };
        rowsBox.append(el("div", { className: "empty" }, ...html("", MARK).childNodes, el("p", { textContent: lost.length ? "You hid everything by " + (lost.length === 1 ? lost[0] : "the people who made these items") + " for now." : match.length ? "You approved everything here already" + (found.length > match.length ? ", apart from what you hid." : ".") : looking && parts.some(p => p.who) ? "Looking for them. Items show up here as they are found." : items.length ? parts.some(p => p.who) ? "Nobody with that name has an item in review." : "Nothing on There's list has that in its name." : "There's list is empty, or the page looks different than expected." }), act));
      }
      refresh();
    }
    const readItem = async pid => { const p = await readPage(pid); if (p.designer && by[pid] !== p.designer) { by[pid] = p.designer; save("by", by); } return p; };
    /* items approved earlier on There's own page: read each listed item's page once (again after a day), one at a time; they go all together at the end.
       A search with @ first reads who made the items that were never read; those show up right away, and are remembered. With somebody hidden the same goes for
       the items in the list (also TEST ones), so that theirs disappear too */
    async function lookUp() {
      if (looking) return; looking = true; const failed = new Set(); let n = 0, inRow = 0;
      const need = i => !done[i.pid] && !own[i.pid] && !isTest(i) && !failed.has(i.pid) && !(Date.now() - checked[i.pid] < DAY), nap = ms => new Promise(z => setTimeout(z, ms)), who = () => asked().some(p => p.who), blank = i => nobody(i) && !failed.has(i.pid);
      if (who()) draw();                                       // an empty list says that it is looking
      for (let it, w; it = (w = who()) && items.find(blank) || away.size && shown.find(blank) || shown.find(need);) {
        if (running) { await nap(300); continue; }
        const first = (w || away.size) && nobody(it); if (first) { const of = w ? items : shown, left = of.filter(nobody).length; look.textContent = "Finding who made each item: " + (of.length - left + 1) + " of " + of.length; } else look.textContent = "Looking for items you approved already: " + (n + 1) + " of " + (n + shown.filter(need).length);
        n++;
        try { const p = await readItem(it.pid); isOwn(it, p); if (approvedIt(p)) { done[it.pid] = Date.now(); delete tried[it.pid]; save("done", done); save("tried", tried); } if (!p.designer) failed.add(it.pid); checked[it.pid] = Date.now(); save("checked", checked); inRow = 0; if (first && fits(it, asked()) || isAway(it)) draw(); }
        catch (e) { failed.add(it.pid); if (e instanceof SignedOut || ++inRow === 3) break; }
        await nap(first ? PAUSE / 2 : PAUSE);
      }
      look.textContent = ""; looking = false; if (n || who()) draw();
    }
    function refresh() {
      const n = ticked().length, f = fresh().length;
      count.textContent = shown.length + " of " + items.length + " items, " + n + " ticked";
      all.t.textContent = n === 1 ? "Get 1 copy" : n ? "Get all " + n + " copies" : "Get all copies"; all.disabled = running || !n;
      next.t.textContent = "Get next " + Math.min(10, f || 10); next.title = "The next ticked items you haven't had a copy of today"; next.disabled = running || !f;
      tick.checked = !!n && n === shown.length; tick.indeterminate = !!n && n < shown.length; tick.disabled = running || !shown.length; tick.title = n ? "Untick all" : "Tick all"; tick.setAttribute("aria-label", tick.title); links.disabled = !n; halt.hidden = !running; again.disabled = running;
      const k = match.filter(i => done[i.pid]).length; hid.hidden = !k; hid.disabled = running; hid.t.textContent = showDone ? "Hide approved" : "Show approved (" + k + ")"; gone.hidden = !away.size; gone.disabled = running; gone.t.textContent = "Hidden people (" + away.size + ")";
      const a = toApprove().length; okAll.t.textContent = a ? "Approve the " + a + " I tried" : "Approve all I tried"; okAll.disabled = running || !a; okAll.className = a ? "ready" : ""; okAll.title = "Approves every item in this list you marked \"Tried, OK\". Items with TEST in them and your own are left out.";
      for (const [pid, r] of rows) {
        const ms = left(pid); r.one.disabled = running; r.box.disabled = running; r.box.checked = !unticked.has(pid); if (by[pid] && r.maker.hidden) { r.maker.hidden = false; r.maker.textContent = "@" + by[pid]; r.maker.title = "Show everything " + by[pid] + " has in review. Right-click to hide it for now."; }
        const put = (t, c) => { r.text.textContent = t; r.state.className = c; r.life.hidden = c !== "state ok"; };
        if (bad[pid]) put(bad[pid], "state bad");
        else if (ms > 0) { const s = Math.ceil(ms / 1000); put("In inventory, about " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " left", "state ok"); r.left.style.width = 100 * ms / LIFE + "%"; r.life.classList.toggle("low", ms < 3 * 60e3); }
        else if (got[pid]) put("Copy has run out", "state gone");
        else put("No copy yet", "state");
        if (r.box2.check && !r.box2.hidden) r.box2.check();
        const it = items.find(i => i.pid === pid); r.good.hidden = isTest(it) || !!own[pid] || !!done[pid]; r.good.disabled = running; r.good.className = tried[pid] ? "on" : ""; r.good.setAttribute("aria-pressed", String(!!tried[pid]));
        r.mark.textContent = done[pid] ? "you approved it" : own[pid] ? "your own item" : isTest(it) ? "TEST item" : why[pid] || ""; r.mark.className = "tag" + (done[pid] ? " ok" : own[pid] ? "" : isTest(it) ? " test" : /^not/.test(why[pid] || "") ? " bad" : "");
      }
    }
    /* the Approve section under one item */
    async function review(it, box) {
      const msg = el("div", { className: "msg" }), tell = (t, c) => { msg.textContent = t; msg.className = "msg" + (c ? " " + c : ""); }; msg.setAttribute("role", "status");
      const site = el("button", { className: "link", textContent: "Open There's review page" }); site.onclick = () => { delete checked[it.pid]; window.open(BASE + "review?pid=" + it.pid, "_blank"); };     // looked up again when this window is back in front
      const info = el("div", { textContent: "Reading There's page..." }); box.check = null; box.replaceChildren(info);
      let p; try { p = await readItem(it.pid); } catch (e) {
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
        try { await sendApproval(it.pid, text); done[it.pid] = Date.now(); save("done", done); word.value = ""; tell("Approved. There saved your comment: " + text, "ok"); setTimeout(draw, 2500); }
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
      if (!load("me", "")) { const spot = el("div", { className: "rev" }); rowsBox.prepend(spot); list.scrollTop = 0; askName(spot, [], () => { spot.remove(); approveTried(); }); return; }
      running = true; stop = false; let ok = 0, had = 0, skipped = 0, failed = 0, inRow = 0, out = false; refresh();
      for (const [n, it] of todo.entries()) {
        if (stop) break;
        step(n + 1, todo.length); say("Approving " + (n + 1) + " of " + todo.length + ": " + it.name); rows.get(it.pid)?.one.scrollIntoView({ block: "nearest" }); delete why[it.pid];
        try {
          const p = await readItem(it.pid);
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
      running = false; step(); draw();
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
        step(n + 1, todo.length); say("Getting " + (n + 1) + " of " + todo.length + ": " + it.name);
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
      running = false; step(); refresh();
      const have = ok === 1 ? "1 new copy is" : ok + " new copies are";
      if (out) signedOut(ok ? have + " in your There inventory. " : "");
      else if (inRow === 3 && todo.length > 2) say("Stopped after 3 failures in a row. " + (ok ? have + " in your There inventory." : "No copies were made."), true);
      else if (failed) say((ok ? have + " in your There inventory. " : "") + failed + " failed: see the list.", true);
      else say((stop ? "Stopped. " : "") + have + " in your There inventory. They last about 15 minutes.");
    }
    let typing; search.oninput = () => { save("search", search.value); draw(); clearTimeout(typing); typing = setTimeout(lookUp, 800); };
    hid.onclick = () => { showDone = !showDone; save("showDone", showDone); draw(); if (away.size) lookUp(); };
    window.addEventListener("focus", () => { if (signedIn) lookUp(); });
    all.onclick = () => {
      const t = ticked(), need = t.filter(i => left(i.pid) < 5 * 60e3);        // a double click must not fill the inventory with doubles
      if (need.length > MANY) {                                                 // everything in review can be hundreds: one click must not do that by accident
        const yes = el("button", { textContent: "Get all " + need.length }), no = el("button", { textContent: "Cancel" }); yes.onclick = () => run(need); no.onclick = () => say("Nothing was copied.");
        say("Get " + need.length + " copies at once? They only last about 15 minutes, so \"Get next 10\" is easier to keep up with."); note.append(yes, no);
      } else if (need.length) run(need); else say("You already have fresh copies of all of these. For another one, use its own \"Get copy\" button.");
    };
    okAll.onclick = approveTried;
    next.onclick = () => run(fresh().slice(0, 10));
    halt.onclick = () => { stop = true; say("Stopping after this one..."); };
    tick.onchange = () => { const on = !ticked().length; for (const i of shown) on ? unticked.delete(i.pid) : unticked.add(i.pid); draw(); };
    links.onclick = () => { const t = ticked(); clip(t.map(i => i.name + "\t" + copyUrl(i.pid)).join("\r\n"), t.length + (t.length === 1 ? " link" : " links") + " copied. Paste them anywhere."); };
    again.onclick = () => location.reload();
    const flip = () => { open = !open; page.hidden = !open; page.style.display = open ? "" : "none"; back.hidden = open; document.documentElement.style.overflow = open ? "hidden" : ""; };
    site.onclick = flip; back.onclick = flip;
    window.addEventListener("keydown", e => { if (open && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") { e.preventDefault(); const s = dlg.open ? subFind : search; s.focus(); s.select(); } });      // Ctrl+F searches the list
    let signedIn = false; document.documentElement.style.overflow = "hidden"; draw(); setInterval(refresh, 1000);
    say("Stay logged in to There while you get copies. They go straight to your inventory and last about 15 minutes.");
    /* at the start: is this sign-in still good? If not, straight to the sign-in page; if so, reopen what a sign-in interrupted */
    if (items.length) readItem(items[0].pid).then(() => { tab("login", null); const r = rows.get(tab("resume")); tab("resume", null); if (r && r.box2.hidden) { r.rev.click(); r.rev.scrollIntoView({ block: "center" }); } signedIn = true; lookUp(); }, e => { if (e instanceof SignedOut) signedOut(""); });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
})();
