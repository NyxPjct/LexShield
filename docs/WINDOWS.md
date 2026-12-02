# LexShield AI 0.1.0 para Windows

O instalador destina-se ao Windows 10 e 11 de 64 bits. Baixe o arquivo `LexShield-AI-Setup-0.1.0-x64.exe` da release oficial. Você pode comparar seu SHA-256 com `SHA256SUMS.txt` usando o PowerShell.

```powershell
Get-FileHash .\LexShield-AI-Setup-0.1.0-x64.exe -Algorithm SHA256
```

O instalador ainda não tem certificado de assinatura de código. O SmartScreen pode pedir uma confirmação. Verifique o arquivo e a origem antes de prosseguir.

1. Instale, abra **LexShield AI** pelo menu Iniciar e crie uma conta local.
2. Importe o PDF fictício da release. Clique em **Multa ou penalidade** para ver o trecho e a página 2.
3. Importe uma imagem ou PDF escaneado para exercitar o OCR no idioma selecionado. Use **Excluir** para remover a análise.

Em **Configurações → Idioma da interface**, você pode alternar entre português do Brasil e inglês.

O aplicativo inclui a interface e o mesmo motor da versão web. O banco SQLite fica na pasta de dados do aplicativo do usuário Windows. A análise por regras, PDF, OCR, histórico e exclusão funcionam localmente e o motor escuta apenas no loopback. A conta é deste computador. A conexão à OpenAI é opcional e exige que `OPENAI_API_KEY` esteja no ambiente do processo, além de consentimento por documento.

## Build e teste

O workflow [Windows Release](../.github/workflows/windows-release.yml) compila a interface Next.js, empacota FastAPI e PyInstaller, inclui modelos Tesseract nos seis idiomas cobertos pela triagem local, gera um instalador NSIS e executa o instalador no Windows. O smoke test abre a interface, cria conta, envia um PDF e imagens fictícias em português e inglês, verifica o OCR e as citações e testa exclusão. O workflow também instala sobre a Beta 3 e confere histórico, troca de idioma e preferência após reiniciar. A release recebe o executável após a validação.

No Windows, a extração mantém o processo separado e os limites de formato, tamanho, páginas e tempo. Os limites POSIX adicionais de memória, CPU e tamanho por arquivo são aplicados no Linux. A revisão de isolamento e demais requisitos de produção seguem no roadmap.
