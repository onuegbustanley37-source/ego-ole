import React from 'react';
import { Button } from './ui/button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FFFFFF] dark:bg-[#0A0A0A] text-[#0A0A0A] dark:text-[#FFFFFF] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#F5F5F5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] p-6 space-y-4">
            <h2 className="text-xl font-bold text-[#0A0A0A] dark:text-[#D4AF37]">Unable to complete request</h2>
            <p className="text-sm text-[#333333] dark:text-[#F5F5F5] break-words">{this.state.message}</p>
            <Button onClick={() => window.location.reload()} className="w-full">
              Reload Market Feed
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
