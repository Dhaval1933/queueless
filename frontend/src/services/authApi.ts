import { apiClient } from './apiClient';
import type {
  AuthProfileResponse,
  AuthSessionResponse,
  GoogleAuthInput,
  LoginInput,
  RegisterInput,
} from '../types/auth';

export const authApi = {
  register: async (payload: RegisterInput) => {
    const response = await apiClient.post<AuthSessionResponse>('/auth/register', payload);
    return response.data.data;
  },

  login: async (payload: LoginInput) => {
    const response = await apiClient.post<AuthSessionResponse>('/auth/login', payload);
    return response.data.data;
  },

  googleAuth: async (payload: GoogleAuthInput) => {
    const response = await apiClient.post<AuthSessionResponse>('/auth/google', payload);
    return response.data.data;
  },

  refresh: async () => {
    const response = await apiClient.post<AuthSessionResponse>('/auth/refresh');
    return response.data.data;
  },

  logout: async () => {
    await apiClient.post('/auth/logout');
  },

  me: async () => {
    const response = await apiClient.get<AuthProfileResponse>('/auth/me');
    return response.data.data;
  },
};
