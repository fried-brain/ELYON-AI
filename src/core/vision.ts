/**
 * Pure local computer vision algorithms operating directly on RGBA pixel buffers.
 * Strictly separates:
 *  - Directly detected pixel/geometric features
 *  - Model-identified objects (null unless an external local vision model adapter is attached)
 *  - Contextual inferences
 *  - Explicit declaration of unknown visual content
 */

export interface VisionAnalysisResult {
  width: number;
  height: number;
  directlyDetected: {
    dominantColors: { name: string; hex: string; percentage: number }[];
    meanBrightness: number;
    contrastRatio: number;
    edgeDensity: number;
    entropy: number;
    regionsDetected: number;
    geometricEstimate: string;
  };
  modelIdentified: string | null;
  contextualInferences: string[];
  unknownContentNotice: string;
  edgeMapPreview?: Uint8ClampedArray;
}

export function nameRgbColor(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 510;
  const d = max - min;
  const hsvSat = max === 0 ? 0 : d / max;

  if (l < 0.14) return 'Deep Black';
  if (l > 0.9 && (d < 24 || hsvSat < 0.12)) return 'Pure White';
  if (d < 18 || hsvSat < 0.15) {
    if (l < 0.42) return 'Charcoal Slate';
    if (l < 0.72) return 'Neutral Gray';
    return 'Light Silver';
  }

  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }

  if (h < 18 || h >= 342) return l < 0.4 ? 'Crimson Red' : 'Red';
  if (h < 42) return 'Orange';
  if (h < 68) return 'Yellow';
  if (h < 155) return l < 0.35 ? 'Forest Green' : 'Green';
  if (h < 200) return 'Cyan';
  if (h < 252) return l < 0.38 ? 'Deep Blue' : 'Blue';
  if (h < 295) return 'Violet';
  return 'Magenta';
}

function toHex(r: number, g: number, b: number): string {
  const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/**
 * Analyzes an RGBA Uint8ClampedArray using quantized color histogramming,
 * luminance statistics, Shannon entropy, Sobel gradient edge detection, and foreground component estimation.
 */
export function analyzeRgbaBuffer(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  contextLabel?: string
): VisionAnalysisResult {
  const pixelCount = Math.max(1, width * height);
  const gray = new Float32Array(pixelCount);
  const hist = new Uint32Array(256);
  const colorBuckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();

  let lumSum = 0;
  let lumSqSum = 0;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const r = rgba[idx] ?? 0;
    const g = rgba[idx + 1] ?? 0;
    const b = rgba[idx + 2] ?? 0;

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    hist[Math.min(255, Math.floor(lum))]++;
    lumSum += lum;
    lumSqSum += lum * lum;

    // Quantize RGB into 32-level buckets for dominant color clustering
    const qr = (r >> 5) << 5;
    const qg = (g >> 5) << 5;
    const qb = (b >> 5) << 5;
    const key = `${qr},${qg},${qb}`;
    const bucket = colorBuckets.get(key);
    if (bucket) {
      bucket.rSum += r;
      bucket.gSum += g;
      bucket.bSum += b;
      bucket.count++;
    } else {
      colorBuckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
  }

  const meanBrightness = Number(((lumSum / pixelCount) / 255).toFixed(3));
  const variance = Math.max(0, lumSqSum / pixelCount - (lumSum / pixelCount) ** 2);
  const contrastRatio = Number((Math.sqrt(variance) / 128).toFixed(3));

  // Shannon entropy of luminance histogram
  let entropy = 0;
  for (let i = 0; i < 256; i++) {
    if (hist[i] > 0) {
      const p = hist[i] / pixelCount;
      entropy -= p * Math.log2(p);
    }
  }
  entropy = Number(entropy.toFixed(3));

  // Dominant colors
  const dominantColors = [...colorBuckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map((b) => {
      const r = b.rSum / b.count;
      const g = b.gSum / b.count;
      const bl = b.bSum / b.count;
      return {
        name: nameRgbColor(r, g, bl),
        hex: toHex(r, g, bl),
        percentage: Number(((b.count / pixelCount) * 100).toFixed(1)),
      };
    });

  // Sobel edge detection + simple horizontal/vertical symmetry & bounding density
  let edgePixels = 0;
  let strongVerticalEdges = 0;
  let strongHorizontalEdges = 0;
  const edgeMapPreview = new Uint8ClampedArray(pixelCount * 4);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const tl = gray[(y - 1) * width + (x - 1)];
      const tc = gray[(y - 1) * width + x];
      const tr = gray[(y - 1) * width + (x + 1)];
      const ml = gray[y * width + (x - 1)];
      const mr = gray[y * width + (x + 1)];
      const bl = gray[(y + 1) * width + (x - 1)];
      const bc = gray[(y + 1) * width + x];
      const br = gray[(y + 1) * width + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.sqrt(gx * gx + gy * gy);

      const outIdx = (y * width + x) * 4;
      const clamped = Math.min(255, Math.round(mag));
      edgeMapPreview[outIdx] = Math.round(clamped * 0.22);
      edgeMapPreview[outIdx + 1] = Math.round(clamped * 0.74);
      edgeMapPreview[outIdx + 2] = clamped;
      edgeMapPreview[outIdx + 3] = 255;

      if (mag > 90) {
        edgePixels++;
        if (Math.abs(gx) > Math.abs(gy) * 1.5) strongVerticalEdges++;
        else if (Math.abs(gy) > Math.abs(gx) * 1.5) strongHorizontalEdges++;
      }
    }
  }

  const interiorPixels = Math.max(1, (width - 2) * (height - 2));
  const edgeDensity = Number((edgePixels / interiorPixels).toFixed(4));

  // Coarse grid foreground region estimation (8x8 blocks differing from border background luminance)
  const bgLum = (gray[0] + gray[width - 1] + gray[(height - 1) * width] + gray[pixelCount - 1]) / 4;
  const gridCols = 8;
  const gridRows = 8;
  const cellW = Math.max(1, Math.floor(width / gridCols));
  const cellH = Math.max(1, Math.floor(height / gridRows));
  const activeGrid = new Uint8Array(gridCols * gridRows);

  for (let gy = 0; gy < gridRows; gy++) {
    for (let gx = 0; gx < gridCols; gx++) {
      let sum = 0;
      let cnt = 0;
      for (let y = gy * cellH; y < Math.min(height, (gy + 1) * cellH); y++) {
        for (let x = gx * cellW; x < Math.min(width, (gx + 1) * cellW); x++) {
          sum += gray[y * width + x];
          cnt++;
        }
      }
      if (cnt > 0 && Math.abs(sum / cnt - bgLum) > 28) {
        activeGrid[gy * gridCols + gx] = 1;
      }
    }
  }

  // Connected components on 8x8 grid
  const visited = new Uint8Array(gridCols * gridRows);
  let regionsDetected = 0;
  for (let i = 0; i < activeGrid.length; i++) {
    if (activeGrid[i] === 1 && !visited[i]) {
      regionsDetected++;
      const stack = [i];
      visited[i] = 1;
      while (stack.length > 0) {
        const cur = stack.pop()!;
        const cx = cur % gridCols;
        const cy = Math.floor(cur / gridCols);
        const neighbors = [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx >= 0 && nx < gridCols && ny >= 0 && ny < gridRows) {
            const ni = ny * gridCols + nx;
            if (activeGrid[ni] === 1 && !visited[ni]) {
              visited[ni] = 1;
              stack.push(ni);
            }
          }
        }
      }
    }
  }

  // Geometric estimate strictly from edge orientation statistics
  let geometricEstimate = 'Uniform / low-edge surface';
  if (edgePixels > 20) {
    const orthoRatio = (strongVerticalEdges + strongHorizontalEdges) / edgePixels;
    if (orthoRatio > 0.65) {
      geometricEstimate = 'Predominantly rectilinear / orthogonal boundaries';
    } else if (orthoRatio < 0.35) {
      geometricEstimate = 'Predominantly curved, diagonal, or radial contours';
    } else {
      geometricEstimate = 'Mixed rectilinear and curved visual structure';
    }
  }

  const contextualInferences: string[] = [];
  if (contextLabel && contextLabel.trim()) {
    contextualInferences.push(
      `User-provided context label "${contextLabel.trim()}" associated with dominant color ${dominantColors[0]?.name ?? 'Unknown'} and ${geometricEstimate.toLowerCase()}.`
    );
  }
  if (edgeDensity > 0.14 && entropy > 5.5) {
    contextualInferences.push('High luminance entropy and dense edges suggest complex texture, diagram, or natural scene.');
  } else if (edgeDensity > 0.01 && edgeDensity <= 0.14 && regionsDetected >= 1) {
    contextualInferences.push(`Distinct foreground segmentation (${regionsDetected} region${regionsDetected === 1 ? '' : 's'}) against uniform background.`);
  }

  return {
    width,
    height,
    directlyDetected: {
      dominantColors,
      meanBrightness,
      contrastRatio,
      edgeDensity,
      entropy,
      regionsDetected,
      geometricEstimate,
    },
    modelIdentified: null,
    contextualInferences,
    unknownContentNotice:
      'Semantic object recognition is NOT claimed: no pretrained vision neural network is loaded. Only mathematical pixel, color, edge, entropy, and region features were directly measured.',
    edgeMapPreview,
  };
}
