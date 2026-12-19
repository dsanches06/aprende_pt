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
