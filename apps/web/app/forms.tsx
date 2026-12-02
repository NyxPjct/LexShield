"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, FileText, LoaderCircle, X } from "lucide-react";
import { useLocale } from "./lib/locale";
import { api, message, type Capabilities, type Document, type Options, type Profile } from "./lib/api";

export function Modal({title, description, onClose, children}: {
  title: string; description?: string; onClose: () => void; children: ReactNode;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return <dialog ref={dialog} className="modal" aria-labelledby="dialog-title"
                 onCancel={event => { event.preventDefault(); onClose(); }}>
    <button className="icon-button close-button" aria-label={t("close")} onClick={onClose}><X size={20}/></button>
    <h2 id="dialog-title">{title}</h2>
    {description && <p className="muted modal-description">{description}</p>}
    {children}
  </dialog>;
}

export function AuthForm({onClose, onSuccess}: {onClose: () => void; onSuccess: (user: Profile) => void}) {
  const { t } = useLocale();
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      onSuccess(await api<Profile>(register ? "/auth/register" : "/auth/login", "POST", values));
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title={register ? t("registerTitle") : t("signInTitle")}
                description={register ? t("registerDescription") : t("signInDescription")}
                onClose={onClose}>
    <form className="form" onSubmit={submit}>
      {register && <label>{t("name")}<input name="name" autoComplete="name" maxLength={80} required /></label>}
      <label>{t("email")}<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label>{t("password")}<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"}
                         minLength={register ? 12 : 1} maxLength={128} required />
        {register && <small>{t("passwordLimit")}</small>}</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy && <LoaderCircle className="spin" size={17}/>}
        {register ? t("register") : t("signIn")}</button>
    </form>
    <div className="auth-switch muted">{register ? t("alreadyRegistered") : t("firstVisit")}
      <button className="text-button" disabled={busy} onClick={() => {setRegister(!register); setError("");}}>
        {register ? t("signIn") : t("register")}</button>
    </div>
  </Modal>;
}

export type Draft = {kind: "text"} | {kind: "file"; file?: File};

export function SubmitForm({draft, capabilities, onClose, onSuccess}: {
  draft: Draft; capabilities: Capabilities | null; onClose: () => void; onSuccess: (document: Document) => void;
}) {
  const { t } = useLocale();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(draft.kind === "file" ? draft.file : undefined);
  const [title, setTitle] = useState((file?.name.replace(/\.[^.]+$/, "") || "").slice(0, 160));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const values = new FormData(event.currentTarget);
    const options = {
      title: String(values.get("title")).trim(), retain: values.has("retain"), use_ai: values.has("use_ai"),
      category: values.get("category") as Options["category"],
      jurisdiction: values.get("jurisdiction") as Options["jurisdiction"],
      language: values.get("language") as Options["language"],
    };
    try {
      if (draft.kind === "text") {
        onSuccess(await api<Document>("/documents/text", "POST", {...options, text: values.get("text")}));
      } else {
        if (!file) { setError(t("chooseFile")); return; }
        const data = new FormData();
        for (const [key, value] of Object.entries(options)) data.set(key, String(value));
        data.set("file", file);
        onSuccess(await api<Document>("/documents", "POST", data));
      }
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title={draft.kind === "text" ? t("analyzeText") : t("analyzeDocument")}
                description={t("submitPermission")}
                onClose={() => { if (!busy) onClose(); }}>
    <form className="form" onSubmit={submit}>
      {draft.kind === "file" && <label className="file-control"><FileText size={20}/>
        <span>{file?.name || t("selectFile")}</span>
        <input aria-label={t("documentFile")} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
               onChange={event => {
                 const next = event.target.files?.[0];
                 if (!title.trim() || title === file?.name.replace(/\.[^.]+$/, "").slice(0, 160)) {
                   setTitle((next?.name.replace(/\.[^.]+$/, "") || "").slice(0, 160));
                 }
                 setFile(next);
               }}/></label>}
      <label>{t("title")}<input name="title" maxLength={160} required
                          value={title} onChange={event => setTitle(event.target.value)} /></label>
      {draft.kind === "text" && <label>{t("documentText")}<textarea name="text" rows={6} maxLength={100000}
                                                                  placeholder={t("pasteClauses")} required /></label>}
      <div className="form-grid">
        <label>{t("documentType")}<select name="category"><option value="general">{t("general")}</option>
          <option value="rental">{t("rental")}</option><option value="service">{t("service")}</option>
          <option value="credit">{t("credit")}</option><option value="privacy">{t("dataPrivacy")}</option></select></label>
        <label>{t("jurisdiction")}<select name="jurisdiction"><option value="unknown">{t("unknown")}</option>
          <option value="BR">{t("brazil")}</option><option value="other">{t("outsideBrazil")}</option></select></label>
      </div>
      <label>Idioma do documento
        <select name="language">
          <option value="auto">{t("multilingual")}</option>
          <option value="pt">{t("portuguese")}</option>
          <option value="en">{t("english")}</option>
          <option value="es">{t("spanish")}</option>
          <option value="fr">{t("french")}</option>
          <option value="de">{t("german")}</option>
          <option value="it">{t("italian")}</option>
          <option value="other">{t("otherLanguage")}</option>
        </select>
      </label>
      <label className="check"><input type="checkbox" name="retain"/><span>{t("keepInHistory")}
        <small>{t("textExpired", {hours: capabilities?.temp_hours ?? 24})}</small></span></label>
      {capabilities?.ai_enabled ? <label className="check"><input type="checkbox" name="use_ai"/>
        <span>{t("useOpenAI")}<small>{t("openAIConsent")}</small></span></label>
        : <p className="muted mini">{t("rulesOnly")}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17}/> : <ArrowRight size={17}/>}
        {busy ? t("uploading") : t("startAnalysis")}</button>
    </form>
  </Modal>;
}
