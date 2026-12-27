export { actorOf, requireApprovedSeller, requireAuth, requireRole } from './auth.guards';
export { authRoutes } from './auth.routes';
export {
  deleteSessionsForUser as invalidateUserSessions,
  resolveSession,
} from './auth.sessions';
export {
  changeOwnPassword,
  getProfile,
  registerUser,
  loginUser,
  logout,
  normalizeEmail,
  resetPasswordByAdmin,
  toPublicUser,
  updateName,
} from './auth.service';
export type {
  AuthDeps,
  AuthResult,
  LoginInput,
  RegisterInput,
  RequestCtx,
} from './auth.service';
export type {
  Actor,
  PublicUser,
  Role,
  SellerStatus,
  SessionCredentials,
  UserStatus,
} from './auth.types';
