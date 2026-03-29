import React, { useState, useEffect } from 'react';
import { auth, db, signIn, logOut } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, orderBy, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Video, Plus, LogOut, Trash2, Play, Loader2, CheckCircle2, AlertCircle, ChevronRight, LayoutGrid, List as ListIcon, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { generateScript, generateSceneVideo, generateNarration } from './lib/gemini';

// --- Types ---
interface Scene {
  id: string;
  description: string;
  narration: string;
  duration: number;
  order: number;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  videoUrl?: string;
  audioUrl?: string;
  errorMessage?: string;
}

interface Project {
  id: string;
  title: string;
  prompt: string;
  status: 'draft' | 'generating' | 'completed' | 'failed';
  createdAt: any;
  userId: string;
  aspectRatio: '16:9' | '9:16';
}

// --- Components ---

const AuthGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div className="h-screen flex items-center justify-center bg-[#0a0a0a]">
      <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
    </div>
  );

  if (!user) return (
    <div className="h-screen flex flex-col items-center justify-center bg-[#0a0a0a] text-white p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full text-center space-y-8"
      >
        <div className="flex justify-center">
          <div className="w-20 h-20 bg-orange-500/10 rounded-3xl flex items-center justify-center border border-orange-500/20">
            <Video className="w-10 h-10 text-orange-500" />
          </div>
        </div>
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">LongVideo AI</h1>
          <p className="text-zinc-400">Generate 3-10 minute cinematic videos from a single prompt.</p>
        </div>
        <button 
          onClick={() => signIn().catch(console.error)}
          className="w-full py-4 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-semibold transition-all shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2"
        >
          Get Started with Google
        </button>
      </motion.div>
    </div>
  );

  return <HasApiKeyGuard>{children}</HasApiKeyGuard>;
};

const HasApiKeyGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);

  useEffect(() => {
    const checkApiKey = async () => {
      if ((window as any).aistudio) {
        try {
          const selected = await (window as any).aistudio.hasSelectedApiKey();
          setHasApiKey(selected);
        } catch (e) {
          console.error("Error checking API key:", e);
          setHasApiKey(false);
        }
      } else {
        setHasApiKey(true);
      }
    };
    checkApiKey();
  }, []);

  const handleSelectKey = async () => {
    if ((window as any).aistudio) {
      await (window as any).aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  if (hasApiKey === null) return (
    <div className="h-screen flex items-center justify-center bg-[#0a0a0a]">
      <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
    </div>
  );

  if (!hasApiKey) return (
    <div className="h-screen flex flex-col items-center justify-center bg-[#0a0a0a] text-white p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full text-center space-y-8"
      >
        <div className="flex justify-center">
          <div className="w-20 h-20 bg-orange-500/10 rounded-3xl flex items-center justify-center border border-orange-500/20">
            <Sparkles className="w-10 h-10 text-orange-500" />
          </div>
        </div>
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">API Key Required</h1>
          <p className="text-zinc-400">To generate high-quality videos, you need to select a paid Gemini API key.</p>
          <a 
            href="https://ai.google.dev/gemini-api/docs/billing" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-orange-500 hover:underline text-sm block mt-2"
          >
            Learn about billing and API keys
          </a>
        </div>
        <button 
          onClick={handleSelectKey}
          className="w-full py-4 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-semibold transition-all shadow-lg shadow-orange-500/20 flex items-center justify-center gap-2"
        >
          Select API Key
        </button>
      </motion.div>
    </div>
  );

  return <>{children}</>;
};

const ProjectCard: React.FC<{ project: Project; onClick: () => void; onDelete: (e: React.MouseEvent) => void }> = ({ project, onClick, onDelete }) => (
  <motion.div 
    layout
    initial={{ opacity: 0, scale: 0.9 }}
    animate={{ opacity: 1, scale: 1 }}
    whileHover={{ y: -4 }}
    onClick={onClick}
    className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-5 cursor-pointer hover:border-orange-500/50 transition-all group relative"
  >
    <div className="flex justify-between items-start mb-4">
      <div className="p-3 bg-zinc-800 rounded-xl group-hover:bg-orange-500/10 transition-colors">
        <Video className="w-6 h-6 text-zinc-400 group-hover:text-orange-500" />
      </div>
      <button 
        onClick={onDelete}
        className="p-2 text-zinc-500 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
    <h3 className="font-semibold text-lg text-white mb-1 truncate">{project.title}</h3>
    <p className="text-sm text-zinc-500 line-clamp-2 mb-4 h-10">{project.prompt}</p>
    <div className="flex items-center justify-between text-xs text-zinc-600">
      <span>{project.createdAt?.toDate().toLocaleDateString()}</span>
      <span className={`px-2 py-1 rounded-full ${
        project.status === 'completed' ? 'bg-green-500/10 text-green-500' : 
        project.status === 'generating' ? 'bg-orange-500/10 text-orange-500' : 'bg-zinc-800 text-zinc-400'
      }`}>
        {project.status.toUpperCase()}
      </span>
    </div>
  </motion.div>
);

const SceneItem: React.FC<{ scene: Scene; onGenerate: () => void }> = ({ scene, onGenerate }) => (
  <div className={`flex gap-4 p-4 bg-zinc-900/30 border rounded-2xl transition-colors ${
    scene.status === 'failed' ? 'border-red-500/50 bg-red-500/5' : 'border-zinc-800'
  }`}>
    <div className="flex-shrink-0 w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center font-bold text-zinc-500">
      {scene.order + 1}
    </div>
    <div className="flex-grow space-y-2">
      <div className="flex justify-between items-start">
        <p className="text-sm text-zinc-300 leading-relaxed">{scene.description}</p>
        <div className="flex items-center gap-2">
          {scene.status === 'pending' && (
            <button 
              onClick={onGenerate}
              className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Sparkles className="w-3 h-3" />
              Generate
            </button>
          )}
          {scene.status === 'failed' && (
            <button 
              onClick={onGenerate}
              className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              <AlertCircle className="w-3 h-3" />
              Retry
            </button>
          )}
          {scene.status === 'generating' && (
            <div className="flex items-center gap-1.5 text-orange-500 text-xs font-medium">
              <Loader2 className="w-3 h-3 animate-spin" />
              Processing...
            </div>
          )}
          {scene.status === 'completed' && (
            <div className="flex items-center gap-1.5 text-green-500 text-xs font-medium">
              <CheckCircle2 className="w-3 h-3" />
              Ready
            </div>
          )}
        </div>
      </div>
      
      {scene.status === 'failed' && scene.errorMessage && (
        <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <p className="text-xs text-red-400 leading-relaxed">
            {scene.errorMessage}
          </p>
        </div>
      )}

      <div className="p-3 bg-black/40 rounded-xl border border-zinc-800/50">
        <p className="text-xs text-zinc-500 italic">"{scene.narration}"</p>
      </div>
      {scene.videoUrl && (
        <div className="mt-4 rounded-xl overflow-hidden border border-zinc-800 aspect-video bg-black">
          <video src={scene.videoUrl} controls className="w-full h-full object-cover" />
        </div>
      )}
    </div>
  </div>
);

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [newPrompt, setNewPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'projects'), 
      where('userId', '==', auth.currentUser.uid),
      orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project)));
    });
  }, []);

  useEffect(() => {
    if (!selectedProject) {
      setScenes([]);
      return;
    }
    const q = query(collection(db, `projects/${selectedProject.id}/scenes`), orderBy('order', 'asc'));
    return onSnapshot(q, (snapshot) => {
      setScenes(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Scene)));
    });
  }, [selectedProject]);

  const handleCreateProject = async () => {
    if (!newPrompt.trim() || !auth.currentUser) return;
    setIsGeneratingScript(true);
    try {
      const scriptData = await generateScript(newPrompt);
      const projectRef = await addDoc(collection(db, 'projects'), {
        userId: auth.currentUser.uid,
        title: scriptData.title,
        prompt: newPrompt,
        status: 'draft',
        createdAt: serverTimestamp(),
        aspectRatio
      });

      // Add scenes
      for (let i = 0; i < scriptData.scenes.length; i++) {
        const scene = scriptData.scenes[i];
        await addDoc(collection(db, `projects/${projectRef.id}/scenes`), {
          projectId: projectRef.id,
          order: i,
          description: scene.description,
          narration: scene.narration,
          duration: scene.duration,
          status: 'pending'
        });
      }

      setIsCreating(false);
      setNewPrompt('');
      // Auto-select the new project
      setSelectedProject({ id: projectRef.id, title: scriptData.title, prompt: newPrompt, status: 'draft', createdAt: new Date(), userId: auth.currentUser.uid, aspectRatio } as any);
    } catch (error) {
      console.error("Failed to create project:", error);
      alert("Failed to generate script. Please try again.");
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleGenerateScene = async (scene: Scene) => {
    if (!selectedProject) return;
    const sceneRef = doc(db, `projects/${selectedProject.id}/scenes`, scene.id);
    await updateDoc(sceneRef, { status: 'generating' });

    try {
      // Use the project's starting image for the first scene if available
      const imageToUse = (scene.order === 0 && selectedImage) ? selectedImage : undefined;
      const videoBlob = await generateSceneVideo(scene.description, selectedProject.aspectRatio, imageToUse);
      const videoUrl = URL.createObjectURL(videoBlob);
      
      await updateDoc(sceneRef, { 
        status: 'completed',
        videoUrl: videoUrl,
        errorMessage: null
      });
    } catch (error: any) {
      console.error("Failed to generate scene:", error);
      await updateDoc(sceneRef, { 
        status: 'failed',
        errorMessage: error.message || "An unexpected error occurred during generation."
      });
    }
  };

  const handleBatchGenerate = async () => {
    if (!selectedProject || isBatchGenerating) return;
    setIsBatchGenerating(true);
    const pendingScenes = scenes.filter(s => s.status === 'pending' || s.status === 'failed');
    
    for (const scene of pendingScenes) {
      await handleGenerateScene(scene);
    }
    setIsBatchGenerating(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setSelectedImage(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleDeleteProject = async (projectId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this project?")) return;
    await deleteDoc(doc(db, 'projects', projectId));
    if (selectedProject?.id === projectId) setSelectedProject(null);
  };

  return (
    <AuthGuard>
      <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 font-sans selection:bg-orange-500/30">
        {/* Navigation */}
        <nav className="border-bottom border-zinc-800 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3 cursor-pointer" onClick={() => setSelectedProject(null)}>
              <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
                <Video className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-lg tracking-tight">LongVideo AI</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 px-3 py-1.5 bg-zinc-900 rounded-full border border-zinc-800">
                <img src={auth.currentUser?.photoURL || undefined} className="w-6 h-6 rounded-full" alt="" />
                <span className="text-xs font-medium text-zinc-400">{auth.currentUser?.displayName}</span>
              </div>
              <button onClick={logOut} className="p-2 text-zinc-500 hover:text-white transition-colors">
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </nav>

        <main className="max-w-7xl mx-auto px-6 py-10">
          <AnimatePresence mode="wait">
            {!selectedProject ? (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-8"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-3xl font-bold">Your Projects</h2>
                    <p className="text-zinc-500 mt-1">Manage and create long-form AI videos.</p>
                  </div>
                  <button 
                    onClick={() => setIsCreating(true)}
                    className="px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-semibold transition-all shadow-lg shadow-orange-500/20 flex items-center gap-2"
                  >
                    <Plus className="w-5 h-5" />
                    New Video
                  </button>
                </div>

                {projects.length === 0 ? (
                  <div className="py-20 text-center border-2 border-dashed border-zinc-800 rounded-3xl">
                    <div className="w-16 h-16 bg-zinc-900 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <Video className="w-8 h-8 text-zinc-700" />
                    </div>
                    <h3 className="text-xl font-semibold text-zinc-400">No projects yet</h3>
                    <p className="text-zinc-600 mt-2">Start by creating your first cinematic story.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map(p => (
                      <ProjectCard 
                        key={p.id} 
                        project={p} 
                        onClick={() => setSelectedProject(p)} 
                        onDelete={(e) => handleDeleteProject(p.id, e)}
                      />
                    ))}
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div 
                key="project-view"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => setSelectedProject(null)}
                      className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800 transition-colors"
                    >
                      <ChevronRight className="w-5 h-5 rotate-180" />
                    </button>
                    <div>
                      <h2 className="text-3xl font-bold">{selectedProject.title}</h2>
                      <p className="text-zinc-500 mt-1 truncate max-w-xl">{selectedProject.prompt}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-zinc-600 uppercase tracking-widest">
                      {selectedProject.aspectRatio} Aspect
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                  <div className="lg:col-span-2 space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-semibold flex items-center gap-2">
                        <LayoutGrid className="w-5 h-5 text-orange-500" />
                        Storyboard
                      </h3>
                      <span className="text-sm text-zinc-500">{scenes.length} Scenes</span>
                    </div>
                    <div className="space-y-4">
                      {scenes.map(s => (
                        <SceneItem key={s.id} scene={s} onGenerate={() => handleGenerateScene(s)} />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-6 sticky top-24">
                      <h3 className="text-lg font-semibold mb-4">Project Summary</h3>
                      <div className="space-y-4">
                        <div className="flex justify-between text-sm">
                          <span className="text-zinc-500">Total Duration</span>
                          <span className="text-zinc-300 font-medium">
                            {Math.floor(scenes.reduce((acc, s) => acc + s.duration, 0) / 60)}m {scenes.reduce((acc, s) => acc + s.duration, 0) % 60}s
                          </span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-zinc-500">Completed Scenes</span>
                          <span className="text-zinc-300 font-medium">
                            {scenes.filter(s => s.status === 'completed').length} / {scenes.length}
                          </span>
                        </div>
                        <div className="pt-4 border-t border-zinc-800">
                          <p className="text-xs text-zinc-500 leading-relaxed">
                            This project is broken down into sequential clips. Generate each scene to build your full video.
                          </p>
                        </div>
                        <button 
                          onClick={handleBatchGenerate}
                          disabled={isBatchGenerating || scenes.every(s => s.status === 'completed')}
                          className="w-full py-3 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                        >
                          {isBatchGenerating ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Batch Generating...
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4" />
                              Generate All Scenes
                            </>
                          )}
                        </button>
                        <button className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                          <Play className="w-4 h-4" />
                          Preview Full Sequence
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Create Modal */}
        <AnimatePresence>
          {isCreating && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !isGeneratingScript && setIsCreating(false)}
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="relative w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl"
              >
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-bold">New Video Project</h2>
                    <p className="text-zinc-500 mt-1">Describe the story or topic you want to visualize.</p>
                  </div>
                  
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-zinc-400">Prompt</label>
                      <textarea 
                        value={newPrompt}
                        onChange={(e) => setNewPrompt(e.target.value)}
                        placeholder="e.g. A documentary about the future of Mars colonization, narrated in a calm voice with cinematic space visuals..."
                        className="w-full h-32 bg-zinc-950 border border-zinc-800 rounded-2xl p-4 text-zinc-100 placeholder:text-zinc-700 focus:outline-none focus:border-orange-500 transition-colors resize-none"
                        disabled={isGeneratingScript}
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-zinc-400">Reference Image (Optional)</label>
                      <div className="flex gap-4 items-center">
                        <label className="flex-1 cursor-pointer">
                          <div className="h-20 bg-zinc-950 border border-dashed border-zinc-800 rounded-2xl flex items-center justify-center text-zinc-600 hover:border-orange-500/50 transition-colors">
                            {selectedImage ? (
                              <img src={selectedImage || undefined} className="h-full w-full object-cover rounded-2xl" alt="Selected" />
                            ) : (
                              <div className="flex flex-col items-center gap-1">
                                <Plus className="w-5 h-5" />
                                <span className="text-xs">Upload Image</span>
                              </div>
                            )}
                          </div>
                          <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} disabled={isGeneratingScript} />
                        </label>
                        {selectedImage && (
                          <button onClick={() => setSelectedImage(null)} className="text-xs text-red-500 hover:underline">Remove</button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-zinc-400">Aspect Ratio</label>
                        <div className="flex gap-2">
                          {(['16:9', '9:16'] as const).map(ratio => (
                            <button
                              key={ratio}
                              onClick={() => setAspectRatio(ratio)}
                              className={`flex-1 py-2 rounded-xl border text-sm font-medium transition-all ${
                                aspectRatio === ratio 
                                ? 'bg-orange-500/10 border-orange-500 text-orange-500' 
                                : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700'
                              }`}
                              disabled={isGeneratingScript}
                            >
                              {ratio}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-4">
                    <button 
                      onClick={() => setIsCreating(false)}
                      className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-semibold transition-colors"
                      disabled={isGeneratingScript}
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={handleCreateProject}
                      disabled={!newPrompt.trim() || isGeneratingScript}
                      className="flex-[2] py-3 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 disabled:hover:bg-orange-500 text-white rounded-xl font-semibold transition-all flex items-center justify-center gap-2"
                    >
                      {isGeneratingScript ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Generating Storyboard...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5" />
                          Create Storyboard
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </AuthGuard>
  );
}
