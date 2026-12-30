-- Draft project and submission schema; the existing API is not wired to it yet.
CREATE TABLE projects (
  id char(24) PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  name text NOT NULL,
  description text,
  faculty_id char(24) REFERENCES users(id),
  progress_percent double precision NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projects_faculty_idx ON projects (faculty_id);

CREATE TABLE project_students (
  project_id char(24) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  student_id char(24) NOT NULL REFERENCES users(id),
  PRIMARY KEY (project_id, student_id)
);
CREATE INDEX project_students_student_idx ON project_students (student_id, project_id);

CREATE TABLE project_milestones (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id char(24) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  title text NOT NULL,
  due_date timestamptz NOT NULL,
  type text NOT NULL CHECK (type IN ('synopsis', 'midterm', 'final', 'custom')),
  description text,
  status text NOT NULL CHECK (status IN ('pending', 'completed', 'late')),
  completed_at timestamptz,
  notes text,
  UNIQUE (project_id, position)
);

CREATE TABLE submissions (
  id char(24) PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  project_id char(24) NOT NULL REFERENCES projects(id),
  milestone_type text NOT NULL,
  student_id char(24) NOT NULL REFERENCES users(id),
  faculty_id char(24) REFERENCES users(id),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under-review', 'approved', 'revisions-requested')),
  rubric_scores jsonb,
  total_score double precision,
  revision_due_date timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX submissions_project_milestone_idx ON submissions (project_id, milestone_type);

CREATE TABLE submission_versions (
  submission_id char(24) NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number > 0),
  file_url text NOT NULL,
  checksum text,
  comments text,
  original_name text,
  mime_type text,
  size bigint CHECK (size >= 0),
  encryption jsonb,
  virus_scan jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (submission_id, version_number)
);
