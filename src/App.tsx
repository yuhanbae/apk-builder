import React, { useState, useEffect } from 'react';
import { 
  Smartphone, 
  Settings, 
  Globe, 
  UploadCloud, 
  Play, 
  CheckCircle2, 
  TerminalSquare,
  AlertCircle,
  Download,
  ShieldCheck,
  Cpu
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type BuildState = 'idle' | 'building' | 'success' | 'error';

interface AppConfig {
  appName: string;
  packageName: string;
  versionName: string;
  versionCode: string;
  websiteUrl: string;
}

const BUILD_STEPS = [
  "Initializing build environment...",
  "Resolving dependencies...",
  "Downloading Gradle wrapper...",
  "Configuring project structure...",
  "Compiling resources and assets...",
  "Processing AndroidManifest.xml...",
  "Compiling Kotlin/Java sources...",
  "Dexing classes...",
  "Packaging APK...",
  "Aligning APK (zipalign)...",
  "Signing APK with v2 signature...",
  "Build completed successfully."
];

export default function App() {
  const [config, setConfig] = useState<AppConfig>({
    appName: 'My App',
    packageName: 'com.example.myapp',
    versionName: '1.0.0',
    versionCode: '1',
    websiteUrl: 'https://example.com'
  });

  const [buildState, setBuildState] = useState<BuildState>('idle');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'general' | 'web' | 'advanced'>('general');
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [currentBuildId, setCurrentBuildId] = useState<string | null>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setConfig(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSourceFile(e.target.files[0]);
    }
  };

  const startBuild = async () => {
    setBuildState('building');
    setProgress(10);
    setLogs([]);
    setCurrentBuildId(null);
    
    try {
      const formData = new FormData();
      if (sourceFile) {
        formData.append('sourceZip', sourceFile);
      }
      formData.append('config', JSON.stringify(config));

      const response = await fetch('/api/build', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) throw new Error('Build request failed');

      const { buildId } = await response.json();
      setCurrentBuildId(buildId);

      const eventSource = new EventSource(`/api/build/${buildId}/logs`);
      
      eventSource.onmessage = (event) => {
        const data = JSON.parse(event.data);
        setLogs(prev => [...prev, data.log]);
        
        // Pseudo progress based on log length for visual effect
        setProgress(prev => Math.min(prev + 2, 95));

        if (data.status === 'success') {
          setBuildState('success');
          setProgress(100);
          eventSource.close();
        } else if (data.status === 'error') {
          setBuildState('error');
          setProgress(100);
          eventSource.close();
        }
      };

      eventSource.onerror = () => {
        eventSource.close();
        setBuildState('error');
      };
      
    } catch (error: any) {
      setLogs(prev => [...prev, `[System] Connection error: ${error.message}`]);
      setBuildState('error');
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F5F5] font-sans selection:bg-[#D4FF00] selection:text-black">
      {/* Navbar */}
      <header className="bg-[#0A0A0A]/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-16 sm:h-20 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="border-2 border-[#D4FF00] p-1.5 sm:p-2 rounded-xl">
              <Smartphone className="w-5 h-5 sm:w-6 sm:h-6 text-[#D4FF00]" />
            </div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tighter italic">APK.ARCHITECT</h1>
          </div>
          <div className="flex items-center gap-6 text-xs uppercase tracking-widest text-white/50 font-bold hidden md:flex">
            <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-[#D4FF00]"/> Secure Build</span>
            <span className="flex items-center gap-2"><Cpu className="w-4 h-4 text-[#D4FF00]"/> Cloud Compute</span>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-4 sm:py-8 grid lg:grid-cols-12 gap-6 lg:gap-8">
        
        {/* Left Column: Configuration */}
        <div className="lg:col-span-7 space-y-4 sm:space-y-6">
          <div className="bg-white/[0.03] rounded-2xl border border-white/10 overflow-hidden">
            <div className="flex overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] border-b border-white/10">
              <button 
                onClick={() => setActiveTab('general')}
                className={`flex-1 min-w-max py-4 sm:py-5 px-4 text-[10px] sm:text-xs uppercase tracking-widest font-bold transition-colors border-b-2 ${activeTab === 'general' ? 'border-[#D4FF00] text-[#D4FF00]' : 'border-transparent text-white/40 hover:text-white/80 hover:bg-white/5'}`}
              >
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  <Settings className="w-3 h-3 sm:w-4 sm:h-4" /> General Info
                </div>
              </button>
              <button 
                onClick={() => setActiveTab('web')}
                className={`flex-1 min-w-max py-4 sm:py-5 px-4 text-[10px] sm:text-xs uppercase tracking-widest font-bold transition-colors border-b-2 ${activeTab === 'web' ? 'border-[#D4FF00] text-[#D4FF00]' : 'border-transparent text-white/40 hover:text-white/80 hover:bg-white/5'}`}
              >
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  <Globe className="w-3 h-3 sm:w-4 sm:h-4" /> Web to App
                </div>
              </button>
              <button 
                onClick={() => setActiveTab('advanced')}
                className={`flex-1 min-w-max py-4 sm:py-5 px-4 text-[10px] sm:text-xs uppercase tracking-widest font-bold transition-colors border-b-2 ${activeTab === 'advanced' ? 'border-[#D4FF00] text-[#D4FF00]' : 'border-transparent text-white/40 hover:text-white/80 hover:bg-white/5'}`}
              >
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  <UploadCloud className="w-3 h-3 sm:w-4 sm:h-4" /> Assets
                </div>
              </button>
            </div>

            <div className="p-4 sm:p-6">
              <AnimatePresence mode="wait">
                {activeTab === 'general' && (
                  <motion.div 
                    key="general"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-5"
                  >
                    <div>
                      <label className="block text-xs uppercase tracking-widest opacity-50 mb-2">Application Name</label>
                      <input 
                        type="text" 
                        name="appName"
                        value={config.appName}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 bg-black/50 border border-white/20 rounded-none focus:border-[#D4FF00] focus:ring-1 focus:ring-[#D4FF00] outline-none font-mono text-lg transition-all"
                        placeholder="e.g. My Awesome App"
                        disabled={buildState === 'building'}
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-widest opacity-50 mb-2">Package Name</label>
                      <input 
                        type="text" 
                        name="packageName"
                        value={config.packageName}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 bg-black/50 border border-white/20 rounded-none focus:border-[#D4FF00] focus:ring-1 focus:ring-[#D4FF00] outline-none font-mono text-lg transition-all"
                        placeholder="e.g. com.company.app"
                        disabled={buildState === 'building'}
                      />
                      <p className="text-[10px] uppercase tracking-widest text-white/30 mt-2">Must be unique on the Google Play Store.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                      <div>
                        <label className="block text-xs uppercase tracking-widest opacity-50 mb-2">Version Name</label>
                        <input 
                          type="text" 
                          name="versionName"
                          value={config.versionName}
                          onChange={handleInputChange}
                          className="w-full px-4 py-3 bg-black/50 border border-white/20 rounded-none focus:border-[#D4FF00] focus:ring-1 focus:ring-[#D4FF00] outline-none font-mono text-lg transition-all"
                          placeholder="1.0.0"
                          disabled={buildState === 'building'}
                        />
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-widest opacity-50 mb-2">Version Code</label>
                        <input 
                          type="number" 
                          name="versionCode"
                          value={config.versionCode}
                          onChange={handleInputChange}
                          className="w-full px-4 py-3 bg-black/50 border border-white/20 rounded-none focus:border-[#D4FF00] focus:ring-1 focus:ring-[#D4FF00] outline-none font-mono text-lg transition-all"
                          placeholder="1"
                          disabled={buildState === 'building'}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'web' && (
                  <motion.div 
                    key="web"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-5"
                  >
                    <div className="bg-white/5 border border-white/10 rounded-none p-5 flex gap-4 text-white/80">
                      <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-[#D4FF00]" />
                      <p className="text-sm leading-relaxed font-mono">
                        Convert any website into a fully functional Android app. The app will act as a fullscreen browser wrapping your URL.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-widest opacity-50 mb-2">Target URL</label>
                      <input 
                        type="url" 
                        name="websiteUrl"
                        value={config.websiteUrl}
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 bg-black/50 border border-white/20 rounded-none focus:border-[#D4FF00] focus:ring-1 focus:ring-[#D4FF00] outline-none font-mono text-lg transition-all"
                        placeholder="https://yourwebsite.com"
                        disabled={buildState === 'building'}
                      />
                    </div>
                  </motion.div>
                )}

                {activeTab === 'advanced' && (
                  <motion.div 
                    key="advanced"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="space-y-6"
                  >
                    <div>
                      <label className="block text-xs uppercase tracking-widest opacity-50 mb-2">Source Code (ZIP)</label>
                      <label className="border-2 border-dashed border-white/20 rounded-none p-12 flex flex-col items-center justify-center bg-black/30 hover:bg-white/5 transition-colors cursor-pointer group">
                        <input type="file" accept=".zip" onChange={handleFileChange} className="hidden" disabled={buildState === 'building'} />
                        <div className="w-20 h-20 bg-[#0A0A0A] border border-[#D4FF00] rounded-none flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                          <UploadCloud className="w-8 h-8 text-[#D4FF00]" />
                        </div>
                        <span className="text-sm font-bold uppercase tracking-widest text-[#F5F5F5]">
                          {sourceFile ? sourceFile.name : 'Upload Project ZIP'}
                        </span>
                        <span className="text-[10px] uppercase tracking-widest text-white/40 mt-2">Required for native builds</span>
                      </label>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            
            <div className="p-4 sm:p-8 bg-black/20 border-t border-white/10">
              <button
                onClick={startBuild}
                disabled={buildState === 'building'}
                className={`w-full py-4 sm:py-6 px-4 sm:px-6 rounded-2xl font-black text-sm sm:text-xl uppercase tracking-widest flex items-center justify-between transition-transform active:scale-95 ${
                  buildState === 'building' 
                    ? 'bg-white/10 text-white/40 cursor-not-allowed' 
                    : 'bg-[#D4FF00] text-black shadow-lg hover:shadow-[#D4FF00]/20'
                }`}
              >
                {buildState === 'building' ? (
                  <div className="flex items-center justify-center gap-3 sm:gap-4 w-full">
                    <svg className="animate-spin h-5 w-5 sm:h-6 sm:w-6 text-white/40" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    EXECUTING BUILD...
                  </div>
                ) : (
                  <>
                    <span className="flex items-center gap-2 sm:gap-3"><Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current" /> START COMPILATION</span>
                    <span className="text-xl sm:text-3xl opacity-40">GO</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Console / Output */}
        <div className="lg:col-span-5 flex flex-col">
          <div className="bg-white/[0.03] rounded-2xl border border-white/10 flex flex-col overflow-hidden h-[400px] lg:h-[600px] relative lg:sticky lg:top-24">
            
            {/* Terminal Header */}
            <div className="bg-white/5 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-3">
                <TerminalSquare className="w-4 h-4 text-[#D4FF00]" />
                <span className="text-[10px] uppercase tracking-widest font-bold text-white/50">BUILD LOG / LIVE OUTPUT</span>
              </div>
              <div className="flex gap-2">
                <div className="w-1.5 h-1.5 bg-white/20"></div>
                <div className="w-1.5 h-1.5 bg-white/20"></div>
                <div className="w-1.5 h-1.5 bg-[#D4FF00]"></div>
              </div>
            </div>

            {/* Terminal Body */}
            <div className="flex-1 p-4 sm:p-6 font-mono text-[10px] sm:text-[11px] leading-relaxed opacity-80 overflow-y-auto bg-transparent">
              {buildState === 'idle' && (
                <div className="text-white/30 h-full flex flex-col items-center justify-center">
                  <div className="text-4xl font-black italic tracking-tighter mb-4 opacity-20">SYSTEM READY</div>
                  <p className="uppercase tracking-widest">Awaiting Build Execution</p>
                </div>
              )}
              
              <div className="space-y-2">
                {logs.map((log, i) => (
                  <motion.div 
                    key={i}
                    initial={{ opacity: 0, x: -5 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`${log.includes('successfully') ? 'text-[#D4FF00] font-bold mt-4' : 'text-[#F5F5F5]'}`}
                  >
                    {log.includes('successfully') ? '>> ' + log.toUpperCase() : '> ' + log}
                  </motion.div>
                ))}
                
                {buildState === 'building' && (
                  <motion.div 
                    animate={{ opacity: [1, 0.4, 1] }} 
                    transition={{ repeat: Infinity, duration: 1 }}
                    className="text-[#D4FF00] mt-4 font-bold"
                  >
                    _
                  </motion.div>
                )}
              </div>
            </div>

            {/* Terminal Footer / Progress */}
            {buildState !== 'idle' && (
              <div className="bg-white/5 border-t border-white/10 p-6">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-widest font-bold text-white/60 mb-3">
                  <span>{progress}% Complete</span>
                  <span>{buildState === 'success' ? 'Finished' : 'Processing...'}</span>
                </div>
                <div className="h-1 bg-white/10 overflow-hidden">
                  <motion.div 
                    className="h-full bg-[#D4FF00]"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
                
                <AnimatePresence>
                  {buildState === 'success' && currentBuildId && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-4 sm:mt-6 flex gap-3"
                    >
                      <a 
                        href={`/api/build/${currentBuildId}/download`}
                        download
                        className="flex-1 bg-white text-black font-black uppercase tracking-widest py-3 sm:py-4 text-xs sm:text-sm transition-transform active:scale-95 flex items-center justify-center gap-2 sm:gap-3"
                      >
                        <Download className="w-4 h-4 sm:w-5 sm:h-5" /> Download Target APK
                      </a>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

      </main>
    </div>
  );
}
