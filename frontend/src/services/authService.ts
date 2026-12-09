import { User } from '../types/user';
import { normalizeBaseUrl } from './apiClient';

const AUTH_STORAGE_KEY = 'scholarpath_user';
const VISITOR_ID_STORAGE_KEY = 'scholarpath_visitor_id';
const ACCOUNTS_REGISTRY_KEY = 'scholarpath_accounts_v1';

function generateUserId(prefix: string = 'student'): string {
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${randomPart}`;
}

function readAccountsRegistry(): Record<string, User> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_REGISTRY_KEY);
    return raw ? (JSON.parse(raw) as Record<string, User>) : {};
  } catch {
    return {};
  }
}

function saveAccountToRegistry(user: User): void {
  try {
    const registry = readAccountsRegistry();
    registry[user.email.toLowerCase()] = user;
    localStorage.setItem(ACCOUNTS_REGISTRY_KEY, JSON.stringify(registry));
  } catch {
    // ignore storage errors
  }
}

export class AuthService {
  /**
   * Returns a stable per-browser visitor ID stored in localStorage so each public
   * visitor gets an isolated PostgreSQL profile, saved schemes, and documents.
   */
  public getOrCreateVisitorId(): string {
    try {
      const existingId = localStorage.getItem(VISITOR_ID_STORAGE_KEY);
      if (existingId && existingId.trim().length > 0) {
        return existingId;
      }
      const newId = generateUserId('student');
      localStorage.setItem(VISITOR_ID_STORAGE_KEY, newId);
      return newId;
    } catch {
      return generateUserId('student');
    }
  }
  private getApiBaseUrl(): string {
    const envBaseUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : undefined;
    return normalizeBaseUrl(envBaseUrl, 'http://localhost:3001/api/v1');
  }

  private async syncBackendSession(user: User): Promise<void> {
    const baseUrl = this.getApiBaseUrl();
    try {
      const res = await fetch(`${baseUrl}/auth/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Demo-User-Id': user.id,
        },
        body: JSON.stringify({ email: user.email }),
      });
      if (res.ok) {
        const data = (await res.json()) as { user?: { id?: string; uid?: string } };
        const backendId = data.user?.uid ?? data.user?.id;
        if (backendId) {
          user.id = backendId;
        }
      }
    } catch {
      // Fall back to local session if backend is unreachable
    }
  }
  /**
   * Retrieve currently authenticated user from localStorage
   */
  public getCurrentUser(): User | null {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!stored) return null;
      return JSON.parse(stored) as User;
    } catch {
      return null;
    }
  }

  /**
   * Simulate Login
   */
  public async login(email: string, _password: string): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 300));

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    const existingAccount = readAccountsRegistry()[cleanEmail];
    const user: User = existingAccount
      ? { ...existingAccount }
      : {
          id: generateUserId('usr'),
          name: cleanEmail.split('@')[0].replace(/[._-]/g, ' '),
          email: cleanEmail,
          profileCompleted: false,
          createdAt: new Date().toISOString(),
        };

    await this.syncBackendSession(user);
    saveAccountToRegistry(user);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    return user;
  }

  /**
   * Create a new student account with an empty initial profile and backend session
   */
  public async register(name: string, email: string, _password: string): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 300));

    if (!name || name.trim().length < 2) {
      throw new Error('Please provide your full name.');
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    const newUser: User = {
      id: generateUserId('usr'),
      name: name.trim(),
      email: cleanEmail,
      profileCompleted: false, // New users start with incomplete profile onboarding
      createdAt: new Date().toISOString(),
    };

    await this.syncBackendSession(newUser);
    saveAccountToRegistry(newUser);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newUser));
    return newUser;
  }

  /**
   * Logout user
   */
  public async logout(): Promise<void> {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }

  /**
   * Update User Profile Completion Status
   */
  public updateProfileStatus(completed: boolean): User | null {
    const current = this.getCurrentUser();
    if (!current) return null;

    const updated: User = {
      ...current,
      profileCompleted: completed,
    };

    saveAccountToRegistry(updated);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }

  /**
   * Get or create an isolated per-browser guest student session with profileCompleted: false.
   */
  public getDemoUser(): User {
    const existing = this.getCurrentUser();
    if (existing) {
      return existing;
    }

    const visitorId = this.getOrCreateVisitorId();
    const existingGuest = readAccountsRegistry()[`${visitorId}@scholarpath.local`];
    const guestUser: User = existingGuest ?? {
      id: visitorId,
      name: 'Student',
      email: `${visitorId}@scholarpath.local`,
      profileCompleted: false,
      createdAt: new Date().toISOString(),
    };
    try {
      saveAccountToRegistry(guestUser);
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(guestUser));
    } catch {
      // Ignore storage quota errors
    }
    return guestUser;
  }

  /**
   * Start a quick student session and initialize the backend session.
   */
  public async loginAsDemoUser(): Promise<User> {
    const guestUser = this.getDemoUser();
    await this.syncBackendSession(guestUser);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(guestUser));
    } catch {
      // Ignore storage quota errors
    }
    return guestUser;
  }
}

export const authService = new AuthService();
