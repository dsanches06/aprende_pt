BEGIN;

ALTER TABLE study_plans
    ADD COLUMN IF NOT EXISTS purpose VARCHAR(30) NOT NULL DEFAULT 'revision'
        CHECK (purpose IN ('exam_preparation', 'revision', 'reinforcement', 'personalized')),
    ADD COLUMN IF NOT EXISTS duration_weeks SMALLINT NOT NULL DEFAULT 4
        CHECK (duration_weeks BETWEEN 1 AND 52),
    ADD COLUMN IF NOT EXISTS audience_type VARCHAR(30) NOT NULL DEFAULT 'class'
        CHECK (audience_type IN ('class', 'students', 'group')),
    ADD COLUMN IF NOT EXISTS audience_label VARCHAR(200);

ALTER TABLE study_plans
    DROP CONSTRAINT IF EXISTS chk_study_plans_status;

ALTER TABLE study_plans
    ADD CONSTRAINT chk_study_plans_status
        CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived'));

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

COMMIT;
