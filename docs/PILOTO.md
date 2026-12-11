# Piloto com um hotel parceiro

Objetivo: descobrir, com um hotel de verdade, o que falta antes de vender, sem arriscar o negócio dele nem a sua reputação.

## 1. Quem escolher
- Um hotel ou pousada pequeno/médio (10 a 40 quartos), com um dono ou gerente que decida rápido e aceite conversar toda semana.
- Equipe que já usa celular no trabalho (camareiras, manutenção). Ideal: já sofre com recado perdido, falta de peça ou conta que ninguém sabe de onde veio.
- Relação de confiança: ele sabe que é um piloto e que o sistema ainda tem arestas.

## 2. Combinado por escrito (modelo, revisar com advogado)
- Piloto de **4 semanas**, gratuito (ou com desconto), sem multa para sair.
- O hotel usa dados reais da operação (equipe, quartos, chamados, estoque), **sem dados de hóspedes**.
- Termos de Uso e Política de Privacidade aceitos na criação da conta, como qualquer cliente.
- Você se compromete a: responder no WhatsApp em horário comercial (diga o prazo, ex.: até 2 horas), corrigir erros graves em até 2 dias úteis e **excluir todos os dados no fim, se o hotel pedir** (Minha conta › Excluir conta).
- O hotel se compromete a: usar de verdade, falar o que não funciona e participar de uma conversa de 20 minutos por semana.
- Combinar desde já o que acontece depois: continuar pagando o plano, ou encerrar.

## 3. Preparação (antes do primeiro dia)
- [ ] Site publicado em produção e smoke test passando (`docs/DEPLOY.md`).
- [ ] Criar o hotel (você mesmo, pela tela de cadastro, com o e-mail do gerente) e deixar o gerente trocar a senha.
- [ ] Cadastrar os quartos (Gestão › Quartos) e as categorias que o hotel realmente usa; apagar o que não usar.
- [ ] Cadastrar a equipe (nome, função, escala) e criar o login de cada pessoa (ficha da pessoa › Login no sistema), com senha temporária. Anotar o usuário de cada um numa folha para entregar.
- [ ] Cadastrar os principais itens de estoque (consumíveis, enxoval), com quantidade e mínimo.
- [ ] Conferir `SUPORTE_CONTATO` (o botão de suporte aparece em Minha conta).
- [ ] Testar o login de cada perfil num celular da equipe, com o app instalado.

## 4. Primeira semana: uso assistido
- Treinar por perfil, em 15 a 30 minutos cada, **no celular da própria pessoa**:
  - Camareira: registrar presença, abrir uma limpeza, marcar a lista, tirar a foto, registrar um problema.
  - Manutenção: ver a rota, aceitar, concluir, lançar peças e valor.
  - Recepção: registrar entrada e saída de quarto.
  - Gerente e supervisor: atribuir chamados, aprovar serviços, ver o painel.
- Ficar disponível todo dia. Anotar cada dúvida: dúvida repetida é problema de tela, não de pessoa.
- Pedir para ativar os avisos no celular (Minha conta) e confirmar que chegam.

## 5. Semanas 2 a 4: autonomia
- Você só responde dúvidas; o hotel conduz.
- Toda semana, 20 minutos de conversa com o gerente (roteiro abaixo).
- Na semana 3, testar com o hotel: assinar com cartão (cobrança real de baixo valor ou plano de teste), um backup e uma restauração em dia de pouco movimento, e usar sem internet.

## 6. O que medir
| Medida | Como ver | Bom sinal |
|---|---|---|
| Pessoas que usam toda semana | Quem tem registro (presença, limpeza ou chamado) por semana | 80% ou mais da equipe |
| Chamados abertos e resolvidos | Painel / lista de problemas | Quase tudo resolvido; sem chamado esquecido |
| Tempo até alguém assumir o chamado | Histórico do chamado | Cai ao longo das semanas |
| Limpezas feitas com foto e lista | Lista de limpezas | A maioria completa |
| Faltas de estoque | Estoque e compras | Menos "acabou e ninguém sabia" |
| Erros e travamentos | Anotados por você | Cada um com data, tela e o que a pessoa fez |
| Nota de 0 a 10 do gerente | Pergunta final | 8 ou mais |

## 7. Roteiro da conversa semanal (20 min)
1. O que ajudou esta semana? (um exemplo concreto)
2. O que atrapalhou ou deu raiva? (um exemplo concreto)
3. Alguém da equipe parou de usar? Por quê?
4. O que vocês ainda fazem fora do sistema (caderno, WhatsApp, planilha)? Isso mostra o que falta.
5. Teve algum erro, lentidão ou dado errado?
6. Se o sistema sumisse amanhã, o que fariam falta?

Anote as respostas com data. No fim do piloto, junte o que se repetiu.

## 8. Critérios para começar a vender
- [ ] O hotel usou sozinho por 2 semanas seguidas, sem você operar por ele.
- [ ] Nenhum erro grave aberto (perda de dados, tela travada, cobrança errada, pessoa vendo o que não devia).
- [ ] Pelo menos a metade da equipe usa toda semana.
- [ ] O gerente dá nota 8 ou mais e diz que pagaria o plano (e quanto).
- [ ] A cobrança, o backup e a restauração funcionaram numa situação real.
- [ ] Você sabe quanto tempo leva para colocar um hotel novo para rodar (meta: menos de 1 dia de trabalho seu).

## 9. Riscos e o que fazer
| Risco | Cuidado |
|---|---|
| Erro apaga ou mistura dados | Backup diário automático; peça ao gerente para baixar um backup na semana 1 e antes de qualquer mudança grande |
| Equipe não aceita o app | Treinar no celular de cada um; começar por poucas funções (presença, limpeza, problema); mostrar o ganho para a pessoa |
| Pouca internet no hotel | Mostrar o uso sem internet; testar nos andares com pouco sinal |
| Gerente esquece a senha | Cadastrar o e-mail dele; saber como recuperar |
| Dados de hóspedes entrando no sistema | Orientar a não registrar; é uma regra dos Termos |
| Você sobrecarregado de suporte | Combinar horário de resposta; guardar as dúvidas repetidas para virar melhoria |

## 10. Modelo de formulário de feedback (para a equipe)
1. Seu cargo: ______  2. Há quantos dias usa o app: ______
3. De 0 a 10, quão fácil é usar no dia a dia: ____
4. O que você mais usa: ______  5. O que você nunca usa e por quê: ______
6. Uma coisa que o app devia fazer e não faz: ______
7. Algo que deu erro ou confundiu: ______
8. Você prefere o app ou o jeito antigo? Por quê? ______

## 11. Encerrando o piloto
- Conversa final com os critérios da seção 8.
- Se for continuar: escolher o plano e assinar.
- Se for encerrar: oferecer o backup do hotel e, se pedir, excluir a conta (apaga tudo, inclusive fotos e cópias).
- Escrever o que aprendeu (melhorias, preço, treinamento) antes de abrir para outros hotéis.
