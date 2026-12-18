export type EducationalSource = {
  slug: string;
  name: string;
  url: string;
  category: "curriculum" | "assessment" | "learning_support";
  purpose: string;
  collectionStatus: "catalog_only";
};

export const educationalSources: readonly EducationalSource[] = [
  {
    slug: "dge",
    name: "Direção-Geral da Educação (DGE)",
    url: "https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario",
    category: "curriculum",
    purpose: "Referência curricular e Aprendizagens Essenciais do ensino secundário.",
    collectionStatus: "catalog_only",
  },
  {
    slug: "iave",
    name: "Instituto de Avaliação Educativa (IAVE)",
    url: "https://iave.pt/provas-e-exames/arquivo/",
    category: "assessment",
    purpose: "Arquivo de provas e exames disponibilizados pelo IAVE.",
    collectionStatus: "catalog_only",
  },
  {
    slug: "estudo-autonomo",
    name: "Estudo Autónomo",
    url: "https://estudoautonomo.dge.mec.pt/",
    category: "learning_support",
    purpose: "Recursos educativos de apoio ao estudo autónomo.",
    collectionStatus: "catalog_only",
  },
];
