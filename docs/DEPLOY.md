# Publicar o Hotel Task na Netlify (passo a passo)

> Faça tudo primeiro num **deploy preview** (a Netlify cria um banco separado, só para ele, com cópia dos dados). Só depois publique em produção.

## 1. Antes de começar
- [ ] Conta na Netlify e o projeto num repositório Git (GitHub, GitLab ou Bitbucket).
- [ ] Preencher `legal/empresa.json` com os dados reais da empresa (razão social, CNPJ, endereço, e-mails, encarregado de dados, foro). **Sem isso o cadastro de novos hotéis fica travado de propósito.**
- [ ] Um advogado revisar `termos.html` e `privacidade.html`. São modelos.
- [ ] Conta de vendedor no Mercado Pago, conta de e-mail no Resend (com domínio verificado) e, para avisos no celular, as chaves VAPID.

## 2. Criar o site
1. Na Netlify: **Add new site › Import an existing project** e escolha o repositório.
2. Configuração de build: sem comando de build; pasta de publicação `.` (já está no `netlify.toml`).
3. Ative o **Netlify Database** para o site (veja o passo a passo atual em https://docs.netlify.com/build/data-and-storage/netlify-database/). As migrações da pasta `netlify/database/migrations/` rodam sozinhas a cada deploy.
4. O **Netlify Blobs** (fotos, notas e backups) não precisa de configuração.

## 3. Variáveis de ambiente (Site configuration › Environment variables)
| Variável | Para que serve | Obrigatória |
|---|---|---|
| `CADASTRO_ABERTO` | `1` deixa qualquer pessoa criar um hotel. Para um piloto, deixe desligada e crie os hotéis você mesmo (ou use `CODIGO_CADASTRO`) | não |
| `CODIGO_CADASTRO` | Código que o cliente digita para criar a conta | não |
| `SITE_URL` | Endereço oficial do site (ex.: `https://app.seudominio.com.br`). Vazio = usa o endereço de acesso | recomendada |
| `MP_ACCESS_TOKEN` | Token do Mercado Pago (use o **de teste** no preview) | para cobrar |
| `MP_WEBHOOK_SECRET` | Assinatura secreta do webhook do Mercado Pago | para cobrar |
| `RESEND_API_KEY`, `EMAIL_FROM` | Envio de e-mail (recuperar senha). `EMAIL_FROM` no formato `Hotel Task <nao-responda@seudominio.com.br>` | para recuperar senha |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Avisos no celular. Gere com `npx web-push generate-vapid-keys`; o assunto é `mailto:seu@email` | para avisos |
| `SUPORTE_CONTATO` | E-mail, número de WhatsApp (só dígitos, com 55) ou link de suporte mostrado no app | recomendada |
| `PERMITIR_SEM_DADOS_LEGAIS` | `1` só no **preview**, para testar sem ter preenchido `legal/empresa.json` | só em teste |
| `DEMO`, `ALLOW_RESET` | **Nunca** em produção | não |

## 4. Mercado Pago
1. Em Suas integrações, crie (ou abra) a aplicação, copie o **Access Token** (teste para o preview, produção para o site de verdade) e ative as **credenciais de teste** e contas de teste (vendedor e comprador).
2. Em **Webhooks**, cadastre a URL `https://SEU-SITE/api/mp/webhook` com os eventos `subscription_preapproval`, `subscription_authorized_payment` e `payment`, e copie a **assinatura secreta** para `MP_WEBHOOK_SECRET`.
3. A documentação do Mercado Pago é ambígua sobre notificações de assinaturas pelo painel. Se os avisos não chegarem, o app ainda ativa o plano pelo botão "Atualizar situação" e pela rotina diária `cobranca-diaria`. Anote isso no teste.

## 5. Teste no deploy preview
1. Abra um Pull Request (a Netlify cria o preview e aplica as migrações no banco do preview).
2. Com `CADASTRO_ABERTO=1` e `PERMITIR_SEM_DADOS_LEGAIS=1` (só no preview), rode no seu computador:
   ```
   node scripts/smoke.js https://deploy-preview-N--seusite.netlify.app --cadastrar
   ```
   Ele cria um hotel de teste, confere banco, arquivos, login, convidado, backup, restauração e exclusão, e apaga o hotel no final. Todas as verificações precisam passar. **Este é o primeiro teste do código do Postgres e do Blobs em ambiente real**: se algo falhar, mande a mensagem completa.
3. Teste à mão, num celular de verdade: instalar o app, entrar sem internet, avisos no celular, recuperar senha por e-mail, assinar com cartão de teste, cancelar, restaurar um backup (veja `ROTEIRO_DE_TESTES.md`, itens 9 a 12).
4. Confira em **Logs › Functions** da Netlify se há erros durante os testes.

## 6. Ir para produção
- [ ] Smoke test passou no preview e o roteiro manual também.
- [ ] Trocar para o token **de produção** do Mercado Pago e refazer o webhook com a URL de produção.
- [ ] Domínio próprio e HTTPS (a Netlify cuida do certificado); atualizar `SITE_URL`.
- [ ] `legal/empresa.json` preenchido e textos revisados por advogado.
- [ ] `DEMO`, `ALLOW_RESET` e `PERMITIR_SEM_DADOS_LEGAIS` desligados.
- [ ] Uma compra real de baixo valor (e depois cancelada/estornada) para confirmar a cobrança de ponta a ponta.
- [ ] Rodar `node scripts/smoke.js https://SEU-SITE` (sem `--cadastrar`) com uma conta sua, só para leituras.

## 7. Depois de publicar
- Olhe os logs das funções nos primeiros dias, principalmente `api`, `cobranca-diaria`, `backup-diario` e `limpeza-exclusoes`.
- Confira se os backups diários aparecem em Gestão › Cópia de segurança.
- Plano de incidente: se desconfiar de vazamento, troque `MP_ACCESS_TOKEN`/`RESEND_API_KEY`/chaves VAPID, avise os hotéis afetados (e a ANPD, se houver risco relevante) e registre o que aconteceu.
