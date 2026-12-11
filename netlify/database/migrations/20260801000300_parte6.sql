-- Parte 6: registro do aceite dos termos e exclusão de conta (LGPD).
ALTER TABLE usuarios ADD COLUMN aceite_versao TEXT;
ALTER TABLE usuarios ADD COLUMN aceite_em BIGINT;

-- Hotéis excluídos cujos arquivos ainda precisam ser apagados (rotina diária termina o serviço).
CREATE TABLE exclusoes (
  hotel_id  TEXT PRIMARY KEY,
  criado_em BIGINT NOT NULL
);
