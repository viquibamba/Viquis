import React from 'react';
import { ViquisLogo } from './ViquisLogo';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Ocurrió un error inesperado en Viquis.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Viquis ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center">
          <ViquisLogo size={88} className="mb-5" />
          <h1 className="text-xl font-bold mb-2">Algo salió mal</h1>
          <p className="text-sm text-[#8E8E93] max-w-sm mb-6">
            Viquis encontró un problema inesperado. Puedes recargar la pantalla para continuar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-[#1C1C1E] border border-[#323236] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#28282C] transition-colors"
          >
            Recargar Viquis
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
