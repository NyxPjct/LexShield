# Versão de teste para Windows

O instalador destina-se ao Windows 10 e 11 de 64 bits. Baixe o arquivo `LexShield-AI-Setup-0.1.0-beta.3-x64.exe` da release oficial. Você pode comparar seu SHA-256 com `SHA256SUMS.txt` usando o PowerShell.

```powershell
Get-FileHash .\LexShield-AI-Setup-0.1.0-beta.3-x64.exe -Algorithm SHA256
```

O instalador da beta ainda não tem certificado de assinatura de código. O SmartScreen pode pedir uma confirmação. Verifique o arquivo e a origem antes de prosseguir.

1. Instale, abra **LexShield AI** pelo menu Iniciar e crie uma conta local.
2. Importe o PDF fictício da release. Clique em **Multa ou penalidade** para ver o trecho e a página 2.
3. Importe uma imagem ou PDF escaneado para exercitar o OCR no idioma selecionado. Use **Excluir** para remover a análise.

O aplicativo inclui a interface e o mesmo motor da versão web. O banco SQLite fica na pasta de dados do aplicativo do usuário Windows. A análise por regras, PDF, OCR, histórico e exclusão funcionam localmente e o motor escuta apenas no loopback. A conta é deste computador. A conexão à OpenAI é opcional e exige que `OPENAI_API_KEY` esteja no ambiente do processo, além de consentimento por documento.

## Build e teste

O workflow [Windows Beta 3](../.github/workflows/windows-beta.yml) compila a interface Next.js, empacota FastAPI e PyInstaller, inclui modelos Tesseract nos seis idiomas cobertos pela triagem local, gera um instalador NSIS e executa o instalador no Windows. O smoke test abre a interface, cria conta, envia um PDF e imagens fictícias em português e inglês, verifica o OCR e as citações e testa exclusão. A release recebe o executável somente depois da validação.

No Windows, a extração mantém o processo separado e os limites de formato, tamanho, páginas e tempo. Os limites POSIX adicionais de memória, CPU e tamanho por arquivo são aplicados no Linux. A revisão de isolamento e demais requisitos de produção seguem no roadmap.
