import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { FastifyPluginAsync } from "fastify";
import type { MultipartFields, MultipartFile } from "@fastify/multipart";
import { requireTeacher } from "../auth/auth.routes.js";
import type { AuthRepository } from "../auth/auth.types.js";
import {
  isRecord,
  parsePositiveId,
} from "../../utils/validation.js";
import {
  LIBRARY_RESOURCE_TYPES,
  type LibraryRepository,
  type NewLibraryResourceType,
} from "./library.types.js";

export const MAX_LIBRARY_PDF_FILE_SIZE = 20 * 1024 * 1024;

type LibraryRouteOptions = {
  authRepository: AuthRepository;
  repository: LibraryRepository;
  storageDirectory?: string;
};

type ResourceMetadata = {
  title: string;
  description: string | null;
  subject: string;
  schoolYear: string;
  resourceType: NewLibraryResourceType;
};

function isLibraryResourceType(
  value: unknown,
): value is NewLibraryResourceType {
  return (
    typeof value === "string" &&
    LIBRARY_RESOURCE_TYPES.some((type) => type === value)
  );
}

function readStringField(
  fields: MultipartFields,
  name: string,
): string | undefined {
  const field = fields[name];
  if (!field || Array.isArray(field) || field.type !== "field") {
    return undefined;
  }
  return typeof field.value === "string" ? field.value : undefined;
}

function parseResourceMetadata(
  value: unknown,
): ResourceMetadata | undefined {
  if (!isRecord(value)) return undefined;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const description =
    typeof value.description === "string" && value.description.trim()
      ? value.description.trim()
      : null;
  const subject = typeof value.subject === "string" ? value.subject.trim() : "";
  const schoolYear =
    typeof value.schoolYear === "string" ? value.schoolYear.trim() : "";
  const resourceType = isLibraryResourceType(value.resourceType)
    ? value.resourceType
    : undefined;

  if (
    !title ||
    title.length > 180 ||
    (description !== null && description.length > 1500) ||
    !subject ||
    subject.length > 120 ||
    !schoolYear ||
    schoolYear.length > 80 ||
    !resourceType
  ) {
    return undefined;
  }

  return { title, description, subject, schoolYear, resourceType };
}

function parseVideoUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value.trim());
    if (
      url.protocol !== "https:" ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return undefined;
    }
    const normalizedUrl = url.toString();
    return normalizedUrl.length <= 2048 ? normalizedUrl : undefined;
  } catch {
    return undefined;
  }
}

function isUuidPdfKey(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i.test(
    value,
  );
}

const libraryRoutes: FastifyPluginAsync<LibraryRouteOptions> = async (
  app,
  options,
) => {
  const requireActiveTeacher = requireTeacher(options.authRepository);
  const storageDirectory = resolve(
    options.storageDirectory ?? join(process.cwd(), "storage", "library"),
  );

  app.get("/api/library/resources", async () => ({
    data: await options.repository.list(),
  }));

  app.get<{
    Params: { id: string };
    Querystring: { download?: string };
  }>("/api/library/resources/:id/file", async (request, reply) => {
    const id = parsePositiveId(request.params.id);
    if (id === undefined) {
      return reply.code(400).send({
        error: {
          code: "INVALID_LIBRARY_RESOURCE_ID",
          message: "O identificador do recurso tem de ser positivo.",
        },
      });
    }

    const file = await options.repository.findFileById(id);
    if (!file || !isUuidPdfKey(file.storageKey)) {
      return reply.code(404).send({
        error: {
          code: "LIBRARY_FILE_NOT_FOUND",
          message: "O ficheiro deste recurso não foi encontrado.",
        },
      });
    }

    const filePath = join(storageDirectory, file.storageKey);
    try {
      const fileStats = await stat(filePath);
      if (!fileStats.isFile()) {
        return reply.code(404).send({
          error: {
            code: "LIBRARY_FILE_NOT_FOUND",
            message: "O ficheiro deste recurso não foi encontrado.",
          },
        });
      }
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return reply.code(404).send({
          error: {
            code: "LIBRARY_FILE_NOT_FOUND",
            message: "O ficheiro deste recurso não foi encontrado.",
          },
        });
      }
      throw error;
    }

    const disposition =
      request.query.download === "1" ? "attachment" : "inline";
    return reply
      .type("application/pdf")
      .header("Content-Disposition", `${disposition}; filename="recurso-${id}.pdf"`)
      .send(createReadStream(filePath));
  });

  app.post(
    "/api/teacher/library/resources",
    { preHandler: requireActiveTeacher },
    async (request, reply) => {
      if (!request.isMultipart()) {
        const metadata = parseResourceMetadata(request.body);
        if (!metadata || metadata.resourceType !== "video") {
          return reply.code(400).send({
            error: {
              code: "INVALID_LIBRARY_RESOURCE",
              message:
                "Indica os dados do recurso e usa um URL HTTPS para vídeos.",
            },
          });
        }

        const url = parseVideoUrl(
          isRecord(request.body) ? request.body.url : undefined,
        );
        if (!url) {
          return reply.code(400).send({
            error: {
              code: "INVALID_LIBRARY_VIDEO_URL",
              message: "O vídeo tem de ter um URL HTTPS válido.",
            },
          });
        }

        const resource = await options.repository.create({
          ...metadata,
          resourceType: "video",
          url,
          storageKey: null,
          originalFileName: null,
          fileSize: null,
          createdBy: Number(request.user.sub),
        });
        return reply.code(201).send({ data: resource });
      }

      let upload: MultipartFile | undefined;
      try {
        upload = await request.file({
          limits: {
            fileSize: MAX_LIBRARY_PDF_FILE_SIZE,
            files: 1,
            fields: 5,
            parts: 6,
            fieldSize: 1500,
          },
        });
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          return reply.code(413).send({
            error: {
              code: "LIBRARY_FILE_TOO_LARGE",
              message: "O PDF não pode exceder 20 MB.",
            },
          });
        }
        throw error;
      }

      if (!upload) {
        return reply.code(400).send({
          error: {
            code: "LIBRARY_FILE_REQUIRED",
            message: "Seleciona um ficheiro PDF para o recurso.",
          },
        });
      }

      let fileBuffer: Buffer;
      try {
        fileBuffer = await upload.toBuffer();
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          return reply.code(413).send({
            error: {
              code: "LIBRARY_FILE_TOO_LARGE",
              message: "O PDF não pode exceder 20 MB.",
            },
          });
        }
        throw error;
      }

      const metadata = parseResourceMetadata({
        title: readStringField(upload.fields, "title"),
        description: readStringField(upload.fields, "description"),
        subject: readStringField(upload.fields, "subject"),
        schoolYear: readStringField(upload.fields, "schoolYear"),
        resourceType: readStringField(upload.fields, "resourceType"),
      });
      if (!metadata || metadata.resourceType === "video") {
        return reply.code(400).send({
          error: {
            code: "INVALID_LIBRARY_RESOURCE",
            message: "Preenche os dados do recurso antes de guardar.",
          },
        });
      }

      if (
        upload.fieldname !== "file" ||
        upload.mimetype !== "application/pdf" ||
        !upload.filename.toLowerCase().endsWith(".pdf") ||
        fileBuffer.length < 5 ||
        fileBuffer.subarray(0, 5).toString("ascii") !== "%PDF-"
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_LIBRARY_PDF",
            message: "O ficheiro tem de ser um PDF válido.",
          },
        });
      }

      const storageKey = `${randomUUID()}.pdf`;
      const filePath = join(storageDirectory, storageKey);
      await mkdir(storageDirectory, { recursive: true });
      await writeFile(filePath, fileBuffer, { flag: "wx" });

      let resourceCreated = false;
      try {
        const resource = await options.repository.create({
          ...metadata,
          resourceType: metadata.resourceType,
          url: null,
          storageKey,
          originalFileName: upload.filename.slice(0, 255),
          fileSize: fileBuffer.length,
          createdBy: Number(request.user.sub),
        });
        resourceCreated = true;
        return reply.code(201).send({ data: resource });
      } finally {
        if (!resourceCreated) await unlink(filePath);
      }
    },
  );
};

export default libraryRoutes;
