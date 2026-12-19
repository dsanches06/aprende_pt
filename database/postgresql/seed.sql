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

-- Guarda referências oficiais sem transferir nem extrair os PDFs.
INSERT INTO documents
    (source_id, title, url, mime_type, license_url, version, processing_status)
SELECT source.id,
       'Aprendizagens Essenciais de Matemática A - 12.º ano',
       'https://www.dge.mec.pt/sites/default/files/Curriculo/Aprendizagens_Essenciais/mat_a_12_-_vf.pdf',
       'application/pdf',
       NULL,
       'Revisão de 31/08/2026',
       'pending'
FROM educational_sources AS source
WHERE source.url = 'https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario'
  AND NOT EXISTS (
      SELECT 1
      FROM documents AS existing
      WHERE existing.source_id = source.id
        AND existing.url = 'https://www.dge.mec.pt/sites/default/files/Curriculo/Aprendizagens_Essenciais/mat_a_12_-_vf.pdf'
  );

UPDATE documents
SET title = 'Aprendizagens Essenciais de Matemática A - 12.º ano',
    version = 'Revisão de 31/08/2026'
WHERE url = 'https://www.dge.mec.pt/sites/default/files/Curriculo/Aprendizagens_Essenciais/mat_a_12_-_vf.pdf'
  AND source_id = (
      SELECT id
      FROM educational_sources
      WHERE url = 'https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario'
  );

INSERT INTO documents
    (source_id, title, url, mime_type, license_url, processing_status)
SELECT source.id,
       'Índice do Arquivo Oficial de Provas e Exames (referência; não consultado)',
       'https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html',
       'text/html',
       NULL,
       'pending'
FROM educational_sources AS source
WHERE source.url = 'https://eduqa.pt/arquivo-de-provas-e-exames/'
  AND NOT EXISTS (
      SELECT 1
      FROM documents AS existing
      WHERE existing.source_id = source.id
        AND existing.url = 'https://arquivo-provas.s3.eu-west-1.amazonaws.com/index.html'
  );

COMMIT;
