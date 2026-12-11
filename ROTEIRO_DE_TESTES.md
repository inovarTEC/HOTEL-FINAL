# Hotel Task: roteiro de testes (cerca de 30 minutos)

Antes de começar: `npm start`, abrir `http://localhost:8000` no computador e o endereço de rede (mostrado no terminal) no celular. Entre com código do hotel `demo`, senha `demo1234` e o usuário de cada perfil (ana, lucia, maria, carlos, paulo, rui, bia). Para voltar ao exemplo, use "Restaurar dados de exemplo" em Gestão (como ana). Anote o que não bater com o "Esperado".

## 1. Maria (camareira)
1. Início: aparece "Presença de hoje". Toque em Registrar entrada. **Esperado:** mostra a hora da entrada.
2. Problema: escolha Apto 102, Elétrica, Tomada sem energia, marque o pré-diagnóstico, anexe uma foto e envie. **Esperado:** aviso "Problema enviado" e a tela continua no mesmo local.
3. Registre um segundo problema (Ar-condicionado, Não liga) e toque em Terminei. **Esperado:** volta ao Início.
4. Limpezas: abra uma limpeza pendente, toque em Iniciar, marque todos os itens e anexe a foto. **Esperado:** o botão Finalizar só libera com tudo marcado e a foto.
5. Dentro da limpeza, toque em "Registrar problema neste quarto". **Esperado:** o local já vem preenchido.
6. Escala: dias de trabalho e horário aparecem, com o dia de hoje destacado.

## 2. Ana (gerente)
1. Painel: veja Exceções, Central de aprovações, Manutenção preventiva e Atividade por quarto. **Esperado:** os dois problemas da Maria aparecem no Apto 102.
2. Problemas: abra o chamado da tomada. **Esperado:** profissional sugerido, botão "Atribuir agora" e o formulário completo com todos os profissionais.
3. Na fila, toque em "Atribuir todos aos sugeridos". **Esperado:** os dois chamados saem de "Para atribuir".
4. Quartos > Apto 102: Registrar saída. **Esperado:** nasce uma limpeza de check-out com itens "Repor ..." vindos do kit; atribua à Maria.
5. Gestão > Estoque: depois que a Maria finalizar a limpeza, o sabonete deve ter baixado.
6. Gestão: edite um checklist, o catálogo de problemas, um tipo de quarto (kit), adicione quartos em faixa e um equipamento. **Esperado:** cada alteração aparece em Histórico de alterações.
7. Gestão > Regras e limites: ligue a atribuição automática, registre um problema como Maria e confira que ele já nasce atribuído com a etiqueta "Atribuição automática" (e que "Trocar profissional" devolve à fila). Desligue depois.
8. Manutenção preventiva: toque em "Gerar tarefas dos vencidos e dos próximos 7 dias". **Esperado:** tarefas aparecem na fila.
9. Contratos e vencimentos: o exemplo vencido aparece em vermelho.
10. Bloqueie um quarto dentro de um chamado com liberação prevista e informe a próxima chegada do quarto. **Esperado:** alerta de risco no Painel e na Disponibilidade.

## 3. Lúcia (supervisora)
1. Menu sem Gestão e sem edição de estrutura. **Esperado:** ao tentar editar algo restrito, aparece "Só o gerente pode fazer isso".
2. Pode atribuir, inspecionar, aprovar e pedir correção. Na inspeção, toque nos itens ruins e peça correção. **Esperado:** a limpeza volta para a Maria com a observação.
3. Sugestões: envie "Sugerir mudança" (por exemplo, um item de checklist). **Esperado:** a Ana aprova com um toque e o item passa a existir.

## 4. Carlos, Paulo e Rui (profissionais)
1. Minha rota: só os chamados atribuídos a eles, ordenados por data e hora.
2. Aceite, inicie e conclua um chamado, e abra o chat. **Esperado:** vê a conversa anterior e o pré-diagnóstico, e não vê outros chamados.
3. A Ana aprova; confira que a próxima data da preventiva avançou (quando for uma tarefa preventiva).

## 5. Bia (recepção)
1. Disponibilidade e Mapa: registrar entrada e saída de hóspede e informar a próxima chegada.
2. **Esperado:** não vê Equipe, Gestão, custos nem conversas técnicas.

## 6. Convidado
1. Como Ana, num chamado em aberto: nome, WhatsApp e Gerar link. Abra "Abrir como convidado".
2. **Esperado:** vê só o chamado, sem nomes da equipe, com "Tenho interesse", "com condições" e "Não posso".
3. A Ana libera; o convidado inicia, conclui e anexa a nota. **Esperado:** a Ana vê valor e nota, e o "Aprovar os que não têm alerta" deixa de fora os que têm valor alto ou falta de nota.

## 7. Dois aparelhos
1. Computador como Ana e celular como Maria. Registre um problema no celular. **Esperado:** aparece no computador em cerca de 2 segundos, com a bolinha vermelha.
2. Escreva mensagens ao mesmo tempo nos dois. **Esperado:** as duas aparecem nos dois aparelhos.

## 8. Celular
1. Menu inferior cabe na tela, botões são fáceis de tocar e nada passa da largura da tela.
2. Leia o QR Code de presença (Equipe > QR Code) com a câmera do celular. **Esperado:** abre a tela de presença.

## 9. Login e permissões
1. Entre com senha errada. **Esperado:** mensagem única, sem dizer se o usuário existe.
2. Como Ana, abra a ficha de uma pessoa nova › Login no sistema, crie usuário e senha temporária. Entre com ele em outro aparelho. **Esperado:** pede nova senha antes de abrir o app.
3. Como Maria: não aparecem salários, despesas nem chamados de outras pessoas. Como Carlos: só os chamados atribuídos a ele.
4. Como Ana, desative o login da Maria. **Esperado:** a Maria é levada à tela de entrada e não consegue entrar.
5. Gere o link de um convidado e abra numa janela anônima. **Esperado:** só aparece aquele chamado, sem nomes da equipe.

## 10. Plano e cobrança
1. Crie um hotel novo (Criar conta do meu hotel). **Esperado:** Gestão › Plano mostra "Período de teste" com 14 dias.
2. Com o token de teste do Mercado Pago configurado, toque em Assinar, pague com um cartão de teste e volte. **Esperado:** o plano vira "Assinatura ativa" (use "Atualizar situação" se o aviso demorar).
3. Tente cadastrar mais quartos ou pessoas do que o plano permite. **Esperado:** o app avisa que o limite foi atingido e não grava.
4. Com o plano vencido (peça ao suporte para vencer a data de teste), altere qualquer coisa. **Esperado:** faixa vermelha "somente para leitura" e nada é salvo; depois de pagar, o que ficou pendente sincroniza sozinho.

## 11. Sem internet, avisos, backup e senha
1. Abra o app logado, coloque o celular em modo avião e recarregue. **Esperado:** abre, com a faixa "Sem conexão". Registre um problema e desligue o modo avião. **Esperado:** em poucos segundos o problema aparece nos outros aparelhos e a faixa some.
2. Minha conta › Ativar avisos neste aparelho (Android, ou iPhone com o app instalado). Em outro aparelho, abra um problema. **Esperado:** o primeiro recebe o aviso mesmo com a tela bloqueada.
3. Tela de entrada › Esqueci minha senha, com um usuário que tenha e-mail. **Esperado:** chega o e-mail; o link cria a senha nova; usar o mesmo link de novo é recusado.
4. Gestão › Cópia de segurança › Baixar backup agora. Apague ou altere algo e depois restaure pelo arquivo. **Esperado:** tudo volta ao que era; existe uma cópia "Antes de restaurar" para desfazer.

## 12. Termos, privacidade e exclusão
1. Criar conta de hotel: o botão só funciona com "Li e aceito" marcado. **Esperado:** links abrem Termos e Política em outra aba.
2. Criar o login de um funcionário e entrar com ele. **Esperado:** pede troca de senha e depois o aceite dos termos antes de abrir o app.
3. Minha conta › Excluir conta do hotel (gerente de um hotel de teste): senha errada ou código errado é recusado; com os dados certos o hotel é apagado e ninguém do hotel consegue mais entrar.

## Limites conhecidos do protótipo
- O aviso no celular com a tela bloqueada e o isolamento real de dados por pessoa dependem do servidor (Supabase).
- Fotos pesam: apague as de teste de vez em quando (pasta `data`) para o aplicativo não ficar lento.
