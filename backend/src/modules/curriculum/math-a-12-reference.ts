/** Referência curricular oficial usada para criar exercícios originais. */
export const MATH_A_12_CURRICULUM_REFERENCE = {
  sourceUrl:
    "https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario",
  documentUrl:
    "https://www.dge.mec.pt/sites/default/files/Curriculo/Aprendizagens_Essenciais/mat_a_12_-_vf.pdf",
  schoolYear: "12.º ano",
  level: "Ensino secundário",
  subject: "Matemática A",
  topics: [
    {
      name: "Números complexos",
      subtopics: [
        {
          name: "Forma algébrica e plano complexo",
          objective:
            "Representar números complexos, interpretar as suas componentes, módulo e conjugado, efetuar operações e relacionar os resultados com a representação no plano de Argand-Gauss.",
        },
        {
          name: "Forma trigonométrica",
          objective:
            "Converter números complexos entre formas algébrica e trigonométrica e aplicar operações, potências e raízes usando argumentos e propriedades geométricas.",
        },
      ],
    },
    {
      name: "Probabilidade",
      subtopics: [
        {
          name: "Fenómenos aleatórios e modelos finitos",
          objective:
            "Descrever experiências aleatórias por espaços amostrais e acontecimentos e construir modelos de probabilidade finitos adequados a situações concretas.",
        },
        {
          name: "Regras de probabilidade",
          objective:
            "Calcular probabilidades de acontecimentos e uniões, distinguindo situações equiprováveis em que a regra de Laplace é aplicável.",
        },
        {
          name: "Probabilidade condicionada e independência",
          objective:
            "Interpretar e calcular probabilidades condicionadas, usar regras do produto e representações em árvore ou tabelas, e testar a independência de acontecimentos.",
        },
        {
          name: "Distribuições em espaços finitos",
          objective:
            "Interpretar distribuições de probabilidade discretas, calcular o valor esperado e usar estes elementos para resolver problemas de fenómenos aleatórios.",
        },
        {
          name: "Modelo Normal",
          objective:
            "Interpretar o modelo Normal e determinar probabilidades associadas a intervalos, recorrendo a tecnologia quando apropriado.",
        },
      ],
    },
    {
      name: "Funções",
      subtopics: [
        {
          name: "Funções exponenciais e logarítmicas",
          objective:
            "Analisar funções exponenciais e logarítmicas, relacioná-las como funções inversas e resolver problemas de crescimento, decrescimento e escalas.",
        },
        {
          name: "Funções inversas e compostas",
          objective:
            "Determinar e interpretar funções inversas e compostas, tendo em conta os respetivos domínios e as relações entre representações.",
        },
        {
          name: "Derivadas e variação",
          objective:
            "Usar derivadas para estudar variação, monotonia e extremos de funções e interpretar resultados em problemas contextualizados.",
        },
        {
          name: "Continuidade e diferenciabilidade",
          objective:
            "Analisar continuidade e diferenciabilidade e relacionar propriedades locais das funções com os seus gráficos e comportamento.",
        },
        {
          name: "Resolução aproximada de equações",
          objective:
            "Localizar e determinar aproximações de soluções de equações por métodos numéricos ou gráficos, avaliando a adequação da precisão obtida.",
        },
      ],
    },
  ],
  optionalTopics: [
    "Introdução à inferência estatística",
    "Primitivas imediatas e integrais definidos",
    "Matrizes",
  ],
} as const;

/** Produz um resumo original para orientar a criação de exercícios. */
export function formatMathA12CurriculumReference(
  selectedTopic?: (typeof MATH_A_12_CURRICULUM_REFERENCE.topics)[number],
  selectedSubtopic?: (typeof MATH_A_12_CURRICULUM_REFERENCE.topics)[number]["subtopics"][number],
): string {
  /** Temas de referência selecionados ou a lista curricular completa. */
  const topics = selectedTopic
    ? [selectedTopic]
    : MATH_A_12_CURRICULUM_REFERENCE.topics;
  /** Texto organizado dos temas e objetivos para orientar a geração. */
  const topicText = topics
    .map((topic) => {
      /** Subtemas limitados à seleção, quando aplicável. */
      const subtopics =
        selectedTopic === topic && selectedSubtopic
          ? [selectedSubtopic]
          : topic.subtopics;
      return [
        topic.name,
        ...subtopics.map(
          (subtopic) => `- ${subtopic.name}: ${subtopic.objective}`,
        ),
      ].join("\n");
    })
    .join("\n\n");

  return [
    `Ano: ${MATH_A_12_CURRICULUM_REFERENCE.schoolYear}.`,
    `Nível: ${MATH_A_12_CURRICULUM_REFERENCE.level}.`,
    `Disciplina: ${MATH_A_12_CURRICULUM_REFERENCE.subject}.`,
    "Temas e objetivos resumidos para orientar a criação de materiais novos:",
    topicText,
    "Não incluas temas opcionais sem indicação da escola sobre qual foi escolhido.",
  ].join("\n\n");
}
