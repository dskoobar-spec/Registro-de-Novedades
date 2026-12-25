import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;
export const ADMIN_OWNER_EMAIL = 'dskoobar@gmail.com';

export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

function createGoogleProvider(includeSheetsScope: boolean): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  if (includeSheetsScope) {
    for (const scope of SCOPES) {
      provider.addScope(scope);
    }
  }
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

// Validate Firestore connectivity on startup
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore client is offline).');
    }
  }
}
void testConnection();

// Keep Google Sheets OAuth access token strictly in memory (never in storage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_OWNER_EMAIL);
}

export function isEmbeddedInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export interface GoogleAuthErrorDetails {
  code: string;
  message: string;
  suggestNewTab: boolean;
  suggestBasicSignIn: boolean;
}

export function formatGoogleAuthError(err: unknown): GoogleAuthErrorDetails {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (rawCode === 'auth/popup-blocked') {
    return {
      code: rawCode,
      message: isEmbeddedInIframe()
        ? 'El navegador bloqueó la ventana emergente de Google dentro de la vista previa. Haz clic en «Abrir en pestaña nueva» abajo o permite ventanas emergentes en tu navegador.'
        : 'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.',
      suggestNewTab: isEmbeddedInIframe(),
      suggestBasicSignIn: false,
    };
  }

  if (rawCode === 'auth/popup-closed-by-user' || rawCode === 'auth/cancelled-popup-request') {
    return {
      code: rawCode,
      message: isEmbeddedInIframe()
        ? 'La ventana de Google se cerró antes de completar el acceso. Si aparece el aviso de «app no verificada», entra en «Configuración avanzada → Ir a la app», o prueba abrir en pestaña nueva.'
        : 'Se cerró la ventana de Google antes de terminar el inicio de sesión. Si Google muestra el aviso de verificación de tu propia app, selecciona «Configuración avanzada» para continuar.',
      suggestNewTab: isEmbeddedInIframe(),
      suggestBasicSignIn: true,
    };
  }

  if (rawCode === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return {
      code: rawCode,
      message: `El dominio actual (${host}) no está autorizado para iniciar sesión con Google. Abre la aplicación desde su URL oficial de desarrollo o publicación.`,
      suggestNewTab: false,
      suggestBasicSignIn: false,
    };
  }

  if (rawCode === 'auth/network-request-failed') {
    return {
      code: rawCode,
      message: 'No se pudo contactar a los servidores de Google. Revisa tu conexión a internet e inténtalo nuevamente.',
      suggestNewTab: false,
      suggestBasicSignIn: false,
    };
  }

  if (rawCode === 'auth/operation-not-allowed') {
    return {
      code: rawCode,
      message: 'El acceso con Google aún no está habilitado en Firebase Authentication para este proyecto.',
      suggestNewTab: false,
      suggestBasicSignIn: false,
    };
  }

  return {
    code: rawCode || 'auth/unknown',
    message: rawMessage
      ? `No se pudo completar el acceso con Google (${rawCode || 'error'}): ${rawMessage}`
      : 'No se pudo completar el inicio de sesión con Google. Inténtalo de nuevo o abre la aplicación en una pestaña nueva.',
    suggestNewTab: isEmbeddedInIframe(),
    suggestBasicSignIn: true,
  };
}

export const initAuth = (
  onAuthUser?: (user: User, token: string | null) => void,
  onSignedOut?: () => void
) => {
  // Capture token if returning from a redirect login in a standalone tab
  void getRedirectResult(auth)
    .then((result) => {
      if (!result) return;
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        cachedAccessToken = credential.accessToken;
      }
      onAuthUser?.(result.user, cachedAccessToken);
    })
    .catch((err) => {
      console.warn('Redirect sign-in result check:', err);
    });

  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (!isSigningIn) {
        onAuthUser?.(user, cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      onSignedOut?.();
    }
  });
};

export const googleSignIn = async (options?: {
  includeSheetsScope?: boolean;
  allowRedirectFallback?: boolean;
}): Promise<{ user: User; accessToken: string | null } | null> => {
  const includeSheetsScope = options?.includeSheetsScope ?? true;
  const allowRedirectFallback = options?.allowRedirectFallback ?? true;
  const provider = createGoogleProvider(includeSheetsScope);

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken ?? null;
    if (token) {
      cachedAccessToken = token;
    }
    return { user: result.user, accessToken: token };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';

    // In a standalone browser tab (not inside an iframe), automatically fall back to redirect if popups are blocked
    if (code === 'auth/popup-blocked' && allowRedirectFallback && !isEmbeddedInIframe()) {
      await signInWithRedirect(auth, provider);
      return null;
    }

    console.error('Google sign-in error:', code, error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearCachedAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
