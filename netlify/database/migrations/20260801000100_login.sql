-- Login real e isolamento por hotel.
ALTER TABLE hoteis ADD COLUMN slug TEXT UNIQUE;
ALTER TABLE hoteis ADD COLUMN demo BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE usuarios (
  hotel_id      TEXT    NOT NULL REFERENCES hoteis(id) ON DELETE CASCADE,
  id            TEXT    NOT NULL,
  pessoa_id     TEXT    NOT NULL,
  login         TEXT    NOT NULL,
  papel         TEXT    NOT NULL,
  senha_hash    TEXT    NOT NULL,
  ativo         BOOLEAN NOT NULL DEFAULT true,
  falhas        INTEGER NOT NULL DEFAULT 0,
  bloqueado_ate BIGINT  NOT NULL DEFAULT 0,
  trocar_senha  BOOLEAN NOT NULL DEFAULT false,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (hotel_id, id),
  UNIQUE (hotel_id, login),
  UNIQUE (hotel_id, pessoa_id)
);

-- Só o resumo (hash) do código da sessão fica no banco; o código em si fica no cookie do aparelho.
CREATE TABLE sessoes (
  hash       TEXT PRIMARY KEY,
  hotel_id   TEXT   NOT NULL,
  usuario_id TEXT   NOT NULL,
  expira     BIGINT NOT NULL,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessoes_usuario ON sessoes (hotel_id, usuario_id);

-- Acha o chamado pelo código do link do convidado.
CREATE INDEX registros_convite ON registros ((dados->'convite'->>'token')) WHERE lista = 'chamados';
