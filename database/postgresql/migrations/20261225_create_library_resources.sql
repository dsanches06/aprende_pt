BEGIN;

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

COMMIT;
