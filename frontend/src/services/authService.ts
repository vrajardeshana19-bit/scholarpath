import { User } from '../types/user';
import { normalizeBaseUrl } from './apiClient';

const AUTH_STORAGE_KEY = 'scholarpath_user';

export class AuthService {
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
    // Artificial latency for realistic UX loading state
    await new Promise((resolve) => setTimeout(resolve, 500));

    if (!email || !email.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    const user: User = {
      id: `usr_${Date.now()}`,
      name: email.split('@')[0].replace('.', ' '),
      email,
      profileCompleted: true,
      createdAt: new Date().toISOString(),
    };

    await this.syncBackendSession(user);

    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    return user;
  }

  /**
   * Simulate Registration
   */
  public async register(name: string, email: string, _password: string): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 500));

    if (!name || name.trim().length < 2) {
      throw new Error('Please provide your full name.');
    }
    if (!email || !email.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    const newUser: User = {
      id: `usr_${Date.now()}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      profileCompleted: false, // New users start with incomplete profile onboarding
      createdAt: new Date().toISOString(),
    };

    await this.syncBackendSession(newUser);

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

    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }

  /**
   * Get default pre-configured demo user for instant testing
   */
  public getDemoUser(): User {
    const demoUser: User = {
      id: 'demo-user-vraj',
      name: 'Vraj Ardeshana',
      email: 'vraj@scholarpath.in',
      profileCompleted: true,
      createdAt: '2026-10-01T00:00:00.000Z',
    };
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(demoUser));
    return demoUser;
  }

  /**
   * Sign in as the default demo student and initialize the backend session.
   */
  public async loginAsDemoUser(): Promise<User> {
    const demoUser = this.getDemoUser();
    await this.syncBackendSession(demoUser);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(demoUser));
    return demoUser;
  }
}

export const authService = new AuthService();
