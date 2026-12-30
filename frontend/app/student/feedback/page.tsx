"use client";

import { StudentHeader } from '../../../components/student/StudentHeader';
import { ActivitiesFeed } from '../../../components/student/ActivitiesFeed';
import { FeedbackCards } from '../../../components/student/FeedbackCards';
import { useStudentSnapshot } from '../../../hooks/useStudentSnapshot';
import { RoleGate } from '../../../components/RoleGate';

const StudentFeedbackPage = () => {
  const { data, error } = useStudentSnapshot();

  return (
    <RoleGate roles={["student"]}>
      <div className="space-y-4">
        <StudentHeader title="Feedback & Activities" />
        {error ? <p role="alert">Unable to load feedback. Please try again.</p> : !data ? <p>Loading feedback…</p> : <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ActivitiesFeed data={data} />
          <FeedbackCards data={data} />
        </div>}
      </div>
    </RoleGate>
  );
};

export default StudentFeedbackPage;
