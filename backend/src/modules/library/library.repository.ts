import type { Pool } from "pg";
import type {
  LibraryFileRecord,
  LibraryRepository,
  LibraryResource,
  LibraryResourceType,
  NewLibraryResource,
} from "./library.types.js";

type LibraryResourceRow = {
  id: number;
  title: string;
  description: string | null;
  subject: string;
  school_year: string;
  resource_type: LibraryResourceType;
  resource_url: string | null;
  storage_key: string | null;
  original_file_name: string | null;
  file_size: number | null;
  created_at: Date;
};

const libraryResourceColumns =
  "id, title, description, subject, school_year, resource_type, resource_url, storage_key, original_file_name, file_size, created_at";

function mapResource(row: LibraryResourceRow): LibraryResource {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    subject: row.subject,
    schoolYear: row.school_year,
    resourceType: row.resource_type,
    url: row.resource_url,
    fileUrl: row.storage_key
      ? `/api/library/resources/${row.id}/file`
      : null,
    originalFileName: row.original_file_name,
    fileSize: row.file_size,
    createdAt: row.created_at.toISOString(),
  };
}

export function createLibraryRepository(pool: Pool): LibraryRepository {
  return {
    async list() {
      const result = await pool.query<LibraryResourceRow>(
        `SELECT ${libraryResourceColumns}
         FROM library_resources
         ORDER BY created_at DESC, id DESC`,
      );

      return result.rows.map(mapResource);
    },

    async create(resource: NewLibraryResource) {
      const result = await pool.query<LibraryResourceRow>(
        `INSERT INTO library_resources
           (title, description, subject, school_year, resource_type,
            resource_url, storage_key, original_file_name, file_size, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING ${libraryResourceColumns}`,
        [
          resource.title,
          resource.description,
          resource.subject,
          resource.schoolYear,
          resource.resourceType,
          resource.url,
          resource.storageKey,
          resource.originalFileName,
          resource.fileSize,
          resource.createdBy,
        ],
      );

      return mapResource(result.rows[0]);
    },

    async findFileById(id: number): Promise<LibraryFileRecord | null> {
      const result = await pool.query<LibraryFileRecord>(
        `SELECT storage_key AS "storageKey",
                original_file_name AS "originalFileName"
         FROM library_resources
         WHERE id = $1 AND storage_key IS NOT NULL`,
        [id],
      );

      return result.rows[0] ?? null;
    },
  };
}
