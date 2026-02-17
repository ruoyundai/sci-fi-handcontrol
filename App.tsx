
import React, { useRef, useEffect, useState } from 'react';
import { ControlParam, AudioSettings } from './types';

// Constants for nod detection
const NOD_THRESHOLD = 0.04;
const NOD_DEBOUNCE = 800;

const COLOR_FILTERS = [
  { name: 'PIXEL_MANGA', filter: 'grayscale(1) contrast(3) brightness(1.2)', showHalftone: true, isPixel: true },
  { name: 'CHUNKY_BITS', filter: 'grayscale(1) contrast(5) brightness(1.1)', showHalftone: false, isPixel: true },
  { name: 'HALFTONE_PURE', filter: 'grayscale(1) contrast(3.5) brightness(1.3)', showHalftone: true, isPixel: false },
  { name: 'NOIR_SKETCH', filter: 'grayscale(1) contrast(5) brightness(1.2)', showHalftone: false, isPixel: false },
  { name: 'DITHER_GHOST', filter: 'grayscale(1) contrast(2) brightness(1.5)', showHalftone: false, isPixel: true },
  { name: 'REVERSE_CORE', filter: 'grayscale(1) contrast(4) brightness(1) invert(1)', showHalftone: true, isPixel: true },
];

// Components
const VerticalSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  isActive: boolean;
}> = ({ label, value, min, max, isActive }) => {
  const percentage = ((value - min) / (max - min)) * 100;
  
  return (
    <div className={`flex flex-col items-center gap-6 transition-all duration-500 ${isActive ? 'scale-110 translate-y-[-10px]' : 'opacity-40 scale-100'}`}>
      <span className="sci-fi-text text-lg neon-glow font-bold border-b-2 border-cyan-400/50 pb-1 px-4">{label}</span>
      <div className="relative w-16 h-[320px] glass-panel rounded-xl overflow-hidden border-2 neon-border">
        <div className="absolute inset-0 opacity-20 pointer-events-none flex flex-col justify-between py-4">
          {[...Array(10)].map((_, i) => <div key={i} className="w-full h-[1px] bg-cyan-400" />)}
        </div>
        <div 
          className={`absolute bottom-0 w-full transition-all duration-200 ${isActive ? 'bg-cyan-400 shadow-[0_0_30px_rgba(0,242,255,0.6)]' : 'bg-cyan-600/40'}`}
          style={{ height: `${percentage}%` }}
        />
        <div 
          className="absolute left-0 w-full h-4 bg-white shadow-[0_0_25px_rgba(255,255,255,1)] z-10 flex items-center justify-center"
          style={{ bottom: `calc(${percentage}% - 8px)` }}
        >
           <div className="w-1/2 h-[2px] bg-cyan-900/50" />
        </div>
      </div>
      <div className="glass-panel px-3 py-1 rounded-md">
        <span className="text-sm font-mono tracking-widest text-white">{value.toFixed(1)}</span>
      </div>
    </div>
  );
};

const HorizontalSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  isActive: boolean;
}> = ({ label, value, min, max, isActive }) => {
  const percentage = ((value - min) / (max - min)) * 100;
  
  return (
    <div className={`flex items-center gap-8 transition-all duration-500 ${isActive ? 'scale-110' : 'opacity-40 scale-100'}`}>
      <span className="sci-fi-text text-lg neon-glow font-bold border-r-2 border-cyan-400/50 pr-4">{label}</span>
      <div className="relative w-[500px] h-12 glass-panel rounded-xl overflow-hidden border-2 neon-border flex items-center">
        <div className="absolute inset-0 opacity-20 pointer-events-none flex justify-between px-4">
          {[...Array(10)].map((_, i) => <div key={i} className="h-full w-[1px] bg-cyan-400" />)}
        </div>
        <div 
          className={`absolute left-0 h-full transition-all duration-200 ${isActive ? 'bg-cyan-400 shadow-[0_0_30px_rgba(0,242,255,0.6)]' : 'bg-cyan-600/40'}`}
          style={{ width: `${percentage}%` }}
        />
        <div 
          className="absolute top-0 w-4 h-full bg-white shadow-[0_0_25px_rgba(255,255,255,1)] z-10 flex items-center justify-center"
          style={{ left: `calc(${percentage}% - 8px)` }}
        >
           <div className="h-1/2 w-[2px] bg-cyan-900/50" />
        </div>
      </div>
      <div className="glass-panel px-3 py-1 rounded-md min-w-[60px] text-center">
        <span className="text-sm font-mono tracking-widest text-white">{value.toFixed(2)}</span>
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
  const pannerNodeRef = useRef<StereoPannerNode | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  
  const beatOffsetRef = useRef<number>(0);
  const activeParamRef = useRef<ControlParam | null>(null);
  
  // Nod tracking refs
  const faceHistoryRef = useRef<{ y: number, time: number }[]>([]);
  const lastNodTimeRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>({
    volume: 0.5,
    bass: 0,
    treble: 0,
    pan: 0
  });
  const [activeParam, setActiveParam] = useState<ControlParam | null>(null);
  const [fileName, setFileName] = useState<string>("SYSTEM_IDLE: NO_DATA_CORE");
  const [colorFilterIndex, setColorFilterIndex] = useState(0);

  // Dashboard sizing state
  const [vizSize, setVizSize] = useState({ width: 512, height: 128 });

  const drawThugLifeGlasses = (ctx: CanvasRenderingContext2D, landmarks: any[]) => {
    if (landmarks.length < 2) return;
    const re = landmarks[0]; 
    const le = landmarks[1]; 

    const dx = (le.x - re.x) * ctx.canvas.width;
    const dy = (le.y - re.y) * ctx.canvas.height;
    const angle = Math.atan2(dy, dx);

    const eyeWidth = Math.sqrt(dx * dx + dy * dy);
    const centerX = ((re.x + le.x) / 2) * ctx.canvas.width;
    const centerY = ((re.y + le.y) / 2) * ctx.canvas.height + (eyeWidth * 0.1) + beatOffsetRef.current;

    const scale = eyeWidth * 2.8; 
    const pSize = scale / 30; 

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);

    const drawPixel = (x: number, y: number, color: string = 'black') => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x * pSize), Math.floor(y * pSize), Math.ceil(pSize), Math.ceil(pSize));
    };

    for (let x = -13; x <= 13; x++) { drawPixel(x, -3); drawPixel(x, -2); }
    for (let x = -12; x <= -3; x++) drawPixel(x, -1);
    for (let x = -11; x <= -3; x++) drawPixel(x, 0);
    for (let x = -10; x <= -3; x++) drawPixel(x, 1);
    for (let x = -9; x <= -3; x++) drawPixel(x, 2);
    for (let x = -8; x <= -4; x++) drawPixel(x, 3);
    for (let x = 3; x <= 12; x++) drawPixel(x, -1);
    for (let x = 3; x <= 11; x++) drawPixel(x, 0);
    for (let x = 3; x <= 10; x++) drawPixel(x, 1);
    for (let x = 3; x <= 9; x++) drawPixel(x, 2);
    for (let x = 4; x <= 8; x++) drawPixel(x, 3);
    drawPixel(-11, -1, 'white'); drawPixel(-10, 0, 'white'); drawPixel(-9, 1, 'white');
    drawPixel(4, -1, 'white'); drawPixel(5, 0, 'white'); drawPixel(6, 1, 'white');

    ctx.restore();
  };

  useEffect(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const hands = new (window as any).Hands({ locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` });
    const faceDetection = new (window as any).FaceDetection({ locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/${file}` });
    
    hands.setOptions({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: 0.7, minTrackingConfidence: 0.7 });
    faceDetection.setOptions({ model: 'short', minDetectionConfidence: 0.5 });
    
    const canvasCtx = canvasRef.current.getContext('2d');
    let lastFaceLandmarks: any[] = [];

    faceDetection.onResults((results: any) => {
      if (results.detections && results.detections.length > 0) {
        lastFaceLandmarks = results.detections[0].landmarks;
        const noseTip = lastFaceLandmarks[2];
        if (noseTip) handleNodGesture(noseTip.y);
      } else {
        lastFaceLandmarks = [];
        faceHistoryRef.current = [];
      }
    });

    hands.onResults((results: any) => {
      if (!canvasCtx || !canvasRef.current) return;
      canvasCtx.save();
      canvasCtx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      if (lastFaceLandmarks.length > 0) drawThugLifeGlasses(canvasCtx, lastFaceLandmarks);
      if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const landmarks = results.multiHandLandmarks[0];
        (window as any).drawConnectors(canvasCtx, landmarks, (window as any).HAND_CONNECTIONS, { color: '#00f2ff', lineWidth: 2 });
        (window as any).drawLandmarks(canvasCtx, landmarks, { color: '#ffffff', lineWidth: 1, radius: 3 });
        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const dist = Math.sqrt(Math.pow(thumbTip.x - indexTip.x, 2) + Math.pow(thumbTip.y - indexTip.y, 2));
        const isPinching = dist < 0.05;
        const handX = 1 - (thumbTip.x + indexTip.x) / 2; 
        const handY = (thumbTip.y + indexTip.y) / 2;
        handleGestures(isPinching, handX, handY);
      } else {
        activeParamRef.current = null;
        setActiveParam(null);
      }
      canvasCtx.restore();
    });

    const camera = new (window as any).Camera(videoRef.current, {
      onFrame: async () => { if (videoRef.current) { await faceDetection.send({ image: videoRef.current }); await hands.send({ image: videoRef.current }); } },
      width: 1280, height: 720,
    });
    camera.start();
    return () => { camera.stop(); hands.close(); faceDetection.close(); };
  }, []);

  const handleNodGesture = (currentY: number) => {
    const now = Date.now();
    faceHistoryRef.current.push({ y: currentY, time: now });
    faceHistoryRef.current = faceHistoryRef.current.filter(f => now - f.time < 400);
    if (faceHistoryRef.current.length < 5) return;
    if (now - lastNodTimeRef.current < NOD_DEBOUNCE) return;
    const yValues = faceHistoryRef.current.map(h => h.y);
    const minY = Math.min(...yValues);
    const maxY = Math.max(...yValues);
    const displacement = maxY - minY;
    if (displacement > NOD_THRESHOLD) {
      const lastY = yValues[yValues.length - 1];
      if (lastY < minY + displacement * 0.5) {
        setColorFilterIndex(prev => (prev + 1) % COLOR_FILTERS.length);
        lastNodTimeRef.current = now;
        faceHistoryRef.current = [];
      }
    }
  };

  const handleGestures = (isPinching: boolean, x: number, y: number) => {
    if (!isPinching) { activeParamRef.current = null; setActiveParam(null); return; }
    
    if (isPinching && !activeParamRef.current) {
      let selected: ControlParam | null = null;
      if (x > 0.7 && y > 0.75) {
        selected = 'resize_viz';
      } else if (y < 0.7) {
        if (x > 0.15 && x < 0.4) selected = 'volume';
        else if (x > 0.4 && x < 0.6) selected = 'bass';
        else if (x > 0.6 && x < 0.85) selected = 'treble';
      } else {
        if (x > 0.2 && x < 0.8) selected = 'pan';
      }
      if (selected) { activeParamRef.current = selected; setActiveParam(selected); }
    }

    if (activeParamRef.current) {
      const current = activeParamRef.current;
      if (current === 'resize_viz') {
        const newWidth = Math.max(100, (x - 0.5) * 1000);
        const newHeight = Math.max(40, (y - 0.6) * 400);
        setVizSize({ width: newWidth, height: newHeight });
        return;
      }

      setAudioSettings(prev => {
        const val = Math.max(0, Math.min(1, (1 - y - 0.2) / 0.6));
        const panVal = Math.max(0, Math.min(1, (x - 0.2) / 0.6));
        if (current === 'volume') return { ...prev, volume: val };
        if (current === 'bass') return { ...prev, bass: (val * 20) - 10 };
        if (current === 'treble') return { ...prev, treble: (val * 20) - 10 };
        if (current === 'pan') return { ...prev, pan: (panVal * 2) - 1 };
        return prev;
      });
    }
  };

  useEffect(() => {
    let animationId: number;
    const draw = () => {
      if (!visualizerCanvasRef.current || !analyserRef.current) { animationId = requestAnimationFrame(draw); return; }
      const canvas = visualizerCanvasRef.current;
      const ctx = canvas.getContext('2d')!;
      const bufferLength = analyserRef.current.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      analyserRef.current.getByteFrequencyData(dataArray);
      
      let sum = 0;
      for(let i = 0; i < bufferLength; i++) sum += dataArray[i];
      const avg = sum / bufferLength;
      const energy = avg / 255;
      
      beatOffsetRef.current = energy * 15;
      
      if (videoContainerRef.current) {
        const currentFilterObj = COLOR_FILTERS[colorFilterIndex];
        const currentBaseFilter = currentFilterObj.filter;
        
        // Manga/Pixel Beat Glitch Mapping:
        const beatBrightness = currentFilterObj.name.includes('REVERSE') ? (1.5 - energy) : (0.5 + energy * 0.8);
        const glitchContrast = 2.5 + (energy > 0.7 ? Math.random() * 2 : 0);
        const glitchSkew = energy > 0.75 ? (Math.random() - 0.5) * 15 : 0;
        const glitchTranslate = energy > 0.85 ? (Math.random() - 0.5) * 30 : 0;

        videoContainerRef.current.style.filter = `${currentBaseFilter} brightness(${beatBrightness}) contrast(${glitchContrast})`;
        videoContainerRef.current.style.transform = `scaleX(-1) skewX(${glitchSkew}deg) translateX(${glitchTranslate}px)`;
        
        // Handle Halftone Layer
        const halftone = videoContainerRef.current.querySelector('.halftone-overlay') as HTMLElement;
        if (halftone) {
            halftone.style.opacity = currentFilterObj.showHalftone ? (0.15 + energy * 0.5).toString() : '0';
            halftone.style.backgroundSize = `${24 + energy * 48}px ${24 + energy * 48}px`;
        }

        // Handle Pixelation Layer
        const pixel = videoContainerRef.current.querySelector('.pixel-overlay') as HTMLElement;
        if (pixel) {
            pixel.style.opacity = currentFilterObj.isPixel ? (0.3 + energy * 0.4).toString() : '0';
            pixel.style.backgroundSize = `${12 + energy * 32}px ${12 + energy * 32}px`;
        }
        
        if (currentFilterObj.isPixel) {
            videoContainerRef.current.classList.add('pixelate-mode');
        } else {
            videoContainerRef.current.classList.remove('pixelate-mode');
        }
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barWidth = (canvas.width / bufferLength) * 2;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * canvas.height;
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - barHeight);
        gradient.addColorStop(0, 'rgba(0, 242, 255, 0.1)');
        gradient.addColorStop(1, 'rgba(0, 242, 255, 0.9)');
        ctx.fillStyle = gradient;
        ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, canvas.height - barHeight - 2, barWidth, 2);
        x += barWidth + 2;
      }
      animationId = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animationId);
  }, [colorFilterIndex]);

  useEffect(() => {
    if (gainNodeRef.current) gainNodeRef.current.gain.setTargetAtTime(audioSettings.volume, audioCtxRef.current!.currentTime, 0.05);
    if (bassFilterRef.current) bassFilterRef.current.gain.setTargetAtTime(audioSettings.bass, audioCtxRef.current!.currentTime, 0.05);
    if (trebleFilterRef.current) trebleFilterRef.current.gain.setTargetAtTime(audioSettings.treble, audioCtxRef.current!.currentTime, 0.05);
    if (pannerNodeRef.current) pannerNodeRef.current.pan.setTargetAtTime(audioSettings.pan, audioCtxRef.current!.currentTime, 0.05);
  }, [audioSettings]);

  const initAudio = () => {
    if (!audioCtxRef.current) {
      const AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
      audioCtxRef.current = new AudioContext();
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 64;
      gainNodeRef.current = audioCtxRef.current.createGain();
      pannerNodeRef.current = audioCtxRef.current.createStereoPanner();
      bassFilterRef.current = audioCtxRef.current.createBiquadFilter();
      bassFilterRef.current.type = 'lowshelf';
      bassFilterRef.current.frequency.value = 200;
      trebleFilterRef.current = audioCtxRef.current.createBiquadFilter();
      trebleFilterRef.current.type = 'highshelf';
      trebleFilterRef.current.frequency.value = 3000;
      sourceRef.current = audioCtxRef.current.createMediaElementSource(audioRef.current!);
      sourceRef.current.connect(analyserRef.current);
      analyserRef.current.connect(bassFilterRef.current);
      bassFilterRef.current.connect(trebleFilterRef.current);
      trebleFilterRef.current.connect(pannerNodeRef.current);
      pannerNodeRef.current.connect(gainNodeRef.current);
      gainNodeRef.current.connect(audioCtxRef.current.destination);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      initAudio();
      const url = URL.createObjectURL(file);
      if (audioRef.current) { audioRef.current.src = url; setFileName(file.name.toUpperCase()); setIsPlaying(false); }
    }
  };

  const togglePlay = () => {
    if (!audioCtxRef.current) initAudio();
    if (audioCtxRef.current?.state === 'suspended') audioCtxRef.current.resume();
    if (isPlaying) audioRef.current?.pause(); else audioRef.current?.play();
    setIsPlaying(!isPlaying);
  };

  const stopAudio = () => { if (audioRef.current) { audioRef.current.pause(); audioRef.current.currentTime = 0; setIsPlaying(false); } };

  return (
    <div className="relative w-screen h-screen bg-black overflow-hidden select-none">
      <div 
        ref={videoContainerRef}
        id="video-container" 
        className="absolute inset-0 z-0 opacity-80"
      >
        <div className="halftone-overlay" />
        <div className="halftone-overlay halftone-dots-white" />
        <div className="pixel-overlay" />
        <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-10" width={1280} height={720} />
      </div>

      <div className="absolute inset-0 z-20 flex flex-col p-12 bg-gradient-to-t from-black/80 via-transparent to-black/40">
        <div className="flex justify-between items-start">
          <div className="glass-panel p-5 rounded-2xl border-l-8 border-l-cyan-400 backdrop-blur-md">
            <h1 className="sci-fi-text text-3xl font-bold neon-glow tracking-tighter text-cyan-400">SONIC_INTERLINK</h1>
            <p className="text-[10px] text-cyan-400 font-mono tracking-[0.4em] mt-1 bg-cyan-400/10 px-2 py-0.5 inline-block">{fileName}</p>
          </div>

          <div className="flex gap-6">
            <div className="glass-panel px-6 py-4 rounded-xl border-2 border-cyan-400/30 flex items-center gap-4">
               <span className="sci-fi-text text-[10px] text-cyan-400 opacity-60">CAM_PROFILE</span>
               <span className="sci-fi-text text-sm font-bold text-white min-w-[120px] text-center">{COLOR_FILTERS[colorFilterIndex].name}</span>
            </div>

            <label className="glass-panel hover:bg-cyan-400/20 px-8 py-4 rounded-xl cursor-pointer transition-all active:scale-90 flex items-center gap-3 border-2 border-cyan-400/20 shadow-[0_0_30px_rgba(0,242,255,0.1)]">
              <span className="sci-fi-text text-sm">UPLOAD_CORE</span>
              <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
              <svg className="w-5 h-5 text-cyan-400" fill="currentColor" viewBox="0 0 24 24"><path d="M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z"/></svg>
            </label>
            <button onClick={togglePlay} className="glass-panel hover:bg-cyan-400/20 px-8 py-4 rounded-xl transition-all active:scale-90 flex items-center gap-3 border-2 border-cyan-400/20 shadow-[0_0_30px_rgba(0,242,255,0.1)]">
              <span className="sci-fi-text text-sm">{isPlaying ? 'SUSPEND' : 'ACTIVATE'}</span>
              {isPlaying ? <svg className="w-5 h-5 text-cyan-400" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg> : <svg className="w-5 h-5 text-cyan-400" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>}
            </button>
            <button onClick={stopAudio} className="glass-panel hover:bg-red-500/20 px-8 py-4 rounded-xl transition-all active:scale-90 flex items-center gap-3 border-2 border-red-500/20 shadow-[0_0_30px_rgba(255,0,0,0.1)]">
              <span className="sci-fi-text text-sm">WIPE</span>
              <svg className="w-5 h-5 text-red-500" fill="currentColor" viewBox="0 0 24 24"><path d="M6 6h12v12H6z"/></svg>
            </button>
          </div>
        </div>

        <div className="flex flex-col flex-1 items-center justify-center gap-12 mt-4">
          <div className="flex gap-32">
            <VerticalSlider label="VOL" value={audioSettings.volume} min={0} max={1} isActive={activeParam === 'volume'} />
            <VerticalSlider label="BASS" value={audioSettings.bass} min={-10} max={10} isActive={activeParam === 'bass'} />
            <VerticalSlider label="TREB" value={audioSettings.treble} min={-10} max={10} isActive={activeParam === 'treble'} />
          </div>
          <HorizontalSlider label="PAN" value={audioSettings.pan} min={-1} max={1} isActive={activeParam === 'pan'} />
        </div>

        <div className="flex justify-between items-end gap-12 mt-auto">
          <div className="glass-panel p-3 px-6 rounded-full border-2 border-cyan-400/30 backdrop-blur-xl">
            <div className="flex items-center gap-4">
              <div className={`w-3 h-3 rounded-full ${activeParam ? 'bg-cyan-400 shadow-[0_0_15px_rgba(0,242,255,1)] animate-pulse' : 'bg-gray-700'}`} />
              <div className="flex flex-col">
                <span className="sci-fi-text text-[10px] text-cyan-400 opacity-60">SYSTEM_STATUS</span>
                <span className="sci-fi-text text-sm tracking-[0.2em] text-cyan-400">
                  {activeParam ? `LOCKED: ${activeParam.toUpperCase()}` : 'SCANNING_INPUT...'}
                </span>
              </div>
            </div>
          </div>

          <div className="glass-panel p-3 px-6 rounded-2xl border-2 border-cyan-400/20 text-center animate-pulse">
             <span className="sci-fi-text text-[10px] text-cyan-400 opacity-60">CAM_EFFECTS_LIVE</span>
             <p className="text-[12px] font-bold text-cyan-400/80">NOD HEAD TO SWITCH PIXEL/MANGA</p>
          </div>

          <div className={`flex flex-col items-end gap-2 transition-all duration-300 ${activeParam === 'resize_viz' ? 'scale-105 border-cyan-400 border-2 rounded-2xl p-2' : ''}`}>
             <div className="flex justify-between w-full px-2" style={{ width: `${vizSize.width}px` }}>
                <span className="sci-fi-text text-[10px] text-cyan-400/80 font-bold">WAVEFORM_DASHBOARD</span>
                <span className="sci-fi-text text-[10px] text-cyan-400/40">LOCKED_MODE</span>
             </div>
            <div 
              className="glass-panel p-2 rounded-xl border-2 border-cyan-400/20 overflow-hidden relative backdrop-blur-md transition-[width,height] duration-75"
              style={{ width: `${vizSize.width}px`, height: `${vizSize.height}px` }}
            >
              <canvas 
                ref={visualizerCanvasRef} 
                width={vizSize.width} 
                height={vizSize.height} 
                className="w-full h-full opacity-90" 
              />
            </div>
          </div>
        </div>
      </div>
      <audio ref={audioRef} onEnded={() => setIsPlaying(false)} />
    </div>
  );
};

export default App;
