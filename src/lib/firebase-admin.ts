import { cert, getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Vercel does not provide Google Cloud's automatic service-account identity.
// Supply the Firebase service-account JSON as a server-only environment variable.
// Cloud Run/local ADC deployments can continue to use their ambient credentials.
const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
      ...(serviceAccountJson
        ? { credential: cert(JSON.parse(serviceAccountJson)) }
        : {}),
    });

export const adminAuth = getAuth(adminApp);
