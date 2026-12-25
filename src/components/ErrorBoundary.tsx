import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado en la plataforma.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f5f5f7] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[24px] border border-[#e8e8ed] bg-white p-8 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fef2f2] text-[#dc2626]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-[20px] font-semibold text-[#1d1d1f]">
              Algo interrumpió la sincronización
            </h2>
            <p className="text-[13.5px] text-[#6e6e73] leading-relaxed">
              Puedes recargar la pantalla para reconectar de forma segura con los registros compartidos.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-5 py-2.5 text-[13.5px] font-medium text-white hover:bg-[#0077ed]"
            >
              <RotateCcw className="h-4 w-4" />
              Recargar plataforma
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
