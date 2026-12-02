"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type DragEvent } from "react";
import {
  ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, CircleHelp, ClipboardPaste, Clock3,
  FileSearch, FileText, LayoutGrid, LockKeyhole, LogOut, Moon, Plus, Search, Settings2,
  ShieldCheck, Sparkles, Sun, UploadCloud, UserRound,
} from "lucide-react";
import { AuthForm, Modal, SubmitForm, type Draft } from "./forms";
import {
  api, ApiError, dateLabel, message, pending, type Capabilities, type Document,
  type DocumentList, type Profile,
} from "./lib/api";
import { useLocale } from "./lib/locale";
import { ResultView } from "./result";

type View = "home" | "history" | "settings" | "detail";

function Brand() {
  return <div className="brand"><Image src="/shield.svg" alt="" width={38} height={38}/>
    <div><strong>LexShield <span>AI</span></strong><small>NYX PROJECT R</small></div></div>;
}

function Hero({onNew}: {onNew: () => void}) {
  const { locale, t } = useLocale();
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-content">
      <div className="hero-kicker"><Sparkles size={14}/> KNOW BEFORE YOU SIGN.</div>
      <h2 id="hero-title">{t("heroLead")}<br/>{locale === "pt-BR" && "de "}<em>{t("heroAction")}</em></h2>
      <p>{t("heroDescription")}</p>
      <button className="button primary" onClick={onNew}><FileSearch size={18}/> {t("analyzeDocument")} <ArrowRight size={16}/></button>
    </div>
    <div className="hero-art" aria-hidden="true">
      <div className="art-grid"/><div className="orbit orbit-outer"/><div className="orbit orbit-inner"/>
      <span className="art-spark spark-one">✧</span><span className="art-spark spark-two">✦</span>
      <span className="art-spark spark-three">✧</span><span className="art-spark spark-four">✦</span>
      <div className="art-document art-document-back"/>
      <div className="art-document art-document-face">
        <div className="art-fold"/><FileText size={24} strokeWidth={1.4}/>
        <i/><i/><i/><i/>
      </div>
      <div className="art-shield"><ShieldCheck size={37} strokeWidth={1.65}/></div>
    </div>
  </section>;
}

function DocumentRows({docs, onOpen}: {docs: Document[]; onOpen: (doc: Document) => void}) {
  const { locale, t } = useLocale();
  return <ul className="document-rows">{docs.map(doc => <li key={doc.id}>
    <button onClick={() => onOpen(doc)} className="document-row">
      <span className="tile-icon"><FileText size={19}/></span>
      <span className="row-title"><strong>{doc.title}</strong><small>{dateLabel(doc.created_at, locale)}
        {doc.expires_at && ` · ${t("temporary")}`}</small></span>
      <span className="badge">{t(doc.stage)}</span><ChevronRight size={18} className="muted"/>
    </button>
  </li>)}</ul>;
}

export default function Workspace() {
  const { locale, setLocale, t } = useLocale();
  const [user, setUser] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("home");
  const [origin, setOrigin] = useState<"home" | "history">("history");
  const [docs, setDocs] = useState<Document[]>([]);
  const [active, setActive] = useState<Document | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [auth, setAuth] = useState(false);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [light, setLight] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const uploadRef = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const loadedOnce = useRef(false);
  const activeId = active?.id;
  const isPending = active ? pending(active) : false;

  useEffect(() => {
    // Synchronize a browser-only preference after the server-rendered page hydrates.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLight(localStorage.getItem("lex-theme") === "light");
    api<Profile>("/me").then(setUser).catch(error => {
      if (!(error instanceof ApiError && error.status === 401)) setErr(message(error));
    }).finally(() => setReady(true));
    api<Capabilities>("/capabilities").then(setCapabilities).catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
  }, [light]);

  useEffect(() => {
    if (loadedOnce.current) heading.current?.focus({preventScroll: true});
    loadedOnce.current = true;
  }, [view]);

  useEffect(() => {
    if (!user || (view !== "home" && view !== "history")) return;
    let cancelled = false;
    const page = view === "history" ? offset : 0;
    const search = view === "history" ? query : "";
    const run = () => api<DocumentList>(`/documents?offset=${page}&q=${encodeURIComponent(search)}`)
      .then(response => {
        if (!cancelled) { setDocs(response.items); setMore(response.has_more); }
      }).catch(error => { if (!cancelled) setErr(message(error)); });
    const initial = window.setTimeout(run, 150);
    const timer = window.setInterval(run, 3500);
    return () => { cancelled = true; window.clearTimeout(initial); window.clearInterval(timer); };
  }, [user, view, offset, query, revision]);

  useEffect(() => {
    if (view !== "detail" || !activeId || !isPending) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      api<Document>(`/documents/${activeId}`).then(doc => {
        if (!cancelled) setActive(doc);
      }).catch(error => {
        if (cancelled) return;
        setErr(message(error));
        if (error instanceof ApiError && [401, 404].includes(error.status)) {
          setView("history"); setActive(null);
          if (error.status === 401) {setUser(null); setDocs([]);}
        }
      });
    }, 1200);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [view, activeId, isPending]);

  function go(next: View) {
    setErr(""); setNotice(""); setView(next); setAccountMenu(false);
    if (next !== "detail") setActive(null);
    if (next === "history") { setOffset(0); setQuery(""); }
  }

  function openDoc(doc: Document) {
    setOrigin(view === "home" ? "home" : "history");
    setActive(doc);
    setView("detail");
    setErr("");
    setNotice("");
  }

  function start(next: Draft) {
    setDraft(next);
    if (!user) setAuth(true);
  }

  function drop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) start({kind: "file", file});
  }

  async function logout() {
    try {
      await api("/auth/logout", "POST");
      setUser(null); setDocs([]); setDraft(null); go("home");
    } catch (error) { setErr(message(error)); }
  }

  async function deleteDoc() {
    if (!active) return;
    setDeleting(true);
    setErr("");
    try {
      await api(`/documents/${active.id}`, "DELETE");
      setDocs(current => current.filter(doc => doc.id !== active.id));
      setDeleteOpen(false);
      go("history");
      setNotice(t("deleted"));
    } catch (error) { setErr(message(error)); setDeleteOpen(false); }
    finally { setDeleting(false); }
  }

  async function cancelDoc() {
    if (!active) return;
    try {
      await api(`/documents/${active.id}/cancel`, "POST");
      setActive({...active, stage: "cancelled"});
    } catch (error) { setErr(message(error)); }
  }

  function theme(next: boolean) {
    setLight(next);
    localStorage.setItem("lex-theme", next ? "light" : "dark");
  }

  return <div className="shell">
    <a className="skip-link" href="#workspace-main">{t("skipToContent")}</a>
    <aside className="sidebar">
      <button className="brand-button" onClick={() => go("home")} aria-label={t("brandHome")}><Brand/></button>
      <nav aria-label={t("navigation")} className="navigation">
        <div className="nav-group">
          <p>{t("workspaceLabel")}</p>
          <button aria-current={view === "home" ? "page" : undefined} onClick={() => go("home")}><LayoutGrid size={18}/> <span>{t("overview")}</span></button>
          <button onClick={() => start({kind:"file"})}><FileSearch size={18}/> <span>{t("newAnalysis")}</span></button>
          <button aria-current={view === "history" || view === "detail" ? "page" : undefined}
                  onClick={() => go("history")}><Clock3 size={18}/> <span>{t("history")}</span></button>
        </div>
        <div className="nav-group nav-tools">
          <p>{t("preferences")}</p>
          <button aria-current={view === "settings" ? "page" : undefined} onClick={() => go("settings")}><Settings2 size={18}/> <span>{t("settings")}</span></button>
          <button onClick={() => setHelp(true)}><CircleHelp size={18}/> <span>{t("help")}</span></button>
        </div>
      </nav>
      <div className="sidebar-bottom">
        <div className="privacy-note"><span className="privacy-icon"><LockKeyhole size={15}/></span>
          <div><strong>{t("privateArea")}</strong><small>{t("privateDescription")}</small></div></div>
        <div className="sidebar-footer">LexShield AI <span>v0.1.0</span></div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumbs"><span>{t("workspace")}</span><ChevronRight size={15}/>
          <strong>{view === "home" ? t("overview") : view === "settings" ? t("settings") : view === "detail" ? t("result") : t("history")}</strong></div>
        <div className="mobile-brand"><Brand/></div>
        <div className="top-actions">
          <button className="icon-button theme-toggle" aria-label={light ? t("useDarkTheme") : t("useLightTheme")}
                  onClick={() => theme(!light)}>{light ? <Moon size={18}/> : <Sun size={18}/>}</button>
          <span className="top-divider"/>
          {user ? <div className="account">
            <button className="account-trigger" aria-expanded={accountMenu} onClick={() => setAccountMenu(!accountMenu)}>
              <span className="avatar">{Array.from(user.name)[0]?.toUpperCase()}</span>
              <span className="account-name">{user.name}</span><ChevronDown size={15}/>
            </button>
            {accountMenu && <div className="account-panel">
              <strong>{user.name}</strong><small>{user.email}</small>
              <button className="text-button" onClick={logout}><LogOut size={17}/> {t("signOut")}</button>
            </div>}
          </div> : <button className="button secondary sign-in" disabled={!ready} onClick={() => setAuth(true)}><UserRound size={16}/> {t("signIn")}</button>}
        </div>
      </header>
      <main id="workspace-main" className="main">
        <div ref={heading} tabIndex={-1} className="view-anchor"/>
        {err && <div className="banner error" role="alert">{err}</div>}
        {notice && <div className="banner notice" role="status">{notice}</div>}
        {view === "home" && <>
          <div className="page-heading">
            <div><h1>{t("overview")}</h1><p className="muted">{user ? t("greeting", {name: user.name.split(" ")[0]}) : t("workspaceDescription")}</p></div>
            <button className="button secondary heading-action" onClick={() => start({kind:"file"})}><Plus size={18}/> {t("newAnalysis")}</button>
          </div>
          <Hero onNew={() => {
            uploadRef.current?.focus();
            uploadRef.current?.scrollIntoView({block: "nearest"});
          }}/>
          <section className="import-section" aria-labelledby="import-title">
            <h2 id="import-title">{t("newAnalysis")}</h2>
            <p className="muted section-description">{t("chooseInput")}</p>
            <div className="import-grid">
              <button ref={uploadRef} className={dragging ? "import-card upload-card dragging" : "import-card upload-card"}
                      onDragOver={event => { event.preventDefault(); setDragging(true); }}
                      onDragLeave={() => setDragging(false)} onDrop={drop} onClick={() => start({kind:"file"})}>
                <span className="tile-icon"><UploadCloud size={22}/></span>
                <span className="import-copy"><strong>{t("importFile")}</strong><span>{t("dropFile")}</span>
                  <small>{t("fileLimit", {size: capabilities?.max_upload_mb ?? 25})}</small></span>
                <ArrowUpRight className="import-arrow" size={18}/>
              </button>
              <button className="import-card" onClick={() => start({kind:"text"})}>
                <span className="tile-icon"><ClipboardPaste size={21}/></span>
                <span className="import-copy"><strong>{t("pasteText")}</strong><span>{t("pasteDescription")}</span>
                  <small>{t("textLimit")}</small></span>
                <ArrowUpRight className="import-arrow" size={18}/>
              </button>
            </div>
          </section>
          <section className="recent" aria-labelledby="recent-title">
            <div className="section-heading"><h2 id="recent-title">{t("recentAnalyses")}</h2>
              <button className="text-button" onClick={() => go("history")}>{t("viewHistory")} <ChevronRight size={16}/></button></div>
            <div className="panel">{docs.length ? <DocumentRows docs={docs.slice(0, 4)} onOpen={openDoc}/> :
              <div className="empty-state"><span className="empty-icon"><FileText size={23}/></span>
                <strong>{t("noRecent")}</strong>
                <span>{user ? t("recentEmpty") : t("signInFirst")}</span></div>}</div>
          </section>
        </>}
        {view === "history" && <>
          <div className="page-heading">
            <div><h1>{t("history")}</h1><p className="muted">{t("historyDescription")}</p></div>
            <button className="button primary" onClick={() => start({kind:"file"})}><Plus size={17}/> {t("newAnalysis")}</button>
          </div>
          {user && <label className="search"><Search size={18}/><input value={query} aria-label={t("searchTitle")}
            placeholder={t("searchTitle")} maxLength={160} onChange={e => {setQuery(e.target.value); setOffset(0);}}/></label>}
          <section className="panel">{user && docs.length ? <DocumentRows docs={docs} onOpen={openDoc}/> :
            <div className="empty-state"><span className="empty-icon"><Clock3 size={24}/></span>
              <strong>{query ? t("noDocuments") : t("noAnalyses")}</strong>
              {!user && <button className="text-button" onClick={() => setAuth(true)}>{t("signInAccount")} <ArrowRight size={17}/></button>}
            </div>}</section>
          {user && (offset > 0 || more) && <div className="pagination">
            <button className="button secondary" disabled={!offset} onClick={() => setOffset(offset - 15)}>{t("previous")}</button>
            <button className="button secondary" disabled={!more} onClick={() => setOffset(offset + 15)}>{t("next")}</button>
          </div>}
        </>}
        {view === "settings" && <>
          <div className="page-heading"><div><h1>{t("settings")}</h1><p className="muted">{t("settingsDescription")}</p></div></div>
          <section className="panel settings-panel"><h2>{t("appearance")}</h2>
            <p className="muted">{t("themeDescription")}</p>
            <div className="settings-actions"><button aria-pressed={!light} className="button secondary" onClick={() => theme(false)}><Moon size={17}/> {t("dark")}</button>
              <button aria-pressed={light} className="button secondary" onClick={() => theme(true)}><Sun size={17}/> {t("light")}</button></div></section>
          <section className="panel settings-panel">
            <h2><label htmlFor="interface-language">{t("interfaceLanguage")}</label></h2>
            <p id="interface-language-description" className="muted">{t("interfaceLanguageDescription")}</p>
            <select id="interface-language" aria-describedby="interface-language-description"
                    value={locale} onChange={event => {
                      setLocale(event.target.value === "en" ? "en" : "pt-BR");
                      setDocs([]);
                      setErr("");
                      setNotice("");
                    }}>
              <option value="pt-BR" lang="pt-BR">Português (Brasil)</option>
              <option value="en" lang="en">English</option>
            </select>
          </section>
          <section className="panel settings-panel"><h2>{t("account")}</h2>
            {user ? <><p>{user.name} · {user.email}</p><button className="button secondary" onClick={logout}><LogOut size={17}/> {t("signOutShort")}</button></> :
              <button className="button primary" onClick={() => setAuth(true)}>{t("signIn")}</button>}</section>
        </>}
        {view === "detail" && active && <ResultView key={active.id} doc={active} onBack={() => {
          go(origin); setRevision(value => value + 1);
        }} onDelete={() => setDeleteOpen(true)} onCancel={cancelDoc}/>}
        <footer className="main-footer"><span>LexShield AI · Nyx Project R</span>
          <button className="text-button" onClick={() => setHelp(true)}><ShieldCheck size={15}/> {t("privacy")}</button></footer>
      </main>
    </div>
    {auth && <AuthForm onClose={() => {setAuth(false); setDraft(null);}}
                       onSuccess={profile => {setUser(profile); setAuth(false); setErr("");}}/>}
    {!auth && draft && user && <SubmitForm draft={draft} capabilities={capabilities}
      onClose={() => setDraft(null)} onSuccess={doc => {setDraft(null); openDoc(doc);}}/>}
    {deleteOpen && active && <Modal title={t("deleteConfirm")} description={t("deleteDescription")}
                                   onClose={() => {if (!deleting) setDeleteOpen(false);}}>
      <div className="settings-actions"><button className="button secondary" disabled={deleting} onClick={() => setDeleteOpen(false)}>{t("back")}</button>
        <button className="button danger" disabled={deleting} onClick={deleteDoc}>{deleting ? t("deleting") : t("deleteDocument")}</button></div>
    </Modal>}
    {help && <Modal title={t("privacy")} onClose={() => setHelp(false)}>
      <div className="help-copy muted">
        <p>{t("retentionHelp", {hours: capabilities?.temp_hours ?? 24})}</p>
        <p>{t("localScreening")}</p>
        <p>{t("helpEvidence")}</p>
      </div>
    </Modal>}
  </div>;
}
