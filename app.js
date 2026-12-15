const fileInput = document.getElementById("files");
const detailInput = document.getElementById("detail");
const convertButton = document.getElementById("convert");
const downloadButton = document.getElementById("download");
const selection = document.getElementById("selection");
const statusBox = document.getElementById("status");
const resultsList = document.getElementById("results");

let selectedFiles = [];
let converted = [];

const presets = {
  low:    { numberofcolors: 8,  ltres: 2, qtres: 2, pathomit: 12, mincolorratio: 0.03, colorquantcycles: 2, roundcoords: 1 },
  medium: { numberofcolors: 16, ltres: 1, qtres: 1, pathomit: 4,  mincolorratio: 0.02, colorquantcycles: 3, roundcoords: 2 },
  high:   { numberofcolors: 32, ltres: 0.5, qtres: 0.5, pathomit: 1, mincolorratio: 0.01, colorquantcycles: 4, roundcoords: 3 }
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
        resolve({ imageData: context.getImageData(0, 0, canvas.width, canvas.height), url });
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
    statusBox.textContent = "Required conversion libraries could not load. Check your internet connection and reload.";
    return;
  }

  convertButton.disabled = true;
  downloadButton.disabled = true;
  converted = [];
  resultsList.innerHTML = "";
  const options = presets[detailInput.value];

  for (let i = 0; i < selectedFiles.length; i++) {
    const file = selectedFiles[i];
    statusBox.textContent = `Converting ${i + 1} of ${selectedFiles.length}: ${file.name}`;
    try {
      const loaded = await loadImageData(file);
      const svg = ImageTracer.imagedataToSVG(loaded.imageData, {
        ...options,
        corsenabled: false,
        viewbox: true,
        desc: `Vectorized from ${file.name}`
      });
      URL.revokeObjectURL(loaded.url);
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
    statusBox.textContent = "ZIP download started. Save it to Files when prompted.";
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
