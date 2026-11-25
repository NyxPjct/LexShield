"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle, ArrowLeft, ChevronLeft, ChevronRight, CircleCheck, Clock3, FileText,
  LoaderCircle, MapPin, ScanLine, ShieldCheck, StopCircle, Trash2,
} from "lucide-react";
import { api, dateLabel, errorLabel, message, pending, stages, type Document, type Finding, type Page } from "./lib/api";

const progress = [
  {key: "queued", label: "Recebido", icon: Clock3},
  {key: "extracting", label: "Extração", icon: ScanLine},
  {key: "analyzing", label: "Análise", icon: ShieldCheck},
];

export function ResultView({doc, onBack, onDelete, onCancel}: {
  doc: Document; onBack: () => void; onDelete: () => void; onCancel: () => void;
}) {
  const [pageNumber, setPageNumber] = useState(1);
  const [page, setPage] = useState<Page | null>(null);
  const [selected, setSelected] = useState<Finding | null>(null);
  const [pageError, setPageError] = useState("");
  const [filter, setFilter] = useState("all");
  const result = doc.result;

  useEffect(() => {
    if (!result) return;
    let active = true;
    api<Page>(`/documents/${doc.id}/pages/${pageNumber}`).then(value => {
      if (active) setPage(value);
    }).catch(error => {
      if (active) setPageError(message(error));
    });
    return () => { active = false; };
  }, [result, doc.id, pageNumber]);

  function navigate(number: number, finding: Finding | null = null) {
    if (pageNumber !== number) {
      setPage(null);
      setPageError("");
      setPageNumber(number);
    }
    setSelected(finding);
  }

  const quote = selected?.evidence;
  const chars = Array.from(page?.text || "");
  const highlighted = quote && quote.page === pageNumber;

  return <>
    <button className="text-button back-link" onClick={onBack}><ArrowLeft size={17}/> Voltar</button>
    <header className="result-heading">
      <div><p className="muted mini">{dateLabel(doc.created_at)} · {doc.expires_at ? "Armazenamento temporário" : "Salvo no histórico"}</p>
        <h1>{doc.title}</h1></div>
      <button className="button secondary" onClick={onDelete}><Trash2 size={17}/> Excluir</button>
    </header>
    {pending(doc) && <section className="panel processing">
      <LoaderCircle className="spin accent" size={32}/>
      <h2 aria-live="polite">{stages[doc.stage]}</h2>
      <p className="muted">O status acompanha as etapas reais de processamento.</p>
      <div className="progress-steps">{progress.map(({key, label, icon: Icon}, index) => {
        const current = progress.findIndex(step => step.key === doc.stage);
        return <div className={index <= current ? "step step-active" : "step"} key={key}
                    aria-current={index === current ? "step" : undefined}>
          {index < current ? <CircleCheck size={18}/> : <Icon size={18}/>} {label}
        </div>;
      })}</div>
      <button className="button secondary" onClick={onCancel}><StopCircle size={17}/> Cancelar processamento</button>
    </section>}
    {doc.stage === "failed" && <section className="panel processing"><AlertCircle className="accent" size={30}/>
      <h2>Não foi possível ler o documento</h2><p className="muted">{errorLabel(doc.error)}</p></section>}
    {doc.stage === "cancelled" && <section className="panel processing"><StopCircle className="accent" size={30}/>
      <h2>Processamento cancelado</h2><p className="muted">O arquivo enviado foi removido da fila.</p></section>}
    {result && <>
      <section className="panel summary">
        <div className="summary-label"><ShieldCheck size={18}/> Resumo da análise</div>
        <h2>{result.status === "partial" ? "Leitura parcial" : "Resultado inconclusivo"}</h2>
        <p>{result.summary}</p>
        <div className="summary-meta">
          <span className="badge">{result.pages_analyzed} de {result.pages_received} páginas legíveis</span>
          <span className="badge">{result.ai_status === "succeeded" ? "Regras + OpenAI" : "Triagem por regras"}</span>
        </div>
        <ul className="warnings muted">{result.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
      </section>
      <div className="result-grid">
        <section className="panel document-reader" aria-labelledby="reader-title">
          <div className="reader-toolbar"><h2 id="reader-title"><FileText size={18}/> Documento</h2>
            <div className="pager">
              <button className="icon-button" aria-label="Página anterior" disabled={pageNumber === 1}
                      onClick={() => navigate(pageNumber - 1)}><ChevronLeft size={18}/></button>
              <span>{pageNumber} / {result.pages_received}</span>
              <button className="icon-button" aria-label="Próxima página" disabled={pageNumber === result.pages_received}
                      onClick={() => navigate(pageNumber + 1)}><ChevronRight size={18}/></button>
            </div></div>
          <div className="reader-content">
            {pageError && <p className="error" role="alert">{pageError}</p>}
            {!page && !pageError && <p className="muted" role="status">Carregando página…</p>}
            {page?.has_preview && <figure className="preview">
              {/* Private image, rendered directly to preserve session authorization. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/v1/documents/${doc.id}/pages/${pageNumber}/preview`} alt={`Imagem da página ${pageNumber}`}/>
            </figure>}
            {page && <><h3>Texto extraído {page.method === "ocr" && "por OCR"}</h3>
              <p className="extracted">{highlighted ? <>{chars.slice(0, quote.start).join("")}
                <mark>{chars.slice(quote.start, quote.end).join("")}</mark>
                {chars.slice(quote.end).join("")}</> : page.text || "Nenhum texto foi extraído desta página."}</p></>}
          </div>
        </section>
        <section className="panel findings" aria-labelledby="findings-title">
          <div className="reader-toolbar"><h2 id="findings-title"><MapPin size={18}/> Trechos sinalizados</h2>
            <label className="sr-only" htmlFor="finding-filter">Filtrar trechos</label>
            <select id="finding-filter" value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="all">Todos</option><option value="moderate">Atenção</option><option value="info">Informação</option>
            </select></div>
          {!result.findings.some(f => filter === "all" || f.severity === filter) && <p className="muted empty-findings">Nenhum trecho neste filtro.</p>}
          {result.findings.filter(f => filter === "all" || f.severity === filter).map(finding =>
            <article key={finding.id} className={selected?.id === finding.id ? "finding selected" : "finding"}>
              <button aria-expanded={selected?.id === finding.id} className="finding-button"
                      onClick={() => selected?.id === finding.id ? setSelected(null) : navigate(finding.evidence.page, finding)}>
                <span className="finding-label">{finding.severity === "moderate" ? "Atenção" : "Informação"} · Página {finding.evidence.page}</span>
                <strong>{finding.title}</strong>
              </button>
              {selected?.id === finding.id && <div className="finding-details">
                <blockquote>{finding.evidence.quote}</blockquote><p>{finding.explanation}</p>
                {finding.questions.map(question => <p key={question} className="muted">{question}</p>)}
                {(finding.sources ?? []).map(source => <details key={source.id}><summary>{source.title}</summary>
                  <p>{source.authority} · {source.captured_at}</p><blockquote>{source.excerpt}</blockquote>
                  {source.url.startsWith("https://") && <a href={source.url} target="_blank" rel="noreferrer">Consultar fonte oficial</a>}
                </details>)}
              </div>}
            </article>)}
        </section>
      </div>
      <p className="muted mini trace">Esquema {result.schema_version} · Regras {result.rule_version}
        {result.model_version && ` · Modelo ${result.model_version}`}. Leitura informativa para apoiar a revisão do documento.</p>
    </>}
  </>;
}
