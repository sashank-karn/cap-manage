import request from 'supertest';
import app from '../app';
import { User } from '../models/User';

jest.mock('../utils/mailer', () => ({
  sendMail: jest.fn().mockResolvedValue(undefined)
}));

describe('Auth session: refresh and logout (state transition, decision table)', () => {
  const student = {
    name: 'Sess Student',
    email: 'sess@example.com',
    enrollmentId: 'ENR-500',
    password: 'Strong@123'
  };

  it('issues new tokens on refresh and revokes old refresh on logout', async () => {
    // Register
    await request(app).post('/api/v1/auth/register/student').send(student).expect(201);
    const created = await User.findOne({ email: student.email });
    expect(created).toBeTruthy();

    // Verify email
    await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: created!.emailVerificationToken })
      .expect(200);

    // Login
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: student.email, password: student.password })
      .expect(200);

    const { accessToken, refreshToken } = login.body.data;
    expect(accessToken).toBeDefined();
    expect(refreshToken).toBeUndefined();
    const cookies = login.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((cookie) => cookie.startsWith('capmanage_refresh=') && cookie.includes('HttpOnly'))).toBe(true);

    // Refresh -> new pair
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', cookies)
      .send({})
      .expect(200);
    expect(refreshed.body.data.accessToken).toBeDefined();
    expect(refreshed.body.data.refreshToken).toBeUndefined();
    const newCookies = refreshed.headers['set-cookie'] as unknown as string[];
    expect(newCookies[0]).not.toEqual(cookies[0]);

    // Logout old token (should revoke)
    await request(app).post('/api/v1/auth/logout').set('Origin', 'http://localhost:3000').set('Cookie', newCookies).send({}).expect(200);

    // Attempt to refresh with revoked token -> 401
    await request(app).post('/api/v1/auth/refresh').set('Origin', 'http://localhost:3000').set('Cookie', cookies).send({}).expect(401);
    await request(app).post('/api/v1/auth/refresh').set('Origin', 'http://localhost:3000').set('Cookie', newCookies).send({}).expect(401);
    await request(app).post('/api/v1/auth/refresh').set('Origin', 'https://other.example').set('Cookie', newCookies).send({}).expect(403);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', newCookies).send({}).expect(403);
  });

  it('allows only one concurrent use of a refresh token', async () => {
    const email = 'rotation@example.com';
    await request(app).post('/api/v1/auth/register/student').send({ ...student, email, enrollmentId: 'ENR-501' }).expect(201);
    const user = await User.findOne({ email });
    await request(app).post('/api/v1/auth/verify-email').send({ token: user!.emailVerificationToken }).expect(200);
    const login = await request(app).post('/api/v1/auth/login').send({ email, password: student.password, remember: true }).expect(200);
    const cookies = login.headers['set-cookie'] as unknown as string[];
    expect(cookies[0]).toContain('Expires=');
    const refresh = () => request(app).post('/api/v1/auth/refresh').set('Origin', 'http://localhost:3000').set('Cookie', cookies).send({});
    const results = await Promise.all([refresh(), refresh()]);
    expect(results.map(result => result.status).sort()).toEqual([200, 401]);
  });
});
