# JPG to SVG Converter (PWA)

A browser-based JPG/JPEG-to-SVG converter designed for iPhone Safari and desktop browsers.

## Features
- Select multiple JPG/JPEG images.
- Trace raster images into SVG paths with ImageTracerJS.
- Low, Medium, and High detail presets.
- Export one SVG per image, bundled into one ZIP download.
- Installable PWA shell.
- Images are processed locally in the browser; no image upload server is used.

## Run locally
A secure context (HTTPS or localhost) is required for service-worker/PWA installation.

```bash
python3 -m http.server 8000
```
Open `http://localhost:8000` on your development computer.

## Deploy
Upload all project files to a static HTTPS host, such as GitHub Pages, Netlify, or Cloudflare Pages. Open the HTTPS URL in Safari on iPhone.

## Install on iPhone
1. Open the deployed HTTPS site in Safari.
2. Tap the Share button.
3. Choose **Add to Home Screen**.
4. Tap **Add**.

## Use
1. Tap **Tap to select images** and choose JPG/JPEG files from Photos or Files.
2. Choose Low, Medium, or High detail.
3. Tap **Convert to SVG**.
4. Tap **Download SVG files (.zip)**.
5. Save the ZIP to the Files app and extract it to access the individual SVG files.

## Notes
- ImageTracerJS and JSZip are loaded from jsDelivr CDN, so the first load and conversion require an internet connection.
- The service worker caches the app shell, but does not cache the CDN libraries. For fully offline conversion, download and self-host both library files and add them to the service-worker cache.
- Browser downloads and ZIP extraction behavior can vary by iOS version.
- This is a practical tracing tool, not a perfect photo-to-vector reconstruction system. Photographs may create complex SVGs.
