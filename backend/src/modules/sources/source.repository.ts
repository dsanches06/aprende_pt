import type { Pool } from "pg";
import type { EducationalSource, SourceRepository } from "./source.types.js";

/** Forma das linhas devolvidas pela tabela educational_sources. */
type SourceRow = {
  id: number;
  name: string;
  url: string | null;
  document_version: string | null;
  access_type: string;
  last_updated: Date | null;
};

/** Colunas da tabela necessárias para construir a resposta da API. */
const sourceColumns =
  "id, name, url, document_version, access_type, last_updated";

/** Converte nomes e datas da linha PostgreSQL para o formato da API. */
function mapSource(row: SourceRow): EducationalSource {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    documentVersion: row.document_version,
    accessType: row.access_type,
    lastUpdated: row.last_updated?.toISOString() ?? null,
  };
}

/** Cria as operações de leitura do catálogo usando o pool PostgreSQL. */
export function createSourceRepository(pool: Pool): SourceRepository {
  return {
    /** Lista as fontes educativas por nome. */
    async list() {
      /** Linhas do catálogo ordenadas para apresentação na API. */
      const result = await pool.query<SourceRow>(
        `SELECT ${sourceColumns}
         FROM educational_sources
         ORDER BY name ASC`,
      );

      return result.rows.map(mapSource);
    },

    /** Obtém uma fonte pelo ID com uma consulta parametrizada. */
    async findById(id) {
      /** Resultado da consulta parametrizada pelo identificador recebido. */
      const result = await pool.query<SourceRow>(
        `SELECT ${sourceColumns}
         FROM educational_sources
         WHERE id = $1`,
        [id],
      );

      return result.rows[0] ? mapSource(result.rows[0]) : null;
    },
  };
}
