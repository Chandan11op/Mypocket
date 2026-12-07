import { create } from 'zustand';

export interface AuthUser {
  id: string;
  mobile_number: string;
  username: string;
  email: string;
  email_verified: boolean;
  full_name: string;
  timezone: string;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  setUser: (user: AuthUser | null) => void;
  setLoading: (loading: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  setUser: (user) => set({ user, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),
}));
