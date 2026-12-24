"""There Trial: opens There's "Product Submission Review" list in its own window, with buttons that put trial (review) copies in your
There inventory, so nobody has to open 30 tabs. Start it with "There Trial.exe",
which brings its own Python (the folder "python"), or, with a Python of your own, with "Start There Trial.bat".

How it works: a small window asks who is using it. Everyone in that list has their own browser profile (the folders in people.json), so
everyone signs in on There's own page with their own account, and lists, marks and countdowns stay apart. Then it starts Chrome (or Edge)
as a plain window with that profile, and panel.js is shown over the review list. This program never sees or stores a password.
Several people can have their window open at the same time. It only listens on this PC, and it ends when the window is closed.
"""
import contextlib, ctypes, hashlib, json, math, msvcrt, os, re, shutil, struct, subprocess, sys, threading, time, urllib.parse, urllib.request, zlib

VERSION = 7                                                    # "Make an update" counts this up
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


# ---------------------------------------------------------------- drawing: Tk itself only draws jagged shapes, so round ones are made here as small pictures
def rgb(c): return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def png(w, h, row):
    """row(y) gives one line of w pixels, 4 bytes each (red, green, blue, how solid)."""
    def part(kind, data): return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + part(b"IDAT", zlib.compress(b"".join(b"\0" + row(y) for y in range(h)))) + part(b"IEND", b"")


def rounded(w, h, r, fill, edge=None, line=1):
    fill, edge, seen = rgb(fill), rgb(edge or fill), {}
    def row(y):
        y = min(y, h - 1 - y, math.ceil(r + line) + 1)         # further in, all lines are the same
        if y not in seen:
            out = bytearray(); py = h / 2 - y - .5 - (h / 2 - r)
            for x in range(w):
                px = abs(x + .5 - w / 2) - (w / 2 - r); d = math.hypot(max(px, 0), max(py, 0)) + min(max(px, py), 0) - r; t = min(max(.5 + d + line, 0), 1) if edge != fill else 0
                out += bytes([round(a + (b - a) * t) for a, b in zip(fill, edge)] + [round(255 * min(max(.5 - d, 0), 1))])
            seen[y] = bytes(out)
        return seen[y]
    return png(w, h, row)


def mark(n):
    """The program's own sign, a box (an item to try), n pixels wide. panel.js has the same one."""
    faces = [(rgb(c), [(px * n / 32, py * n / 32) for px, py in p]) for c, p in (("#ffd08a", [(16, 2.5), (28.5, 9.2), (16, 16), (3.5, 9.2)]), ("#f0a43a", [(3.5, 9.2), (16, 16), (16, 29.5), (3.5, 22.8)]), ("#b56c16", [(28.5, 9.2), (28.5, 22.8), (16, 29.5), (16, 16)]))]
    def row(y):
        out = bytearray()
        for x in range(n):
            part = []
            for c, p in faces:
                d = max(((y + .5 - ay) * -(bx - ax) + (x + .5 - ax) * (by - ay)) / math.hypot(bx - ax, by - ay) for (ax, ay), (bx, by) in zip(p, p[1:] + p[:1])); part.append((min(max(.5 - d, 0), 1), c))
            s = sum(a for a, _ in part); out += bytes([round(sum(a * c[k] for a, c in part) / s) if s else 0 for k in range(3)] + [round(255 * min(s, 1))])
        return bytes(out)
    return png(n, n, row)


def desktop_icon(where=None):
    """Puts a "There Trial" icon on the desktop, so nobody has to look for the file that starts it."""
    pics = [(n, mark(n)) for n in (16, 24, 32, 48, 64, 128)]; at = 6 + 16 * len(pics); head = struct.pack("<HHH", 0, 1, len(pics)); ico = os.path.join(HERE, "There Trial.ico")
    for n, d in pics: head += struct.pack("<BBBBHHII", n, n, 0, 0, 1, 32, len(d), at); at += len(d)
    with open(ico, "wb") as f: f.write(head + b"".join(d for _, d in pics))
    exe, args = os.path.join(HERE, "There Trial.exe"), ""
    if not os.path.isfile(exe) or not os.path.isfile(os.path.join(HERE, "python", "pythonw.exe")):                    # the older kind, with a Python of its own on the PC
        exe, args = os.path.join(os.path.dirname(sys.executable), "pythonw.exe"), '"%s"' % os.path.abspath(__file__); exe = exe if os.path.isfile(exe) else sys.executable
    code = "$d = $env:TT_WHERE; if (-not $d) { $d = [Environment]::GetFolderPath('Desktop') }; $s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'There Trial.lnk')); $s.TargetPath = $env:TT_EXE; $s.Arguments = [string]$env:TT_ARGS; $s.WorkingDirectory = $env:TT_HERE; $s.IconLocation = $env:TT_ICO; $s.Description = 'There Trial'; $s.Save()"
    r = subprocess.run([os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), r"System32\WindowsPowerShell\v1.0\powershell.exe"), "-NoProfile", "-NonInteractive", "-Command", code], env=dict(os.environ, TT_WHERE=where or "", TT_EXE=exe, TT_ARGS=args, TT_HERE=HERE, TT_ICO=ico), capture_output=True, stdin=subprocess.DEVNULL, creationflags=0x08000000, timeout=30)
    if r.returncode or r.stderr.strip(): raise ValueError("The desktop icon could not be made.")


# ---------------------------------------------------------------- the window that asks who it is
class Chooser:
    BG, CARD, HOVER, EDGE, FIELD, TEXT, SOFT, GOLD, OK, BAD = "#1b1d1f", "#272b2e", "#30353a", "#4a5258", "#141618", "#eceff1", "#a5afb5", "#f0a43a", "#7ed6a0", "#ff9d8b"
    KINDS = {"main": (GOLD, "#ffb851", "#1f1504"), "plain": ("#30353a", "#3b4147", TEXT), "danger": ("#b5432f", "#cc5340", "#ffffff")}      # colour, colour under the mouse, text
    FACES = ["#4d7c8a", "#8a5a83", "#5f7d4f", "#a0653a", "#4f6aa8", "#9a4f5c"]
    WIDE = 452

    def __init__(self):
        import tkinter as tk; from tkinter import font, ttk
        try: ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except (AttributeError, OSError): pass
        try: ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("ThereTrial")                       # its own icon on the taskbar, not Python's
        except (AttributeError, OSError): pass
        self.tk, self.picked, self.pics, self.found, self.shown, self.news_state = tk, None, {}, None, False, "Checking for updates..." if update_source() else ""
        r = self.root = tk.Tk(); r.withdraw(); r.title("There Trial v%d" % VERSION); r.configure(bg=self.BG); r.resizable(False, False); self.k = r.winfo_fpixels("1i") / 96; px = self.px
        self.font = lambda size, bold=False: font.Font(root=r, family="Segoe UI Semibold" if bold else "Segoe UI", size=size); self.fonts = {n: self.font(*a) for n, a in dict(title=(15, True), name=(11, True), text=(10,), small=(9,), button=(10,), strong=(10, True)).items()}
        self.icons = [tk.PhotoImage(master=r, data=mark(n)) for n in (16, 24, 32, 48, 64)]; r.iconphoto(True, *reversed(self.icons))
        box = tk.Frame(r, bg=self.BG); box.pack(fill="both", expand=True, padx=px(24), pady=(px(20), px(14)))
        top = tk.Frame(box, bg=self.BG); top.pack(fill="x", pady=(0, px(16))); tk.Label(top, image=self.pic("mark", lambda: mark(px(40))), bg=self.BG, bd=0).pack(side="left", padx=(0, px(12)))
        tk.Label(top, text="There Trial", bg=self.BG, fg=self.TEXT, font=self.fonts["title"], anchor="w", bd=0, pady=0).pack(fill="x"); tk.Label(top, text="Choose who is using it. Everyone signs in with their own account.", bg=self.BG, fg=self.SOFT, font=self.fonts["text"], anchor="w", bd=0, pady=0).pack(fill="x")
        self.news = tk.Canvas(box, bg=self.BG, highlightthickness=0, width=px(self.WIDE))                      # the line about an update, only when there is one
        self.hold = tk.Frame(box, bg=self.BG); self.hold.pack(fill="x")
        style = ttk.Style(r); style.theme_use("clam"); style.layout("T.Vertical.TScrollbar", [("Vertical.Scrollbar.trough", {"sticky": "ns", "children": [("Vertical.Scrollbar.thumb", {"expand": "1", "sticky": "nswe"})]})])
        style.configure("T.Vertical.TScrollbar", troughcolor=self.BG, background=self.EDGE, bordercolor=self.BG, lightcolor=self.EDGE, darkcolor=self.EDGE, gripcount=0, width=px(8)); style.map("T.Vertical.TScrollbar", background=[("active", "#69737a")])
        self.canvas = tk.Canvas(self.hold, bg=self.BG, highlightthickness=0, width=px(self.WIDE)); self.bar = ttk.Scrollbar(self.hold, style="T.Vertical.TScrollbar", command=self.canvas.yview); self.canvas.configure(yscrollcommand=self.bar.set)
        self.canvas.pack(side="left", fill="both", expand=True); self.list = tk.Frame(self.canvas, bg=self.BG); self.item = self.canvas.create_window(0, 0, window=self.list, anchor="nw")
        self.add = self.button(box, "Add a person", self.on_add, wide=self.WIDE); self.add.pack(pady=(px(8), 0))
        self.note = tk.Label(box, text="", bg=self.BG, fg=self.BAD, font=self.fonts["text"], anchor="w", justify="left", wraplength=px(self.WIDE))
        self.foot = tk.Frame(box, bg=self.BG); self.foot.pack(fill="x", pady=(px(16), 0)); self.state = tk.Label(self.foot, bg=self.BG, fg=self.SOFT, font=self.fonts["small"], bd=0); self.state.pack(side="left")
        self.desk = self.press(tk.Label(self.foot, text="Add to desktop", bg=self.BG, fg="#8cc4e8", font=self.fonts["small"], bd=0, padx=px(4), pady=px(1), highlightthickness=1, highlightbackground=self.BG, highlightcolor=self.GOLD), self.on_desktop)
        self.desk.pack(side="right"); self.desk.bind("<Enter>", lambda e: self.desk.configure(fg="#b9def6")); self.desk.bind("<Leave>", lambda e: self.desk.configure(fg="#8cc4e8"))
        r.bind("<Escape>", lambda e: r.destroy()); r.bind("<MouseWheel>", lambda e: self.long and self.canvas.yview_scroll(-e.delta // 120, "units"))
        self.draw(); self.tell_state(); r.update_idletasks(); r.geometry("+%d+%d" % ((r.winfo_screenwidth() - r.winfo_reqwidth()) // 2, max(20, (r.winfo_screenheight() - r.winfo_reqheight()) // 3))); self.dark(r); r.deiconify()
        r.attributes("-topmost", True); r.after(400, lambda: r.attributes("-topmost", False)); r.after(100, r.focus_force); r.after(300, self.watch); threading.Thread(target=self.look, daemon=True).start()

    # ---- pieces
    def px(self, n): return round(n * self.k)

    def pic(self, key, make):                                  # every picture is made once and kept: Tk forgets pictures nobody holds
        if key not in self.pics: self.pics[key] = self.tk.PhotoImage(master=self.root, data=make())
        return self.pics[key]

    def plate(self, w, h, fill, edge=None, r=6, line=1):       # w and h in real pixels
        return self.pic((w, h, fill, edge, r, line), lambda: rounded(w, h, r * self.k, fill, edge, line * self.k))

    def dark(self, win):                                       # a title bar in the window's own colour (Windows 11), or at least a dark one (Windows 10)
        win.update_idletasks(); h = ctypes.windll.user32.GetParent(win.winfo_id()); c = rgb(self.BG)
        for what, v in ((20, 1), (35, c[0] | c[1] << 8 | c[2] << 16)):
            try: ctypes.windll.dwmapi.DwmSetWindowAttribute(h, what, ctypes.byref(ctypes.c_int(v)), 4)
            except (AttributeError, OSError): pass

    def press(self, w, do):                                    # makes a label work like a button; Tk's own buttons draw a dotted line around themselves
        def go():
            if str(w["state"]) != "disabled": do()
        w.invoke = go; w.configure(takefocus=1, cursor="hand2"); w.bind("<Button-1>", lambda e: w.focus_set()); w.bind("<ButtonRelease-1>", lambda e: 0 <= e.x < w.winfo_width() and 0 <= e.y < w.winfo_height() and go())
        for key in ("<Return>", "<space>"): w.bind(key, lambda e: (go(), "break")[1])
        return w

    def button(self, where, text, do, kind="plain", wide=None):
        fill, over, ink = self.KINDS[kind]; f = self.fonts["strong" if kind != "plain" else "button"]; w, h = self.px(wide) if wide else f.measure(text) + self.px(32), self.px(36); bg = where.cget("bg")
        a, b, c, d = self.plate(w, h, fill), self.plate(w, h, over), self.plate(w, h, fill, self.TEXT if kind == "main" else self.GOLD, line=2), self.plate(w, h, self.CARD)
        x = self.press(self.tk.Label(where, text=text, image=a, compound="center", bg=bg, fg=ink, disabledforeground=self.SOFT, font=f, bd=0, padx=0, pady=0), do)
        def show(over_it=None):
            if over_it is not None: x.over = over_it
            x.configure(image=d if str(x["state"]) == "disabled" else c if self.root.focus_get() is x else b if x.over else a)
        x.over, x.show = False, show
        for e, v in (("<Enter>", True), ("<Leave>", False), ("<FocusIn>", None), ("<FocusOut>", None)): x.bind(e, lambda _, v=v: show(v), add="+")
        return x

    def short(self, text, f, room):
        if f.measure(text) <= room: return text
        while text and f.measure(text + "\u2026") > room: text = text[:-1]
        return text.rstrip() + "\u2026"

    # ---- the list of people
    def draw(self, focus=None):
        for w in self.list.winfo_children(): w.destroy()
        L = people(); last = max(L, key=lambda p: p.get("last") or 0)["folder"] if L else None; self.rows = [Row(self, p) for p in L]
        for a in self.rows:
            if a.p["folder"] == (focus or last): a.c.focus_set()
        if not L: self.add.focus_set()
        self.list.update_idletasks(); h = self.list.winfo_reqheight() if L else 1; top = self.px(6 * 66); self.long = h > top
        self.canvas.itemconfigure(self.item, width=self.px(self.WIDE)); self.canvas.configure(height=min(h, top), scrollregion=(0, 0, self.px(self.WIDE), h))
        self.bar.pack(side="right", fill="y", padx=(self.px(6), 0)) if self.long else self.bar.pack_forget()
        self.status()

    def status(self):
        for a in self.rows: a.status()

    def tell_state(self): self.state.configure(text="Version %d%s" % (VERSION, "  \u00b7  " + self.news_state if self.news_state else ""))

    # ---- updates
    def watch(self):
        self.status(); self.tell_state(); self.root.after(1000, self.watch)
        if self.found and not self.shown: self.offer()

    def look(self):                                            # on the side: nobody waits for it, and without an answer everything works as always
        try: self.found = newer(); self.news_state = "Update available" if self.found else "Up to date" if update_source() else ""
        except Exception: self.found, self.news_state = None, "Couldn't check for updates"

    def offer(self):
        self.shown, m, c, px = True, self.found, self.news, self.px; news = " ".join(str(m.get("news") or "").split())[:200]; c.configure(bg=self.BG)
        self.up = self.button(c, "Update now", self.on_update, "main"); room = px(self.WIDE) - self.up.winfo_reqwidth() - px(46)
        t = c.create_text(px(16), px(12), text="Version %d is ready" % m["version"], fill=self.TEXT, font=self.fonts["strong"], anchor="nw", tags="t"); end = c.bbox(t)[3]
        if news: end = c.bbox(c.create_text(px(16), end + px(1), text=news, fill="#c3d6ca", font=self.fonts["small"], anchor="nw", width=room, tags="t"))[3]
        h = max(end + px(12), px(60)); c.create_image(0, 0, image=self.plate(px(self.WIDE), h, "#213529", "#35604a", 8), anchor="nw", tags="back"); c.tag_lower("back"); self.up.configure(bg="#213529")
        c.create_window(px(self.WIDE - 14), h // 2, window=self.up, anchor="e"); c.configure(height=h); c.pack(pady=(0, px(12)), before=self.hold)

    def on_update(self):
        self.up.configure(state="disabled", text="Updating..."); self.up.show(); self.root.update_idletasks()
        try: update(self.found)
        except Exception as e:
            self.up.configure(state="normal", text="Update now"); self.up.show(); return self.say(str(e) if type(e) is ValueError else "The update could not be fetched. Check the internet connection and try again.")
        self.root.destroy(); subprocess.Popen([sys.executable, os.path.abspath(__file__)])                     # the new version starts with this same window

    # ---- messages and questions
    def say(self, t, good=False):
        self.note.configure(text=t, fg=self.OK if good else self.BAD); self.note.pack(fill="x", pady=(self.px(10), 0), before=self.foot) if t else self.note.pack_forget()

    def dialog(self, title, text, ok, kind="main", start=None, check=None):
        """A question on top of this window. With start it asks for a text and gives that back; without, True or None. check(text) returns what is wrong with it, or nothing."""
        tk, px = self.tk, self.px; d = tk.Toplevel(self.root, bg=self.BG); d.withdraw(); d.title(title); d.resizable(False, False); d.transient(self.root); d.answer = None
        box = tk.Frame(d, bg=self.BG); box.pack(padx=px(22), pady=(px(18), px(18))); tk.Label(box, text=text, bg=self.BG, fg=self.TEXT, font=self.fonts["text"], anchor="w", justify="left", wraplength=px(360), bd=0).pack(fill="x")
        d.bad = tk.Label(box, text="", bg=self.BG, fg=self.BAD, font=self.fonts["small"], anchor="w", justify="left", wraplength=px(360), bd=0); d.entry = None
        if start is not None:
            f = tk.Frame(box, bg=self.FIELD, highlightthickness=max(1, px(1)), highlightbackground=self.EDGE); f.pack(fill="x", pady=(px(8), px(4))); e = d.entry = tk.Entry(f, bg=self.FIELD, fg=self.TEXT, insertbackground=self.TEXT, selectbackground="#4f6aa8", selectforeground="#ffffff", relief="flat", bd=0, font=self.fonts["name"], width=34)
            e.pack(fill="x", padx=px(10), pady=px(8)); e.insert(0, start); e.select_range(0, "end"); e.bind("<FocusIn>", lambda _: f.configure(highlightbackground=self.GOLD)); d.bad.pack(fill="x")
        def go():
            v = d.entry.get() if d.entry else True; wrong = check(v) if check else None
            if wrong: d.bad.configure(text=wrong); d.entry.focus_set(); return
            d.answer = v; d.destroy()
        b = tk.Frame(box, bg=self.BG); b.pack(fill="x", pady=(px(16), 0)); d.no = self.button(b, "Cancel", d.destroy); d.no.pack(side="right"); d.yes = self.button(b, ok, go, kind); d.yes.pack(side="right", padx=(0, px(8)))
        d.bind("<Escape>", lambda e: (d.destroy(), "break")[1])
        if d.entry: d.entry.bind("<Return>", lambda e: go())
        self.dark(d); r = self.root; d.geometry("+%d+%d" % (r.winfo_rootx() + (r.winfo_width() - d.winfo_reqwidth()) // 2, r.winfo_rooty() + px(70))); d.deiconify(); d.grab_set(); (d.entry or d.no).focus_set(); self.asking = d
        r.wait_window(d); self.asking = None; return d.answer

    @staticmethod
    def wrong(name, but=None):
        try: check_name(name, but)
        except ValueError as e: return str(e)

    # ---- what the buttons do
    def on_pick(self, p):
        if is_open(p): self.status(); return self.say("%s's window is open already. Look for it on the taskbar." % p["name"])
        self.picked = p; self.root.destroy()

    def on_add(self):
        name = self.dialog("Add a person", "Name to show in the list:", "Add", start="", check=self.wrong)
        if name is None: return
        try: p = add_person(name)
        except ValueError as e: return self.say(str(e))
        self.on_pick(p)

    def on_rename(self, p):
        name = self.dialog("Rename", "New name for %s:" % p["name"], "Rename", start=p["name"], check=lambda n: self.wrong(n, p["folder"]))
        if name is None: return
        try: change_person(p, name=check_name(name, p["folder"])); self.say("")
        except ValueError as e: self.say(str(e))
        self.draw(p["folder"])

    def on_remove(self, p):
        if is_open(p): self.status(); return self.say("Close %s's window first." % p["name"])
        if not self.dialog("Remove " + p["name"], "Remove %s from this list?\n\nThis signs them out on this PC and deletes their marks and countdowns here. It can't be undone. Their There account stays as it is." % p["name"], "Remove", "danger"): return
        try: remove_person(p); self.say("")
        except (ValueError, OSError) as e: self.say(str(e) if isinstance(e, ValueError) else "Some files are still in use. Wait a moment and try again.")
        self.draw()

    def on_desktop(self):
        try: desktop_icon()
        except (ValueError, OSError, subprocess.SubprocessError): return self.say("The desktop icon could not be made.")
        self.say("There Trial is on your desktop now.", good=True)

    def run(self): self.root.mainloop(); return self.picked


class Row:
    """One person in the list: a round sign with the initials, the name, when it was last used, and a menu behind the three dots (or the right mouse button)."""
    def __init__(self, win, p):
        self.win, self.p, self.over, tk, px = win, p, False, win.tk, win.px; self.w, self.h = px(win.WIDE), px(60); f = win.fonts; name = p["name"]
        c = self.c = tk.Canvas(win.list, bg=win.BG, width=self.w, height=self.h, highlightthickness=0, takefocus=1, cursor="hand2"); c.pack(pady=(0, px(6)))
        self.back = c.create_image(0, 0, anchor="nw"); n = px(36); colour = win.FACES[sum(map(ord, name)) % len(win.FACES)]; c.create_image(px(14), self.h // 2, image=win.plate(n, n, colour, r=18), anchor="w")
        c.create_text(px(14) + n // 2, self.h // 2, text="".join(w[0] for w in name.split()[:2]).upper(), fill="#ffffff", font=f["strong"]); self.label = c.create_text(px(64), self.h // 2 - px(9), text=win.short(name, f["name"], px(win.WIDE - 124)), fill=win.TEXT, font=f["name"], anchor="w")
        self.under = c.create_text(px(64), self.h // 2 + px(11), fill=win.SOFT, font=f["small"], anchor="w")
        self.menu = m = tk.Menu(c, tearoff=0, bg=win.HOVER, fg=win.TEXT, activebackground=win.EDGE, activeforeground="#ffffff", font=f["text"], bd=0, relief="flat", activeborderwidth=0)
        m.add_command(label="Open", command=self.invoke); m.add_separator(); m.add_command(label="Rename...", command=lambda: win.on_rename(p)); m.add_command(label="Remove...", command=lambda: win.on_remove(p))
        self.dots = d = win.press(tk.Label(c, text="\ue712", font=("Segoe MDL2 Assets", 11), fg=win.SOFT, bd=0, padx=px(9), pady=px(8), highlightthickness=1, highlightcolor=win.GOLD), lambda: m.tk_popup(d.winfo_rootx(), d.winfo_rooty() + d.winfo_height()))
        c.create_window(self.w - px(10), self.h // 2, window=d, anchor="e"); d.bind("<Enter>", lambda e: d.configure(fg=win.TEXT)); d.bind("<Leave>", lambda e: d.configure(fg=win.SOFT))
        for w in (c, d): w.bind("<Enter>", lambda e: self.paint(True), add="+"); w.bind("<Leave>", lambda e: self.paint(False), add="+"); w.bind("<Button-3>", lambda e: m.tk_popup(e.x_root, e.y_root))
        c.bind("<Button-1>", lambda e: c.focus_set()); c.bind("<ButtonRelease-1>", lambda e: 0 <= e.x < self.w and 0 <= e.y < self.h and self.invoke()); c.bind("<FocusIn>", lambda e: self.paint()); c.bind("<FocusOut>", lambda e: self.paint())
        c.bind("<Return>", lambda e: self.invoke()); c.bind("<space>", lambda e: self.invoke()); c.bind("<Down>", lambda e: self.go(1)); c.bind("<Up>", lambda e: self.go(-1)); self.paint()

    def paint(self, over=None):
        if over is not None: self.over = over
        w = self.win; fill = w.HOVER if self.over else w.CARD; self.marked = w.root.focus_get() is self.c
        self.c.itemconfigure(self.back, image=w.plate(self.w, self.h, fill, w.GOLD if self.marked else fill, 8, 2)); self.dots.configure(bg=fill, highlightbackground=fill)

    def status(self):
        p, t = self.p, self.p.get("last") or 0; days = (time.mktime(time.localtime()[:3] + (12, 0, 0, 0, 0, -1)) - time.mktime(time.localtime(t)[:3] + (12, 0, 0, 0, 0, -1))) / 86400 if t > 1e9 else None; opened = is_open(p)
        self.said = "Open now" if opened else ("Last used today" if days < .5 else "Last used yesterday" if days < 1.5 else time.strftime("Last used on %d %B", time.localtime(t)).replace(" 0", " ")) if days is not None else "Your sign-in from before" if p["folder"] == FIRST else "Not used yet"
        self.c.itemconfigure(self.under, text=self.said, fill=self.win.OK if opened else self.win.SOFT)

    def go(self, step):
        L = self.win.rows; i = L.index(self) + step
        if 0 <= i < len(L):
            L[i].c.focus_set()
            if self.win.long: self.win.canvas.yview_moveto(max(0, (L[i].c.winfo_y() - self.win.px(150)) / self.win.list.winfo_reqheight()))

    def invoke(self): self.win.on_pick(self.p)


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
    args = [browser(), "--app=" + HOME, "--user-data-dir=" + PROFILE, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--force-dark-mode", "--window-size=1240,860"]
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
            if m.get("method") == "Page.frameNavigated" and not m["params"]["frame"].get("parentId"): send("Runtime.evaluate", m["sessionId"], expression=panel)      # a window that was opened from another one starts as an empty page, and Chrome runs the panel only there; it knows by itself when it is there already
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
