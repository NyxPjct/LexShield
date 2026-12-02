const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { setTimeout: delay } = require("node:timers/promises");

async function run(origin) {
  assert.match(await (await fetch(origin)).text(), /LexShield AI/);
  let cookie;
  async function api(route, method = "GET", body) {
    const headers = { "X-LexShield-Request": "1" };
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(`${origin}/api/v1${route}`, { method, headers, body });
    if (response.headers.has("set-cookie")) cookie = response.headers.get("set-cookie").split(";", 1)[0];
    if (!response.ok) throw new Error(`${route}: HTTP ${response.status}`);
    return response.status === 204 ? null : response.json();
  }
  await api("/auth/register", "POST", new Blob([JSON.stringify({
    name: "Teste do instalador", email: "instalador@example.test", password: "fixture-sem-dados-reais",
  })], { type: "application/json" }));
  for (const item of [
    { path: process.env.LEXSHIELD_SMOKE_PDF, mime: "application/pdf", name: "contrato.pdf", page: 2, method: "pdf", language: "pt", keyword: /multa/i },
    { path: process.env.LEXSHIELD_SMOKE_IMAGE, mime: "image/png", name: "digitalizado.png", page: 1, method: "ocr", language: "pt", keyword: /multa/i },
    { path: process.env.LEXSHIELD_SMOKE_ENGLISH_IMAGE, mime: "image/png", name: "english.png", page: 1, method: "ocr", language: "en", keyword: /termination fee/i },
  ]) {
    const form = new FormData();
    form.set("title", item.name);
    form.set("language", item.language);
    form.set("jurisdiction", item.language === "en" ? "other" : "BR");
    form.set("file", new Blob([await readFile(item.path)], { type: item.mime }), item.name);
    let doc = await api("/documents", "POST", form);
    for (let attempt = 0; attempt < 100 && !["complete", "failed", "cancelled"].includes(doc.stage); attempt++) {
      await delay(500);
      doc = await api(`/documents/${doc.id}`);
    }
    assert.equal(doc.stage, "complete", doc.error);
    assert.equal(doc.language, item.language);
    const page = await api(`/documents/${doc.id}/pages/${item.page}`);
    assert.equal(page.method, item.method, `${item.name}: extração ${page.method}`);
    const evidence = doc.result.findings.find(f => f.evidence.page === item.page && item.keyword.test(f.evidence.quote));
    assert.ok(evidence, `Trecho ausente de ${item.name} (qualidade ${page.quality}, ${page.text.length} caracteres)`);
    assert.equal(Array.from(page.text).slice(evidence.evidence.start, evidence.evidence.end).join(""),
      evidence.evidence.quote);
    await api(`/documents/${doc.id}`, "DELETE");
    assert.equal((await fetch(`${origin}/api/v1/documents/${doc.id}`, {headers: {Cookie: cookie}})).status, 404);
  }
}
module.exports = { run };
