import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../../src/common/decorators';
import { JwtAuthGuard, RolesGuard } from '../../src/common/guards';

type Handler = () => void;

function makeContext(request: Record<string, any>, handler: Handler = () => undefined): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler,
    getClass: () => class TestController {},
  } as unknown as ExecutionContext;
}

const publicHandler: Handler = () => undefined;
Reflect.defineMetadata(IS_PUBLIC_KEY, true, publicHandler);

const plainHandler: Handler = () => undefined;

const adminOnly: Handler = () => undefined;
Reflect.defineMetadata(ROLES_KEY, [Role.ADMIN], adminOnly);

const staffOnly: Handler = () => undefined;
Reflect.defineMetadata(ROLES_KEY, [Role.ADMIN, Role.MANAGER], staffOnly);

describe('JwtAuthGuard', () => {
  let verifyAsync: jest.Mock;
  let guard: JwtAuthGuard;

  beforeEach(() => {
    verifyAsync = jest.fn();
    guard = new JwtAuthGuard(new Reflector(), { verifyAsync } as unknown as JwtService);
  });

  it('lets public routes through without a token', async () => {
    const request: Record<string, any> = { headers: {} };
    await expect(guard.canActivate(makeContext(request, publicHandler))).resolves.toBe(true);
    expect(verifyAsync).not.toHaveBeenCalled();
    expect(request.user).toBeUndefined();
  });

  it('rejects a missing or malformed authorization header', async () => {
    await expect(guard.canActivate(makeContext({ headers: {} }, plainHandler))).rejects.toThrow(UnauthorizedException);
    await expect(
      guard.canActivate(makeContext({ headers: { authorization: 'Basic abc' } }, plainHandler)),
    ).rejects.toThrow('Missing or invalid authorization header');
    expect(verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects an invalid or expired token', async () => {
    verifyAsync.mockRejectedValueOnce(new Error('jwt expired'));
    await expect(
      guard.canActivate(makeContext({ headers: { authorization: 'Bearer bad.token' } }, plainHandler)),
    ).rejects.toThrow('Session expired or invalid. Please sign in again.');
    expect(verifyAsync).toHaveBeenCalledWith('bad.token');
  });

  it('attaches the verified payload to the request', async () => {
    const payload = { sub: 'user-1', role: Role.RETAILER, retailerId: 'ret-1' };
    verifyAsync.mockResolvedValueOnce(payload);
    const request: Record<string, any> = { headers: { authorization: 'Bearer   good.token  ' } };
    await expect(guard.canActivate(makeContext(request, plainHandler))).resolves.toBe(true);
    expect(verifyAsync).toHaveBeenCalledWith('good.token');
    expect(request.user).toEqual(payload);
  });
});

describe('RolesGuard', () => {
  let guard: RolesGuard;

  beforeEach(() => {
    guard = new RolesGuard(new Reflector());
  });

  it('allows handlers without a @Roles decorator', () => {
    expect(guard.canActivate(makeContext({}, plainHandler))).toBe(true);
    expect(guard.canActivate(makeContext({ user: { role: Role.RETAILER } }, plainHandler))).toBe(true);
  });

  it('rejects requests with no user or the wrong role', () => {
    expect(() => guard.canActivate(makeContext({}, adminOnly))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(makeContext({ user: { role: Role.RETAILER } }, adminOnly))).toThrow(
      'You do not have access to this resource',
    );
  });

  it('allows any of the listed roles', () => {
    expect(guard.canActivate(makeContext({ user: { role: Role.ADMIN } }, staffOnly))).toBe(true);
    expect(guard.canActivate(makeContext({ user: { role: Role.MANAGER } }, staffOnly))).toBe(true);
    expect(() => guard.canActivate(makeContext({ user: { role: Role.RETAILER } }, staffOnly))).toThrow(ForbiddenException);
  });
});
