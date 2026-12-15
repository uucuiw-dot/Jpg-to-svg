const fileInput = document.getElementById("files");
const detailInput = document.getElementById("detail");
const artworkInput = document.getElementById("artwork");
const convertButton = document.getElementById("convert");
const downloadButton = document.getElementById("download");
const selection = document.getElementById("selection");
const statusBox = document.getElementById("status");
const resultsList = document.getElementById("results");

let selectedFiles = [];
let converted = [];

const colorPresets = {
  low:    { numberofcolors: 8,  ltres: 2,   qtres: 2,   pathomit: 12, mincolorratio: 0.03, colorquantcycles: 2, roundcoords: 1 },
  medium: { numberofcolors: 16, ltres: 1.2, qtres: 1.2, pathomit: 5,  mincolorratio: 0.02, colorquantcycles: 3, roundcoords: 2 },
  high:   { numberofcolors: 32, ltres: 0.7, qtres: 0.7, pathomit: 2,  mincolorratio: 0.01, colorquantcycles: 4, roundcoords: 3 }
};

const linePresets = {
  low:    { ltres: 2.0, qtres: 2.0, pathomit: 12, roundcoords: 1 },
  medium: { ltres: 1.2, qtres: 1.2, pathomit: 5,  roundcoords: 2 },
  high:   { ltres: 0.8, qtres: 0.8, pathomit: 2,  roundcoords: 3 }
};

fileInput.addEventListener("change", () => {
  selectedFiles = Array.from(fileInput.files || []).filter(f =>
    f.type === "image/jpeg" || /\.(jpe?g)$/i.test(f.name)
  );
  converted = [];
  resultsList.innerHTML = "";
  selection.textContent = selectedFiles.length
    ? `${selectedFiles.length} image(s) selected.`
    : "No JPG images selected.";
  statusBox.textContent = selectedFiles.length ? "Ready to convert." : "Select JPG images to begin.";
  convertButton.disabled = selectedFiles.length === 0;
  downloadButton.disabled = true;
});

function loadImageData(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(imageData);
      } catch (error) {
        URL.revokeObjectURL(url);
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this image."));
    };
    image.src = url;
  });
}

// Otsu threshold: automatically separates dark ink from a light paper background.
function otsuThreshold(imageData) {
  const { data } = imageData;
  const hist = new Array(256).fill(0);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[gray]++;
    total++;
  }
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, weightB = 0, maxVariance = -1, threshold = 180;
  for (let t = 0; t < 256; t++) {
    weightB += hist[t];
    if (!weightB) continue;
    const weightF = total - weightB;
    if (!weightF) break;
    sumB += t * hist[t];
    const meanB = sumB / weightB;
    const meanF = (sum - sumB) / weightF;
    const variance = weightB * weightF * (meanB - meanF) ** 2;
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  // Slightly favor dark ink so faint gray paper texture is less likely to become paths.
  return Math.max(90, Math.min(220, threshold + 8));
}

// Convert scan/line drawing to clean two-tone pixels and remove isolated specks.
function prepareLineArt(source) {
  const { width, height, data } = source;
  const gray = new Uint8Array(width * height);
  const binary = new Uint8Array(width * height);
  const threshold = otsuThreshold(source);

  for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
    gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    binary[p] = gray[p] < threshold ? 1 : 0;
  }

  // 3x3 majority filter removes isolated dark/light pixels without heavily blurring contours.
  const cleaned = new Uint8Array(binary);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let dark = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) dark += binary[(y + dy) * width + (x + dx)];
      }
      const index = y * width + x;
      if (dark >= 6) cleaned[index] = 1;
      else if (dark <= 2) cleaned[index] = 0;
    }
  }

  const output = new ImageData(width, height);
  for (let p = 0, i = 0; p < cleaned.length; p++, i += 4) {
    const value = cleaned[p] ? 0 : 255;
    output.data[i] = value;
    output.data[i + 1] = value;
    output.data[i + 2] = value;
    output.data[i + 3] = 255;
  }
  return output;
}

function safeBaseName(name) {
  return name.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "_") || "image";
}

function addResult(name, success, message) {
  const li = document.createElement("li");
  li.className = success ? "ok" : "err";
  li.textContent = `${success ? "✓" : "✕"} ${name}: ${message}`;
  resultsList.appendChild(li);
}

convertButton.addEventListener("click", async () => {
  if (!selectedFiles.length) return;
  if (!window.ImageTracer || !window.JSZip) {
    statusBox.textContent = "Required libraries could not load. Check internet connection and reload.";
    return;
  }

  convertButton.disabled = true;
  downloadButton.disabled = true;
  converted = [];
  resultsList.innerHTML = "";

  const detail = detailInput.value;
  const lineMode = artworkInput.value === "line";

  for (let i = 0; i < selectedFiles.length; i++) {
    const file = selectedFiles[i];
    statusBox.textContent = `Converting ${i + 1} of ${selectedFiles.length}: ${file.name}`;
    try {
      const original = await loadImageData(file);
      const traceInput = lineMode ? prepareLineArt(original) : original;
      const options = lineMode
        ? {
            ...linePresets[detail],
            numberofcolors: 2,
            colorsampling: 0,
            colorquantcycles: 1,
            mincolorratio: 0,
            linefilter: true,
            rightangleenhance: true,
            viewbox: true,
            desc: `Black and white vector tracing of ${file.name}`
          }
        : {
            ...colorPresets[detail],
            colorsampling: 2,
            viewbox: true,
            desc: `Color vector tracing of ${file.name}`
          };

      const svg = ImageTracer.imagedataToSVG(traceInput, options);
      if (!svg || !svg.includes("<svg")) throw new Error("Vector conversion returned no SVG.");
      converted.push({ name: `${safeBaseName(file.name)}.svg`, svg });
      addResult(file.name, true, "SVG created");
    } catch (error) {
      addResult(file.name, false, error.message || "Conversion failed");
    }
  }

  statusBox.textContent = `Finished. ${converted.length} of ${selectedFiles.length} image(s) converted successfully.`;
  downloadButton.disabled = converted.length === 0;
  convertButton.disabled = false;
});

downloadButton.addEventListener("click", async () => {
  if (!converted.length) return;
  downloadButton.disabled = true;
  statusBox.textContent = "Preparing ZIP file…";
  try {
    const zip = new JSZip();
    converted.forEach(item => zip.file(item.name, item.svg));
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "converted-svg-files.zip";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    statusBox.textContent = "ZIP download started. Save it to Files and extract it.";
  } catch (error) {
    statusBox.textContent = `Could not create ZIP: ${error.message}`;
  } finally {
    downloadButton.disabled = false;
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}
