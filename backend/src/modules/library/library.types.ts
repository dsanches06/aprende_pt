export const LIBRARY_RESOURCE_TYPES = [
  "manual",
  "summary",
  "worksheet",
  "exam",
  "video",
] as const;

export type NewLibraryResourceType =
  (typeof LIBRARY_RESOURCE_TYPES)[number];

export type LibraryResourceType = NewLibraryResourceType | "other";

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
      description: string | null;
      subject: string;
      schoolYear: string;
      resourceType: Exclude<NewLibraryResourceType, "video">;
      url: null;
      storageKey: string;
      originalFileName: string;
      fileSize: number;
      createdBy: number;
    }
  | {
      title: string;
      description: string | null;
      subject: string;
      schoolYear: string;
      resourceType: "video";
      url: string;
      storageKey: null;
      originalFileName: null;
      fileSize: null;
      createdBy: number;
    };

export type LibraryFileRecord = {
  storageKey: string;
  originalFileName: string;
};

export interface LibraryRepository {
  list(): Promise<LibraryResource[]>;
  create(resource: NewLibraryResource): Promise<LibraryResource>;
  findFileById(id: number): Promise<LibraryFileRecord | null>;
}
