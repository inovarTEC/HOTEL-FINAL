# Hotel Task (protótipo, etapa 2 · parte 6: lançamento)

## Rodar no computador (modo demonstração)
`npm start` e abrir http://localhost:8000. O terminal mostra o endereço para o celular (mesmo Wi-Fi).
Entre com **código do hotel `demo`**, senha **`demo1234`** e um destes usuários:
`ana` (gerente), `lucia` (supervisora), `maria` (camareira), `carlos`, `paulo`, `rui` (profissionais), `bia` (recepção).
Dados em `data/db.json`. Para criar um hotel de verdade no mesmo servidor, use "Criar conta do meu hotel" na tela de entrada.
`npm test` roda os testes da sincronização, do login e das permissões.

## Como funciona
- **Login:** código do hotel + usuário + senha. A senha é guardada com scrypt; a sessão fica num cookie protegido (HttpOnly, SameSite, Secure em https) por 30 dias. 5 erros seguidos bloqueiam o usuário por 15 minutos.
- **Um hotel por conta:** o hotel vem sempre da sessão, nunca do que o aparelho envia.
- **Permissões no servidor** (`netlify/lib/permissoes.js`): cada perfil só recebe e só grava o que precisa. Salários só o gerente vê. Profissional só recebe os chamados dele; camareira, os que abriu; recepção recebe chamados sem custos nem conversas. Despesas, compras, arquivos e contratos: só gerente. O plano (`assinatura`) só o servidor altera.
- **Gerente cria os acessos:** ficha da pessoa › "Login no sistema" (usuário, perfil e senha temporária; a pessoa troca a senha no primeiro login). Desativar a pessoa ou o login encerra as sessões dela.
- **Convidado:** o link só abre o chamado dele. O servidor entrega esse chamado sem histórico interno nem nomes da equipe, e só aceita as mudanças que o convidado pode fazer (interesse, pergunta, mensagens, iniciar, concluir).
- **Sincronização:** só o que mudou é enviado e baixado (parte 1).
- **Estoque por movimentações:** o item guarda só a quantidade-base; o total é base + soma das movimentações (entrada, baixa, serviço, ajuste, lavanderia, dano, perda). Dois aparelhos mexendo no mesmo item ao mesmo tempo somam as duas mudanças em vez de uma apagar a outra. Dados antigos são convertidos sozinhos na primeira abertura.
- **Fotos e notas em arquivo:** o app envia a foto (ou o PDF da nota) para `/api/arquivos`; o registro guarda só o endereço. Aceita JPG, PNG, WebP e PDF até 3 MB, confere o conteúdo do arquivo e só entrega para quem está logado no mesmo hotel. O convidado só vê a foto do chamado dele e só envia arquivos para esse chamado. Local: pasta `data/arquivos`. Netlify: Netlify Blobs.

## Lançamento (leia antes de publicar)
- `docs/DEPLOY.md`: passo a passo para publicar na Netlify, variáveis de ambiente, Mercado Pago, teste no deploy preview e lista de verificação para ir ao ar.
- `docs/PILOTO.md`: como conduzir o piloto com um hotel parceiro (preparação, treinamento, o que medir, critérios para começar a vender).
- `scripts/smoke.js`: teste automático do site publicado (banco, arquivos, login, backup, exclusão). Rode no deploy preview antes de tudo.
- `legal/empresa.json`: dados da empresa usados nos Termos e na Política de Privacidade. **Preencha antes de publicar**: enquanto houver `[PREENCHER...]` o cadastro de novos hotéis fica travado em produção.
- `termos.html` e `privacidade.html`: **modelos** que precisam de revisão de um advogado. Mudou o texto? Troque `TERMOS_VERSAO` em `netlify/lib/legal.js` (e a versão nas duas páginas): todos terão de aceitar de novo.
- Quem cria conta aceita os termos; o aceite (versão e hora) fica registrado. Funcionários aceitam no primeiro acesso.
- Excluir conta: Minha conta › Excluir conta do hotel (gerente). Apaga dados, pessoas, logins, fotos, notas e cópias e cancela a cobrança. Se sobrar arquivo, a rotina diária `limpeza-exclusoes` termina.

## Uso sem internet e instalação
- O app abre sem internet depois de já ter sido aberto e logado uma vez no aparelho. O que a pessoa fizer fica guardado no aparelho e é enviado sozinho quando a conexão volta (faixa vermelha "Sem conexão" mostra quantas alterações aguardam).
- Entrar pela primeira vez, trocar de usuário e recuperar a senha precisam de internet. Sair com alterações ainda não enviadas pede confirmação, porque elas se perderiam.
- Fotos tiradas sem internet ficam dentro do registro até a conexão voltar e depois sobem para o armazenamento. O navegador guarda poucos MB por site; muitas fotos seguidas sem internet podem encher o aparelho.
- **Instalar:** Minha conta › Instalar o app (Android/computador) ou, no iPhone, Compartilhar › Adicionar à Tela de Início. O ícone e o nome já estão prontos.

## Avisos no celular (Web Push)
- Quem recebe: problema novo e serviço aguardando aprovação (gerente e supervisor), chamado atribuído (o profissional), limpeza atribuída ou com correção (a camareira), limpeza pronta para inspeção (gestão), problema resolvido (quem abriu) e respostas do convidado (gestão). Quem fez a alteração não é avisado.
- O texto aparece na tela bloqueada: traz só o local e o título do problema.
- Cada pessoa liga em Minha conta › Avisos. No iPhone só funciona com o app instalado na tela inicial (iOS 16.4 ou mais novo).
- **Configurar:** gere as chaves com `npx web-push generate-vapid-keys` e crie `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (ex.: `mailto:suporte@seudominio.com.br`) nas variáveis de ambiente. Sem elas, o app funciona normalmente, só sem avisos.

## Recuperar senha por e-mail
- Na tela de entrada: "Esqueci minha senha". O link vale por 1 hora, serve uma vez e derruba as sessões abertas. No máximo 3 pedidos por hora por usuário.
- Cada pessoa cadastra o próprio e-mail em Minha conta; o gerente também pode cadastrar o de cada funcionário. Quem cria o hotel informa o e-mail na criação da conta.
- **Configurar:** `RESEND_API_KEY` (chave do Resend) e `EMAIL_FROM` (ex.: `Hotel Task <nao-responda@seudominio.com.br>`, de um domínio verificado no Resend). No computador local, sem chave, o e-mail aparece no terminal.

## Backup
- Todo dia o servidor guarda uma cópia de cada hotel (as últimas 14), no Netlify Blobs (`hotel-backups`).
- Gestão › Cópia de segurança: baixar agora, baixar uma cópia diária, restaurar de uma cópia ou de um arquivo. Antes de restaurar, o sistema guarda uma cópia do estado atual ("Antes de restaurar") para desfazer.
- Restaurar troca todos os dados do hotel; o plano, os logins e as pessoas que têm login não se perdem. Os aparelhos refazem a sincronização do zero (o que estava sem enviar neles se perde).
- Fotos e notas não entram no arquivo (só os endereços). Eles continuam no armazenamento do Netlify.

## Cobrança (Mercado Pago)
- **Teste grátis:** todo hotel novo começa com 14 dias de teste, com os limites do plano Profissional. A demonstração nunca trava.
- **Assinar:** Gestão › Plano. O gerente escolhe o plano, informa o e-mail da cobrança e vai para o site do Mercado Pago. O Hotel Task não recebe nem guarda dados de cartão. Preços e limites ficam em `js/regras.js` (`R.PLANOS`) e só o servidor os usa para cobrar.
- **Avisos do Mercado Pago:** o servidor confere a assinatura do aviso (`x-signature`), ignora o conteúdo e consulta a API do Mercado Pago antes de mudar o plano. Uma rotina diária (`cobranca-diaria`) confere de novo quem pode ter perdido um aviso, e "Atualizar situação" faz o mesmo na hora.
- **Vencimento:** 7 dias de tolerância depois da data de cobrança. Depois disso o sistema fica **somente para leitura** (o servidor recusa gravações com erro 402, em todos os aparelhos e no link do convidado); o gerente continua podendo pagar. Ao pagar, tudo volta ao normal e o que ficou pendente sincroniza sozinho. Cancelar mantém o acesso até o fim do período pago.
- **Limites do plano no servidor:** quartos e pessoas ativas. O servidor recusa o que passar do limite.
- **Configurar (Netlify › variáveis de ambiente):** `MP_ACCESS_TOKEN` (token de produção, ou de teste enquanto estiver testando), `MP_WEBHOOK_SECRET` (assinatura secreta do webhook) e `SITE_URL` (ex.: https://seuapp.netlify.app).
- **Configurar no painel do Mercado Pago (Suas integrações › Webhooks):** URL `https://SEU-SITE/api/mp/webhook` com os eventos `subscription_preapproval`, `subscription_authorized_payment` e `payment`. A documentação do Mercado Pago é ambígua sobre configurar notificações de assinaturas pelo painel; se os avisos não chegarem, o app continua funcionando pela rotina diária e pelo botão "Atualizar situação".
- **Testar antes de vender:** use contas de teste do Mercado Pago (vendedor e comprador de teste) com o token de teste.

## Publicar na Netlify (Netlify Database)
1. `npm install` e fixe as versões de `@netlify/database` e `@netlify/functions` no `package.json`.
2. Suba para a Netlify. As migrações em `netlify/database/migrations/` criam as tabelas. Teste primeiro num deploy preview (tem banco próprio).
3. Variáveis de ambiente:
   - `CADASTRO_ABERTO=1` permite criar hotéis pela tela (deixe desligado e crie os clientes você mesmo, ou use `CODIGO_CADASTRO` para exigir um código).
   - `CODIGO_CADASTRO` (opcional) código que o cliente precisa digitar para criar a conta.
   - `DEMO=1` só num site de demonstração; `ALLOW_RESET=1` só junto com `DEMO=1`. Nunca em produção.

## O que ainda falta
- Os avisos no celular e o envio de e-mail foram testados só com simulação (não com um celular nem com o Resend de verdade). Teste num aparelho real antes de vender.
- Backup das fotos e notas (hoje só dos dados).
- Nota fiscal do serviço (NFS-e) e e-mail automático de cobrança: o Mercado Pago envia os comprovantes dele.
- Só o limite de quartos e de pessoas é imposto pelo plano; os demais recursos da tabela de planos (estoque, relatórios, armazenamento) ainda não são bloqueados.
- A integração com o Mercado Pago foi testada só com simulação. Falta uma compra de teste de ponta a ponta com contas de teste deles.
- O servidor não confere campo a campo dentro de uma lista permitida (ex.: a camareira pode alterar qualquer campo de uma limpeza dela). Os limites são por lista e por dono do registro.
- O código do Postgres (`store-pg.js` e as migrações), o do Netlify Blobs e a cobrança (`arquivos-blobs.js`) foram testados só com simulação; confirme no deploy preview.
- Fotos antigas que já estão dentro dos registros sobem para arquivo sozinhas na próxima sincronização. Arquivos de registros apagados não são limpos automaticamente. Qualquer pessoa logada no hotel pode abrir qualquer arquivo do hotel se souber o endereço (que não é adivinhável).
- O histórico de movimentações cresce com o tempo; uma rotina para consolidar movimentações antigas ainda não existe.
