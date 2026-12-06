import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'info';
export type Toast = { id: number; message: string; variant: ToastVariant };

type ToastStore = {
  toasts: Toast[];
  show: (message: string, variant?: ToastVariant) => void;
  dismiss: (id: number) => void;
};

const AUTO_DISMISS_MS = 5000;
let nextId = 1;

export const useToastStore = create<ToastStore>((set, get) => ({
  toasts: [],
  show: (message, variant = 'info') => {
    const id = nextId++;
    set({ toasts: [...get().toasts, { id, message, variant }] });
    setTimeout(() => get().dismiss(id), AUTO_DISMISS_MS);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Call from anywhere, including outside React. */
export const toast = {
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (message: string) => useToastStore.getState().show(message, 'error'),
  info: (message: string) => useToastStore.getState().show(message, 'info'),
};
