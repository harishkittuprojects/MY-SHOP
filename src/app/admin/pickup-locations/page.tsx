"use client";

import { useState, useEffect } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMapMarkerAlt,
  faPlus,
  faTrash,
  faCheckCircle,
  faTruck,
  faPhone,
  faEnvelope,
  faUser,
  faTimes,
  faRotate,
  faStar,
} from "@fortawesome/free-solid-svg-icons";

interface PickupLocation {
  id: string;
  pickup_location: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  country: string;
  is_primary: boolean;
  synced_to_shiprocket?: boolean;
}

export default function AdminPickupLocationsPage() {
  const [locations, setLocations] = useState<PickupLocation[]>([]);
  const [shiprocketConfigured, setShiprocketConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [form, setForm] = useState({
    pickup_location: "Primary",
    name: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    pin_code: "",
    is_primary: true,
  });

  const fetchLocations = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/pickup-locations?_t=${Date.now()}`, { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setLocations(Array.isArray(data.locations) ? data.locations : []);
        setShiprocketConfigured(Boolean(data.shiprocketConfigured));
      }
    } catch (err) {
      console.error("Failed to fetch pickup locations:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/pickup-locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save pickup location");
      }
      setStatusMsg({
        type: "ok",
        text: data.shiprocketSynced
          ? `Pickup location "${form.pickup_location}" saved and synced with Shiprocket!`
          : `Pickup location "${form.pickup_location}" saved to store.${data.shiprocketMessage ? ` (${data.shiprocketMessage})` : ""}`,
      });
      setIsModalOpen(false);
      setForm({
        pickup_location: "",
        name: "",
        phone: "",
        email: "",
        address: "",
        city: "",
        state: "",
        pin_code: "",
        is_primary: false,
      });
      fetchLocations();
    } catch (err: any) {
      setStatusMsg({ type: "err", text: err.message || "Error saving location" });
    } finally {
      setSaving(false);
    }
  };

  const handleSetPrimary = async (loc: PickupLocation) => {
    try {
      const res = await fetch("/api/admin/pickup-locations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: loc.id, pickup_location: loc.pickup_location }),
      });
      if (res.ok) {
        setLocations((prev) =>
          prev.map((l) => ({
            ...l,
            is_primary: l.id === loc.id,
          }))
        );
      }
    } catch {}
  };

  const handleDelete = async (loc: PickupLocation) => {
    if (!confirm(`Delete pickup location "${loc.pickup_location}"?`)) return;
    try {
      const res = await fetch(`/api/admin/pickup-locations?id=${encodeURIComponent(loc.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchLocations();
      }
    } catch {}
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20 text-xl shrink-0">
            <FontAwesomeIcon icon={faMapMarkerAlt} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Store Pickup Locations
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
              Manage warehouse &amp; shop pickup addresses used by Shiprocket for courier pickup
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchLocations}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <FontAwesomeIcon icon={faRotate} className={loading ? "animate-spin text-emerald-600" : "text-emerald-600"} />
            <span>Sync</span>
          </button>
          <button
            onClick={() => {
              setStatusMsg(null);
              setIsModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer active:scale-95 transition-all"
          >
            <FontAwesomeIcon icon={faPlus} />
            <span>Add Pickup Location</span>
          </button>
        </div>
      </div>

      {/* Shiprocket Connection Banner */}
      <div
        className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs ${
          shiprocketConfigured
            ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
            : "bg-amber-50/70 border-amber-200 text-amber-900"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <FontAwesomeIcon icon={faTruck} className={shiprocketConfigured ? "text-emerald-600 text-base" : "text-amber-600 text-base"} />
          <div>
            <span className="font-bold">
              {shiprocketConfigured
                ? "Shiprocket API Connected:"
                : "Shiprocket API Not Connected Yet:"}
            </span>{" "}
            <span>
              {shiprocketConfigured
                ? "New pickup addresses added here are automatically synced to your Shiprocket account."
                : "Locations saved here will be stored in your database and used once SHIPROCKET_EMAIL & SHIPROCKET_PASSWORD are added in Vercel."}
            </span>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold ${
            statusMsg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Locations Grid */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-3xl py-20 text-center flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 text-xs font-semibold">Loading store pickup locations...</p>
        </div>
      ) : locations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl py-16 px-6 text-center flex flex-col items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl">
            <FontAwesomeIcon icon={faMapMarkerAlt} />
          </div>
          <h3 className="text-base font-black text-slate-900">No Pickup Locations Added</h3>
          <p className="text-xs text-slate-500 max-w-md">
            Add your shop or warehouse address so Shiprocket couriers know where to pick up customer orders from.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="mt-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
          >
            <FontAwesomeIcon icon={faPlus} />
            <span>Add First Pickup Location</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {locations.map((loc) => (
            <div
              key={loc.id}
              className={`bg-white rounded-3xl p-5 border transition-all shadow-xs flex flex-col justify-between gap-4 ${
                loc.is_primary ? "border-emerald-400 ring-2 ring-emerald-500/15" : "border-slate-200"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-black text-slate-900">{loc.pickup_location}</h3>
                      {loc.is_primary && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase flex items-center gap-1">
                          <FontAwesomeIcon icon={faStar} className="text-[9px]" />
                          Primary
                        </span>
                      )}
                      {loc.synced_to_shiprocket && (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold flex items-center gap-1">
                          <FontAwesomeIcon icon={faCheckCircle} className="text-[9px]" />
                          Shiprocket Synced
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5 flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faUser} className="text-[10px] text-slate-400" />
                      <span>{loc.name}</span>
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-700 space-y-1.5">
                  <p className="font-semibold text-slate-800 leading-relaxed">{loc.address}</p>
                  <p className="text-slate-600 font-medium">
                    {loc.city}, {loc.state} — <span className="font-mono font-bold text-slate-900">{loc.pin_code}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-medium">
                  <span className="flex items-center gap-1.5">
                    <FontAwesomeIcon icon={faPhone} className="text-slate-400 text-[10px]" />
                    {loc.phone}
                  </span>
                  {loc.email && (
                    <span className="flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faEnvelope} className="text-slate-400 text-[10px]" />
                      {loc.email}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                {!loc.is_primary ? (
                  <button
                    onClick={() => handleSetPrimary(loc)}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Set as Primary
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-emerald-700">
                    ✓ Active Pickup Address for New Shipments
                  </span>
                )}

                {!loc.id.startsWith("sr_") && (
                  <button
                    onClick={() => handleDelete(loc)}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FontAwesomeIcon icon={faTrash} className="text-[11px]" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Pickup Location Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden my-auto">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-sm">
                  <FontAwesomeIcon icon={faMapMarkerAlt} />
                </div>
                <h2 className="text-lg font-black text-slate-900">Add Store Pickup Location</h2>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <FontAwesomeIcon icon={faTimes} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Location Nickname *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.pickup_location}
                    onChange={(e) => setForm({ ...form, pickup_location: e.target.value })}
                    placeholder="e.g. Primary, Main Shop"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Contact Person / Store Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Sri Karthik / My Shop"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Mobile Number (10 digits) *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="store@myshop.com"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Full Shop / Warehouse Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop No, Building, Street, Landmark..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Hyderabad"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    State *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    placeholder="Telangana"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                    Pincode *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={form.pin_code}
                    onChange={(e) => setForm({ ...form, pin_code: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                    placeholder="500001"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:border-emerald-600 font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_primary}
                  onChange={(e) => setForm({ ...form, is_primary: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Set as Primary Pickup Location for all Shiprocket orders</span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving & Syncing..." : "Save Pickup Location"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
