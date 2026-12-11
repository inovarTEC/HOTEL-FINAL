-- Hotel Task: base da sincronização. Um hotel por linha; cada registro do app vira uma linha.
-- "rev" é um contador que sobe a cada gravação: o aparelho pede só o que tem rev maior que o dele.
CREATE TABLE hoteis (
  id        TEXT PRIMARY KEY,
  nome      TEXT,
  rev       BIGINT NOT NULL DEFAULT 0,
  epoch     BIGINT NOT NULL DEFAULT 1,
  meta      JSONB  NOT NULL DEFAULT '{}'::jsonb,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE registros (
  hotel_id TEXT   NOT NULL REFERENCES hoteis(id) ON DELETE CASCADE,
  lista    TEXT   NOT NULL,
  id       TEXT   NOT NULL,
  dados    JSONB  NOT NULL,
  u        BIGINT NOT NULL DEFAULT 0,
  rev      BIGINT NOT NULL,
  PRIMARY KEY (hotel_id, lista, id)
);

CREATE INDEX registros_hotel_rev ON registros (hotel_id, rev);
