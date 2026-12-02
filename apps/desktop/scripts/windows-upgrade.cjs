const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("../../web/node_modules/playwright");
const { expect } = require("../../web/node_modules/@playwright/test");

const mode = process.argv[2];
const title = "Fictitious upgrade check";
const clause = "A termination fee applies to this agreement.";

async function seed(page) {
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await page.getByRole("button", { name: /Colar texto/ }).click();
  const account = page.getByRole("dialog");
  await account.getByRole("button", { name: "Criar conta" }).click();
  await account.getByLabel("Nome").fill("Teste de atualização");
  await account.getByLabel("E-mail").fill("upgrade@example.test");
  await account.getByLabel("Senha").fill("fixture-sem-dados-reais");
  await account.getByRole("button", { name: "Criar conta" }).click();
  const form = page.getByRole("dialog", { name: "Analisar texto" });
  await form.getByLabel("Título").fill(title);
  await form.getByLabel("Texto do documento").fill(clause);
  await form.getByLabel("Idioma do documento").selectOption("en");
  await form.getByRole("checkbox", { name: /Manter no histórico/ }).check();
  await form.getByRole("button", { name: "Iniciar análise" }).click();
  await expect(page.getByRole("button", { name: /Multa ou penalidade/ })).toBeVisible({ timeout: 20_000 });
}

async function verify(page) {
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await page.getByRole("button", { name: "Configurações" }).click();
  await page.getByLabel("Idioma da interface").selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("The highlighted excerpts cover penalty or fee", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Penalty or fee/ }).click();
  await expect(page.locator("mark")).toHaveText(clause);
}

async function verifyRestart(page) {
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Interface language")).toHaveValue("en");
}

async function run() {
  const checks = { seed, verify, restart: verifyRestart };
  assert.ok(Object.hasOwn(checks, mode));
  const endpoint = "http://127.0.0.1:9357";
  const deadline = Date.now() + 30_000;
  while (true) {
    try {
      const response = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) break;
    } catch {}
    if (Date.now() >= deadline) throw new Error("Desktop debugging endpoint did not start.");
    await delay(250);
  }
  const browser = await chromium.connectOverCDP(endpoint, { timeout: 20_000 });
  try {
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? await context.waitForEvent("page", { timeout: 30_000 });
    await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\//, { timeout: 30_000 });
    await checks[mode](page);
    await page.close();
    console.log(`Desktop upgrade check passed: ${mode}`);
  } finally {
    await browser.close().catch(() => {});
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
