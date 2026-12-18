import type { Pool } from "pg";
import type { EducationalSource, SourceRepository } from "./source.types.js";

type SourceRow = {
  id: number;
  name: string;
  url: string | null;
  document_version: string | null;
  access_type: string;
  last_updated: Date | null;
};

const sourceColumns =
  "id, name, url, document_version, access_type, last_updated";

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

export function createSourceRepository(pool: Pool): SourceRepository {
  return {
    async list() {
      const result = await pool.query<SourceRow>(
        `SELECT ${sourceColumns}
         FROM educational_sources
         ORDER BY name ASC`,
      );

      return result.rows.map(mapSource);
    },

    async findById(id) {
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
