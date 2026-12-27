import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, CameraOff, ImageUp, ScanBarcode, Search } from 'lucide-react';
import { maybeAuthFetch } from '../lib/firebase.ts';

interface BarcodeScannerViewProps {
  onOpenReport: (productId: number) => void;
  onGoToOcr: () => void;
  onCapturedLabel: (file: File) => void;
}

const VERIFIED_BARCODES = [
  { label: 'Britannia Good Day Cashew', barcode: '8901063093522' },
  { label: 'Kissan Hazelnut Choco Spread', barcode: '8901030944376' },
  { label: 'Kissan Mixed Fruit Jam', barcode: '8901030831690' },
  { label: 'Mapro Choco Spread', barcode: '8901044136262' },
  { label: 'Parle-G Biscuit', barcode: '8901719134845' },
  { label: 'Amul Pasteurized Butter', barcode: '8901262010016' },
];

const RETAIL_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export function BarcodeScannerView({
  onOpenReport,
  onGoToOcr,
  onCapturedLabel,
}: BarcodeScannerViewProps) {
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [decodingImage, setDecodingImage] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledScanRef = useRef(false);
  const regionId = 'foodscan-barcode-reader';
  const fileRegionId = 'foodscan-barcode-file-decoder';

  const stopCamera = async () => {
    try {
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      }
    } catch {
      // ignore teardown errors
    } finally {
      scannerRef.current = null;
      setCameraActive(false);
      setCameraStarting(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const lookupBarcode = async (rawCode: string) => {
    const clean = rawCode.replace(/\D/g, '').trim();
    if (!/^\d{8,14}$/.test(clean)) {
      setError('Enter a valid barcode containing 8 to 14 digits.');
      setNotFoundCode(null);
      return;
    }

    setBarcode(clean);
    setLoading(true);
    setError(null);
    setNotFoundCode(null);
    setStatusMessage(`Looking up ${clean} in PostgreSQL & Open Food Facts…`);
    try {
      const res = await maybeAuthFetch('/api/products/lookup-barcode', {
        method: 'POST',
        body: JSON.stringify({ barcode: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 404) {
          setNotFoundCode(clean);
        }
        setStatusMessage(null);
        setError(data.error || 'Could not locate this barcode.');
        return;
      }
      setStatusMessage(null);
      onOpenReport(data.productId);
    } catch {
      setStatusMessage(null);
      setError('Network error while looking up this barcode. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const onBarcodeDecoded = (decodedText: string) => {
    if (handledScanRef.current) return;
    const digits = decodedText.replace(/\D/g, '');
    if (digits.length >= 8 && digits.length <= 14) {
      handledScanRef.current = true;
      setBarcode(digits);
      setStatusMessage(`Detected barcode ${digits}. Opening report…`);
      void stopCamera();
      void lookupBarcode(digits);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setError(null);
    setStatusMessage(null);
    handledScanRef.current = false;
    setCameraStarting(true);

    try {
      await stopCamera();
      const scanner = new Html5Qrcode(regionId, {
        formatsToSupport: RETAIL_FORMATS,
        verbose: false,
      });
      scannerRef.current = scanner;

      const scanConfig = {
        fps: 10,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const width = Math.min(280, Math.max(180, Math.floor(viewfinderWidth * 0.78)));
          const height = Math.min(150, Math.max(100, Math.floor(viewfinderHeight * 0.55)));
          return { width, height };
        },
        aspectRatio: 1.333,
      };

      try {
        await scanner.start(
          { facingMode: 'environment' },
          scanConfig,
          onBarcodeDecoded,
          () => {
            // ignore per-frame miss
          },
        );
      } catch {
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw new Error('No camera detected on this device.');
        }
        await scanner.start(
          cameras[0].id,
          scanConfig,
          onBarcodeDecoded,
          () => {
            // ignore per-frame miss
          },
        );
      }

      setCameraActive(true);
    } catch (err) {
      await stopCamera();
      const msg = err instanceof Error ? err.message : '';
      setCameraError(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
          ? 'Camera permission was blocked. Allow camera access in your browser, photograph the back of the pack, or enter the barcode digits manually below.'
          : 'Live camera is unavailable on this device or browser frame. You can photograph the back of the pack, upload a barcode photo, or enter the digits manually.',
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const handleBarcodeImageUpload = async (file: File | null) => {
    if (!file) return;
    setCameraError(null);
    setError(null);
    setNotFoundCode(null);
    setDecodingImage(true);
    setStatusMessage('Reading barcode from image…');

    try {
      const fileScanner = new Html5Qrcode(fileRegionId, {
        formatsToSupport: RETAIL_FORMATS,
        verbose: false,
      });
      const decodedText = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      const digits = decodedText.replace(/\D/g, '');
      if (digits.length >= 8 && digits.length <= 14) {
        await lookupBarcode(digits);
      } else {
        setStatusMessage(null);
        setError(`Read code "${decodedText}", which is not a standard 8–14 digit food barcode.`);
      }
    } catch {
      setStatusMessage(null);
      setError(
        'Could not detect a barcode in that photo. Use "Photograph Back of Pack" above to extract the ingredient label instead.',
      );
    } finally {
      setDecodingImage(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Camera-First Identification
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Product Scanner
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-stone-600 dark:text-stone-300">
          Point your camera at the barcode or photograph the back of the pack directly for label
          OCR. Manual barcode entry and gallery upload are available below.
        </p>
      </div>

      {/* Dedicated hidden element for image-file barcode decoding */}
      <div id={fileRegionId} className="hidden" />

      {/* TWO PRIMARY CAMERA-FIRST ACTIONS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void (cameraActive ? stopCamera() : startCamera())}
          disabled={cameraStarting}
          className="flex min-h-[112px] flex-col items-start justify-between rounded-xl bg-stone-900 p-5 text-left text-stone-50 shadow-sm transition-colors hover:bg-stone-800 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200"
        >
          <div className="flex w-full items-center justify-between">
            {cameraActive ? (
              <CameraOff className="h-6 w-6" strokeWidth={1.8} />
            ) : (
              <ScanBarcode className="h-6 w-6" strokeWidth={1.8} />
            )}
            <span className="font-mono text-[11px] opacity-75">A · PRIMARY</span>
          </div>
          <div>
            <p className="font-display text-xl font-semibold">
              {cameraActive
                ? 'Stop Barcode Camera'
                : cameraStarting
                  ? 'Requesting Camera…'
                  : 'Scan Barcode'}
            </p>
            <p className="mt-0.5 text-xs opacity-80">
              Open live camera to detect EAN/UPC barcode bars.
            </p>
          </div>
        </button>

        <label className="flex min-h-[112px] cursor-pointer flex-col items-start justify-between rounded-xl border border-[#9a441f]/40 bg-[#9a441f] p-5 text-left text-[#fff8f3] shadow-sm transition-colors hover:bg-[#823718] dark:border-[#e6936a]/40 dark:bg-[#a94d25] dark:hover:bg-[#93421e]">
          <div className="flex w-full items-center justify-between">
            <Camera className="h-6 w-6" strokeWidth={1.8} />
            <span className="font-mono text-[11px] opacity-85">B · PRIMARY</span>
          </div>
          <div>
            <p className="font-display text-xl font-semibold">Photograph Back of Pack</p>
            <p className="mt-0.5 text-xs opacity-90">
              Open camera directly to capture ingredients &amp; nutrition for OCR.
            </p>
          </div>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void stopCamera();
                onCapturedLabel(file);
              }
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {/* Live camera viewfinder (only prominent when active or starting, or on error) */}
      {(cameraActive || cameraStarting || cameraError) && (
        <div className="glass-panel rounded-xl p-4 sm:p-5">
          <div className="relative min-h-[260px] overflow-hidden rounded-lg border border-stone-300/70 bg-stone-950/95 dark:border-stone-700">
            {/* Keep html5-qrcode target container strictly empty of React children */}
            <div id={regionId} className="w-full" />
            {cameraStarting && (
              <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-stone-200">
                Starting camera preview…
              </div>
            )}
          </div>
          {cameraError && (
            <p className="mt-3 text-xs leading-relaxed text-[#8a2e0f] dark:text-[#f5c0a3]">
              {cameraError}
            </p>
          )}
        </div>
      )}
      {!cameraActive && !cameraStarting && !cameraError && (
        <div id={regionId} className="hidden" />
      )}

      {/* Manual Barcode Entry Fallback */}
      <div className="glass-panel rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Manual Barcode Entry
          </h3>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Type the 8 to 14 digit number beneath the barcode bars if scanning isn&apos;t possible.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookupBarcode(barcode);
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            inputMode="numeric"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="e.g. 8901063093522"
            className="flex-1 rounded-md border border-stone-300 bg-white/90 px-3 py-2.5 font-mono text-sm text-stone-900 placeholder:text-stone-400 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-stone-900 px-5 py-2.5 text-xs font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5" />
            {loading ? 'Looking up…' : 'Look Up Barcode'}
          </button>
        </form>

        {statusMessage && (
          <p className="text-xs font-medium text-stone-700 dark:text-stone-200">
            {statusMessage}
          </p>
        )}

        {error && (
          <div className="rounded-md border border-[#a44822]/40 bg-[#f8e0d0]/75 p-3 text-xs text-[#6a280e] dark:border-[#d97745]/40 dark:bg-[#421e13]/75 dark:text-[#f7cfb8]">
            <p>{error}</p>
            {notFoundCode && (
              <button
                type="button"
                onClick={onGoToOcr}
                className="mt-2 font-semibold underline underline-offset-2"
              >
                Photograph the back-of-pack label for {notFoundCode} instead
              </button>
            )}
          </div>
        )}

        {/* Secondary gallery / image upload option */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-300/60 pt-4 text-xs dark:border-stone-700/60">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-stone-700 underline decoration-stone-400 underline-offset-2 hover:text-stone-950 dark:text-stone-300 dark:hover:text-white">
              <ImageUp className="h-3.5 w-3.5" />
              {decodingImage ? 'Reading barcode image…' : 'Upload barcode image from gallery'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleBarcodeImageUpload(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={onGoToOcr}
              className="text-stone-700 underline decoration-stone-400 underline-offset-2 hover:text-stone-950 dark:text-stone-300 dark:hover:text-white"
            >
              Open full Label OCR workspace
            </button>
          </div>
        </div>

        <div className="border-t border-stone-300/50 pt-3 dark:border-stone-700/50">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Quick test barcodes (Indian brands · GS1 890):
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {VERIFIED_BARCODES.map((s) => (
              <button
                key={s.barcode}
                type="button"
                disabled={loading}
                onClick={() => {
                  setBarcode(s.barcode);
                  void lookupBarcode(s.barcode);
                }}
                className="rounded-md border border-stone-300/80 px-2.5 py-1.5 text-xs text-stone-700 transition-colors hover:bg-stone-200/70 disabled:opacity-50 dark:border-stone-600/80 dark:text-stone-200 dark:hover:bg-slate-700/70 whitespace-nowrap"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
