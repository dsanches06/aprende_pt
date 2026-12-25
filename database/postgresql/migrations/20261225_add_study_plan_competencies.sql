BEGIN;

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

COMMIT;
