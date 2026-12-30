"use client";

import { StudentHeader } from '../../../components/student/StudentHeader';
import { DeadlineList } from '../../../components/student/DeadlineList';
import { NotificationFeed } from '../../../components/student/NotificationFeed';
import { useStudentSnapshot } from '../../../hooks/useStudentSnapshot';
import { RoleGate } from '../../../components/RoleGate';

const StudentDeadlinesPage = () => {
  const { data, error } = useStudentSnapshot();

  return (
    <RoleGate roles={["student"]}>
      <div className="space-y-4">
        <StudentHeader title="Deadlines & Notifications" />
        {error ? <p role="alert">Unable to load deadlines. Please try again.</p> : !data ? <p>Loading deadlines…</p> : <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DeadlineList data={data} />
          <NotificationFeed />
        </div>}
      </div>
    </RoleGate>
  );
};

export default StudentDeadlinesPage;
