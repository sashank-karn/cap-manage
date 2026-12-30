"use client";

import { StudentHeader } from '../../../components/student/StudentHeader';
import { ProjectProgress } from '../../../components/student/ProjectProgress';
import { MilestoneChart } from '../../../components/student/MilestoneChart';
import { SubmissionTable } from '../../../components/student/SubmissionTable';
import { useStudentSnapshot } from '../../../hooks/useStudentSnapshot';
import { RoleGate } from '../../../components/RoleGate';

const StudentProgressPage = () => {
  const { data, error } = useStudentSnapshot();

  return (
    <RoleGate roles={["student"]}>
      <div className="space-y-4">
        <StudentHeader title="Submissions & Progress" />
        {error ? <p role="alert">Unable to load progress. Please try again.</p> : !data ? <p>Loading progress…</p> : <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <ProjectProgress data={data} />
            <div className="mt-4">
              <SubmissionTable data={data} />
            </div>
          </div>
          <div>
            <MilestoneChart data={data} />
          </div>
        </div>}
      </div>
    </RoleGate>
  );
};

export default StudentProgressPage;
