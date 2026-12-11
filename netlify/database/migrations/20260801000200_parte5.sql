-- Parte 5: e-mail do usuário (recuperar senha) e avisos no celular (Web Push).
ALTER TABLE usuarios ADD COLUMN email TEXT;

-- Pedidos de nova senha: só o resumo do código fica no banco; vale por 1 hora e uma única vez.
CREATE TABLE redefinicoes (
  hash       TEXT PRIMARY KEY,
  hotel_id   TEXT   NOT NULL,
  usuario_id TEXT   NOT NULL,
  expira     BIGINT NOT NULL,
  criado_em  BIGINT NOT NULL
);
CREATE INDEX redefinicoes_usuario ON redefinicoes (hotel_id, usuario_id, criado_em);

-- Um aparelho que aceitou receber avisos.
CREATE TABLE push_inscricoes (
  endpoint   TEXT PRIMARY KEY,
  hotel_id   TEXT   NOT NULL,
  usuario_id TEXT   NOT NULL,
  p256dh     TEXT   NOT NULL,
  auth       TEXT   NOT NULL,
  criado_em  BIGINT NOT NULL
);
CREATE INDEX push_usuario ON push_inscricoes (hotel_id, usuario_id);
