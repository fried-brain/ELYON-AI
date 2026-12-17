import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { analyzeRgbaBuffer, type VisionAnalysisResult } from '../core/vision';
import type { VisualObservation } from '../core/types';
import { Eye, Save, Upload } from 'lucide-react';

interface VisualLearningViewProps {
  onDataChanged: () => void;
}

type PatternKind = 'orbital_diagram' | 'geometric_grid' | 'color_spectrum';

export function VisualLearningView({ onDataChanged }: VisualLearningViewProps) {
  const sourceCanvasRef = useRef<HTMLCanvasElement>(null);
  const edgeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [label, setLabel] = useState('Geometric Solar Diagram');
  const [concept, setConcept] = useState('Solar System');
  const [analysis, setAnalysis] = useState<VisionAnalysisResult | null>(null);
  const [observations, setObservations] = useState<VisualObservation[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadHistory = async () => {
    const res = await api.getVisuals();
    setObservations(res.observations);
  };

  useEffect(() => {
    void loadHistory();
    renderPattern('orbital_diagram');
  }, []);

  const runLocalVisionPipeline = (customLabel?: string) => {
    const canvas = sourceCanvasRef.current;
    const edgeCanvas = edgeCanvasRef.current;
    if (!canvas || !edgeCanvas) return;
    const ctx = canvas.getContext('2d');
    const edgeCtx = edgeCanvas.getContext('2d');
    if (!ctx || !edgeCtx) return;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const result = analyzeRgbaBuffer(imgData.data, canvas.width, canvas.height, customLabel ?? label);
    setAnalysis(result);

    if (result.edgeMapPreview) {
      const edgeImg = new ImageData(new Uint8ClampedArray(result.edgeMapPreview), canvas.width, canvas.height);
      edgeCtx.putImageData(edgeImg, 0, 0);
    }
  };

  const renderPattern = (kind: PatternKind) => {
    const canvas = sourceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#090C12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (kind === 'orbital_diagram') {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      [48, 84, 114].forEach((r) => {
        ctx.beginPath();
        ctx.arc(160, 120, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(160, 120, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(244, 120, 10, 0, Math.PI * 2);
      ctx.fill();

      setLabel('Orbital Radial Pattern');
      setConcept('Solar System');
      runLocalVisionPipeline('Orbital Radial Pattern');
    } else if (kind === 'geometric_grid') {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(36, 36, 96, 168);
      ctx.fillStyle = '#0EA5E9';
      ctx.fillRect(156, 36, 128, 74);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(156, 130, 128, 74);
      setLabel('Rectilinear Block Matrix');
      setConcept('Geometry');
      runLocalVisionPipeline('Rectilinear Block Matrix');
    } else {
      const colors = ['#EF4444', '#F59E0B', '#22C55E', '#06B6D4', '#3B82F6'];
      colors.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(20 + i * 56, 32, 48, 176);
      });
      setLabel('Chromatic Band Calibration');
      setConcept('Optics');
      runLocalVisionPipeline('Chromatic Band Calibration');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = sourceCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#090C12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        setLabel(file.name);
        runLocalVisionPipeline(file.name);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveObservation = async () => {
    if (!analysis) return;
    setSaving(true);
    setNotice(null);
    try {
      await api.saveVisual({
        label,
        associatedConcept: concept.trim() || null,
        width: analysis.width,
        height: analysis.height,
        directlyDetected: analysis.directlyDetected,
        modelIdentified: null,
        contextualInferences: analysis.contextualInferences,
        unknownContentNotice: analysis.unknownContentNotice,
      });
      setNotice(`Recorded visual observation "${label}" in SQLite memory${concept.trim() ? ` and linked to "${concept.trim()}"` : ''}.`);
      await loadHistory();
      onDataChanged();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Local Computer Vision &amp; Pixel Perception
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Runs deterministic pixel quantization, Shannon luminance entropy, Sobel gradient edge detection, and foreground segmentation locally.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 cursor-pointer whitespace-nowrap self-start">
            <Upload className="w-3.5 h-3.5" />
            <span>Load Local Image</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="sr-only" />
          </label>
        </div>

        {/* Built-in deterministic test patterns */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-600 dark:text-slate-400 mr-1">Calibration Patterns:</span>
          <button
            type="button"
            onClick={() => renderPattern('orbital_diagram')}
            className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 whitespace-nowrap"
          >
            Radial Orbital Diagram
          </button>
          <button
            type="button"
            onClick={() => renderPattern('geometric_grid')}
            className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 whitespace-nowrap"
          >
            Rectilinear Block Matrix
          </button>
          <button
            type="button"
            onClick={() => renderPattern('color_spectrum')}
            className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 whitespace-nowrap"
          >
            Chromatic Spectrum
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Dual Canvas: Source + Sobel Edge Output */}
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-mono text-slate-600 dark:text-slate-400">Input Pixel Buffer (320×240)</p>
              <canvas
                ref={sourceCanvasRef}
                width={320}
                height={240}
                data-testid="vision-source-canvas"
                className="w-full rounded-md border border-slate-300 dark:border-slate-800 bg-[#090C12]"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-mono text-slate-600 dark:text-slate-400">Sobel Gradient Edge Map</p>
              <canvas
                ref={edgeCanvasRef}
                width={320}
                height={240}
                data-testid="vision-edge-canvas"
                className="w-full rounded-md border border-slate-300 dark:border-slate-800 bg-[#090C12]"
              />
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Observation label"
                aria-label="Visual observation label"
                className="sm:col-span-5 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
              <input
                type="text"
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                placeholder="Associate concept (e.g. Apple)"
                aria-label="Associate visual concept"
                className="sm:col-span-4 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => void handleSaveObservation()}
                disabled={saving || !analysis}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Store'}</span>
              </button>
            </div>
            {notice && <p className="sm:col-span-2 text-xs text-sky-700 dark:text-sky-300">{notice}</p>}
          </div>

          {/* Epistemic Visual Readout */}
          <div className="lg:col-span-6 space-y-4">
            {analysis && (
              <>
                <div className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] rounded-md p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      1. DIRECTLY DETECTED PIXEL FEATURES
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {analysis.width}×{analysis.height} px
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <p className="text-slate-500">Brightness</p>
                      <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                        {analysis.directlyDetected.meanBrightness}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Contrast</p>
                      <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                        {analysis.directlyDetected.contrastRatio}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Edge Density</p>
                      <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                        {analysis.directlyDetected.edgeDensity}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Entropy / Regions</p>
                      <p className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                        {analysis.directlyDetected.entropy} / {analysis.directlyDetected.regionsDetected}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Geometry Estimate:{' '}
                    <span className="text-slate-900 dark:text-slate-100">
                      {analysis.directlyDetected.geometricEstimate}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    {analysis.directlyDetected.dominantColors.map((c, idx) => (
                      <div key={idx} className="inline-flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-300">
                        <span
                          className="w-3 h-3 rounded-sm border border-slate-400 dark:border-slate-600 inline-block"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.name}</span>
                        <span className="text-slate-500 tabular-nums">{c.percentage}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] rounded-md p-4 space-y-1.5 text-xs">
                  <p className="font-mono text-amber-700 dark:text-amber-400 font-semibold">2. CONTEXTUAL INFERENCES</p>
                  {analysis.contextualInferences.length === 0 ? (
                    <p className="text-slate-600 dark:text-slate-400">No contextual inference derived.</p>
                  ) : (
                    analysis.contextualInferences.map((inf, i) => (
                      <p key={i} className="text-slate-700 dark:text-slate-300">{inf}</p>
                    ))
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] rounded-md p-4 space-y-1 text-xs">
                  <p className="font-mono text-slate-600 dark:text-slate-400 font-semibold">
                    3. MODEL-IDENTIFIED OBJECTS &amp; UNKNOWN CONTENT
                  </p>
                  <p className="text-slate-700 dark:text-slate-300">
                    Local Vision Model Adapter:{' '}
                    <span className="font-mono text-slate-500 dark:text-slate-400">Not attached (extensible slot)</span>
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{analysis.unknownContentNotice}</p>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Recorded Visual Observations */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Stored Visual Observations ({observations.length})
          </h3>
        </div>
        {observations.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No visual observations persisted yet. Store the analyzed buffer above.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/70">
            {observations.map((obs) => (
              <div key={obs.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {obs.label} {obs.associatedConcept ? `→ ${obs.associatedConcept}` : ''}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                    {obs.directlyDetected.geometricEstimate} · Dominant:{' '}
                    {obs.directlyDetected.dominantColors[0]?.name ?? 'N/A'} · Edge density{' '}
                    <span className="font-mono">{obs.directlyDetected.edgeDensity}</span>
                  </p>
                </div>
                <span className="font-mono text-slate-500">{new Date(obs.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
