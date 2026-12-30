import type { Request, Response } from 'express';
import { success } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import {
  registerStudent,
  registerFaculty,
  verifyEmail,
  login,
  refreshSession,
  logout,
  requestPasswordReset,
  resetPassword,
  listFacultyRequests,
  updateFacultyRequestStatus
} from '../services/authService';
import { authorize } from '../middleware/authorize';
import { authenticate } from '../middleware/authenticate';
import type { IFacultyRequestDocument } from '../models/FacultyRequest';
import type { IUserDocument } from '../models/User';
import { env } from '../config/env';
import type { CookieOptions } from 'express';

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/api/v1/auth'
};

const allowCookieMutation = (req: Request, res: Response): boolean => {
  const allowed = [env.FRONTEND_BASE_URL, ...(env.CORS_ALLOWED_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean) || [])];
  if (!req.get('Origin') || !allowed.includes(req.get('Origin')!)) {
    res.status(403).json({ success: false, error: { message: 'Origin not allowed', code: 403 } });
    return false;
  }
  return true;
};

const clearAuthCookies = (res: Response): void => {
  res.clearCookie('capmanage_refresh', cookieOptions);
  res.clearCookie('capmanage_remember', cookieOptions);
};

const setAuthCookies = (res: Response, token: string, expiresAt: Date, remember: boolean): void => {
  const options = remember ? { ...cookieOptions, expires: expiresAt } : cookieOptions;
  res.cookie('capmanage_refresh', token, options);
  res.cookie('capmanage_remember', remember ? '1' : '0', options);
};

const facultyRequestResponse = (request: IFacultyRequestDocument) => {
  const user = request.user as unknown as IUserDocument | null;
  return {
    _id: request._id,
    user: user ? { _id: user._id, name: user.name, email: user.email } : null,
    department: request.department,
    designation: request.designation,
    expertise: request.expertise,
    status: request.status,
    submittedAt: request.submittedAt,
    reviewedAt: request.reviewedAt,
    reviewedBy: request.reviewedBy,
    notes: request.notes
  };
};

export const registerStudentHandler = asyncHandler(async (req: Request, res: Response) => {
  await registerStudent(req.body);
  res.status(201).json(success({ message: 'Registration initiated. Check your email to verify.' }));
});

export const registerFacultyHandler = asyncHandler(async (req: Request, res: Response) => {
  const request = await registerFaculty(req.body);
  res.status(202).json(success({ requestId: request._id.toString(), status: request.status }));
});

export const verifyEmailHandler = asyncHandler(async (req: Request, res: Response) => {
  await verifyEmail(req.body.token);
  res.json(success({ message: 'Email verified successfully.' }));
});

export const loginHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await login(req.body.email, req.body.password, req.ip);
  setAuthCookies(res, result.refreshToken, result.refreshTokenExpiresAt, req.body.remember === true);
  const { refreshToken: _refreshToken, ...publicResult } = result;
  res.setHeader('Cache-Control', 'no-store');
  res.json(success(publicResult));
});

export const refreshHandler = asyncHandler(async (req: Request, res: Response) => {
  if (!allowCookieMutation(req, res)) return;
  const token = req.cookies?.capmanage_refresh;
  if (typeof token !== 'string') return res.status(401).json({ success: false, error: { message: 'Session required', code: 401 } });
  try {
    const result = await refreshSession(token, req.ip);
    setAuthCookies(res, result.refreshToken, result.refreshTokenExpiresAt, req.cookies?.capmanage_remember === '1');
    const { refreshToken: _refreshToken, ...publicResult } = result;
    res.setHeader('Cache-Control', 'no-store');
    return res.json(success(publicResult));
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode === 401) clearAuthCookies(res);
    throw error;
  }
});

export const logoutHandler = asyncHandler(async (req: Request, res: Response) => {
  if (!allowCookieMutation(req, res)) return;
  if (typeof req.cookies?.capmanage_refresh === 'string') await logout(req.cookies.capmanage_refresh, req.ip);
  clearAuthCookies(res);
  res.json(success({ message: 'Logged out successfully.' }));
});

export const requestPasswordResetHandler = asyncHandler(async (req: Request, res: Response) => {
  await requestPasswordReset(req.body.email);
  res.json(success({ message: 'If an account exists for this email, a reset link has been sent.' }));
});

export const resetPasswordHandler = asyncHandler(async (req: Request, res: Response) => {
  await resetPassword(req.body.token, req.body.password);
  res.json(success({ message: 'Password updated successfully.' }));
});

export const listFacultyRequestsHandler = [
  authorize(['admin']),
  asyncHandler(async (req: Request, res: Response) => {
    const raw = (req.query.status as string | undefined) ?? 'pending';
    const status = raw === 'approved' || raw === 'rejected' ? raw : 'pending';
    const requests = await listFacultyRequests(status);
    res.json(success({ requests: requests.map(facultyRequestResponse) }));
  })
];

export const updateFacultyRequestHandler = [
  authorize(['admin']),
  asyncHandler(async (req: Request, res: Response) => {
    const request = await updateFacultyRequestStatus(req.params.id, req.body.status, req.currentUser!);
    res.json(success({ request: facultyRequestResponse(request) }));
  })
];

export const getMeHandler = [
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const u = req.currentUser!;
    res.json(
      success({
        user: {
          _id: u._id,
          name: u.name,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
          isEmailVerified: u.isEmailVerified,
          facultyStatus: u.facultyStatus
        }
      })
    );
  })
];
