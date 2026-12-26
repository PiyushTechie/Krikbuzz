import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { signToken } from '../../src/middleware/auth.js';
describe('contract: health & role enforcement', () => {
    const app = createApp();
    it('GET /api/health returns { status: "ok" }', async () => {
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'ok' });
    });
    it('POST /api/matches/demo/simulate rejects unauthenticated requests with 401', async () => {
        const res = await request(app).post('/api/matches/demo/simulate').send({});
        expect(res.status).toBe(401);
    });
    it('POST /api/matches/demo/simulate rejects fan role with 403', async () => {
        const fanToken = signToken({
            id: 'fan-1',
            email: 'fan@example.com',
            name: 'Fan User',
            role: 'fan',
        });
        const res = await request(app)
            .post('/api/matches/demo/simulate')
            .set('Authorization', `Bearer ${fanToken}`)
            .send({});
        expect(res.status).toBe(403);
    });
    it('POST /api/auth/signup validates body and rejects invalid email with 400', async () => {
        const res = await request(app).post('/api/auth/signup').send({
            email: 'not-an-email',
            password: '123',
            name: '',
        });
        expect(res.status).toBe(400);
    });
});
