import {createContext, useContext} from 'react';
import type {BasicUserInfo} from '@/lib/services/core/types';

export const Account = createContext<BasicUserInfo | null>(null);
export function useAuth() {
  return {user: useContext(Account), isLoading: false};
}
