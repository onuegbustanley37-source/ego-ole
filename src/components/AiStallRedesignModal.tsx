import React from 'react';
import { Check, Loader2, Pencil, RefreshCw, Sparkles, Tag, X } from 'lucide-react';
import type { AiStallRedesignSuggestion } from '../lib/aiStallRedesign';
import { formatProductPriceDisplay } from '../lib/pricingUtils';
import { formatNaira } from '../lib/utils';
import type { ProductPriceVariant, ProductPricingMode } from '../types/market';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

export interface AiStallRedesignDraft {
  rawPhoto: string;
  enhancedPhoto: string;
  suggestion: AiStallRedesignSuggestion;
}

interface AiStallRedesignModalProps {
  open: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  draft: AiStallRedesignDraft | null;
  currentTitle: string;
  currentDescription: string;
  currentCategory: string;
  currentPrice: number;
  currentPriceVaries: boolean;
  currentPricingMode?: ProductPricingMode;
  currentMinPrice?: number;
  currentMaxPrice?: number;
  currentPriceRangeNote?: string;
  currentPriceVariants?: ProductPriceVariant[];
  unit: string;
  isEditingExisting: boolean;
  onRetry: () => void;
  onAccept: (draft: AiStallRedesignDraft) => void;
  onEditInForm: (draft: AiStallRedesignDraft) => void;
  onCancel: () => void;
}

export const AiStallRedesignModal: React.FC<AiStallRedesignModalProps> = ({
  open,
  loading,
  saving,
  error,
  draft,
  currentTitle,
  currentDescription,
  currentCategory,
  currentPrice,
  currentPriceVaries,
  currentPricingMode,
  currentMinPrice,
  currentMaxPrice,
  currentPriceRangeNote,
  currentPriceVariants,
  unit,
  isEditingExisting,
  onRetry,
  onAccept,
  onEditInForm,
  onCancel,
}) => {
  const beforePriceDisplay = formatProductPriceDisplay({
    price: currentPrice,
    priceVaries: currentPriceVaries,
    pricingMode: currentPricingMode,
    minPrice: currentMinPrice,
    maxPrice: currentMaxPrice,
    priceRangeNote: currentPriceRangeNote,
    priceVariants: currentPriceVariants,
    unit,
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !loading && !saving) {
          onCancel();
        }
      }}
    >
      <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] text-[#0A0A0A] border-2 border-[#D9A441] max-w-3xl max-h-[92vh] flex flex-col">
        {/* Black #0A0A0A Header */}
        <div className="bg-[#0A0A0A] text-[#FFFFFF] px-5 sm:px-6 py-4 border-b-2 border-[#D9A441] shrink-0">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-[#FFFFFF]">
              <Sparkles className="h-5 w-5 text-[#D9A441] shrink-0" />
              EGO OLE AI Stall Redesign
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-[#F5F5F5]/85">
              Compare your raw photo with the brightened 1:1 AI Enhanced Stall Card before accepting.
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 bg-[#FFFFFF] text-[#0A0A0A]">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
              <div className="h-14 w-14 rounded-2xl bg-[#0A0A0A] border-2 border-[#D9A441] text-[#D9A441] flex items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin" />
              </div>
              <p className="text-base font-extrabold text-[#0A0A0A]">
                Redesigning your stall card with AI...
              </p>
              <p className="text-xs sm:text-sm text-[#333333] max-w-md">
                Brightening &amp; cleaning photo to 1:1 square stall format, writing a clearer title and description, picking category &amp; tags, and checking fair market price.
              </p>
            </div>
          ) : error ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="rounded-xl border-2 border-[#DC2626] bg-[#DC2626]/10 p-4 text-sm font-bold text-[#DC2626]"
              >
                {error}
              </div>
              <p className="text-xs text-[#333333]">
                Your original product photo and fields were not modified.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onCancel}
                  className="min-h-[44px] border-[#0A0A0A]/25 text-[#0A0A0A]"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={onRetry}
                  className="min-h-[44px] bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 font-extrabold"
                >
                  <RefreshCw className="h-4 w-4" />
                  Try Again
                </Button>
              </div>
            </div>
          ) : draft ? (
            <>
              {/* BEFORE vs AFTER Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* BEFORE: Raw Photo */}
                <div className="rounded-2xl border border-[#333333]/25 bg-[#F5F5F5] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#0A0A0A]/80 text-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
                      Before · Raw Photo
                    </span>
                    <span className="text-[11px] font-semibold text-[#333333]">
                      Original Listing
                    </span>
                  </div>

                  <div className="aspect-square w-full rounded-xl overflow-hidden bg-[#0A0A0A] border border-[#333333]/20">
                    <img
                      src={draft.rawPhoto}
                      alt="Raw product preview"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <p className="font-extrabold text-sm text-[#0A0A0A] line-clamp-2">
                      {currentTitle.trim() || '(Untitled product)'}
                    </p>
                    <p className="font-mono font-bold text-[#333333]">
                      {currentCategory || 'Uncategorized'} ·{' '}
                      {beforePriceDisplay.hasValidPrice
                        ? `${beforePriceDisplay.fullText} / ${unit}`
                        : 'Price not added yet'}
                    </p>
                    <p className="text-[#333333] line-clamp-3">
                      {currentDescription.trim() || 'No description entered yet.'}
                    </p>
                  </div>
                </div>

                {/* AFTER: AI Enhanced Stall Card */}
                <div className="rounded-2xl border-2 border-[#D9A441] bg-[#0A0A0A] text-[#FFFFFF] p-4 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A441] text-[#0A0A0A] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
                      <Sparkles className="h-3 w-3" />
                      After · AI Enhanced Stall Card
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#D9A441]">
                      1:1 Card
                    </span>
                  </div>

                  <div className="aspect-square w-full rounded-xl overflow-hidden bg-[#FFFFFF] border-2 border-[#D9A441]">
                    <img
                      src={draft.enhancedPhoto}
                      alt={draft.suggestion.suggestedTitle}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-extrabold text-sm text-[#FFFFFF] leading-snug">
                        {draft.suggestion.suggestedTitle}
                      </p>
                      <span className="font-mono text-sm font-extrabold text-[#D9A441] shrink-0">
                        {formatNaira(draft.suggestion.suggestedFairPrice)}
                      </span>
                    </div>

                    <p className="font-mono text-[11px] font-bold text-[#D9A441]">
                      Category: {draft.suggestion.suggestedCategory} · Unit: {unit}
                    </p>

                    <p className="text-[#F5F5F5]/90 leading-relaxed">
                      {draft.suggestion.suggestedDescription}
                    </p>

                    {draft.suggestion.suggestedTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {draft.suggestion.suggestedTags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded bg-[#FFFFFF]/10 border border-[#D9A441]/40 px-2 py-0.5 text-[10px] font-bold text-[#D9A441]"
                          >
                            <Tag className="h-2.5 w-2.5" />#{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* AI Notes */}
              <div className="rounded-xl border border-[#D9A441]/50 bg-[#D9A441]/10 px-4 py-3 text-xs space-y-1">
                <p className="font-extrabold text-[#0A0A0A]">
                  Photo Cleanup: <span className="font-semibold text-[#333333]">{draft.suggestion.photoAnalysis.enhancementSummary}</span>
                </p>
                <p className="font-extrabold text-[#0A0A0A]">
                  Fair Price Guide: <span className="font-semibold text-[#333333]">{formatNaira(draft.suggestion.suggestedFairPrice)}/{unit} — {draft.suggestion.priceNote}</span>
                </p>
              </div>

              {/* Action Buttons: Accept / Edit / Cancel */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#F5F5F5]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onCancel}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-xl border-2 border-[#0A0A0A]/25 bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#F5F5F5] text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onEditInForm(draft)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-xl border-2 border-[#0A0A0A] bg-[#0A0A0A] text-[#FFFFFF] hover:bg-[#0A0A0A]/85 text-sm font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Pencil className="h-4 w-4 text-[#D9A441]" />
                    Edit
                  </button>

                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => onAccept(draft)}
                    className="min-h-[44px] px-6 rounded-xl bg-[#D9A441] text-[#0A0A0A] hover:bg-[#D9A441]/90 text-sm font-extrabold"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    {saving
                      ? 'Saving...'
                      : isEditingExisting
                        ? 'Accept & Update Product'
                        : 'Accept'}
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
};
