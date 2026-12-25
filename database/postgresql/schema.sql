-- Executar esta estrutura na base de dados learn_plus_pt.
-- A extensão pgvector tem de estar disponível no servidor PostgreSQL.
CREATE EXTENSION IF NOT EXISTS vector;

/* =========================================================================
   1. UTILIZADORES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    user_type VARCHAR(30) NOT NULL DEFAULT 'student',
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_users_type
        CHECK (user_type IN ('student', 'teacher')),
    CONSTRAINT chk_users_status
        CHECK (status IN ('active', 'inactive', 'suspended'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_single_teacher
    ON users (user_type)
    WHERE user_type = 'teacher';

/* =========================================================================
   2. CURRÍCULO E PERFIS DE ALUNO
   ========================================================================= */

CREATE TABLE IF NOT EXISTS school_years (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    level VARCHAR(100) NOT NULL,
    CONSTRAINT uq_school_years_name_level UNIQUE (name, level)
);

CREATE TABLE IF NOT EXISTS student_profiles (
    user_id INTEGER PRIMARY KEY,
    school_year_id INTEGER NOT NULL,
    academic_goal TEXT,
    learning_preferences JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_student_profiles_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_student_profiles_school_years
        FOREIGN KEY (school_year_id) REFERENCES school_years (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_student_profiles_school_year_id
    ON student_profiles (school_year_id);

CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school_year_id INTEGER NOT NULL,
    name VARCHAR(150) NOT NULL,
    CONSTRAINT uq_subjects_year_name UNIQUE (school_year_id, name),
    CONSTRAINT fk_subjects_school_years
        FOREIGN KEY (school_year_id) REFERENCES school_years (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS topics (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subject_id INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    CONSTRAINT uq_topics_subject_name UNIQUE (subject_id, name),
    CONSTRAINT fk_topics_subjects
        FOREIGN KEY (subject_id) REFERENCES subjects (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS subtopics (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    topic_id INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    CONSTRAINT uq_subtopics_topic_name UNIQUE (topic_id, name),
    CONSTRAINT fk_subtopics_topics
        FOREIGN KEY (topic_id) REFERENCES topics (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

COMMENT ON TABLE topics IS 'Temas curriculares de cada disciplina.';
COMMENT ON TABLE subtopics IS 'Matérias específicas organizadas dentro de cada tema curricular.';

/* =========================================================================
   3. CONTEÚDOS, FONTES E PROCESSAMENTO DE DOCUMENTOS
   ========================================================================= */

CREATE TABLE IF NOT EXISTS educational_sources (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    url VARCHAR(2048),
    document_version VARCHAR(100),
    access_type VARCHAR(50) NOT NULL,
    last_updated TIMESTAMP WITH TIME ZONE
);

COMMENT ON TABLE educational_sources IS 'Origens e referências dos conteúdos de aprendizagem.';

CREATE TABLE IF NOT EXISTS documents (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_id INTEGER,
    title VARCHAR(255) NOT NULL,
    url VARCHAR(2048),
    license_url VARCHAR(2048),
    storage_path VARCHAR(1024),
    mime_type VARCHAR(100),
    version VARCHAR(100),
    processing_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    content_hash CHAR(64) UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_documents_processing_status
        CHECK (processing_status IN ('pending', 'processing', 'processed', 'error')),
    CONSTRAINT fk_documents_educational_sources
        FOREIGN KEY (source_id) REFERENCES educational_sources (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

ALTER TABLE documents
    ADD COLUMN IF NOT EXISTS license_url VARCHAR(2048);

COMMENT ON COLUMN documents.license_url IS 'Licença aberta verificada explicitamente para o documento.';

CREATE INDEX IF NOT EXISTS ix_documents_source_id ON documents (source_id);

CREATE TABLE IF NOT EXISTS library_resources (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    description VARCHAR(1500),
    subject VARCHAR(120) NOT NULL,
    school_year VARCHAR(80) NOT NULL,
    resource_type VARCHAR(30) NOT NULL,
    resource_url VARCHAR(2048),
    storage_key VARCHAR(80) UNIQUE,
    original_file_name VARCHAR(255),
    file_size INTEGER,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_library_resources_type
        CHECK (resource_type IN ('manual', 'summary', 'worksheet', 'exam', 'video', 'other')),
    CONSTRAINT chk_library_resources_file
        CHECK (
            (resource_type = 'video'
                AND resource_url IS NOT NULL
                AND storage_key IS NULL
                AND original_file_name IS NULL
                AND file_size IS NULL)
            OR
            (resource_type <> 'video'
                AND resource_url IS NULL
                AND storage_key IS NOT NULL
                AND original_file_name IS NOT NULL
                AND file_size IS NOT NULL
                AND file_size > 0)
        ),
    CONSTRAINT fk_library_resources_users
        FOREIGN KEY (created_by) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_library_resources_type_created_at
    ON library_resources (resource_type, created_at DESC);

COMMENT ON TABLE library_resources IS 'Recursos educativos disponibilizados na biblioteca.';

CREATE TABLE IF NOT EXISTS document_pages (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id INTEGER NOT NULL,
    page_number INTEGER NOT NULL CHECK (page_number > 0),
    extracted_text TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_document_pages_number UNIQUE (document_id, page_number),
    CONSTRAINT fk_document_pages_documents
        FOREIGN KEY (document_id) REFERENCES documents (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ingestion_jobs (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_id INTEGER NOT NULL,
    document_id INTEGER,
    job_type VARCHAR(30) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    ai_model VARCHAR(150),
    ai_model_version VARCHAR(100),
    result JSONB,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT chk_ingestion_jobs_type
        CHECK (job_type IN ('collection', 'extraction', 'ocr', 'classification', 'indexing')),
    CONSTRAINT chk_ingestion_jobs_status
        CHECK (status IN ('pending', 'processing', 'review_required', 'completed', 'failed')),
    CONSTRAINT fk_ingestion_jobs_educational_sources
        FOREIGN KEY (source_id) REFERENCES educational_sources (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_ingestion_jobs_documents
        FOREIGN KEY (document_id) REFERENCES documents (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_ingestion_jobs_status_created
    ON ingestion_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS ix_ingestion_jobs_document_id
    ON ingestion_jobs (document_id);

COMMENT ON TABLE ingestion_jobs IS
    'Estado e histórico do processamento assíncrono de conteúdos educativos.';

CREATE TABLE IF NOT EXISTS learning_objectives (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subtopic_id INTEGER NOT NULL,
    document_page_id INTEGER,
    code VARCHAR(100),
    description TEXT NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_learning_objectives_subtopic_code UNIQUE (subtopic_id, code),
    CONSTRAINT chk_learning_objectives_status
        CHECK (status IN ('pending', 'validated', 'archived')),
    CONSTRAINT fk_learning_objectives_subtopics
        FOREIGN KEY (subtopic_id) REFERENCES subtopics (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_learning_objectives_document_pages
        FOREIGN KEY (document_page_id) REFERENCES document_pages (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS learning_contents (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subtopic_id INTEGER NOT NULL,
    source_id INTEGER,
    document_id INTEGER,
    title VARCHAR(255) NOT NULL,
    explanation TEXT NOT NULL,
    examples JSONB,
    learning_objectives JSONB NOT NULL,
    difficulty VARCHAR(20) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_learning_contents_difficulty
        CHECK (difficulty IN ('easy', 'medium', 'hard')),
    CONSTRAINT chk_learning_contents_status
        CHECK (status IN ('draft', 'in_review', 'published', 'archived')),
    CONSTRAINT fk_learning_contents_subtopics
        FOREIGN KEY (subtopic_id) REFERENCES subtopics (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_learning_contents_sources
        FOREIGN KEY (source_id) REFERENCES educational_sources (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_learning_contents_documents
        FOREIGN KEY (document_id) REFERENCES documents (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_learning_contents_subtopic_id
    ON learning_contents (subtopic_id);
CREATE INDEX IF NOT EXISTS ix_learning_contents_source_id
    ON learning_contents (source_id);
CREATE INDEX IF NOT EXISTS ix_learning_contents_document_id
    ON learning_contents (document_id);

COMMENT ON TABLE learning_objectives IS
    'Objetivos curriculares oficiais associados a subtemas e às respetivas fontes.';
COMMENT ON TABLE learning_contents IS
    'Explicações e exemplos de aprendizagem associados a subtemas e às respetivas fontes.';
COMMENT ON COLUMN learning_contents.learning_objectives IS
    'Objetivos didáticos específicos deste conteúdo.';

/* =========================================================================
   4. INTELIGÊNCIA ARTIFICIAL E BASE DE CONHECIMENTO
   ========================================================================= */

CREATE TABLE IF NOT EXISTS document_chunks (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id INTEGER NOT NULL,
    chunk_number INTEGER NOT NULL CHECK (chunk_number > 0),
    content TEXT NOT NULL,
    token_count INTEGER CHECK (token_count IS NULL OR token_count >= 0),
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_document_chunks_number UNIQUE (document_id, chunk_number),
    CONSTRAINT fk_document_chunks_documents
        FOREIGN KEY (document_id) REFERENCES documents (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS embeddings (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chunk_id INTEGER NOT NULL UNIQUE,
    model VARCHAR(150) NOT NULL,
    dimension INTEGER NOT NULL CHECK (dimension > 0),
    embedding VECTOR NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_embeddings_dimension
        CHECK (vector_dims(embedding) = dimension),
    CONSTRAINT fk_embeddings_document_chunks
        FOREIGN KEY (chunk_id) REFERENCES document_chunks (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

COMMENT ON TABLE embeddings IS
    'Representações vetoriais dos fragmentos, utilizadas na pesquisa semântica.';

CREATE TABLE IF NOT EXISTS ai_interactions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER,
    agent VARCHAR(100) NOT NULL,
    model VARCHAR(150),
    user_message TEXT NOT NULL,
    ai_response TEXT,
    context JSONB,
    status VARCHAR(30) NOT NULL DEFAULT 'started',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_ai_interactions_status
        CHECK (status IN ('started', 'completed', 'error')),
    CONSTRAINT fk_ai_interactions_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_ai_interactions_user_id
    ON ai_interactions (user_id);

/* =========================================================================
   5. PLANOS E SESSÕES DE ESTUDO
   ========================================================================= */

CREATE TABLE IF NOT EXISTS study_plans (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title VARCHAR(200) NOT NULL,
    goal TEXT,
    observations TEXT NOT NULL DEFAULT '',
    week_observations JSONB NOT NULL DEFAULT '[]'::jsonb,
    type VARCHAR(30) NOT NULL DEFAULT 'weekly',
    status VARCHAR(30) NOT NULL DEFAULT 'draft',
    purpose VARCHAR(30) NOT NULL DEFAULT 'revision',
    duration_weeks SMALLINT NOT NULL DEFAULT 4,
    audience_type VARCHAR(30) NOT NULL DEFAULT 'class',
    audience_label VARCHAR(200),
    start_date DATE NOT NULL,
    end_date DATE,
    ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_study_plans_type
        CHECK (type IN ('weekly', 'monthly', 'custom')),
    CONSTRAINT chk_study_plans_status
        CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived')),
    CONSTRAINT chk_study_plans_purpose
        CHECK (purpose IN ('exam_preparation', 'revision', 'reinforcement', 'personalized')),
    CONSTRAINT chk_study_plans_duration_weeks
        CHECK (duration_weeks BETWEEN 1 AND 52),
    CONSTRAINT chk_study_plans_audience_type
        CHECK (audience_type IN ('class', 'students', 'group')),
    CONSTRAINT chk_study_plans_dates
        CHECK (end_date IS NULL OR end_date >= start_date),
    CONSTRAINT fk_study_plans_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_study_plans_user_status
    ON study_plans (user_id, status);

CREATE TABLE IF NOT EXISTS study_plan_students (
    study_plan_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    PRIMARY KEY (study_plan_id, student_id),
    CONSTRAINT fk_study_plan_students_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_plan_students_users
        FOREIGN KEY (student_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_study_plan_students_student_id
    ON study_plan_students (student_id);

CREATE TABLE IF NOT EXISTS study_plan_subjects (
    study_plan_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    PRIMARY KEY (study_plan_id, subject_id),
    CONSTRAINT fk_study_plan_subjects_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_plan_subjects_subjects
        FOREIGN KEY (subject_id) REFERENCES subjects (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_study_plan_subjects_subject_id
    ON study_plan_subjects (subject_id);

CREATE TABLE IF NOT EXISTS study_plan_topics (
    study_plan_id INTEGER NOT NULL,
    topic_id INTEGER NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    PRIMARY KEY (study_plan_id, topic_id),
    CONSTRAINT fk_study_plan_topics_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_plan_topics_topics
        FOREIGN KEY (topic_id) REFERENCES topics (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_study_plan_topics_topic_id
    ON study_plan_topics (topic_id);

CREATE TABLE IF NOT EXISTS study_plan_learning_objectives (
    study_plan_id INTEGER NOT NULL,
    learning_objective_id INTEGER NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    PRIMARY KEY (study_plan_id, learning_objective_id),
    CONSTRAINT fk_study_plan_learning_objectives_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_plan_learning_objectives_objectives
        FOREIGN KEY (learning_objective_id) REFERENCES learning_objectives (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_study_plan_learning_objectives_objective_id
    ON study_plan_learning_objectives (learning_objective_id);

CREATE TABLE IF NOT EXISTS study_competencies (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(200) NOT NULL UNIQUE,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO study_competencies (name, display_order)
VALUES
    ('Compreender e aplicar conceitos matemáticos', 0),
    ('Resolver problemas com rigor', 1),
    ('Interpretar e analisar resultados', 2)
ON CONFLICT (name) DO UPDATE
SET display_order = EXCLUDED.display_order,
    is_active = TRUE;

CREATE TABLE IF NOT EXISTS study_plan_competencies (
    study_plan_id INTEGER NOT NULL,
    competency_id INTEGER NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    PRIMARY KEY (study_plan_id, competency_id),
    CONSTRAINT fk_study_plan_competencies_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_plan_competencies_competencies
        FOREIGN KEY (competency_id) REFERENCES study_competencies (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_study_plan_competencies_competency_id
    ON study_plan_competencies (competency_id);

CREATE TABLE IF NOT EXISTS study_plan_library_resources (
    study_plan_id INTEGER NOT NULL,
    library_resource_id INTEGER NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    PRIMARY KEY (study_plan_id, library_resource_id),
    CONSTRAINT fk_study_plan_library_resources_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_plan_library_resources_resources
        FOREIGN KEY (library_resource_id) REFERENCES library_resources (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_study_plan_library_resources_resource_id
    ON study_plan_library_resources (library_resource_id);

CREATE TABLE IF NOT EXISTS study_sessions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    study_plan_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    topic_id INTEGER,
    subtopic_id INTEGER,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    study_date DATE NOT NULL,
    start_time TIME,
    duration_minutes SMALLINT NOT NULL CHECK (duration_minutes > 0),
    daily_order INTEGER NOT NULL DEFAULT 0 CHECK (daily_order >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'planned',
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_study_sessions_status
        CHECK (status IN ('planned', 'in_progress', 'completed', 'cancelled')),
    CONSTRAINT fk_study_sessions_plans
        FOREIGN KEY (study_plan_id) REFERENCES study_plans (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_study_sessions_subjects
        FOREIGN KEY (subject_id) REFERENCES subjects (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_study_sessions_topics
        FOREIGN KEY (topic_id) REFERENCES topics (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_study_sessions_subtopics
        FOREIGN KEY (subtopic_id) REFERENCES subtopics (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_study_sessions_plan_date
    ON study_sessions (study_plan_id, study_date);
CREATE INDEX IF NOT EXISTS ix_study_sessions_subject_id
    ON study_sessions (subject_id);

/* =========================================================================
   6. EXAMES, EXERCÍCIOS, PERGUNTAS E AVALIAÇÕES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS exams (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id INTEGER NOT NULL,
    school_year_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    exam_year SMALLINT NOT NULL CHECK (exam_year BETWEEN 1900 AND 2155),
    exam_session VARCHAR(50),
    title VARCHAR(255) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'analyzing',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exams_document_year_exam_session
        UNIQUE (document_id, exam_year, exam_session),
    CONSTRAINT chk_exams_status
        CHECK (status IN ('analyzing', 'review_required', 'validated', 'archived')),
    CONSTRAINT fk_exams_documents
        FOREIGN KEY (document_id) REFERENCES documents (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exams_school_years
        FOREIGN KEY (school_year_id) REFERENCES school_years (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exams_subjects
        FOREIGN KEY (subject_id) REFERENCES subjects (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_exams_school_year_id ON exams (school_year_id);
CREATE INDEX IF NOT EXISTS ix_exams_subject_id ON exams (subject_id);

CREATE TABLE IF NOT EXISTS exam_questions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exam_id INTEGER NOT NULL,
    document_page_id INTEGER,
    question_number VARCHAR(50) NOT NULL,
    prompt TEXT NOT NULL,
    options JSONB,
    question_type VARCHAR(30) NOT NULL DEFAULT 'other',
    grading_criteria TEXT,
    correct_answer JSONB,
    difficulty VARCHAR(20),
    classification_confidence NUMERIC(4,3),
    classification_evidence TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    ai_model VARCHAR(150),
    ai_model_version VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_exam_questions_number UNIQUE (exam_id, question_number),
    CONSTRAINT chk_exam_questions_type
        CHECK (question_type IN ('multiple_choice', 'open_response', 'true_false', 'other')),
    CONSTRAINT chk_exam_questions_difficulty
        CHECK (difficulty IS NULL OR difficulty IN ('easy', 'medium', 'hard')),
    CONSTRAINT chk_exam_questions_confidence
        CHECK (classification_confidence IS NULL OR classification_confidence BETWEEN 0 AND 1),
    CONSTRAINT chk_exam_questions_status
        CHECK (status IN ('pending', 'review_required', 'validated', 'rejected')),
    CONSTRAINT fk_exam_questions_exams
        FOREIGN KEY (exam_id) REFERENCES exams (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_exam_questions_document_pages
        FOREIGN KEY (document_page_id) REFERENCES document_pages (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS question_topics (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question_exam_id INTEGER NOT NULL,
    topic_id INTEGER NOT NULL,
    subtopic_id INTEGER,
    learning_objective_id INTEGER,
    confidence NUMERIC(4,3) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    evidence TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_question_topics_questions
        FOREIGN KEY (question_exam_id) REFERENCES exam_questions (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_question_topics_topics
        FOREIGN KEY (topic_id) REFERENCES topics (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_question_topics_subtopics
        FOREIGN KEY (subtopic_id) REFERENCES subtopics (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_question_topics_objectives
        FOREIGN KEY (learning_objective_id) REFERENCES learning_objectives (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_question_topics_question
    ON question_topics (question_exam_id);
CREATE INDEX IF NOT EXISTS ix_question_topics_topic
    ON question_topics (topic_id);

CREATE TABLE IF NOT EXISTS exercises (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    subtopic_id INTEGER NOT NULL,
    learning_content_id INTEGER,
    title VARCHAR(255) NOT NULL,
    instructions TEXT,
    difficulty VARCHAR(20) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_exercises_difficulty
        CHECK (difficulty IN ('easy', 'medium', 'hard')),
    CONSTRAINT chk_exercises_status
        CHECK (status IN ('draft', 'published', 'archived')),
    CONSTRAINT fk_exercises_subtopics
        FOREIGN KEY (subtopic_id) REFERENCES subtopics (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exercises_learning_contents
        FOREIGN KEY (learning_content_id) REFERENCES learning_contents (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_exercises_subtopic_id ON exercises (subtopic_id);
CREATE INDEX IF NOT EXISTS ix_exercises_learning_content_id ON exercises (learning_content_id);

CREATE TABLE IF NOT EXISTS questions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exercise_id INTEGER NOT NULL,
    prompt TEXT NOT NULL,
    type VARCHAR(30) NOT NULL,
    options JSONB,
    correct_answer JSONB NOT NULL,
    explanation_answer TEXT,
    score NUMERIC(7,2) NOT NULL DEFAULT 1.00 CHECK (score >= 0),
    display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
    CONSTRAINT uq_questions_exercise_order UNIQUE (exercise_id, display_order),
    CONSTRAINT chk_questions_type
        CHECK (type IN ('multiple_choice', 'free_response', 'true_false')),
    CONSTRAINT fk_questions_exercises
        FOREIGN KEY (exercise_id) REFERENCES exercises (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS curriculum_question_reviews (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question_id INTEGER NOT NULL,
    teacher_id INTEGER NOT NULL,
    status VARCHAR(30) NOT NULL,
    observations TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_curriculum_question_reviews_status
        CHECK (status IN ('validated', 'adjustments_required', 'rejected')),
    CONSTRAINT fk_curriculum_question_reviews_questions
        FOREIGN KEY (question_id) REFERENCES questions (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_curriculum_question_reviews_teachers
        FOREIGN KEY (teacher_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_curriculum_question_reviews_question_history
    ON curriculum_question_reviews (question_id, reviewed_at DESC, id DESC);

COMMENT ON TABLE curriculum_question_reviews IS
    'Histórico append-only das avaliações docentes de perguntas curriculares.';

CREATE TABLE IF NOT EXISTS assessments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    exercise_id INTEGER NOT NULL,
    attempt SMALLINT NOT NULL DEFAULT 1 CHECK (attempt > 0),
    type VARCHAR(30) NOT NULL DEFAULT 'formative',
    status VARCHAR(30) NOT NULL DEFAULT 'not_started',
    score NUMERIC(8,2),
    max_score NUMERIC(8,2),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_assessments_user_exercise_attempt
        UNIQUE (user_id, exercise_id, attempt),
    CONSTRAINT chk_assessments_type
        CHECK (type IN ('diagnostic', 'formative', 'summative')),
    CONSTRAINT chk_assessments_status
        CHECK (status IN ('not_started', 'in_progress', 'completed', 'expired')),
    CONSTRAINT fk_assessments_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_assessments_exercises
        FOREIGN KEY (exercise_id) REFERENCES exercises (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS student_answers (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    assessment_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    answer JSONB NOT NULL,
    correct BOOLEAN,
    score_awarded NUMERIC(7,2) NOT NULL DEFAULT 0.00 CHECK (score_awarded >= 0),
    feedback TEXT,
    answered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_student_answers_assessment_question UNIQUE (assessment_id, question_id),
    CONSTRAINT fk_student_answers_assessments
        FOREIGN KEY (assessment_id) REFERENCES assessments (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_student_answers_questions
        FOREIGN KEY (question_id) REFERENCES questions (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_student_answers_question_id
    ON student_answers (question_id);

/* =========================================================================
   7. PROGRESSO E RECOMENDAÇÕES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS learning_progress (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    subtopic_id INTEGER NOT NULL,
    completion_percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00
        CHECK (completion_percentage BETWEEN 0 AND 100),
    mastery_level VARCHAR(30) NOT NULL DEFAULT 'not_started',
    last_activity_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_progress_user_subtopic UNIQUE (user_id, subtopic_id),
    CONSTRAINT chk_progress_mastery_level
        CHECK (mastery_level IN ('not_started', 'in_progress', 'mastered')),
    CONSTRAINT fk_learning_progress_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_learning_progress_subtopics
        FOREIGN KEY (subtopic_id) REFERENCES subtopics (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_learning_progress_subtopic_id
    ON learning_progress (subtopic_id);

CREATE TABLE IF NOT EXISTS recommendations (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    learning_content_id INTEGER,
    exercise_id INTEGER,
    topic_id INTEGER,
    title VARCHAR(255) NOT NULL,
    reason TEXT,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium',
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT chk_recommendations_priority
        CHECK (priority IN ('low', 'medium', 'high')),
    CONSTRAINT chk_recommendations_status
        CHECK (status IN ('pending', 'accepted', 'completed', 'dismissed')),
    CONSTRAINT fk_recommendations_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_recommendations_contents
        FOREIGN KEY (learning_content_id) REFERENCES learning_contents (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_recommendations_exercises
        FOREIGN KEY (exercise_id) REFERENCES exercises (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_recommendations_topics
        FOREIGN KEY (topic_id) REFERENCES topics (id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS ix_recommendations_user_status
    ON recommendations (user_id, status);

/* =========================================================================
   8. CALENDÁRIO E NOTIFICAÇÕES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS exam_calendar (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER,
    school_year_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    exam_date TIMESTAMP WITH TIME ZONE NOT NULL,
    exam_location VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_exam_calendar_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_exam_calendar_school_years
        FOREIGN KEY (school_year_id) REFERENCES school_years (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exam_calendar_subjects
        FOREIGN KEY (subject_id) REFERENCES subjects (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_exam_calendar_date
    ON exam_calendar (exam_date);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    read BOOLEAN NOT NULL DEFAULT FALSE,
    scheduled_for TIMESTAMP WITH TIME ZONE,
    sent_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notifications_users
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_notifications_user_read
    ON notifications (user_id, read);

/* =========================================================================
   9. COMPATIBILIDADE COM IDENTIFICADORES DA VERSÃO ANTERIOR
   ========================================================================= */

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'documents'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'documents'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE documents RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'document_pages'
          AND column_name = 'metadate'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'document_pages'
          AND column_name = 'metadata'
    ) THEN
        ALTER TABLE document_pages RENAME COLUMN metadate TO metadata;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'ingestion_jobs'
          AND column_name = 'errorr_message'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'ingestion_jobs'
          AND column_name = 'error_message'
    ) THEN
        ALTER TABLE ingestion_jobs RENAME COLUMN errorr_message TO error_message;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'learning_objectives'
          AND column_name = 'codigo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'learning_objectives'
          AND column_name = 'code'
    ) THEN
        ALTER TABLE learning_objectives RENAME COLUMN codigo TO code;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'learning_contents'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'learning_contents'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE learning_contents RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'document_chunks'
          AND column_name = 'metadate'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'document_chunks'
          AND column_name = 'metadata'
    ) THEN
        ALTER TABLE document_chunks RENAME COLUMN metadate TO metadata;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'study_plans'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'study_plans'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE study_plans RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'study_sessions'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'study_sessions'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE study_sessions RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exams'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exams'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE exams RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'question_topics'
          AND column_name = 'confianca'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'question_topics'
          AND column_name = 'confidence'
    ) THEN
        ALTER TABLE question_topics RENAME COLUMN confianca TO confidence;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'question_topics'
          AND column_name = 'evidencia'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'question_topics'
          AND column_name = 'evidence'
    ) THEN
        ALTER TABLE question_topics RENAME COLUMN evidencia TO evidence;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exercises'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exercises'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE exercises RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exercises'
          AND column_name = 'instrucoes'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exercises'
          AND column_name = 'instructions'
    ) THEN
        ALTER TABLE exercises RENAME COLUMN instrucoes TO instructions;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'recommendations'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'recommendations'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE recommendations RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exam_calendar'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'exam_calendar'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE exam_calendar RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'notifications'
          AND column_name = 'titulo'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'notifications'
          AND column_name = 'title'
    ) THEN
        ALTER TABLE notifications RENAME COLUMN titulo TO title;
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('learning_objectives')
          AND conname = 'uq_learning_objectives_subtopic_codigo'
    ) THEN
        ALTER TABLE learning_objectives
            RENAME CONSTRAINT uq_learning_objectives_subtopic_codigo
            TO uq_learning_objectives_subtopic_code;
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('exam_questions')
          AND conname = 'chk_exam_questions_confianca'
    ) THEN
        ALTER TABLE exam_questions
            RENAME CONSTRAINT chk_exam_questions_confianca
            TO chk_exam_questions_confidence;
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('questions')
          AND conname = 'chk_questions_type'
          AND pg_get_constraintdef(oid) LIKE '%resposta_livre%'
    ) THEN
        ALTER TABLE questions DROP CONSTRAINT chk_questions_type;
        UPDATE questions SET type = 'free_response' WHERE type = 'resposta_livre';
        ALTER TABLE questions
            ADD CONSTRAINT chk_questions_type
            CHECK (type IN ('multiple_choice', 'free_response', 'true_false'));
    END IF;
END;
$$;

/* =========================================================================
   10. ATUALIZAÇÃO AUTOMÁTICA DE DATAS
   ========================================================================= */

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_student_profiles_updated_at ON student_profiles;
CREATE TRIGGER trg_student_profiles_updated_at
BEFORE UPDATE ON student_profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_documents_updated_at ON documents;
CREATE TRIGGER trg_documents_updated_at
BEFORE UPDATE ON documents
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_learning_contents_updated_at ON learning_contents;
CREATE TRIGGER trg_learning_contents_updated_at
BEFORE UPDATE ON learning_contents
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_study_plans_updated_at ON study_plans;
CREATE TRIGGER trg_study_plans_updated_at
BEFORE UPDATE ON study_plans
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_learning_progress_updated_at ON learning_progress;
CREATE TRIGGER trg_learning_progress_updated_at
BEFORE UPDATE ON learning_progress
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
