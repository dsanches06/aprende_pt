export type EducationalSource = {
  id: number;
  name: string;
  url: string | null;
  documentVersion: string | null;
  accessType: string;
  lastUpdated: string | null;
};

export type SourceRepository = {
  list(): Promise<EducationalSource[]>;
  findById(id: number): Promise<EducationalSource | null>;
};
