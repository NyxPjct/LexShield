import { expect, test } from "@playwright/test";

test("cadastro, triagem internacional, evidência e exclusão", async ({page}) => {
  const text = "Sample clause: 📄 a termination fee applies to this agreement.";
  await page.goto("/");
  await page.getByRole("button", {name: "Colar texto", exact: false}).click();
  const auth = page.getByRole("dialog");
  await auth.getByRole("button", {name: "Criar conta"}).click();
  await auth.getByLabel("Nome").fill("Pessoa de teste");
  await auth.getByLabel("E-mail").fill(`e2e-${crypto.randomUUID()}@example.test`);
  await auth.getByLabel("Senha").fill("senha-ficticia-teste");
  await auth.getByRole("button", {name: "Criar conta"}).click();

  const form = page.getByRole("dialog", {name: "Analisar texto"});
  await form.getByLabel("Título").fill("Contrato sintético E2E");
  await form.getByLabel("Texto do documento").fill(text);
  await form.getByLabel("Idioma do documento").selectOption("en");
  await form.getByLabel("Jurisdição").selectOption("other");
  await form.getByRole("button", {name: "Iniciar análise"}).click();
  await expect(page.getByRole("heading", {name: "Contrato sintético E2E"})).toBeVisible();
  await expect(page.getByRole("heading", {name: "Leitura parcial"})).toBeVisible({timeout: 20_000});
  await page.getByRole("button", {name: /Multa ou penalidade/}).click();
  await expect(page.locator("mark")).toHaveText(text);

  await page.getByRole("button", {name: "Excluir", exact: true}).click();
  await page.getByRole("dialog").getByRole("button", {name: "Excluir documento"}).click();
  await expect(page.getByRole("status")).toHaveText("Documento excluído.");
  await expect(page.getByRole("heading", {name: "Histórico"})).toBeVisible();
  await expect(page.getByRole("button", {name: /Contrato sintético E2E/})).toHaveCount(0);
});

test("mobile comporta a navegação e alterna tema por teclado", async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto("/");
  await expect(page.getByRole("heading", {name: "Visão geral"})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const theme = page.getByRole("button", {name: "Ativar tema claro"});
  await theme.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", {name: "Histórico", exact: true}).click();
  await expect(page.getByRole("heading", {name: "Histórico"})).toBeVisible();
});

test("PDF de duas páginas abre o trecho na página correta", async ({page}) => {
  await page.goto("/");
  await page.getByRole("button", {name: /Importar arquivo/}).click();
  const auth = page.getByRole("dialog");
  await auth.getByRole("button", {name: "Criar conta"}).click();
  await auth.getByLabel("Nome").fill("Pessoa de teste");
  await auth.getByLabel("E-mail").fill(`pdf-${crypto.randomUUID()}@example.test`);
  await auth.getByLabel("Senha").fill("senha-ficticia-teste");
  await auth.getByRole("button", {name: "Criar conta"}).click();
  const form = page.getByRole("dialog", {name: "Analisar documento"});
  await form.getByLabel("Arquivo do documento").setInputFiles("tests/fixtures/contrato-ficticio.pdf");
  await form.getByLabel("Título").fill("PDF fictício E2E");
  await form.getByRole("button", {name: "Iniciar análise"}).click();
  await expect(page.getByRole("heading", {name: "Leitura parcial"})).toBeVisible({timeout: 20_000});
  await expect(page.getByText("2 de 2 páginas legíveis")).toBeVisible();
  await page.getByRole("button", {name: /Multa ou penalidade/}).click();
  await expect(page.locator("mark")).toContainText("Existe multa");
  await expect(page.getByRole("img", {name: "Imagem da página 2"})).toBeVisible();
  await page.getByRole("button", {name: "Excluir", exact: true}).click();
  await page.getByRole("dialog").getByRole("button", {name: "Excluir documento"}).click();
  await expect(page.getByRole("status")).toHaveText("Documento excluído.");
});


test("idioma alterna para inglês e continua após recarregar", async ({page}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", {name: "Visão geral"})).toBeVisible();
  await page.getByRole("button", {name: "Configurações"}).click();
  await expect(page.getByLabel("Idioma da interface")).toHaveValue("pt-BR");
  await page.getByLabel("Idioma da interface").selectOption("en");
  await expect(page.getByRole("heading", {name: "Settings"})).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page.getByRole("heading", {name: "Overview"})).toBeVisible();
  await page.getByRole("button", {name: /Paste text/}).click();
  await expect(page.getByRole("dialog", {name: "Sign in to LexShield AI"})).toBeVisible();
  await page.getByRole("button", {name: "Close"}).click();
  await page.getByRole("button", {name: "Settings"}).click();
  await page.getByLabel("Interface language").selectOption("pt-BR");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", {name: "Configurações"})).toBeVisible();
});
