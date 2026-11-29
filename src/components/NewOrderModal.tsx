import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import type { Currency } from '../types.ts';
import { formatCup, formatUsd } from '../utils/formatters.ts';

interface NewOrderPayload {
  senderName: string;
  confirmationCode: string;
  originalUsdAmount: number;
  currency: Currency;
  receiptImageUrl?: string;
}

interface NewOrderModalProps {
  isOpen: boolean;
  exchangeRate: number;
  onClose: () => void;
  onSaveOrder: (payload: NewOrderPayload) => void;
}

interface ExtractedResponse {
  senderName?: string;
  confirmationCode?: string;
  amountUsd?: number;
  error?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function createCompressedThumbnail(dataUrl: string, maxDimension = 540): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function NewOrderModal({
  isOpen,
  exchangeRate,
  onClose,
  onSaveOrder,
}: NewOrderModalProps) {
  const [senderName, setSenderName] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [amountUsdInput, setAmountUsdInput] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(undefined);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | undefined>(undefined);

  const [isScanning, setIsScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const parsedUsd = Number.parseFloat(amountUsdInput);
  const validUsd = Number.isFinite(parsedUsd) && parsedUsd > 0 ? parsedUsd : 0;
  const calculatedCup = Number((validUsd * exchangeRate).toFixed(2));

  const resetAndClose = () => {
    setSenderName('');
    setConfirmationCode('');
    setAmountUsdInput('');
    setCurrency('USD');
    setPreviewUrl(undefined);
    setThumbnailUrl(undefined);
    setIsScanning(false);
    setScanSuccess(false);
    setScanError(null);
    setFormError(null);
    onClose();
  };

  const processReceiptImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setScanError('Por favor selecciona un archivo de imagen válido (PNG, JPG o WEBP).');
      return;
    }

    setScanError(null);
    setScanSuccess(false);
    setFormError(null);
    setIsScanning(true);

    try {
      const fullDataUrl = await readFileAsDataUrl(file);
      setPreviewUrl(fullDataUrl);

      const thumb = await createCompressedThumbnail(fullDataUrl);
      setThumbnailUrl(thumb);

      const response = await fetch('/api/extract-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageBase64: fullDataUrl,
          mimeType: file.type || 'image/jpeg',
        }),
      });

      const data = (await response.json()) as ExtractedResponse;

      if (!response.ok) {
        throw new Error(
          data.error || 'No se pudo analizar el comprobante con Gemini Vision.',
        );
      }

      if (data.senderName) {
        setSenderName(data.senderName);
      }
      if (data.confirmationCode) {
        setConfirmationCode(data.confirmationCode);
      }
      if (typeof data.amountUsd === 'number' && data.amountUsd > 0) {
        setAmountUsdInput(String(data.amountUsd));
      }

      setScanSuccess(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Error inesperado al analizar el comprobante.';
      setScanError(message);
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processReceiptImage(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processReceiptImage(file);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!senderName.trim()) {
      setFormError('Ingresa el nombre de la persona que realizó la transferencia.');
      return;
    }
    if (!confirmationCode.trim()) {
      setFormError('Ingresa el código de confirmación de la transacción.');
      return;
    }
    if (validUsd <= 0) {
      setFormError('Ingresa un monto válido en USD mayor que 0.');
      return;
    }

    onSaveOrder({
      senderName: senderName.trim(),
      confirmationCode: confirmationCode.trim(),
      originalUsdAmount: Number(validUsd.toFixed(2)),
      currency,
      receiptImageUrl: thumbnailUrl,
    });
    resetAndClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/50 backdrop-blur-xs sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-order-modal-title"
      onClick={resetAndClose}
    >
      <div
        className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-t-3xl sm:rounded-[var(--app-radius-modal)] shadow-xl max-w-xl w-full p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-4 border-b border-[var(--app-border-subtle)] pb-3.5">
          <div>
            <h2
              id="new-order-modal-title"
              className="font-display text-lg font-bold text-[#1E1B2E]"
            >
              Nueva Orden de Remesa
            </h2>
            <p className="text-xs text-[#6A637E] mt-0.5">
              Sube el comprobante para extraer los datos automáticamente con Gemini Vision
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Cerrar ventana"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#4A445E]">
              Comprobante de Transferencia (Foto o Captura)
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border border-dashed rounded-2xl p-4 transition-colors cursor-pointer ${
                isDragging
                  ? 'border-[#5B4B8A] bg-[#EAE4F7]/60'
                  : 'border-[#C7BDD9] hover:border-[#9E8FC4] bg-[#F4F1FA]'
              }`}
            >
              {previewUrl ? (
                <div className="flex items-center gap-4">
                  <img
                    src={previewUrl}
                    alt="Vista previa del comprobante"
                    className="w-16 h-16 rounded-xl object-cover border border-[#D4CCE6] shrink-0 bg-white"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    {isScanning ? (
                      <div className="flex items-center gap-2 text-xs font-medium text-[#4A3B75]">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                        <span>Leyendo comprobante con Gemini Vision...</span>
                      </div>
                    ) : scanSuccess ? (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#21634C]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Datos extraídos automáticamente. Verifica antes de guardar.</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#4A445E]">
                        <ScanLine className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Comprobante cargado</span>
                      </div>
                    )}
                    <p className="text-xs text-[#6A637E]">
                      Toca para reemplazar la imagen
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-3 flex flex-col items-center justify-center text-center gap-1.5">
                  <Upload className="w-5 h-5 text-[#5B4B8A]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[#1E1B2E]">
                    Toca para subir la captura de transferencia en USD
                  </p>
                  <p className="text-[11px] text-[#6A637E]">
                    Lectura automática de remitente, código y monto
                  </p>
                </div>
              )}
            </div>

            {scanError && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{scanError}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="senderName"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Nombre del remitente
              </label>
              <input
                id="senderName"
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Ej. María Fernanda López"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[#D4CCE6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4B8A]/25 focus:border-[#5B4B8A]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirmationCode"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Código de confirmación
              </label>
              <input
                id="confirmationCode"
                type="text"
                value={confirmationCode}
                onChange={(e) => setConfirmationCode(e.target.value)}
                placeholder="Ej. ZLL-884920"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm font-mono text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[#D4CCE6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4B8A]/25 focus:border-[#5B4B8A]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="amountUsd"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Monto de transferencia (USD)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6A637E]">
                  $
                </span>
                <input
                  id="amountUsd"
                  type="number"
                  step="0.01"
                  min="0"
                  value={amountUsdInput}
                  onChange={(e) => setAmountUsdInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[46px] pl-7 pr-12 py-2.5 text-sm font-mono tabular-nums text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[#D4CCE6] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B4B8A]/25 focus:border-[#5B4B8A]"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#6A637E]">
                  USD
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <span className="block text-xs font-semibold text-[#4A445E]">
              Moneda de la Remesa
            </span>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EDE8F6] rounded-xl border border-[#DDD5EE]">
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`min-h-[44px] py-2 px-3 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  currency === 'USD'
                    ? 'bg-[#FCFBF8] text-[#1E1B2E] shadow-xs'
                    : 'text-[#5A5270] hover:text-[#1E1B2E]'
                }`}
              >
                USD (Dólares)
              </button>
              <button
                type="button"
                onClick={() => setCurrency('CUP')}
                className={`min-h-[44px] py-2 px-3 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                  currency === 'CUP'
                    ? 'bg-[#FCFBF8] text-[#1E1B2E] shadow-xs'
                    : 'text-[#5A5270] hover:text-[#1E1B2E]'
                }`}
              >
                CUP (Pesos)
              </button>
            </div>

            <div className="bg-[#F4F1FA] border border-[#E3DCF0] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#4A445E]">
                {currency === 'USD' ? (
                  <span>Se mantiene el monto original en USD</span>
                ) : (
                  <span className="font-mono tabular-nums">
                    {formatUsd(validUsd)} × {exchangeRate} CUP/USD
                  </span>
                )}
              </div>
              <div className="font-mono tabular-nums text-base font-bold text-[#1E1B2E]">
                {currency === 'USD'
                  ? `${formatUsd(validUsd)} USD`
                  : formatCup(calculatedCup)}
              </div>
            </div>
          </div>

          {formError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3 pt-3 border-t border-[var(--app-border-subtle)]">
            <button
              type="button"
              onClick={resetAndClose}
              className="min-h-[46px] px-4 py-2 text-sm font-medium text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isScanning}
              className="min-h-[46px] px-5 py-2 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Guardar Orden
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
