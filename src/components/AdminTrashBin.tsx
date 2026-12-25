import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Package,
  RotateCcw,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { formatNaira } from '../lib/utils';
import { normalizePhone } from '../lib/phoneAuth';
import { SEState } from '../types/market';
import { Button } from './ui/button';
import { Card } from './ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';

type TrashSubTab = 'stalls' | 'vendors' | 'products' | 'orphaned';

type PermanentDeleteTarget =
  | { kind: 'stall'; id: string; name: string }
  | { kind: 'vendor'; id: string; name: string }
  | { kind: 'product'; id: string; name: string };

function getDaysRemaining(deletedAt?: string): number {
  if (!deletedAt) return 30;
  const ts = Date.parse(deletedAt);
  if (!Number.isFinite(ts)) return 30;
  const elapsedDays = (Date.now() - ts) / (24 * 60 * 60 * 1000);
  return Math.max(0, Math.ceil(30 - elapsedDays));
}

export const AdminTrashBin: React.FC = () => {
  const {
    trashedStalls,
    trashedVendors,
    trashedProducts,
    orphanedProducts,
    restoreStallFromTrash,
    restoreVendorFromTrash,
    restoreProductFromTrash,
    permanentlyDeleteStall,
    permanentlyDeleteVendor,
    permanentlyDeleteProduct,
    recreateStallFromOrphanedProducts,
  } = useMarket();

  const [subTab, setSubTab] = useState<TrashSubTab>(
    orphanedProducts.length > 0 && trashedStalls.length === 0 ? 'orphaned' : 'stalls'
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [permTarget, setPermTarget] = useState<PermanentDeleteTarget | null>(null);
  const [permStep2, setPermStep2] = useState(false);

  // Orphaned stall recovery form state
  const [recoveryStallName, setRecoveryStallName] = useState("Glory's Fresh Smoothie");
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recoveryState, setRecoveryState] = useState<SEState>('Anambra');
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  const orphanedGroups = useMemo(() => {
    const map = new Map<string, typeof orphanedProducts>();
    for (const p of orphanedProducts) {
      const key = p.stallId || 'unknown';
      const arr = map.get(key) || [];
      arr.push(p);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [orphanedProducts]);

  const handleRestore = async (kind: 'stall' | 'vendor' | 'product', id: string, name: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyKey(`${kind}_${id}`);
    try {
      if (kind === 'stall') {
        await restoreStallFromTrash(id);
        setStatusMsg(`Restored stall "${name}" and all its products back to buyers!`);
      } else if (kind === 'vendor') {
        await restoreVendorFromTrash(id);
        setStatusMsg(`Restored vendor "${name}" and linked stalls.`);
      } else {
        await restoreProductFromTrash(id);
        setStatusMsg(`Restored product "${name}".`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to restore item.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permTarget) return;
    if (!permStep2) {
      setPermStep2(true);
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyKey(`perm_${permTarget.kind}_${permTarget.id}`);
    try {
      if (permTarget.kind === 'stall') {
        await permanentlyDeleteStall(permTarget.id);
      } else if (permTarget.kind === 'vendor') {
        await permanentlyDeleteVendor(permTarget.id);
      } else {
        await permanentlyDeleteProduct(permTarget.id);
      }
      setStatusMsg(`Permanently deleted "${permTarget.name}".`);
      setPermTarget(null);
      setPermStep2(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Permanent delete failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRecreateFromOrphans = async (productIds: string[]) => {
    if (!recoveryStallName.trim()) {
      setErrorMsg('Please enter a Stall Name before restoring.');
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setRecoveryBusy(true);
    try {
      const recreated = await recreateStallFromOrphanedProducts({
        stallName: recoveryStallName.trim(),
        productIds,
        state: recoveryState,
        phone: recoveryPhone.trim() || undefined,
      });
      setStatusMsg(
        `Restored stall "${recreated.stallName}" with ${productIds.length} product(s) now LIVE to buyers!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to recreate stall.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const totalCount =
    trashedStalls.length + trashedVendors.length + trashedProducts.length;

  return (
    <Card className="p-4 sm:p-6 space-y-5 border-2 border-[#D4AF37] bg-[#FFFFFF] dark:bg-[#0A0A0A]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E5E5] dark:border-[#262626] pb-3">
        <div>
          <h2 className="text-xl font-black text-[#0A0A0A] dark:text-[#FFFFFF] flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-[#DC2626]" />
            Trash / Recycle Bin ({totalCount})
          </h2>
          <p className="text-xs text-[#555555] dark:text-[#BBBBBB] mt-0.5">
            Deleted Stalls, Vendors, and Products stay here for 30 days. Restoring a stall restores ALL its products, pictures, and prices immediately.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-[#16A34A]/50 bg-[#16A34A]/10 px-3.5 py-2.5 text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-[#DC2626]/50 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs font-bold text-[#DC2626]">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'stalls', label: `Stalls (${trashedStalls.length})`, icon: Store },
            { id: 'vendors', label: `Vendors (${trashedVendors.length})`, icon: Users },
            { id: 'products', label: `Products (${trashedProducts.length})`, icon: Package },
            {
              id: 'orphaned',
              label: `Orphaned Products Recovery (${orphanedProducts.length})`,
              icon: AlertTriangle,
            },
          ] as Array<{ id: TrashSubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors border ${
                active
                  ? 'bg-[#0A0A0A] text-[#D4AF37] border-[#D4AF37]'
                  : 'bg-[#F5F5F5] dark:bg-[#161616] text-[#333333] dark:text-[#CCCCCC] border-transparent hover:border-[#D4AF37]/50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TRASHED STALLS */}
      {subTab === 'stalls' && (
        <div className="space-y-2.5">
          {trashedStalls.length === 0 ? (
            <p className="text-xs text-[#777777] py-6 text-center">
              No deleted stalls in Trash.
            </p>
          ) : (
            trashedStalls.map((st) => (
              <div
                key={st.id}
                className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                    {st.stallName}
                  </p>
                  <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                    Vendor: {st.vendorName} · Deleted:{' '}
                    {st.deletedAt ? new Date(st.deletedAt).toLocaleDateString() : 'Recently'} ·{' '}
                    <span className="text-[#DC2626] font-bold">
                      {getDaysRemaining(st.deletedAt)} day(s) left
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === `stall_${st.id}`}
                    onClick={() => void handleRestore('stall', st.id, st.stallName)}
                    className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    RESTORE
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPermStep2(false);
                      setPermTarget({ kind: 'stall', id: st.id, name: st.stallName });
                    }}
                    className="border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    DELETE PERMANENTLY
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TRASHED VENDORS */}
      {subTab === 'vendors' && (
        <div className="space-y-2.5">
          {trashedVendors.length === 0 ? (
            <p className="text-xs text-[#777777] py-6 text-center">
              No deleted vendors in Trash.
            </p>
          ) : (
            trashedVendors.map((v) => (
              <div
                key={v.id}
                className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                    {v.brandName}
                  </p>
                  <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                    Phone: {v.phone} · Deleted:{' '}
                    {v.deletedAt ? new Date(v.deletedAt).toLocaleDateString() : 'Recently'} ·{' '}
                    <span className="text-[#DC2626] font-bold">
                      {getDaysRemaining(v.deletedAt)} day(s) left
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === `vendor_${v.id}`}
                    onClick={() => void handleRestore('vendor', v.id, v.brandName)}
                    className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    RESTORE
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPermStep2(false);
                      setPermTarget({ kind: 'vendor', id: v.id, name: v.brandName });
                    }}
                    className="border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    DELETE PERMANENTLY
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TRASHED PRODUCTS */}
      {subTab === 'products' && (
        <div className="space-y-2.5">
          {trashedProducts.length === 0 ? (
            <p className="text-xs text-[#777777] py-6 text-center">
              No deleted products in Trash.
            </p>
          ) : (
            trashedProducts.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {p.photo && (
                    <img
                      src={p.photo}
                      alt={p.itemName}
                      className="h-12 w-10 rounded object-cover object-top bg-[#FFFFFF] border border-[#E5E5E5] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] truncate">
                      {p.itemName} · {formatNaira(p.price)}
                    </p>
                    <p className="text-xs text-[#666666] dark:text-[#AAAAAA]">
                      Deleted: {p.deletedAt ? new Date(p.deletedAt).toLocaleDateString() : 'Recently'} ·{' '}
                      <span className="text-[#DC2626] font-bold">
                        {getDaysRemaining(p.deletedAt)} day(s) left
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyKey === `product_${p.id}`}
                    onClick={() => void handleRestore('product', p.id, p.itemName)}
                    className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    RESTORE
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPermStep2(false);
                      setPermTarget({ kind: 'product', id: p.id, name: p.itemName });
                    }}
                    className="border-[#DC2626] text-[#DC2626] hover:bg-[#DC2626]/10 font-extrabold text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    DELETE PERMANENTLY
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ORPHANED PRODUCTS RECOVERY (e.g. Glory's Fresh Smoothie) */}
      {subTab === 'orphaned' && (
        <div className="space-y-4">
          {orphanedGroups.length === 0 ? (
            <p className="text-xs text-[#777777] py-6 text-center">
              No orphaned products found. Every active product is linked to an active stall.
            </p>
          ) : (
            orphanedGroups.map(([stallIdKey, prods]) => (
              <div
                key={stallIdKey}
                className="rounded-xl border-2 border-[#D4AF37] bg-[#FFFBEB] dark:bg-[#1A1506] p-4 space-y-3"
              >
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-[#8A6213] dark:text-[#D4AF37]">
                    Found {prods.length} orphaned product(s) from missing stall: {stallIdKey}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {prods.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#333333] px-2.5 py-1 text-xs font-bold"
                      >
                        {p.photo && (
                          <img
                            src={p.photo}
                            alt={p.itemName}
                            className="h-6 w-5 rounded object-cover object-top bg-[#FFFFFF]"
                          />
                        )}
                        {p.itemName} ({formatNaira(p.price)})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    value={recoveryStallName}
                    onChange={(e) => setRecoveryStallName(e.target.value)}
                    placeholder="Stall Name (e.g. Glory's Fresh Smoothie)"
                    className="h-9 text-xs"
                  />
                  <Input
                    type="tel"
                    inputMode="tel"
                    value={recoveryPhone}
                    onChange={(e) => setRecoveryPhone(normalizePhone(e.target.value))}
                    placeholder="Vendor Phone (Optional)"
                    className="h-9 text-xs font-mono"
                  />
                  <select
                    value={recoveryState}
                    onChange={(e) => setRecoveryState(e.target.value as SEState)}
                    className="h-9 px-2.5 rounded-md border border-[#CCCCCC] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#0A0A0A] text-xs font-semibold"
                  >
                    {(['Anambra', 'Imo', 'Enugu', 'Abia', 'Ebonyi'] as SEState[]).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  type="button"
                  disabled={recoveryBusy}
                  onClick={() => void handleRecreateFromOrphans(prods.map((p) => p.id))}
                  className="bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-extrabold text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {recoveryBusy ? 'Restoring Stall...' : `Restore / Recreate Stall (${prods.length} products)`}
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Double Confirmation Dialog for Permanent Delete */}
      <Dialog
        open={Boolean(permTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPermTarget(null);
            setPermStep2(false);
          }
        }}
      >
        <DialogContent className="p-0 overflow-hidden bg-[#FFFFFF] dark:bg-[#0A0A0A] border-2 border-[#DC2626] max-w-md">
          <div className="bg-[#0A0A0A] text-[#FFFFFF] px-6 py-4 border-b border-[#DC2626]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-extrabold text-[#FFFFFF]">
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                {permStep2 ? 'Final Confirmation' : 'Delete Permanently?'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#F5F5F5]/80">
                Permanent Delete Warning
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#FFFFFF] leading-relaxed">
              Are you sure? This will delete permanently and cannot be restored.
            </p>
            {permStep2 && (
              <p className="text-xs font-extrabold text-[#DC2626] bg-[#DC2626]/10 border border-[#DC2626]/40 rounded-lg p-3">
                Confirm permanent removal of &ldquo;{permTarget?.name}&rdquo;. Click below ONLY if you are 100% sure.
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPermTarget(null);
                  setPermStep2(false);
                }}
                className="font-bold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => void handleConfirmPermanentDelete()}
                className="bg-[#DC2626] hover:bg-[#DC2626]/90 text-[#FFFFFF] font-extrabold"
              >
                <Trash2 className="h-4 w-4" />
                {permStep2 ? 'YES, DELETE FOREVER' : 'Continue'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
