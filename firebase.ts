import { initializeApp } from "firebase/app";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAuth } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";

// Configuração do Firebase usando variáveis de ambiente
// As chaves devem estar definidas no arquivo .env na raiz do projeto
// Isso garante segurança e flexibilidade, evitando chaves "hardcoded"
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Inicializa o aplicativo Firebase
const app = initializeApp(firebaseConfig);

// Inicializa o serviço de Autenticação
export const auth = getAuth(app);

// Inicializa o Firestore (Banco de Dados) com persistência offline habilitada
// Usando cache local persistente para suportar funcionamento offline e múltiplas abas
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

// Inicializa o Storage (Armazenamento de Arquivos/Vídeos)
export const storage = getStorage(app);

// Inicializa o Google Analytics
// Verificação simples para garantir que estamos no ambiente do navegador
export const analytics = typeof window !== 'undefined' ? getAnalytics(app) : null;
