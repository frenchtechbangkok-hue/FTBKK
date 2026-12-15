import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, loadToken, saveToken, whenSignedOut } from './api';

type State = 'loading' | 'signedOut' | 'signedIn';

const AuthContext = createContext<{
  state: State;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
}>({ state: 'loading', signIn: async () => {}, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('loading');
  useEffect(() => {
    whenSignedOut(() => setState('signedOut'));
    void loadToken().then((t) => setState(t ? 'signedIn' : 'signedOut'));
  }, []);
  const signIn = async (token: string) => {
    await saveToken(token);
    setState('signedIn');
  };
  const signOut = async () => {
    try {
      await api('sign-out', {});
    } catch {
      // Already signed out on the site, or offline: the phone forgets its token anyway.
    }
    await saveToken(null);
    setState('signedOut');
  };
  return <AuthContext.Provider value={{ state, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
