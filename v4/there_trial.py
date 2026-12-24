"""There Trial: opens There's "Product Submission Review" list in its own window, with buttons that put trial (review) copies in your
There inventory, so nobody has to open 30 tabs. Start it with "Start There Trial.bat".

How it works: a small window asks who is using it. Everyone in that list has their own browser profile (the folders in people.json), so
everyone signs in on There's own page with their own account, and lists, marks and countdowns stay apart. Then it starts Chrome (or Edge)
as a plain window with that profile, and panel.js is shown over the review list. This program never sees or stores a password.
Several people can have their window open at the same time. It only listens on this PC, and it ends when the window is closed.
"""
import contextlib, ctypes, hashlib, json, msvcrt, os, re, shutil, subprocess, sys, threading, time, urllib.parse, urllib.request

VERSION = 4                                                    # "Make an update" counts this up
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = "https://webapps.prod.there.com/wsgi-scripts/review.py/reviewables"
PEOPLE = os.path.join(HERE, "people.json")
FIRST = "browser_profile"                                      # the one profile from before there were several people
TEST = os.environ.get("THERE_TRIAL_TEST")                      # only for the offline test: the address of a stand-in for There's site
if TEST: HOME = TEST + "/wsgi-scripts/review.py/reviewables"


def stop(msg):
    if TEST: print("STOP:", msg, flush=True)
    else: ctypes.windll.user32.MessageBoxW(0, msg, "There Trial", 0x30)
    sys.exit(1)


# ---------------------------------------------------------------- the people: [{"name", "folder", "last"}]
def patient(do):                                               # Windows locks the list for a moment when two people start at once: wait, never take that for "no list"
    for i in range(60):
        try: return do()
        except PermissionError:
            if i == 59: raise
            time.sleep(.05)


def people():
    def read():
        with open(PEOPLE, encoding="utf-8") as f: return json.load(f)
    try:
        L = patient(read)
        return [p for p in L if isinstance(p.get("name"), str) and own_folder(p.get("folder"))]
    except (FileNotFoundError, ValueError, AttributeError, TypeError): pass
    L = [{"name": "Me", "folder": FIRST, "last": 1}] if os.path.isdir(os.path.join(HERE, FIRST)) else []      # no list yet, or damaged: take what is there
    d = os.path.join(HERE, "people")
    return L + [{"name": "Person " + f[1:], "folder": "people/" + f, "last": 0} for f in (sorted(os.listdir(d)) if os.path.isdir(d) else []) if own_folder("people/" + f)]


def own_folder(f):                                             # only folders this program makes: they are deleted when a person is removed
    return isinstance(f, str) and (f == FIRST or re.fullmatch(r"people/p\d+", f) is not None)


def save_people(L):
    new = "%s.%d" % (PEOPLE, os.getpid())
    with open(new, "w", encoding="utf-8") as f: json.dump(L, f, indent=1, ensure_ascii=False)
    patient(lambda: os.replace(new, PEOPLE))


@contextlib.contextmanager
def taking_turns():
    """Around every change of the list: two programs changing it at the same moment would otherwise undo each other. Windows lets go of it if a program crashes."""
    with open(PEOPLE + ".lock", "ab") as f:
        def lock(how): f.seek(0); msvcrt.locking(f.fileno(), how, 1)
        patient(lambda: lock(msvcrt.LK_NBLCK))
        try: yield
        finally: lock(msvcrt.LK_UNLCK)


def check_name(name, but=None):
    """The name to use, or an error to show."""
    name = " ".join((name or "").split())
    if not name: raise ValueError("Type a name first.")
    if len(name) > 30: raise ValueError("That name is too long. Use at most 30 letters.")
    if any(p["name"].casefold() == name.casefold() and p["folder"] != but for p in people()): raise ValueError("\"%s\" is in the list already." % name)
    return name


def add_person(name):
    with taking_turns():
        name, L, n = check_name(name), people(), 1
        while any(p["folder"] == "people/p%d" % n for p in L) or os.path.exists(os.path.join(HERE, "people", "p%d" % n)): n += 1
        p = {"name": name, "folder": "people/p%d" % n, "last": 0}; os.makedirs(profile(p)); save_people(L + [p])
    return p


def change_person(p, **new):
    with taking_turns():
        L = people()
        for q in L:
            if q["folder"] == p["folder"]: q.update(new)
        save_people(L)


def remove_person(p):
    """Takes the person off the list and deletes their profile: that signs them out on this PC. Their There account stays as it is."""
    if not own_folder(p["folder"]) or is_open(p): raise ValueError("Close %s's window first." % p["name"])
    if os.path.isdir(profile(p)): shutil.rmtree(profile(p))
    with taking_turns(): save_people([q for q in people() if q["folder"] != p["folder"]])


def profile(p): return os.path.join(HERE, *p["folder"].split("/"))


def is_open(p):                                                # the browser keeps this file locked as long as it runs
    try: open(os.path.join(profile(p), "lockfile"), "rb").close()
    except FileNotFoundError: return False
    except OSError: return True
    return False


# ---------------------------------------------------------------- updates: update_from.txt says where the newest version is
SAFE = re.compile(r"https://|http://(127\.0\.0\.1|localhost)[:/]", re.I)      # over plain http anyone on the way could swap the program


def update_source():
    """A web address (https://...) or a folder; empty = no updates."""
    try: lines = open(os.path.join(HERE, "update_from.txt"), encoding="utf-8-sig").read().splitlines()
    except OSError: return ""
    return next((l.strip().strip('"').rstrip("/\\") for l in lines if l.strip() and not l.strip().startswith("#")), "")


def fetch(source, name):
    if SAFE.match(source):
        q = urllib.request.Request("%s/%s?t=%d" % (source, urllib.parse.quote(name), time.time()), headers={"User-Agent": "There-Trial", "Cache-Control": "no-cache"})
        with urllib.request.urlopen(q, timeout=8) as r:
            if not SAFE.match(r.geturl()): raise ValueError("The address for updates must start with https://")
            data = r.read(4_000_001)
    elif re.match(r"\w+://", source): raise ValueError("The address for updates must start with https://")
    else:
        with open(os.path.join(source, *name.split("/")), "rb") as f: data = f.read(4_000_001)
    if len(data) > 4_000_000: raise ValueError("The update is too big to be right.")
    return data


def newer():
    """{"version", "news", "files": {name: sha256}} if there is a newer version than this one, else None."""
    source = update_source()
    if not source: return None
    m = json.loads(fetch(source, "version.json").decode("utf-8")); f = m["files"]
    if type(m["version"]) is not int or m["version"] <= VERSION: return None
    if not {"there_trial.py", "panel.js"} <= set(f) or any(not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_ -]*\.(py|js|txt|bat)", n) or n.lower() == "update_from.txt" for n in f): raise ValueError("The update looks different than expected.")
    return m


def update(m):
    """Fetches everything first and checks it; only then the files are swapped. The old ones go to the folder previous_version. People and sign-ins are not touched."""
    source = update_source(); new = {n: fetch(source, "v%d/%s" % (m["version"], n)) for n in m["files"]}
    if any(hashlib.sha256(d).hexdigest() != m["files"][n] for n, d in new.items()): raise ValueError("The update isn't complete yet. Try again in a few minutes.")
    compile(new["there_trial.py"], "there_trial.py", "exec")
    old = os.path.join(HERE, "previous_version"); os.makedirs(old, exist_ok=True); had = [n for n in new if os.path.exists(os.path.join(HERE, n))]
    for n in had: shutil.copy2(os.path.join(HERE, n), os.path.join(old, n))
    for n, d in new.items():
        with open(os.path.join(HERE, n + ".new"), "wb") as f: f.write(d)
    swapped = []
    try:
        for n in new: patient(lambda: os.replace(os.path.join(HERE, n + ".new"), os.path.join(HERE, n))); swapped.append(n)
    except OSError:                                            # half an update is worse than none: all old files back
        for n in swapped:
            if n in had: shutil.copy2(os.path.join(old, n), os.path.join(HERE, n))
            else: os.remove(os.path.join(HERE, n))
        for n in new:
            if os.path.exists(os.path.join(HERE, n + ".new")): os.remove(os.path.join(HERE, n + ".new"))
        raise ValueError("The files could not be replaced, so nothing changed. Close There Trial everywhere and try again.")


# ---------------------------------------------------------------- the window that asks who it is
class Chooser:
    BG, CARD, LINE, TEXT, SOFT, GOLD = "#16201f", "#2a3f3b", "#4a6b65", "#f3ede0", "#a9bbb5", "#f0a43a"

    def __init__(self):
        import tkinter as tk
        try: ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except (AttributeError, OSError): pass
        self.tk, self.picked = tk, None; r = self.root = tk.Tk(); r.title("There Trial v%d" % VERSION); r.configure(bg=self.BG); self.k = r.winfo_fpixels("1i") / 96
        r.minsize(self.px(534), 0); r.resizable(False, False); box = tk.Frame(r, bg=self.BG); box.pack(fill="both", expand=True, padx=self.px(22), pady=self.px(18))
        tk.Label(box, text="Who's using There Trial?", bg=self.BG, fg=self.TEXT, font=("Segoe UI Semibold", 15), anchor="w").pack(fill="x")
        tk.Label(box, text="Everyone signs in with their own There account.", bg=self.BG, fg=self.SOFT, font=("Segoe UI", 10), anchor="w").pack(fill="x", pady=(self.px(2), self.px(12)))
        self.news = tk.Frame(box, bg="#24543a"); self.found = None; self.shown = False                           # the green line about an update, only when there is one
        self.hold = tk.Frame(box, bg=self.BG); self.hold.pack(fill="x")
        self.canvas = tk.Canvas(self.hold, bg=self.BG, highlightthickness=0, width=self.px(490)); self.bar = tk.Scrollbar(self.hold, command=self.canvas.yview); self.canvas.configure(yscrollcommand=self.bar.set)
        self.canvas.pack(side="left", fill="both", expand=True); self.list = tk.Frame(self.canvas, bg=self.BG); self.item = self.canvas.create_window(0, 0, window=self.list, anchor="nw")
        self.add = self.button(box, "Add a person", self.on_add); self.add.pack(fill="x", pady=(self.px(10), 0))
        self.note = tk.Label(box, text="", bg=self.BG, fg="#ffb3a1", font=("Segoe UI", 10), anchor="w", justify="left", wraplength=self.px(490)); self.note.pack(fill="x", pady=(self.px(8), 0))
        tk.Label(box, text="Version %d" % VERSION, bg=self.BG, fg=self.SOFT, font=("Segoe UI", 8), anchor="e").pack(fill="x")
        r.bind("<Escape>", lambda e: r.destroy()); r.bind("<MouseWheel>", lambda e: self.long and self.canvas.yview_scroll(-e.delta // 120, "units"))
        self.draw(); r.update_idletasks(); r.geometry("+%d+%d" % ((r.winfo_screenwidth() - r.winfo_reqwidth()) // 2, max(20, (r.winfo_screenheight() - r.winfo_reqheight()) // 3)))
        r.attributes("-topmost", True); r.after(400, lambda: r.attributes("-topmost", False)); r.after(100, r.focus_force); r.after(300, self.watch); threading.Thread(target=self.look, daemon=True).start()

    def px(self, n): return round(n * self.k)

    def button(self, where, text, do, main=False, flat=False):
        bg = self.GOLD if main else self.BG if flat else self.CARD
        b = self.tk.Button(where, text=text, command=do, bg=bg, fg="#1b1406" if main else "#8fd6c8" if flat else self.TEXT, activebackground="#ffb851" if main else "#35504b", activeforeground="#1b1406" if main else self.TEXT,
                           font=("Segoe UI", 9 if flat else 11, "underline" if flat else "normal"), relief="flat", bd=0, padx=self.px(6 if flat else 14), pady=self.px(3 if flat else 8), cursor="hand2",
                           highlightthickness=self.px(2), highlightbackground=self.BG, highlightcolor="#ffd58a")
        b.bind("<Return>", lambda e: b.invoke()); return b

    def draw(self, focus=None):
        for w in self.list.winfo_children(): w.destroy()
        self.rows, L = [], people(); last = max(L, key=lambda p: p.get("last") or 0)["folder"] if L else None
        for i, p in enumerate(L):
            f = self.tk.Frame(self.list, bg=self.BG); f.grid(row=i, column=0, sticky="ew", pady=self.px(2)); self.list.columnconfigure(0, weight=1); f.columnconfigure(0, weight=1)
            b = self.button(f, p["name"], lambda p=p: self.on_pick(p), main=p["folder"] == last); b.configure(anchor="w"); b.grid(row=0, column=0, sticky="ew")
            s = self.tk.Label(f, text="", bg=self.BG, fg="#8fe3a8", font=("Segoe UI", 9), width=9); s.grid(row=0, column=1)
            self.button(f, "Rename", lambda p=p: self.on_rename(p), flat=True).grid(row=0, column=2); self.button(f, "Remove", lambda p=p: self.on_remove(p), flat=True).grid(row=0, column=3)
            self.rows.append((p, b, s))
            if p["folder"] == (focus or last): b.focus_set()
        if not L: self.add.focus_set()
        self.list.update_idletasks(); h = self.list.winfo_reqheight() if L else 1; top = self.px(400); self.long = h > top
        self.canvas.itemconfigure(self.item, width=self.px(490)); self.canvas.configure(height=min(h, top), scrollregion=(0, 0, self.px(490), h))
        self.bar.pack(side="right", fill="y") if self.long else self.bar.pack_forget()
        self.status()

    def status(self):
        for p, b, s in self.rows: s.configure(text="open now" if is_open(p) else "")

    def watch(self):
        self.status(); self.root.after(1000, self.watch)
        if self.found and not self.shown: self.offer()

    def look(self):                                            # on the side: nobody waits for it, and without an answer everything works as always
        try: self.found = newer()
        except Exception: self.found = None

    def offer(self):
        self.shown, m, t = True, self.found, self.tk; news = " ".join(str(m.get("news") or "").split())[:200]
        self.up = self.button(self.news, "Update now", self.on_update, main=True); self.up.pack(side="right", padx=self.px(8), pady=self.px(8))
        t.Label(self.news, text="Version %d is ready.%s" % (m["version"], " " + news if news else ""), bg="#24543a", fg=self.TEXT, font=("Segoe UI", 10), anchor="w", justify="left", wraplength=self.px(330)).pack(side="left", padx=self.px(12), pady=self.px(8))
        self.news.pack(fill="x", pady=(0, self.px(12)), before=self.hold)

    def on_update(self):
        self.up.configure(state="disabled", text="Updating..."); self.root.update_idletasks()
        try: update(self.found)
        except Exception as e:
            self.up.configure(state="normal", text="Update now"); return self.say(str(e) if type(e) is ValueError else "The update could not be fetched. Check the internet connection and try again.")
        self.root.destroy(); subprocess.Popen([sys.executable, os.path.abspath(__file__)])                     # the new version starts with this same window

    def say(self, t): self.note.configure(text=t)
    def ask(self, title, text, start=""):
        from tkinter import simpledialog
        return simpledialog.askstring(title, text, initialvalue=start, parent=self.root)

    def sure(self, title, text):
        from tkinter import messagebox
        return messagebox.askyesno(title, text, icon="warning", default="no", parent=self.root)

    def on_pick(self, p):
        if is_open(p): self.status(); return self.say("%s's window is open already. Look for it on the taskbar." % p["name"])
        self.picked = p; self.root.destroy()

    def on_add(self):
        name = self.ask("Add a person", "Name to show in the list:")
        if name is None: return
        try: p = add_person(name)
        except ValueError as e: return self.say(str(e))
        self.on_pick(p)

    def on_rename(self, p):
        name = self.ask("Rename", "New name for %s:" % p["name"], p["name"])
        if name is None: return
        try: change_person(p, name=check_name(name, p["folder"])); self.say("")
        except ValueError as e: self.say(str(e))
        self.draw(p["folder"])

    def on_remove(self, p):
        if is_open(p): self.status(); return self.say("Close %s's window first." % p["name"])
        if not self.sure("Remove " + p["name"], "Remove %s from this list?\n\nThis signs them out on this PC and deletes their marks and countdowns here. It can't be undone. Their There account stays as it is." % p["name"]): return
        try: remove_person(p); self.say("")
        except (ValueError, OSError) as e: self.say(str(e) if isinstance(e, ValueError) else "Some files are still in use. Wait a moment and try again.")
        self.draw()

    def run(self): self.root.mainloop(); return self.picked


# ---------------------------------------------------------------- one person's window
def browser():
    pf, pf86, loc = (os.environ.get(k, "") for k in ("ProgramFiles", "ProgramFiles(x86)", "LocalAppData"))
    for p in [os.path.join(d, r"Google\Chrome\Application\chrome.exe") for d in (pf, pf86, loc)] + [os.path.join(d, r"Microsoft\Edge\Application\msedge.exe") for d in (pf86, pf)]:
        if os.path.isfile(p): return p
    stop("Neither Chrome nor Edge was found on this PC.")


def run(who):
    try: import websocket
    except ImportError: stop("A part is missing. Open PowerShell, run this once, then start There Trial again:\n\npython -m pip install websocket-client")
    PROFILE, name = profile(who), who["name"]; port_file = os.path.join(PROFILE, "DevToolsActivePort"); os.makedirs(PROFILE, exist_ok=True)
    if is_open(who): stop("%s's window is open already. Look for it on the taskbar." % name)
    change_person(who, last=time.time())
    try:
        if os.path.exists(port_file): os.remove(port_file)
    except OSError: stop("%s's window is open already. Look for it on the taskbar." % name)
    args = [browser(), "--app=" + HOME, "--user-data-dir=" + PROFILE, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--window-size=1180,860"]
    p = subprocess.Popen(args + (["--headless=new"] if TEST else []), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    lines = []; t0 = time.time()
    while len(lines) < 2:
        if p.poll() is not None: stop("%s's window is open already. Look for it on the taskbar." % name)
        if time.time() - t0 > 40: stop("The browser window did not start properly. Close it and try again.")
        time.sleep(.1)
        try: lines = open(port_file).read().split()
        except OSError: pass
    ws = websocket.create_connection("ws://127.0.0.1:%s%s" % (lines[0], lines[1]), suppress_origin=True, timeout=None)
    panel = ("window.__thereTrialTest = true;\n" if TEST else "") + "window.__thereTrialUser = %s; window.__thereTrialVersion = %d;\n" % (json.dumps(name), VERSION) + open(os.path.join(HERE, "panel.js"), encoding="utf-8").read(); n = 0; asked = 0

    def send(method, session=None, **params):
        nonlocal n; n += 1; m = {"id": n, "method": method, "params": params}
        if session: m["sessionId"] = session
        ws.send(json.dumps(m)); return n
    send("Target.setAutoAttach", autoAttach=True, waitForDebuggerOnStart=True, flatten=True)
    pages = set()
    try:
        while True:                                            # every page of this window gets the panel; it shows itself only on There's review pages
            m = json.loads(ws.recv())
            if m.get("method") == "Target.detachedFromTarget" and m["params"]["sessionId"] in pages:
                pages.discard(m["params"]["sessionId"])
                if not pages: send("Browser.close"); break     # the last window was closed: leave nothing running
            if m.get("method") == "Runtime.bindingCalled" and m["params"]["name"] == "thereTrialUsers" and time.time() - asked > 2:
                asked = time.time(); subprocess.Popen([sys.executable, os.path.abspath(__file__)], env={k: v for k, v in os.environ.items() if k != "THERE_TRIAL_WHO"})     # "Switch or add user": the first window again, this one stays
            if m.get("method") != "Target.attachedToTarget":
                if TEST: print(json.dumps(m)[:300], flush=True)
                continue
            s, kind = m["params"]["sessionId"], m["params"]["targetInfo"]["type"]
            if kind == "page":
                pages.add(s); send("Page.enable", s); send("Runtime.enable", s); send("Runtime.addBinding", s, name="thereTrialUsers"); send("Page.addScriptToEvaluateOnNewDocument", s, source=panel); send("Runtime.runIfWaitingForDebugger", s)
                send("Runtime.evaluate", s, expression=panel)  # the page that was open already
            else: send("Runtime.runIfWaitingForDebugger", s)
    except (websocket.WebSocketException, OSError): pass       # the window was closed


def main():
    if TEST and not os.environ.get("THERE_TRIAL_WHO"): print("CHOOSER", flush=True); return      # the offline test looks at the chooser on its own
    who = next(p for p in people() if p["name"] == os.environ["THERE_TRIAL_WHO"]) if TEST else Chooser().run()
    if who: run(who)


if __name__ == "__main__": main()
