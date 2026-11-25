# Modelo de ameaças e retenção técnica

| Ameaça | Controle nesta entrega | Antes da produção |
| --- | --- | --- |
| Acesso cruzado a documentos, textos ou prévias | Consulta limitada à conta e à validade do documento em todas as rotas privadas. Exclusão transacional em cascata. | RLS com papéis distintos para API e worker, testes com banco, storage e backups, política de acesso operacional. |
| Roubo de sessão e abuso de credenciais | scrypt com sal aleatório, cookie HttpOnly/SameSite, sessão opaca revogável e armazenamento apenas do hash do token. Cabeçalho obrigatório para mutações, proxy no mesmo domínio e limites por chave. | Exigir HTTPS e `COOKIE_SECURE=true`, configurar rate limit de borda e IP confiável, recuperação verificada, MFA, detecção de abuso e gestão de incidentes. |
| Arquivos hostis e esgotamento de recursos | Limites de tamanho, páginas, imagem, memória, CPU e tempo. Validação de assinatura de arquivo. PDF aberto apenas por parsers, prévia rasterizada, subprocesso com ambiente reduzido e containers sem capabilities para API e worker. | Isolar extração em container sem rede, filesystem mínimo e identidade distinta. Executar revisão de parser, fuzzing controlado, quotas globais e por conta e teste de carga. |
| Documentos com instruções para o modelo | Prompt delimita os dados, provedor sem ferramentas, saída estruturada, citações literais únicas e IDs de fontes verificados pelo servidor. | Avaliação adversarial e revisão humana de explicações, porque correspondência textual não garante que a interpretação esteja correta. |
| Exposição a terceiros | Triagem local por padrão. Envio opcional à OpenAI por documento, com redação de padrões de e-mail e CPF. Backends e worker não registram texto, senhas ou chaves em logs operacionais. | Revisar transferência, DPA, retenção do fornecedor, bases legais e dados de terceiros. Avaliar cobertura de redação. |
| Custo e armazenamento crescentes | Limites iniciais por conta e tamanho, TTL e teto de entrada para IA, timeout HTTP e filas SQL com leases. | Orçamentos e limites no provedor, política de uso, métricas sem conteúdo e capacidade testada. |

## Retenção

- O arquivo original fica privado no banco enquanto o job precisa dele. Na transição terminal, são retidos metadados, texto, prévias rasterizadas e resultado enquanto o documento existir.
- A opção temporária impede acesso após o TTL, também quando o worker está fora do ar. O worker recolhe itens expirados periodicamente.
- A opção histórico mantém o resultado até exclusão. A exclusão revoga acesso e remove o documento e derivados na mesma transação. Um worker que perdeu o lease não pode gravar resultados. Cancelar impede publicação futura, mas uma chamada externa já em andamento pode terminar no fornecedor.
- Apagamento lógico do banco não equivale a sobrescrita física do WAL, página em disco ou backup. Produção exige criptografia em repouso, limites de retenção de backup, restauração testada e processo documentado de exclusão. Requisições de direitos e exclusão de conta ainda precisam de fluxo dedicado.
- Esta é uma política técnica de desenvolvimento. Privacidade, LGPD, contrato com fornecedores, uso de corpus real e atividade profissional exigem revisão antes da operação comercial.
