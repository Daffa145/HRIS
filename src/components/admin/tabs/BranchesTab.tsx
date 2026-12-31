"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, MapPin, Trash2, X } from "lucide-react";
import { BranchMapPicker } from "../BranchMapPicker";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import { useAppDialog } from "@/components/AppDialogProvider";
import type { BranchRow } from "../types";

interface BranchesTabProps {
  branches: BranchRow[];
  setBranches: React.Dispatch<React.SetStateAction<BranchRow[]>>;
  canManageBranches: boolean;
  showModal: boolean;
  setShowModal: (v: boolean) => void;
  editBranchId: string | null;
  setEditBranchId: (id: string | null) => void;
}

export function BranchesTab({
  branches,
  setBranches,
  canManageBranches,
  showModal,
  setShowModal,
  editBranchId,
  setEditBranchId,
}: BranchesTabProps) {
  const router = useRouter();
  const { confirm, alert } = useAppDialog();
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);

  const { pageItems: paginatedBranches, safePage } = useMemo(
    () => paginateItems(branches, page, pageSize),
    [branches, page, pageSize],
  );

  const [branchForm, setBranchForm] = useState({
    code: "",
    name: "",
    address: "",
    latitude: -6.2,
    longitude: 106.8,
    geofenceRadiusMeters: 100,
    timezone: "Asia/Jakarta",
    isActive: true,
  });

  const handleMapSelect = useCallback(
    (coords: {
      latitude: number;
      longitude: number;
      address?: string;
      isResolvingAddress?: boolean;
    }) => {
      setResolvingAddress(Boolean(coords.isResolvingAddress));
      setBranchForm((prev) => ({
        ...prev,
        latitude: coords.latitude,
        longitude: coords.longitude,
        ...(coords.address ? { address: coords.address } : {}),
      }));
    },
    [],
  );

  function resetForm() {
    setBranchForm({
      code: "",
      name: "",
      address: "",
      latitude: -6.2,
      longitude: 106.8,
      geofenceRadiusMeters: 100,
      timezone: "Asia/Jakarta",
      isActive: true,
    });
    setResolvingAddress(false);
    setModalError(null);
  }

  function closeModal() {
    setShowModal(false);
    setEditBranchId(null);
    resetForm();
  }

  function openEditBranch(b: BranchRow) {
    setEditBranchId(b.id);
    setBranchForm({
      code: b.code,
      name: b.name,
      address: b.address ?? "",
      latitude: typeof b.latitude === "number" ? b.latitude : -6.2,
      longitude: typeof b.longitude === "number" ? b.longitude : 106.8,
      geofenceRadiusMeters:
        typeof b.geofenceRadiusMeters === "number"
          ? b.geofenceRadiusMeters
          : 100,
      timezone: b.timezone ?? "Asia/Jakarta",
      isActive: b.isActive ?? true,
    });
    setModalError(null);
    setShowModal(true);
  }

  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setIsSaving(true);
    try {
      const url = editBranchId
        ? `/api/admin/branches/${editBranchId}`
        : "/api/admin/branches";
      const method = editBranchId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...branchForm,
          latitude: Number(branchForm.latitude),
          longitude: Number(branchForm.longitude),
          geofenceRadiusMeters: Number(branchForm.geofenceRadiusMeters),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal menyimpan cabang.");
        return;
      }
      if (editBranchId) {
        setBranches((prev) =>
          prev.map((b) => (b.id === editBranchId ? data.branch : b))
        );
      } else {
        setBranches((prev) => [...prev, data.branch]);
      }
      closeModal();
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteBranch(b: BranchRow) {
    const ok = await confirm({
      title: "Hapus Lokasi Cabang",
      message: `Yakin ingin menghapus cabang "${b.name}" (${b.code})?`,
      confirmLabel: "Ya, Hapus Cabang",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/branches/${b.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      await alert({
        title: "Gagal Menghapus Cabang",
        message: data.error ?? "Gagal menghapus cabang.",
        tone: "error",
      });
      return;
    }
    setBranches((prev) => prev.filter((item) => item.id !== b.id));
    router.refresh();
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-center text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="px-5 py-3">Kode</th>
              <th className="px-5 py-3">Nama Cabang</th>
              <th className="px-5 py-3">Koordinat GPS</th>
              <th className="px-5 py-3">Radius</th>
              <th className="px-5 py-3">Status</th>
              {canManageBranches && (
                <th className="px-5 py-3">Aksi</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedBranches.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50/80">
                <td className="px-5 py-3 font-mono font-bold text-slate-900">
                  {b.code}
                </td>
                <td className="px-5 py-3">
                  <div className="font-semibold text-slate-900">{b.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {b.address ?? "-"}
                  </div>
                </td>
                <td className="px-5 py-3 font-mono text-[11px] text-slate-600 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-blue-600" />
                    {typeof b.latitude === "number"
                      ? b.latitude.toFixed(4)
                      : "-"}
                    ,{" "}
                    {typeof b.longitude === "number"
                      ? b.longitude.toFixed(4)
                      : "-"}
                  </span>
                </td>
                <td className="px-5 py-3 font-mono tabular-nums text-slate-700">
                  {b.geofenceRadiusMeters}m
                </td>
                <td className="px-5 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      b.isActive
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {b.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                </td>
                {canManageBranches && (
                  <td className="px-5 py-3 space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditBranch(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBranch(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            </tbody>
          </table>
        </div>
        <TablePagination
          totalItems={branches.length}
          pageSize={pageSize}
          currentPage={safePage}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editBranchId ? "Edit Cabang" : "Tambah Cabang Baru"}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {modalError}
              </p>
            )}
            <form onSubmit={handleSaveBranch} className="space-y-3">
              <BranchMapPicker
                key={editBranchId ?? "create-branch"}
                latitude={branchForm.latitude}
                longitude={branchForm.longitude}
                radiusMeters={branchForm.geofenceRadiusMeters}
                onSelectLocation={handleMapSelect}
              />

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode
                  </label>
                  <input
                    type="text"
                    required
                    value={branchForm.code}
                    onChange={(e) =>
                      setBranchForm({ ...branchForm, code: e.target.value })
                    }
                    placeholder="SBY-01"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs uppercase"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Cabang
                  </label>
                  <input
                    type="text"
                    required
                    value={branchForm.name}
                    onChange={(e) =>
                      setBranchForm({ ...branchForm, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Alamat
                  </label>
                  {resolvingAddress && (
                    <span className="text-[11px] font-medium text-blue-600">
                      Mengambil alamat dari peta...
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={branchForm.address}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, address: e.target.value })
                  }
                  placeholder="Otomatis terisi saat titik peta dipilih"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={branchForm.latitude}
                    onChange={(e) =>
                      setBranchForm({
                        ...branchForm,
                        latitude: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={branchForm.longitude}
                    onChange={(e) =>
                      setBranchForm({
                        ...branchForm,
                        longitude: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Radius (m)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={5000}
                    required
                    value={branchForm.geofenceRadiusMeters}
                    onChange={(e) =>
                      setBranchForm({
                        ...branchForm,
                        geofenceRadiusMeters: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={branchForm.isActive}
                  onChange={(e) =>
                    setBranchForm({
                      ...branchForm,
                      isActive: e.target.checked,
                    })
                  }
                />
                Cabang Aktif
              </label>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Cabang"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
