BEGIN;

ALTER TABLE study_plans
    ADD COLUMN IF NOT EXISTS observations TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS week_observations JSONB NOT NULL DEFAULT '[]'::jsonb;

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

COMMIT;
