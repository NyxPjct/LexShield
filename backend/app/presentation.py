"""Translate fixed result copy without rewriting stored analyses or their evidence."""

from typing import Literal

from fastapi import Request

from .schemas import DocumentView

Locale = Literal["pt-BR", "en"]

FINDING_COPY = {
    "penalty": (
        "Penalty or fee",
        "This excerpt mentions a penalty. Check when it applies and how the amount is calculated.",
        "When can this penalty be charged?",
    ),
    "renewal": (
        "Automatic renewal",
        "This excerpt mentions automatic renewal. Check the deadline and steps to opt out.",
        "By when can I give notice that I do not want to renew?",
    ),
    "adjustment": (
        "Price adjustments",
        "This excerpt mentions an adjustment or price index. Check the frequency, index and reference date.",
        "Which index applies and from what date?",
    ),
    "cancellation": (
        "Cancellation and commitment",
        "This excerpt mentions ending the contract or a commitment period. Check notice, deadlines and exceptions.",
        "How do I end the contract and what conditions apply?",
    ),
    "credit": (
        "Interest and charges",
        "This excerpt mentions financial costs. Check the rates, payment frequency and charges included in the total.",
        "Which rates and charges are included in the total cost?",
    ),
    "data": (
        "Use of data",
        "This excerpt mentions data or sharing. Check the purpose, recipients and contact details.",
        "Who receives the data and for what purpose?",
    ),
    "forum": (
        "Dispute resolution",
        "This excerpt mentions jurisdiction or arbitration. Check the location and procedure specified.",
        "Where and how can the parties resolve a dispute?",
    ),
}

WARNINGS = {
    "Não foi possível confirmar se todas as páginas e os anexos foram enviados.": "We could not confirm that all pages and attachments were submitted.",
    "A triagem local por regras não cobre o idioma informado.": "Local rule-based screening does not cover the selected language.",
    "Uma ou mais páginas estão vazias, ilegíveis ou com OCR insuficiente.": "One or more pages are empty, unreadable or have insufficient OCR results.",
    "OCR indisponível ou sem leitura confiável. Confira o idioma e a qualidade da imagem.": "OCR was unavailable or unreliable. Check the language and image quality.",
    "Parte do texto de páginas extensas excedeu o limite de extração.": "Some text on long pages exceeded the extraction limit.",
    "A leitura é informativa para a jurisdição indicada e se baseia nas cláusulas do documento.": "This review is informational for the selected jurisdiction and is based on the contract wording.",
    "A análise não aplica legislação brasileira à jurisdição informada.": "This review does not apply Brazilian law to the selected jurisdiction.",
    "O catálogo de fontes revisadas está indisponível.": "The reviewed source catalog is unavailable.",
    "Nenhuma fonte jurídica revisada foi aplicada. Consulte os trechos e as condições.": "No reviewed legal sources were applied. Check the excerpts and terms.",
    "A leitura por IA exige texto legível e aceita até 65 mil caracteres.": "AI review requires readable text and supports up to 65,000 characters.",
    "A análise por IA não foi concluída. Veja a triagem por regras, quando disponível.": "AI review did not complete. Check the rule-based findings where available.",
}

ERRORS = {
    "Confira os campos, formatos e limites informados.": "Check the fields, formats and limits.",
    "Acesso restrito ao aplicativo local.": "Access is restricted to the local app.",
    "Origem da solicitação inválida.": "Invalid request origin.",
    "Envie um corpo com tamanho conhecido.": "Send a request with a known content length.",
    "Tamanho da solicitação obrigatório.": "Request content length is required.",
    "O envio excede o tamanho permitido.": "The upload exceeds the allowed size.",
    "Limite temporário atingido. Tente novamente mais tarde.": "Temporary limit reached. Try again later.",
    "Já existe uma conta para este e-mail.": "An account already exists for this email address.",
    "E-mail ou senha inválidos.": "Invalid email or password.",
    "Entre na sua conta para continuar.": "Sign in to continue.",
    "Documento indisponível.": "Document unavailable.",
    "Envie um PDF, PNG ou JPEG válido.": "Upload a valid PDF, PNG or JPEG.",
    "A integração com IA está indisponível.": "The AI integration is unavailable.",
    "O arquivo excede o tamanho permitido.": "The file exceeds the allowed size.",
    "O arquivo está vazio.": "The file is empty.",
    "O formato informado difere do conteúdo do arquivo.": "The file content does not match its format.",
    "Página indisponível.": "Page unavailable.",
    "Prévia indisponível.": "Preview unavailable.",
    "O documento já saiu da fila de processamento.": "The document has already left the processing queue.",
}


def request_locale(request: Request) -> Locale:
    return "en" if request.headers.get("x-lexshield-locale") == "en" else "pt-BR"


def error_text(locale: Locale, detail: str) -> str:
    return ERRORS.get(detail, detail) if locale == "en" else detail


def localized_document(doc: DocumentView, locale: Locale) -> DocumentView:
    result = doc.result
    if locale == "pt-BR" or result is None:
        return doc

    findings = []
    for finding in result.findings:
        if copy := FINDING_COPY.get(finding.category):
            title, explanation, question = copy
            finding = finding.model_copy(
                update={
                    "title": title,
                    "explanation": explanation,
                    "questions": [question],
                }
            )
        findings.append(finding)

    topics = ", ".join(dict.fromkeys(f.title.lower() for f in findings if f.category in FINDING_COPY))
    warnings = [WARNINGS.get(warning, warning) for warning in result.warnings]
    if topics:
        summary = f"The highlighted excerpts cover {topics}."
    elif findings:
        summary = "Review the excerpts flagged by the analysis."
    else:
        summary = "The available checks did not flag any excerpts. The analysis remains inconclusive."
    if any(f.category == "ai" for f in findings):
        warnings.append("AI-generated findings are displayed in the language in which they were saved.")

    return doc.model_copy(
        update={
            "result": result.model_copy(
                update={"findings": findings, "summary": summary, "warnings": warnings}
            ),
        }
    )
