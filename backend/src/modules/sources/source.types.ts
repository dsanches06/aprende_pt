/** Representação pública de uma fonte educativa guardada na base de dados. */
export type EducationalSource = {
  id: number;
  name: string;
  url: string | null;
  documentVersion: string | null;
  accessType: string;
  lastUpdated: string | null;
};

/** Operações de persistência necessárias ao módulo de fontes. */
export type SourceRepository = {
  /** Devolve todas as fontes educativas ordenadas pelo repositório. */
  list(): Promise<EducationalSource[]>;

  /** Procura uma fonte pelo identificador ou devolve null se não existir. */
  findById(id: number): Promise<EducationalSource | null>;
};
