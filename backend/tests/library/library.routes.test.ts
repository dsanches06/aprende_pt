import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildApp } from "../../src/app.js";
import type { AuthRepository, AuthUser } from "../../src/modules/auth/auth.types.js";
import type { CurriculumReviewRepository } from "../../src/modules/curriculum/curriculum-review.types.js";
import type {
  LibraryFileRecord,
  LibraryRepository,
  LibraryResource,
  NewLibraryResource,
} from "../../src/modules/library/library.types.js";
import type { SourceRepository } from "../../src/modules/sources/source.types.js";
import type { StudentLearningRepository } from "../../src/modules/student/student-learning.types.js";
import type { StudentProfileRepository } from "../../src/modules/student/student-profile.types.js";

const teacher: AuthUser = {
  id: 12,
  name: "Professora Exemplo",
  email: "professora@example.pt",
  passwordHash: "unused",
  userType: "teacher",
  status: "active",
};
const student: AuthUser = {
  ...teacher,
  id: 13,
  email: "aluno@example.pt",
  userType: "student",
};
const users = [teacher, student];

function createLibraryFixture() {
  const resources: LibraryResource[] = [];
  const files = new Map<number, LibraryFileRecord>();
  const repository: LibraryRepository = {
    list: async () => resources,
    create: async (input: NewLibraryResource) => {
      const id = resources.length + 1;
      const resource: LibraryResource = {
        id,
        title: input.title,
        description: input.description,
        subject: input.subject,
        schoolYear: input.schoolYear,
        resourceType: input.resourceType,
        url: input.url,
        fileUrl: input.storageKey
          ? `/api/library/resources/${id}/file`
          : null,
        originalFileName: input.originalFileName,
        fileSize: input.fileSize,
        createdAt: new Date("2026-12-25T00:00:00.000Z").toISOString(),
      };
      resources.push(resource);
      if (input.storageKey && input.originalFileName) {
        files.set(id, {
          storageKey: input.storageKey,
          originalFileName: input.originalFileName,
        });
      }
      return resource;
    },
    findFileById: async (id) => files.get(id) ?? null,
  };
  return { repository, resources };
}

function createTestApp(
  library: LibraryRepository,
  storageDirectory: string,
) {
  const auth: AuthRepository = {
    findByEmail: async (email) =>
      users.find((user) => user.email === email) ?? null,
    findById: async (id) => users.find((user) => user.id === id) ?? null,
    createStudent: async () => null,
  };
  const sources: SourceRepository = {
    list: async () => [],
    findById: async () => null,
  };
  const curriculumReview: CurriculumReviewRepository = {
    list: async () => ({
      items: [],
      total: 0,
      totalContents: 0,
      stats: {
        total: 0,
        pending: 0,
        validated: 0,
        adjustmentsRequired: 0,
        rejected: 0,
        lastReviewedAt: null,
      },
      page: 1,
      pageSize: 10,
      status: "all",
      search: "",
    }),
    saveAssessment: async () => null,
    listHistory: async () => [],
    updateContent: async () => false,
    updateExercise: async () => false,
    updateQuestion: async () => false,
    decide: async () => undefined,
  };
  const studentProfiles: StudentProfileRepository = {
    listSchoolYears: async () => [],
    findByUserId: async () => null,
    save: async () => null,
  };
  const studentLearning: StudentLearningRepository = {
    listPublishedContents: async () => [],
    findPublishedExercise: async () => null,
    submitAttempt: async () => null,
    listProgress: async () => [],
    listAttempts: async () => [],
  };

  return buildApp({
    sources,
    auth,
    curriculumReview,
    studentProfiles,
    studentLearning,
    library,
    libraryStorageDirectory: storageDirectory,
    jwtSecret: "test-secret-with-more-than-thirty-two-characters",
  });
}

function multipartPayload(
  boundary: string,
  pdf: Buffer,
  mimeType = "application/pdf",
  resourceType = "manual",
): Buffer {
  const fields = [
    ["title", "Manual de Matemática"],
    ["description", "Capítulo de números complexos."],
    ["subject", "Matemática A"],
    ["schoolYear", "12.º ano"],
    ["resourceType", resourceType],
  ]
    .map(
      ([name, value]) =>
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
    )
    .join("");
  return Buffer.concat([
    Buffer.from(fields),
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="manual.pdf"\r\nContent-Type: ${mimeType}\r\n\r\n`,
    ),
    pdf,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
}

test("Biblioteca lista recursos e permite ao professor registar vídeos HTTPS", async (t) => {
  const fixture = createLibraryFixture();
  const storageDirectory = await mkdtemp(join(tmpdir(), "aprende-library-"));
  const app = createTestApp(fixture.repository, storageDirectory);
  t.after(async () => {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  });

  const listResponse = await app.inject({
    method: "GET",
    url: "/api/library/resources",
  });
  assert.equal(listResponse.statusCode, 200);
  assert.deepEqual(listResponse.json().data, []);

  await app.ready();
  const teacherToken = app.jwt.sign({ sub: String(teacher.id) });
  const studentToken = app.jwt.sign({ sub: String(student.id) });
  const video = {
    title: "Aula de números complexos",
    description: "Introdução à forma trigonométrica.",
    subject: "Matemática A",
    schoolYear: "12.º ano",
    resourceType: "video",
    url: "https://example.com/aula",
  };

  const unauthorized = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    payload: video,
  });
  assert.equal(unauthorized.statusCode, 401);

  const forbidden = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: video,
  });
  assert.equal(forbidden.statusCode, 403);

  const created = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    headers: { authorization: `Bearer ${teacherToken}` },
    payload: video,
  });
  assert.equal(created.statusCode, 201);
  assert.equal(created.json().data.url, "https://example.com/aula");
  assert.equal(created.json().data.fileUrl, null);

  const invalidUrl = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    headers: { authorization: `Bearer ${teacherToken}` },
    payload: { ...video, url: "javascript:alert(1)" },
  });
  assert.equal(invalidUrl.statusCode, 400);
  assert.equal(fixture.resources.length, 1);
});

test("Biblioteca guarda PDFs enviados e disponibiliza visualização e download", async (t) => {
  const fixture = createLibraryFixture();
  const storageDirectory = await mkdtemp(join(tmpdir(), "aprende-library-"));
  const app = createTestApp(fixture.repository, storageDirectory);
  t.after(async () => {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  });
  await app.ready();
  const teacherToken = app.jwt.sign({ sub: String(teacher.id) });
  const boundary = "library-test-boundary";
  const pdf = Buffer.from("%PDF-1.7\nconteúdo de teste\n");

  const response = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    headers: {
      authorization: `Bearer ${teacherToken}`,
      "content-type": `multipart/form-data; boundary=${boundary}`,
    },
    payload: multipartPayload(boundary, pdf),
  });

  assert.equal(response.statusCode, 201);
  const resource = response.json().data as LibraryResource;
  assert.equal(resource.originalFileName, "manual.pdf");
  assert.equal(resource.fileSize, pdf.length);
  assert.equal(resource.fileUrl, "/api/library/resources/1/file");

  const unsupportedTypeResponse = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    headers: {
      authorization: `Bearer ${teacherToken}`,
      "content-type": "multipart/form-data; boundary=library-other-boundary",
    },
    payload: multipartPayload(
      "library-other-boundary",
      pdf,
      "application/pdf",
      "other",
    ),
  });
  assert.equal(unsupportedTypeResponse.statusCode, 400);

  const viewResponse = await app.inject({
    method: "GET",
    url: resource.fileUrl!,
  });
  assert.equal(viewResponse.statusCode, 200);
  assert.equal(viewResponse.headers["content-type"], "application/pdf");
  assert.equal(viewResponse.headers["content-disposition"], 'inline; filename="recurso-1.pdf"');
  assert.equal(viewResponse.body, pdf.toString());

  const downloadResponse = await app.inject({
    method: "GET",
    url: `${resource.fileUrl}?download=1`,
  });
  assert.equal(downloadResponse.statusCode, 200);
  assert.equal(
    downloadResponse.headers["content-disposition"],
    'attachment; filename="recurso-1.pdf"',
  );
});

test("Biblioteca rejeita ficheiros que não são PDFs", async (t) => {
  const fixture = createLibraryFixture();
  const storageDirectory = await mkdtemp(join(tmpdir(), "aprende-library-"));
  const app = createTestApp(fixture.repository, storageDirectory);
  t.after(async () => {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  });
  await app.ready();
  const teacherToken = app.jwt.sign({ sub: String(teacher.id) });
  const boundary = "library-invalid-boundary";

  const response = await app.inject({
    method: "POST",
    url: "/api/teacher/library/resources",
    headers: {
      authorization: `Bearer ${teacherToken}`,
      "content-type": `multipart/form-data; boundary=${boundary}`,
    },
    payload: multipartPayload(boundary, Buffer.from("not a PDF")),
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_LIBRARY_PDF");
  assert.equal(fixture.resources.length, 0);
});
