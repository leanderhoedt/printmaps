import { toast as sonner, type ExternalToast } from "sonner"

/*
 * The only way to raise a toast: ESLint blocks importing "sonner" anywhere else, so every toast inherits COMPONENT-STATES §6.
 * - auto-dismiss after 5 seconds, except errors, which stay until dismissed (they get a close button);
 * - role="status", or role="alert" for errors. Sonner has no per-toast role, so the message element carries it.
 * Position (bottom-left, bottom-centre on phones), fill and type are set once on <Toaster /> (components/ui/sonner.tsx).
 */
export const TOAST_DURATION_MS = 5000

const status = (message: string) => <span role="status">{message}</span>

export const toast = {
  message: (message: string, data?: ExternalToast) =>
    sonner(status(message), { duration: TOAST_DURATION_MS, ...data }),
  success: (message: string, data?: ExternalToast) =>
    sonner.success(status(message), { duration: TOAST_DURATION_MS, ...data }),
  info: (message: string, data?: ExternalToast) =>
    sonner.info(status(message), { duration: TOAST_DURATION_MS, ...data }),
  warning: (message: string, data?: ExternalToast) =>
    sonner.warning(status(message), { duration: TOAST_DURATION_MS, ...data }),
  error: (message: string, data?: ExternalToast) =>
    sonner.error(<span role="alert">{message}</span>, {
      duration: Infinity,
      closeButton: true,
      ...data,
    }),
  dismiss: sonner.dismiss,
}
