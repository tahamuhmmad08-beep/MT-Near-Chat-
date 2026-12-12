import React, { useRef, useState } from 'react';
import { Download, Palette, RefreshCw, Sparkles, Upload, X } from 'lucide-react';
import { compressImageToBase64, getGuestId } from '../utils/media';
import type { GraphicDesignSpec } from '../types';

interface DesignerViewProps {
  token: string | null;
}

const CATEGORIES = [
  'Islamic Poster',
  'Academy Poster',
  'Educational Poster',
  'School & College Ad',
  'Business Advertisement',
  'Social Media Post',
  'YouTube Thumbnail',
  'Facebook Cover',
  'Instagram Post',
  'Professional Logo',
  'App Icon',
  'Banner',
  'Certificate',
  'Invitation Card',
  'Event Poster',
  'Urdu Typography Design',
  'English Typography Design',
];

const DIMENSIONS = [
  { label: 'Square (1080×1080)', value: '1080x1080' },
  { label: 'YouTube / Banner (1280×720)', value: '1280x720' },
  { label: 'Instagram Portrait (1080×1350)', value: '1080x1350' },
  { label: 'Facebook Cover (1640×624)', value: '1640x624' },
  { label: 'Poster A4 Ratio (1080×1520)', value: '1080x1520' },
];

const STYLES = [
  'Modern Luxury',
  'Minimalist Clean',
  'Islamic Geometric',
  'Bold Advertising',
  'Academic & Formal',
  'Vibrant Gradient',
];

const FONTS = [
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans' },
  { label: 'Urdu Nastaliq', value: 'Noto Nastaliq Urdu' },
  { label: 'Classic Serif', value: 'Georgia' },
  { label: 'Tech Mono', value: 'JetBrains Mono' },
];

export const DesignerView: React.FC<DesignerViewProps> = ({ token }) => {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [dimensions, setDimensions] = useState(DIMENSIONS[0].value);
  const [style, setStyle] = useState(STYLES[0]);
  const [bgColor, setBgColor] = useState('#064e3b');
  const [textColor, setTextColor] = useState('#ffffff');
  const [fontFamily, setFontFamily] = useState(FONTS[0].value);
  const [customHeading, setCustomHeading] = useState('');
  const [customSubheading, setCustomSubheading] = useState('');
  const [prompt, setPrompt] = useState('');
  const [refImage, setRefImage] = useState<string>('');
  const [design, setDesign] = useState<GraphicDesignSpec | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleRefUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await compressImageToBase64(file, 640, 0.8);
      setRefImage(res.previewUrl);
    } catch {
      setError('Could not read reference image.');
    }
  };

  const generateDesign = async () => {
    setError('');
    setLoading(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Guest-Id': getGuestId(),
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/ai/design', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          category,
          dimensions,
          style,
          bgColor,
          textColor,
          fontFamily,
          customHeading,
          customSubheading,
          prompt,
          referenceImage: refImage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate design.');
        return;
      }
      setDesign(data.design);
    } catch {
      setError('Network error while generating design.');
    } finally {
      setLoading(false);
    }
  };

  const downloadSvg = () => {
    if (!design) return;
    const blob = new Blob([design.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${design.category.toLowerCase().replace(/\s+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng = () => {
    if (!design) return;
    const svgBlob = new Blob([design.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = design.width;
      canvas.height = design.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, design.width, design.height);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${design.category.toLowerCase().replace(/\s+/g, '-')}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0f1117] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Panel */}
        <div className="lg:col-span-5 bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                AI Graphic Designer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Editable vector posters, thumbnails, logos, certificates & Urdu/English typography
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Design Type
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Dimensions
              </label>
              <select
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
              >
                {DIMENSIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Style
              </label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
              >
                {STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Font
              </label>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none"
              >
                {FONTS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Background Color
              </label>
              <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634]">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                />
                <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {bgColor}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Text Color
              </label>
              <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634]">
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
                />
                <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                  {textColor}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Main Heading (English or اردو)
            </label>
            <input
              type="text"
              dir="auto"
              value={customHeading}
              onChange={(e) => setCustomHeading(e.target.value)}
              placeholder="e.g. MDCAT Grand Test Session / جمعہ مبارک"
              className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Subheading / Details
            </label>
            <input
              type="text"
              dir="auto"
              value={customSubheading}
              onChange={(e) => setCustomSubheading(e.target.value)}
              placeholder="e.g. Admissions Open · Contact +92..."
              className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Design Prompt / Instructions
            </label>
            <textarea
              rows={3}
              dir="auto"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe layout, theme, Islamic patterns, icons, or mood..."
              className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleRefUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {refImage ? 'Change Logo / Ref' : 'Upload Logo / Ref'}
            </button>
            {refImage && (
              <button
                type="button"
                onClick={() => setRefImage('')}
                className="text-xs text-rose-500 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-500">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={generateDesign}
            disabled={loading}
            className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {loading ? 'Designing...' : design ? 'Regenerate Design' : 'Generate Design'}
          </button>
        </div>

        {/* Live Canvas Preview */}
        <div className="lg:col-span-7 bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between min-h-[420px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {design ? design.title : 'Design Canvas Preview'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {design ? `${design.dimensions} · Vector & PNG Export` : 'Select options and click Generate Design'}
              </p>
            </div>
            {design && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={downloadSvg}
                  className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  SVG
                </button>
                <button
                  type="button"
                  onClick={downloadPng}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PNG
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 flex items-center justify-center py-6">
            {design ? (
              <div className="relative max-w-full max-h-[540px] rounded-xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-700 bg-slate-900">
                <img
                  src={`data:image/svg+xml;utf8,${encodeURIComponent(design.svgMarkup)}`}
                  alt={design.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[520px] w-auto object-contain"
                />
                {refImage && (
                  <img
                    src={refImage}
                    alt="Uploaded brand mark"
                    referrerPolicy="no-referrer"
                    className="absolute top-4 right-4 w-14 h-14 rounded-xl object-contain bg-white/90 p-1 shadow-md"
                  />
                )}
              </div>
            ) : (
              <div className="text-center max-w-sm space-y-2 text-slate-500 dark:text-slate-400">
                <Palette className="w-10 h-10 mx-auto text-emerald-500/70" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Ready to design
                </p>
                <p className="text-xs">
                  TA Pro AI creates crisp scalable vector posters, logos, thumbnails, certificates, and Urdu/English typography ready for PNG or SVG download.
                </p>
              </div>
            )}
          </div>

          {design?.notes && (
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-200 dark:border-slate-800">
              {design.notes}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
