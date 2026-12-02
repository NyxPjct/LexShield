"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, FileText, LoaderCircle, X } from "lucide-react";
import { api, message, type Capabilities, type Document, type Options, type Profile } from "./lib/api";

export function Modal({title, description, onClose, children}: {
  title: string; description?: string; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return <dialog ref={dialog} className="modal" aria-labelledby="dialog-title"
                 onCancel={event => { event.preventDefault(); onClose(); }}>
    <button className="icon-button close-button" aria-label="Fechar" onClick={onClose}><X size={20}/></button>
    <h2 id="dialog-title">{title}</h2>
    {description && <p className="muted modal-description">{description}</p>}
    {children}
  </dialog>;
}

export function AuthForm({onClose, onSuccess}: {onClose: () => void; onSuccess: (user: Profile) => void}) {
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

  return <Modal title={register ? "Crie sua conta" : "Entre no LexShield AI"}
                description={register ? "Tenha seu próprio espaço para analisar documentos." : "Acesse suas análises e continue de onde parou."}
                onClose={onClose}>
    <form className="form" onSubmit={submit}>
      {register && <label>Nome<input name="name" autoComplete="name" maxLength={80} required /></label>}
      <label>E-mail<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label>Senha<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"}
                         minLength={register ? 12 : 1} maxLength={128} required />
        {register && <small>Use pelo menos 12 caracteres.</small>}</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy && <LoaderCircle className="spin" size={17}/>}
        {register ? "Criar conta" : "Entrar"}</button>
    </form>
    <div className="auth-switch muted">{register ? "Já tem conta?" : "Primeira vez por aqui?"}
      <button className="text-button" disabled={busy} onClick={() => {setRegister(!register); setError("");}}>
        {register ? "Entrar" : "Criar conta"}</button>
    </div>
  </Modal>;
}

export type Draft = {kind: "text"} | {kind: "file"; file?: File};

export function SubmitForm({draft, capabilities, onClose, onSuccess}: {
  draft: Draft; capabilities: Capabilities | null; onClose: () => void; onSuccess: (document: Document) => void;
}) {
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
        if (!file) { setError("Escolha um arquivo."); return; }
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

  return <Modal title={draft.kind === "text" ? "Analisar texto" : "Analisar documento"}
                description="Envie apenas documentos que você tem autorização para compartilhar."
                onClose={() => { if (!busy) onClose(); }}>
    <form className="form" onSubmit={submit}>
      {draft.kind === "file" && <label className="file-control"><FileText size={20}/>
        <span>{file?.name || "Selecionar PDF, PNG ou JPEG"}</span>
        <input aria-label="Arquivo do documento" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
               onChange={event => {
                 const next = event.target.files?.[0];
                 if (!title.trim() || title === file?.name.replace(/\.[^.]+$/, "").slice(0, 160)) {
                   setTitle((next?.name.replace(/\.[^.]+$/, "") || "").slice(0, 160));
                 }
                 setFile(next);
               }}/></label>}
      <label>Título<input name="title" maxLength={160} required
                          value={title} onChange={event => setTitle(event.target.value)} /></label>
      {draft.kind === "text" && <label>Texto do documento<textarea name="text" rows={6} maxLength={100000}
                                                                  placeholder="Cole aqui as cláusulas que deseja revisar" required /></label>}
      <div className="form-grid">
        <label>Tipo de documento<select name="category"><option value="general">Geral</option>
          <option value="rental">Locação</option><option value="service">Serviço ou assinatura</option>
          <option value="credit">Crédito ou financiamento</option><option value="privacy">Privacidade</option></select></label>
        <label>Jurisdição<select name="jurisdiction"><option value="unknown">Não confirmada</option>
          <option value="BR">Brasil</option><option value="other">Fora do Brasil</option></select></label>
      </div>
      <label>Idioma do documento
        <select name="language">
          <option value="auto">Multilíngue</option>
          <option value="pt">Português</option>
          <option value="en">Inglês</option>
          <option value="es">Espanhol</option>
          <option value="fr">Francês</option>
          <option value="de">Alemão</option>
          <option value="it">Italiano</option>
          <option value="other">Outro</option>
        </select>
      </label>
      <label className="check"><input type="checkbox" name="retain"/><span>Manter no histórico
        <small>Sem histórico, o documento expira em {capabilities?.temp_hours ?? 24} horas.</small></span></label>
      {capabilities?.ai_enabled ? <label className="check"><input type="checkbox" name="use_ai"/>
        <span>Complementar com OpenAI<small>O texto extraído será enviado à OpenAI com redação limitada de dados pessoais.</small></span></label>
        : <p className="muted mini">Modo local por regras. A integração OpenAI está indisponível.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17}/> : <ArrowRight size={17}/>}
        {busy ? "Enviando…" : "Iniciar análise"}</button>
    </form>
  </Modal>;
}
