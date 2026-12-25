import { apiMultipartRequest, apiRequest } from "./apiClient";

export const libraryResourceTypes = [
  "manual",
  "summary",
  "worksheet",
  "exam",
  "video",
] as const;

export type NewLibraryResourceType = (typeof libraryResourceTypes)[number];

export type LibraryResourceType =
  | (typeof libraryResourceTypes)[number]
  | "other";

export type LibraryResource = {
  id: number;
  title: string;
  description: string | null;
  subject: string;
  schoolYear: string;
  resourceType: LibraryResourceType;
  url: string | null;
  fileUrl: string | null;
  originalFileName: string | null;
  fileSize: number | null;
  createdAt: string;
};

export type NewLibraryResource =
  | {
      title: string;
      description: string;
      subject: string;
      schoolYear: string;
      resourceType: Exclude<LibraryResourceType, "video" | "other">;
      file: File;
    }
  | {
      title: string;
      description: string;
      subject: string;
      schoolYear: string;
      resourceType: "video";
      url: string;
    };

async function list(signal?: AbortSignal): Promise<LibraryResource[]> {
  return apiRequest<LibraryResource[]>("/api/library/resources", { signal });
}

async function create(
  token: string,
  resource: NewLibraryResource,
): Promise<LibraryResource> {
  if (resource.resourceType === "video") {
    return apiRequest<LibraryResource>("/api/teacher/library/resources", {
      method: "POST",
      token,
      body: resource,
    });
  }

  const body = new FormData();
  body.set("title", resource.title);
  body.set("description", resource.description);
  body.set("subject", resource.subject);
  body.set("schoolYear", resource.schoolYear);
  body.set("resourceType", resource.resourceType);
  body.set("file", resource.file);

  return apiMultipartRequest<LibraryResource>(
    "/api/teacher/library/resources",
    token,
    body,
  );
}

export const libraryService = { list, create };
