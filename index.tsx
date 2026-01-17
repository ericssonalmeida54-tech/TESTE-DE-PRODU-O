
import React, { useState, useEffect, useRef, Component, ErrorInfo } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  Play, 
  Square, 
  Save, 
  Clock, 
  Video, 
  AlertTriangle, 
  Lightbulb, 
  CheckSquare, 
  Activity,
  UploadCloud,
  FileVideo,
  ClipboardList,
  RefreshCw
} from 'lucide-react';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { 
  ref, 
  uploadBytesResumable, 
  getDownloadURL 
} from 'firebase/storage';
import { logEvent } from 'firebase/analytics';
import { db, storage, analytics } from './firebase';

// --- Types ---
interface TestRecord {
  id: string;
  operator: string;
  operationCode: string;
  cycleTime: number; // in seconds
  videoUrl: string | null;
  improvementProposal: string;
  technicalConflict: string;
  timestamp: Timestamp;
}

interface ModelPlan {
  id: string;
  modelName: string;
  toolsReady: boolean;
  templatesCreated: boolean;
  trainingDone: boolean;
  timestamp: Timestamp;
}

// --- Error Boundary ---
class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean, error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
          <div className="bg-white p-6 rounded-xl shadow-lg border border-red-100 max-w-md w-full text-center space-y-4">
            <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
            <h2 className="text-lg font-bold text-slate-800">Ops! Algo deu errado.</h2>
            <p className="text-sm text-slate-500">
              Ocorreu um erro inesperado na aplicação. Tente recarregar a página.
            </p>
            {this.state.error && (
              <pre className="text-xs bg-slate-100 p-2 rounded text-left overflow-auto max-h-32 text-slate-600">
                {this.state.error.message}
              </pre>
            )}
            <button
              onClick={() => window.location.reload()}
              className="w-full bg-slate-900 text-white py-2 rounded-lg font-medium hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar Aplicação
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// --- Components ---

const App = () => {
  const [activeTab, setActiveTab] = useState<'production' | 'planning'>('production');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10 px-4 py-3 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Activity className="text-white w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight text-slate-800">Supervisão 4.0</h1>
            <p className="text-xs text-slate-500">Live Dashboard</p>
          </div>
        </div>
        
        {/* Tab Switcher */}
        <div className="flex bg-slate-100 p-1 rounded-lg">
          <button 
            onClick={() => setActiveTab('production')}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${
              activeTab === 'production' 
                ? 'bg-white text-blue-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Cronometragem
          </button>
          <button 
            onClick={() => setActiveTab('planning')}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${
              activeTab === 'planning' 
                ? 'bg-white text-blue-600 shadow-sm' 
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Plano de Troca
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4">
        {activeTab === 'production' ? <ProductionModule /> : <PlanningModule />}
      </main>
    </div>
  );
};

// --- Module: Production (Stopwatch & Improvement) ---

const ProductionModule = () => {
  // Form State
  const [operator, setOperator] = useState('Raissa');
  const [opCode, setOpCode] = useState('');
  const [improvement, setImprovement] = useState('');
  const [conflict, setConflict] = useState('');
  const [hasConflict, setHasConflict] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  
  // Timer State
  const [isRunning, setIsRunning] = useState(false);
  const [time, setTime] = useState(0);
  const timerRef = useRef<number | null>(null);

  // Data State
  const [records, setRecords] = useState<TestRecord[]>([]);

  // Fetch Real-time Data
  useEffect(() => {
    try {
      const q = query(collection(db, "production_tests"), orderBy("timestamp", "desc"));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as TestRecord[];
        setRecords(data);
      }, (error) => {
        console.error("Error fetching records:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Error setting up listener:", err);
    }
  }, []);

  // Timer Logic
  useEffect(() => {
    if (isRunning) {
      timerRef.current = window.setInterval(() => {
        setTime((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setVideoFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (time === 0) return alert("O tempo não pode ser zero.");
    if (!opCode) return alert("Informe o código da operação.");

    setIsUploading(true);
    let downloadURL = null;

    try {
      // 1. Upload Video if exists
      if (videoFile) {
        const storageRef = ref(storage, `evidence_videos/${Date.now()}_${videoFile.name}`);
        const uploadTask = uploadBytesResumable(storageRef, videoFile);

        await new Promise<void>((resolve, reject) => {
          uploadTask.on('state_changed', 
            (snapshot) => {
              const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
              setUploadProgress(progress);
            },
            (error) => reject(error),
            async () => {
              downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
              resolve();
            }
          );
        });
      }

      // 2. Save to Firestore
      await addDoc(collection(db, "production_tests"), {
        operator,
        operationCode: opCode,
        cycleTime: time,
        videoUrl: downloadURL,
        improvementProposal: improvement,
        technicalConflict: hasConflict ? conflict : 'N/A',
        timestamp: serverTimestamp()
      });

      // Track Event
      if (analytics) {
        logEvent(analytics, 'production_test_recorded', {
          operator,
          has_video: !!downloadURL,
          has_improvement: !!improvement
        });
      }

      // 3. Reset Form
      setTime(0);
      setOpCode('');
      setImprovement('');
      setConflict('');
      setHasConflict(false);
      setVideoFile(null);
      setUploadProgress(0);
      setIsRunning(false);

    } catch (error) {
      console.error("Error adding document: ", error);
      alert("Erro ao salvar dados. Verifique sua conexão.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Input Card */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
          <h2 className="font-semibold text-slate-700 flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            Nova Cronometragem
          </h2>
          <span className="text-xs font-mono bg-blue-100 text-blue-700 px-2 py-1 rounded">
            OPERADORA: {operator}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          
          {/* Main Controls */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500 uppercase">Operação</label>
              <input 
                type="text" 
                placeholder="Ex: Pregar Bolso"
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                value={opCode}
                onChange={e => setOpCode(e.target.value)}
              />
            </div>
            
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500 uppercase">Tempo</label>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-slate-900 text-white font-mono text-2xl text-center py-1.5 rounded-lg tracking-wider">
                  {formatTime(time)}
                </div>
                <button
                  type="button"
                  onClick={() => setIsRunning(!isRunning)}
                  className={`p-3 rounded-lg text-white transition-colors ${isRunning ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'}`}
                >
                  {isRunning ? <Square className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                </button>
              </div>
            </div>
          </div>

          {/* Continuous Improvement */}
          <div className="space-y-3 pt-2">
             <div className="space-y-1">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-500 uppercase">
                <Lightbulb className="w-3 h-3 text-amber-500" />
                Proposta para Melhoria / Modelagem
              </label>
              <textarea 
                className="w-full p-2.5 bg-amber-50 border border-amber-200 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none text-sm"
                rows={2}
                placeholder="Sugestão para reduzir tempo ou facilitar manuseio..."
                value={improvement}
                onChange={e => setImprovement(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="conflictCheck"
                checked={hasConflict}
                onChange={e => setHasConflict(e.target.checked)}
                className="w-4 h-4 text-red-600 rounded border-slate-300 focus:ring-red-500"
              />
              <label htmlFor="conflictCheck" className="text-sm text-slate-600 font-medium">
                Houve conflito técnico com modelagem?
              </label>
            </div>

            {hasConflict && (
              <div className="space-y-1 animate-in fade-in slide-in-from-top-2">
                <label className="flex items-center gap-1 text-xs font-semibold text-red-500 uppercase">
                  <AlertTriangle className="w-3 h-3" />
                  Observação de Conflito
                </label>
                <textarea 
                  className="w-full p-2.5 bg-red-50 border border-red-200 rounded-lg focus:ring-2 focus:ring-red-500 outline-none text-sm"
                  rows={2}
                  placeholder="Descreva a resistência ou problema técnico..."
                  value={conflict}
                  onChange={e => setConflict(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Video Upload */}
          <div className="pt-2 border-t border-slate-100">
            <label className="flex items-center justify-center w-full p-3 border-2 border-dashed border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors">
              <div className="flex flex-col items-center gap-1">
                {videoFile ? (
                   <div className="flex items-center gap-2 text-blue-600">
                     <FileVideo className="w-5 h-5" />
                     <span className="text-sm font-medium">{videoFile.name}</span>
                   </div>
                ) : (
                  <>
                    <UploadCloud className="w-6 h-6 text-slate-400" />
                    <span className="text-sm text-slate-500">Toque para anexar evidência em vídeo</span>
                  </>
                )}
              </div>
              <input type="file" className="hidden" accept="video/*" onChange={handleVideoSelect} />
            </label>
            {isUploading && (
              <div className="w-full bg-slate-200 rounded-full h-2 mt-2">
                <div className="bg-blue-600 h-2 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }}></div>
              </div>
            )}
          </div>

          <button 
            type="submit" 
            disabled={isUploading || isRunning}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold py-3 rounded-lg flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            {isUploading ? 'Salvando na Nuvem...' : <><Save className="w-4 h-4" /> Registrar Cronometragem</>}
          </button>
        </form>
      </div>

      {/* Real-time Feed */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider pl-1">Registros Recentes</h3>
        {records.length === 0 ? (
          <div className="text-center py-8 text-slate-400">Nenhum registro encontrado hoje.</div>
        ) : (
          records.map((rec) => (
            <div key={rec.id} className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col gap-3">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-bold text-slate-800">{rec.operationCode}</h4>
                  <p className="text-xs text-slate-500">Operadora: {rec.operator}</p>
                </div>
                <div className="text-right">
                  <span className="block font-mono font-bold text-lg text-slate-700">{formatTime(rec.cycleTime)}</span>
                  <span className="text-[10px] text-slate-400">
                     {rec.timestamp && typeof rec.timestamp.seconds === 'number'
                        ? new Date(rec.timestamp.seconds * 1000).toLocaleTimeString()
                        : 'Sincronizando...'}
                  </span>
                </div>
              </div>

              {/* Badges/Details */}
              <div className="flex flex-wrap gap-2 text-xs">
                {rec.videoUrl && (
                  <a href={rec.videoUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-blue-50 text-blue-700 px-2 py-1 rounded border border-blue-100 hover:bg-blue-100">
                    <Video className="w-3 h-3" /> Ver Vídeo
                  </a>
                )}
                {rec.improvementProposal && (
                  <div className="flex items-center gap-1 bg-amber-50 text-amber-800 px-2 py-1 rounded border border-amber-100">
                    <Lightbulb className="w-3 h-3" /> Melhoria Proposta
                  </div>
                )}
                {rec.technicalConflict !== 'N/A' && (
                  <div className="flex items-center gap-1 bg-red-50 text-red-800 px-2 py-1 rounded border border-red-100">
                    <AlertTriangle className="w-3 h-3" /> Conflito Técnico
                  </div>
                )}
              </div>
              
              {/* Detailed Text if exists */}
              {(rec.improvementProposal || rec.technicalConflict !== 'N/A') && (
                <div className="text-xs bg-slate-50 p-2 rounded border border-slate-100 mt-1 space-y-1">
                  {rec.improvementProposal && <p><span className="font-semibold text-slate-600">Melhoria:</span> {rec.improvementProposal}</p>}
                  {rec.technicalConflict !== 'N/A' && <p className="text-red-600"><span className="font-semibold">Conflito:</span> {rec.technicalConflict}</p>}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// --- Module: Planning (Checklist) ---

const PlanningModule = () => {
  const [modelName, setModelName] = useState('');
  const [checklist, setChecklist] = useState({
    toolsReady: false,
    templatesCreated: false,
    trainingDone: false
  });
  const [plans, setPlans] = useState<ModelPlan[]>([]);

  useEffect(() => {
    try {
      const q = query(collection(db, "model_plans"), orderBy("timestamp", "desc"));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as ModelPlan[];
        setPlans(data);
      }, (error) => {
        console.error("Error fetching plans:", error);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error("Error setting up plan listener:", err);
    }
  }, []);

  const handleSavePlan = async () => {
    if (!modelName) return alert("Digite o nome do modelo");
    
    try {
      await addDoc(collection(db, "model_plans"), {
        modelName,
        ...checklist,
        timestamp: serverTimestamp()
      });

      if (analytics) {
        logEvent(analytics, 'plan_created', { model: modelName });
      }

      setModelName('');
      setChecklist({ toolsReady: false, templatesCreated: false, trainingDone: false });
    } catch (e) {
      console.error(e);
      alert("Erro ao salvar plano");
    }
  };

  const toggleCheck = (key: keyof typeof checklist) => {
    setChecklist(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6">
      {/* New Plan Form */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
        <h2 className="font-semibold text-slate-700 flex items-center gap-2 mb-4">
          <ClipboardList className="w-4 h-4 text-blue-600" />
          Novo Plano de Troca
        </h2>
        
        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase">Modelo / Referência</label>
            <input 
              type="text"
              value={modelName}
              onChange={e => setModelName(e.target.value)}
              placeholder="Ex: Verão 2024 - Ref 001"
              className="w-full mt-1 p-2 bg-slate-50 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-2">
            {[
              { key: 'toolsReady', label: 'Ferramental pronto' },
              { key: 'templatesCreated', label: 'Gabaritos criados' },
              { key: 'trainingDone', label: 'Treinamento da célula realizado' }
            ].map((item) => (
              <div 
                key={item.key}
                onClick={() => toggleCheck(item.key as keyof typeof checklist)}
                className={`p-3 rounded-lg border cursor-pointer flex items-center gap-3 transition-colors ${
                  checklist[item.key as keyof typeof checklist] 
                    ? 'bg-green-50 border-green-200 text-green-800' 
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <div className={`w-5 h-5 rounded border flex items-center justify-center ${
                   checklist[item.key as keyof typeof checklist] ? 'bg-green-500 border-green-500' : 'bg-white border-slate-300'
                }`}>
                  {checklist[item.key as keyof typeof checklist] && <CheckSquare className="w-3 h-3 text-white" />}
                </div>
                <span className="font-medium text-sm">{item.label}</span>
              </div>
            ))}
          </div>

          <button 
            onClick={handleSavePlan}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white font-medium py-2.5 rounded-lg flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" /> Salvar Plano
          </button>
        </div>
      </div>

      {/* Plans List */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-500 uppercase tracking-wider pl-1">Planos Ativos</h3>
        {plans.map(plan => (
          <div key={plan.id} className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
            <h4 className="font-bold text-lg text-slate-800 mb-2">{plan.modelName}</h4>
            <div className="space-y-2">
              <StatusRow label="Ferramental" active={plan.toolsReady} />
              <StatusRow label="Gabaritos" active={plan.templatesCreated} />
              <StatusRow label="Treinamento" active={plan.trainingDone} />
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 text-right">
              <span className="text-[10px] text-slate-400">
                Criado em: {plan.timestamp && typeof plan.timestamp.seconds === 'number'
                  ? new Date(plan.timestamp.seconds * 1000).toLocaleDateString()
                  : 'Sincronizando...'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const StatusRow = ({ label, active }: { label: string, active: boolean }) => (
  <div className="flex items-center justify-between text-sm">
    <span className="text-slate-600">{label}</span>
    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
      active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
    }`}>
      {active ? 'OK' : 'PENDENTE'}
    </span>
  </div>
);

const root = createRoot(document.getElementById('root')!);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
