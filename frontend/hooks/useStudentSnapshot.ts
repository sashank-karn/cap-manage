"use client";

import useSWR from 'swr';
import { useAuth } from '../context/AuthContext';
import { fetchStudentDashboard } from '../services/studentDashboard';

export function useStudentSnapshot() {
  const { user, initialized } = useAuth();
  return useSWR(initialized && user?.role === 'student' ? ['student-snapshot', user._id] : null, fetchStudentDashboard);
}
