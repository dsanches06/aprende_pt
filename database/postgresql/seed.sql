-- Executar através de `npm run seed` em backend/.
-- Regista apenas referências; não copia nem importa conteúdo das fontes.

BEGIN;

-- A conta é criada uma única vez; o índice parcial impede outras contas teacher.
LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;

DO $seed$
DECLARE
    teacher_password_hash TEXT :=
        current_setting('app.teacher_password_hash', true);
BEGIN
    IF teacher_password_hash IS NULL
       OR teacher_password_hash !~ '^[$]2[ab][$][0-9]{2}[$][./A-Za-z0-9]{53}$' THEN
        RAISE EXCEPTION
            'Define uma palavra-passe teacher válida executando `npm run seed` em backend/.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM users
        WHERE email = 'teacher@aprende-pt.local'
          AND user_type = 'teacher'
    ) THEN
        UPDATE users
        SET name = 'Professor Aprende+ PT',
            password_hash = teacher_password_hash,
            status = 'active',
            updated_at = CURRENT_TIMESTAMP
        WHERE email = 'teacher@aprende-pt.local'
          AND user_type = 'teacher';
    ELSIF NOT EXISTS (
        SELECT 1
        FROM users
        WHERE email = 'teacher@aprende-pt.local'
           OR user_type = 'teacher'
    ) THEN
        INSERT INTO users (name, email, password_hash, user_type, status)
        VALUES (
            'Professor Aprende+ PT',
            'teacher@aprende-pt.local',
            teacher_password_hash,
            'teacher',
            'active'
        );
    ELSE
        RAISE EXCEPTION
            'Já existe uma conta teacher com outro email; a conta única reservada não foi criada.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM users
        WHERE email = 'teacher@aprende-pt.local'
          AND user_type = 'teacher'
    ) THEN
        RAISE EXCEPTION
            'Não foi criada a conta teacher; o email reservado já pode pertencer a outro papel.';
    END IF;
END
$seed$;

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
