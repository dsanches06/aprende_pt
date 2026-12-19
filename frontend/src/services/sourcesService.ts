import { apiRequest } from "./apiClient";

/** Fonte educativa devolvida pelo catálogo público da API. */
export type EducationalSource = {
  id: number;
  name: string;
  url: string | null;
  documentVersion: string | null;
  accessType: string;
  lastUpdated: string | null;
};

/** Lista as fontes educativas atualmente disponíveis no catálogo. */
async function list(): Promise<EducationalSource[]> {
  return apiRequest<EducationalSource[]>("/api/sources");
}

/** Consulta uma fonte educativa específica através do seu identificador. */
async function getById(id: number): Promise<EducationalSource> {
  return apiRequest<EducationalSource>(`/api/sources/${id}`);
}

/** Operações públicas de consulta do catálogo de fontes educativas. */
export const sourcesService = {
  list,
  getById,
};
