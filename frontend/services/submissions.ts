import api from './api';

export type UploadResult = { id: string; version: number };
export type VersionInfo = { versionNumber: number; createdAt: string; checksum?: string; submissionId?: string };

export async function uploadSubmission(form: { projectId: string; milestoneType: string; file: File }, onProgress?: (pct: number) => void): Promise<UploadResult> {
  const fd = new FormData();
  fd.append('projectId', form.projectId);
  fd.append('milestoneType', form.milestoneType);
  fd.append('file', form.file);
  const { data } = await api.post('/student/submissions/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (!onProgress) return;
      if (typeof e.total === 'number' && e.total > 0) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    }
  });
  return data.data as UploadResult;
}

export async function listVersions(projectId: string, milestoneType: string, studentId?: string): Promise<VersionInfo[]> {
  const params: any = { projectId, milestoneType }; if (studentId) params.studentId = studentId;
  const { data } = await api.get('/student/submissions/versions', { params });
  return data.data as VersionInfo[];
}

export async function completeMilestone(projectId: string, milestoneType: string, notes?: string): Promise<void> {
  await api.post('/student/projects/milestones/complete', { projectId, milestoneType, notes });
}

export async function openSubmissionFile(id: string, version: number, preview: boolean): Promise<void> {
  // Open synchronously while handling the click so browsers do not block the preview tab.
  const tab = preview ? window.open('', '_blank') : null;
  if (preview && !tab) throw new Error('Allow pop-ups to preview files.');
  if (tab) tab.opener = null;
  try {
    const response = await api.get(`/student/submissions/${encodeURIComponent(id)}/versions/${version}/${preview ? 'preview' : 'download'}`, { responseType: 'blob' });
    const contentType = String(response.headers['content-type'] || '').split(';')[0].toLowerCase();
    const canPreview = preview && (contentType === 'application/pdf' || contentType === 'video/mp4');
    const blob = new Blob([response.data], { type: canPreview ? contentType : 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    if (canPreview && tab) {
      tab.location.href = url;
    } else {
      tab?.close();
      const disposition = String(response.headers['content-disposition'] || '');
      const name = disposition.match(/filename="([^"\r\n]+)"/i)?.[1]?.replace(/[/\\\x00-\x1f]/g, '_') || `submission-v${version}`;
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
