import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@krikbuzz/shared';
import { config } from '../config.js';
import { AppError } from './errorHandler.js';
export interface AuthUser {
    id: string;
    email: string;
    name: string;
    role: UserRole;
}
declare global {
    namespace Express {
        interface Request {
            user?: AuthUser;
        }
    }
}
interface JwtPayload {
    sub: string;
    email: string;
    name: string;
    role: UserRole;
}
export function signToken(user: AuthUser): string {
    const payload: JwtPayload = {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
    };
    return jwt.sign(payload, config.JWT_SECRET, {
        expiresIn: config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
}
function parseBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer '))
        return null;
    const token = header.slice('Bearer '.length).trim();
    return token.length > 0 ? token : null;
}
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = parseBearerToken(req);
    if (!token) {
        next(new AppError(401, 'Authentication required'));
        return;
    }
    try {
        const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
        req.user = {
            id: decoded.sub,
            email: decoded.email,
            name: decoded.name,
            role: decoded.role,
        };
        next();
    }
    catch {
        next(new AppError(401, 'Invalid or expired token'));
    }
}
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = parseBearerToken(req);
    if (!token) {
        next();
        return;
    }
    try {
        const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
        req.user = {
            id: decoded.sub,
            email: decoded.email,
            name: decoded.name,
            role: decoded.role,
        };
    }
    catch {
    }
    next();
}
export function requireRole(...roles: UserRole[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        if (!req.user) {
            next(new AppError(401, 'Authentication required'));
            return;
        }
        if (!roles.includes(req.user.role)) {
            next(new AppError(403, 'Forbidden: insufficient role'));
            return;
        }
        next();
    };
}
