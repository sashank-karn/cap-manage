import { test, expect } from '@playwright/test';

test('student downloads a submission using the authenticated API', async ({ page }) => {
  const project = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const submission = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  let downloadAuthorization = '';
  const origin = `http://localhost:${process.env.PORT || 3000}`;
  await page.route('http://localhost:5000/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-expose-headers': 'content-disposition'
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/auth/refresh')) return route.fulfill({ status: 200, headers, json: { data: { accessToken: 'test-access-token', user: { _id: 'cccccccccccccccccccccccc', name: 'Demo Student', email: 'student@example.invalid', role: 'student', isActive: true, isEmailVerified: true } } } });
    if (url.pathname.endsWith('/projects/student/projects')) return route.fulfill({ status: 200, headers, json: { data: [{ _id: project, name: 'Demo project' }] } });
    if (url.pathname.endsWith('/student/submissions/versions')) return route.fulfill({ status: 200, headers, json: { data: [{ submissionId: submission, versionNumber: 1, createdAt: '2026-01-01T00:00:00Z' }] } });
    if (url.pathname.endsWith(`/student/submissions/${submission}/versions/1/download`)) {
      downloadAuthorization = request.headers().authorization || '';
      return route.fulfill({ status: 200, headers: { ...headers, 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="sample.pdf"' }, body: '%PDF-test' });
    }
    return route.fulfill({ status: 200, headers, json: { data: [] } });
  });
  await page.goto('/student/submissions');
  await expect(page.getByText('Demo project')).toHaveCount(1);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('sample.pdf');
  expect(downloadAuthorization).toBe('Bearer test-access-token');
});
