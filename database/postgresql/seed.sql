-- Executar ligado à base de dados learn_plus_pt.
-- Regista apenas referências; não copia nem importa conteúdo das fontes.
BEGIN;

INSERT INTO educational_sources (name, url, access_type)
SELECT source.name, source.url, 'reference_only'
FROM (
    VALUES
        (
            'Direção-Geral da Educação (DGE)',
            'https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario'
        ),
        (
            'Instituto de Educação, Qualidade e Avaliação (EduQA)',
            'https://eduqa.pt/arquivo-de-provas-e-exames/'
        ),
        (
            'Estudo Autónomo',
            'https://estudoautonomo.dge.mec.pt/'
        )
) AS source(name, url)
WHERE NOT EXISTS (
    SELECT 1
    FROM educational_sources AS existing
    WHERE existing.url = source.url
);

COMMIT;
