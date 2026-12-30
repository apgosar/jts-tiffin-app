import React, { useState, useEffect, useCallback, useRef } from 'react';
import JtsLogo from './JtsLogo';
import {
  getAdminOrders,
  updateAdminMenu,
  getAdminMenuHistory,
  getKitchenSummary,
  updateAdminDeliveryBatch,
  createAdminOrder,
  lookupCustomer,
  recalculateRecurringOrders,
  getAdminCustomers,
  createAdminCustomer,
  updateAdminCustomer,
  getBulkQuotations,
  createBulkQuotation,
  updateBulkQuotation,
  deleteBulkQuotation,
  convertBulkQuotation,
  updateAdminOrder
} from '../services/api';
import { downloadQuotationPdf, shareQuotationOnWhatsApp } from '../utils/quotePdf';
import { toBlob } from 'html-to-image';
import * as XLSX from 'xlsx';

// ─── Login ────────────────────────────────────────────────────────────────────
function LoginScreen({ onLogin, authError }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');
  const displayError = localError || authError || '';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!password.trim()) { setLocalError('Please enter the admin password.'); return; }
    setLocalError('');
    onLogin(password.trim());
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-md border border-gray-100 p-6">
        <div className="text-center mb-6">
          <JtsLogo className="w-16 h-16 mx-auto mb-3" />
          <h1 className="font-bold text-gray-900 text-lg" style={{ fontFamily: "'Oswald', sans-serif" }}>
            Admin Panel
          </h1>
          <p className="text-gray-500 text-sm mt-1">Enter the admin password to continue</p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => { setPassword(e.target.value); setLocalError(''); }}
              placeholder="Admin password"
              className="w-full px-4 py-3 pr-11 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-jts-red transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition"
              tabIndex={-1}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                // Eye-off icon
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
              ) : (
                // Eye icon
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              )}
            </button>
          </div>
          {displayError && <p className="text-xs text-red-600 -mt-2">{displayError}</p>}
          <button type="submit" className="w-full py-3 bg-jts-red hover:bg-jts-crimson text-white font-bold rounded-xl transition">
            Login
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Tab Button ───────────────────────────────────────────────────────────────
function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`whitespace-nowrap px-4 py-2.5 text-xs font-bold transition rounded-lg
        ${active ? 'bg-jts-red text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
    >
      {children}
    </button>
  );
}

function WhatsAppIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
    </svg>
  );
}

function getCustomerWhatsAppLink(phone) {
  if (!phone) return '#';
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return '#';
  const formatted = digits.length === 10 ? '91' + digits : digits;
  return `https://wa.me/${formatted}`;
}

// ─── Order Detail Modal ───────────────────────────────────────────────────────
function OrderModal({ order, onClose, onCancelOrder, cancelling }) {
  if (!order) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="p-5">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-xs text-gray-500">Order ID</p>
              <p className="font-black text-jts-red text-lg tracking-widest">{order.orderId}</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition text-gray-500">✕</button>
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            <span className={`text-xs px-2 py-1 rounded-full font-semibold
              ${order.zone === 'outside' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>
              {order.zone === 'outside' ? '🚚 Outside Borivali' : '📍 Borivali'}
            </span>
            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full">{order.createdAtStr || `${order.date} ${order.time}`}</span>
            {order.isRecurring && (
              <span className="text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded-full font-semibold">🔄 Recurring</span>
            )}
          </div>
          <div className="space-y-3">
            <section>
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Customer</h3>
                {order.phone && (
                  <a
                    href={getCustomerWhatsAppLink(order.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
              <p className="text-sm font-semibold text-gray-800">{order.name}</p>
              <p className="text-sm text-gray-600">{order.phone}</p>
            </section>
            <section>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Delivery Address</h3>
              <p className="text-sm text-gray-700 leading-relaxed">{order.address}</p>
              {order.instructions && (
                <div className="mt-2 bg-yellow-50 border border-yellow-200 rounded-lg p-2">
                  <p className="text-xs font-bold text-yellow-800 uppercase tracking-wide mb-0.5">Special Instructions</p>
                  <p className="text-sm text-yellow-900">{order.instructions}</p>
                </div>
              )}
            </section>
            <section>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Items</h3>
              <div className="space-y-1.5">
                {order.items.map((item, i) => (
                  <div key={i} className="rounded-lg bg-gray-50 px-3 py-2 text-sm flex justify-between gap-3">
                    <span className="text-gray-700">{item.name} <span className="text-gray-400">×{item.quantity}</span></span>
                    <span className="font-semibold">₹{(item.price * item.quantity).toLocaleString('en-IN')}</span>
                  </div>
                ))}
                {order.surchargeTotal > 0 && (
                  <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm flex justify-between gap-3">
                    <span className="text-amber-700">{order.zone === 'borivali' ? 'Delivery Fee' : 'Outside Borivali surcharge'}</span>
                    <span className="font-semibold text-amber-700">₹{order.surchargeTotal}</span>
                  </div>
                )}
              </div>
              <div className="border-t border-gray-100 mt-2 pt-2 flex justify-between font-bold text-sm">
                <span>Total</span>
                <span className="text-jts-red">₹{order.grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </section>
            {onCancelOrder && order.status !== 'CANCELLED' && (
              <div className="pt-3 border-t border-gray-100">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => onCancelOrder(order)}
                  className="w-full py-2.5 px-4 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold text-sm transition disabled:opacity-50"
                >
                  {cancelling ? 'Cancelling…' : '❌ Cancel This Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Admin New Order Modal (Post-Cutoff / Manual Entry) ───────────────────────
function AdminNewOrderModal({ password, currentMetadata, currentMenu, onClose, onOrderCreated }) {
  const getTodayDate = () => {
    const d = new Date();
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - (offset * 60 * 1000));
    return local.toISOString().split('T')[0];
  };

  const [date, setDate] = useState(getTodayDate());
  const [phone, setPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupStatus, setLookupStatus] = useState(null);
  const [form, setForm] = useState({
    name: '',
    wingFlat: '',
    building: '',
    street: '',
    landmark: '',
    locality: '',
    pincode: '',
    instructions: ''
  });
  const [zone, setZone] = useState(null);
  const [deliveryPerson, setDeliveryPerson] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');

  // Meal selections
  const [selectedLunch, setSelectedLunch] = useState('Full Lunch');
  const [lunchQty, setLunchQty] = useState(1);
  const [hasChoviar, setHasChoviar] = useState(false);
  const [choviarQty, setChoviarQty] = useState(1);
  const [extraBreadQty, setExtraBreadQty] = useState(0);
  const [theplaQty, setTheplaQty] = useState(0);

  // Custom Items
  const [customItems, setCustomItems] = useState([]);
  const [selectedCustomItem, setSelectedCustomItem] = useState('');
  const [customItemQty, setCustomItemQty] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const breadType = currentMetadata?.breadType || 'Roti';

  const checkPincode = (pin) => {
    if (/^\d{6}$/.test(pin)) {
      fetch(`/api/check-pincode?pincode=${pin}`)
        .then(r => r.json())
        .then(d => setZone(d.zone || null))
        .catch(() => setZone(null));
    } else {
      setZone(null);
    }
  };

  const handlePhoneChange = async (val) => {
    setPhone(val);
    if (/^[6-9]\d{9}$/.test(val)) {
      setLookupLoading(true);
      try {
        const res = await lookupCustomer(val);
        const profiles = res.data?.profiles || [];
        if (profiles.length > 0) {
          const p = profiles[0];
          setForm({
            name: p.name || '',
            wingFlat: p.wingFlat || '',
            building: p.building || '',
            street: p.street || '',
            landmark: p.landmark || '',
            locality: p.locality || '',
            pincode: p.pincode || '',
            instructions: p.instructions || ''
          });
          setLookupStatus({ found: true, name: p.name });
          if (p.pincode) checkPincode(p.pincode);
        } else {
          setLookupStatus({ found: false });
        }
      } catch (err) {
        setLookupStatus({ found: false });
      } finally {
        setLookupLoading(false);
      }
    } else {
      setLookupStatus(null);
    }
  };

  const getItemPrice = (name) => {
    const item = (currentMenu || []).find(m => m.name === name);
    if (item && Number(item.price)) return Number(item.price);
    if (name === 'Mini Lunch') return 140;
    if (name === 'Brunch') return 180;
    if (name === 'Full Lunch') return 220;
    if (name === 'Family Meal') return 320;
    if (name === 'Extra Paratha' || name === 'Paratha') {
      return parseFloat(currentMetadata?.parathaPrice) || 12;
    }
    if (name === 'Extra Puri' || name === 'Puri') {
      return parseFloat(currentMetadata?.puriPrice) || 5;
    }
    if (name === 'Extra Roti' || name === 'Roti') {
      return parseFloat(currentMetadata?.rotiPrice) || 8;
    }
    if (name === `Extra ${breadType}` || name === breadType) {
      const bType = (breadType || '').toLowerCase();
      if (bType === 'puri') return parseFloat(currentMetadata?.puriPrice) || 5;
      if (bType === 'paratha') return parseFloat(currentMetadata?.parathaPrice) || 12;
      return parseFloat(currentMetadata?.rotiPrice) || 8;
    }
    if (name === 'Thepla' || name === 'Extra Thepla' || name === 'Thepla (Choviar)') {
      return parseFloat(currentMetadata?.theplaPrice) || 12;
    }
    return 0;
  };

  const buildItemsList = () => {
    const items = [];
    if (selectedLunch && selectedLunch !== 'None' && lunchQty > 0) {
      items.push({ name: selectedLunch, quantity: lunchQty, price: getItemPrice(selectedLunch) });
    }
    if (hasChoviar && choviarQty > 0) {
      items.push({ name: 'Choviar', quantity: choviarQty, price: getItemPrice('Choviar') });
    }
    if (extraBreadQty > 0) {
      items.push({ name: `Extra ${breadType}`, quantity: extraBreadQty, price: getItemPrice(`Extra ${breadType}`) });
    }
    if (theplaQty >= 6) {
      items.push({ name: 'Thepla', quantity: theplaQty, price: getItemPrice('Thepla') });
    }
    customItems.forEach(ci => {
      items.push({ name: ci.name, quantity: ci.quantity, price: ci.price });
    });
    return items;
  };

  const handleAddCustomItem = () => {
    if (!selectedCustomItem) return;
    const price = getItemPrice(selectedCustomItem);
    const existingIndex = customItems.findIndex(ci => ci.name === selectedCustomItem);
    if (existingIndex >= 0) {
      const updated = [...customItems];
      updated[existingIndex].quantity += customItemQty;
      setCustomItems(updated);
    } else {
      setCustomItems([...customItems, { name: selectedCustomItem, quantity: customItemQty, price }]);
    }
    setSelectedCustomItem('');
    setCustomItemQty(1);
  };

  const handleRemoveCustomItem = (idx) => {
    setCustomItems(customItems.filter((_, i) => i !== idx));
  };

  const itemsList = buildItemsList();
  const subtotal = itemsList.reduce((sum, i) => sum + (i.price * i.quantity), 0);
  const tiffinsCount = itemsList.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch') || i.name.includes('Choviar')).reduce((s, i) => s + i.quantity, 0);

  let surcharge = 0;
  if (zone === 'outside') {
    surcharge = 40 * Math.max(1, tiffinsCount);
  } else if (zone === 'borivali') {
    if (tiffinsCount === 0 && subtotal > 0 && subtotal < 250) {
      surcharge = 30;
    }
  }
  const grandTotal = Math.round((subtotal + surcharge) / 5) * 5;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Please enter customer name.');
    if (!phone.trim() || phone.length !== 10) return setError('Please enter a valid 10-digit mobile number.');
    if (!form.pincode.trim() || form.pincode.length !== 6) return setError('Please enter a valid 6-digit pincode.');
    if (theplaQty > 0 && theplaQty < 6) return setError('Minimum quantity for Thepla is 6 pcs.');
    if (itemsList.length === 0) return setError('Please select at least one meal or item.');

    setError('');
    setSubmitting(true);

    const [y, mo, dd] = date.split('-');
    const formattedDate = `${dd}/${mo}/${y}`;

    try {
      const payload = {
        date: formattedDate,
        customer: {
          name: form.name.trim(),
          phone: phone.trim(),
          wingFlat: form.wingFlat.trim(),
          building: form.building.trim(),
          street: form.street.trim(),
          landmark: form.landmark.trim(),
          locality: form.locality.trim(),
          pincode: form.pincode.trim(),
          instructions: form.instructions.trim()
        },
        items: itemsList.map(i => ({ name: i.name, quantity: i.quantity })),
        deliveryPerson,
        paymentMethod
      };

      await createAdminOrder(payload, password);
      onOrderCreated(date);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const lunchOptions = ['None', 'Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'];
  const availableCustomMenuItems = (currentMenu || []).filter(m => 
    !lunchOptions.includes(m.name) && m.name !== 'Choviar' && m.name !== 'Choviar Special' && m.name !== `Extra ${breadType}`
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-gray-800">
          {/* Header */}
          <div className="flex justify-between items-start border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <span>➕ Place Order</span>
                <span className="text-[10px] bg-red-100 text-jts-red px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Post-Cutoff Admin</span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">Order confirmed with kitchen after packing</p>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-xl text-gray-400 hover:text-gray-600 transition">✕</button>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {/* Section 1: Date & Phone Lookup */}
          <div className="bg-gray-50/80 p-3.5 rounded-xl border border-gray-100 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Delivery Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white font-medium focus:ring-2 focus:ring-jts-red focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">
                  Customer Phone {lookupLoading && <span className="text-jts-red font-normal lowercase">(searching...)</span>}
                </label>
                <input
                  type="tel"
                  maxLength="10"
                  placeholder="10-digit mobile"
                  value={phone}
                  onChange={e => handlePhoneChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white font-bold tracking-wider focus:ring-2 focus:ring-jts-red focus:outline-none"
                  required
                />
              </div>
            </div>

            {lookupStatus?.found && (
              <div className="text-[11px] bg-green-50 border border-green-200 text-green-700 px-2.5 py-1 rounded-lg font-medium flex items-center justify-between">
                <span>✅ Profile found: <strong>{lookupStatus.name}</strong> (auto-filled)</span>
              </div>
            )}
            {lookupStatus && !lookupStatus.found && phone.length === 10 && (
              <div className="text-[11px] bg-blue-50 border border-blue-200 text-blue-700 px-2.5 py-1 rounded-lg font-medium">
                ℹ️ New customer (details will be saved)
              </div>
            )}
          </div>

          {/* Section 2: Address Details */}
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Customer Name</label>
              <input
                type="text"
                placeholder="Full Name"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Flat / Wing"
                value={form.wingFlat}
                onChange={e => setForm({ ...form, wingFlat: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
              <input
                type="text"
                placeholder="Building / Society"
                value={form.building}
                onChange={e => setForm({ ...form, building: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Street / Road"
                value={form.street}
                onChange={e => setForm({ ...form, street: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
              <input
                type="text"
                placeholder="Landmark (opt)"
                value={form.landmark}
                onChange={e => setForm({ ...form, landmark: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Locality (e.g. Borivali W)"
                value={form.locality}
                onChange={e => setForm({ ...form, locality: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
              <div>
                <input
                  type="text"
                  maxLength="6"
                  placeholder="Pincode (6-digit)"
                  value={form.pincode}
                  onChange={e => {
                    setForm({ ...form, pincode: e.target.value });
                    checkPincode(e.target.value);
                  }}
                  className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold tracking-wider focus:ring-2 focus:ring-jts-red focus:outline-none"
                  required
                />
                {zone && (
                  <span className={`text-[10px] font-bold block mt-0.5 ${zone === 'outside' ? 'text-amber-600' : 'text-green-600'}`}>
                    {zone === 'outside' ? '🚚 Outside Borivali (+₹40/tiffin)' : '📍 Borivali Zone'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Meal Selection */}
          <div className="bg-red-50/40 p-3.5 rounded-xl border border-red-100 space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-[11px] font-bold text-gray-700 uppercase tracking-wide">Lunch Plan</p>
              <span className="text-[10px] bg-red-100 text-jts-red px-2 py-0.5 rounded font-bold">Bread: {breadType}</span>
            </div>

            {/* Lunch selection pills */}
            <div className="grid grid-cols-3 gap-1.5">
              {lunchOptions.map(opt => (
                <button
                  type="button"
                  key={opt}
                  onClick={() => setSelectedLunch(opt)}
                  className={`py-1.5 px-2 text-xs rounded-lg font-bold border transition ${
                    selectedLunch === opt ? 'bg-jts-red text-white border-jts-red shadow-sm' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>

            {selectedLunch !== 'None' && (
              <div className="flex justify-between items-center text-xs pt-1">
                <span className="text-gray-600 font-medium">{selectedLunch} Quantity:</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setLunchQty(Math.max(1, lunchQty - 1))} className="w-6 h-6 rounded border bg-white text-gray-600 font-bold hover:bg-gray-100">-</button>
                  <span className="w-5 text-center font-bold text-gray-800">{lunchQty}</span>
                  <button type="button" onClick={() => setLunchQty(lunchQty + 1)} className="w-6 h-6 rounded border border-jts-red bg-white text-jts-red font-bold hover:bg-red-50">+</button>
                  <span className="text-gray-500 font-bold ml-1">₹{getItemPrice(selectedLunch) * lunchQty}</span>
                </div>
              </div>
            )}

            {/* Choviar & Extra Bread */}
            <div className="border-t border-red-100 pt-2.5 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700">
                  <input type="checkbox" checked={hasChoviar} onChange={e => setHasChoviar(e.target.checked)} className="w-4 h-4 text-jts-red rounded border-gray-300" />
                  <span>Choviar Meal (₹{getItemPrice('Choviar')})</span>
                </label>
                {hasChoviar && (
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setChoviarQty(Math.max(1, choviarQty - 1))} className="w-6 h-6 rounded border bg-white font-bold">-</button>
                    <span className="w-5 text-center font-bold">{choviarQty}</span>
                    <button type="button" onClick={() => setChoviarQty(choviarQty + 1)} className="w-6 h-6 rounded border border-jts-red bg-white text-jts-red font-bold">+</button>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-gray-700">Extra {breadType} (₹{getItemPrice(`Extra ${breadType}`)}/pc)</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setExtraBreadQty(Math.max(0, extraBreadQty - 1))} className="w-6 h-6 rounded border bg-white font-bold">-</button>
                  <span className="w-5 text-center font-bold">{extraBreadQty}</span>
                  <button type="button" onClick={() => setExtraBreadQty(Math.min(50, extraBreadQty + 1))} className="w-6 h-6 rounded border border-jts-red bg-white text-jts-red font-bold">+</button>
                </div>
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-gray-700">Thepla (₹{getItemPrice('Thepla')}/pc • Min 6)</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setTheplaQty(theplaQty <= 6 ? 0 : theplaQty - 1)} className="w-6 h-6 rounded border bg-white font-bold">-</button>
                  <span className="w-5 text-center font-bold">{theplaQty}</span>
                  <button type="button" onClick={() => setTheplaQty(theplaQty === 0 ? 6 : Math.min(50, theplaQty + 1))} className="w-6 h-6 rounded border border-jts-red bg-white text-jts-red font-bold">+</button>
                </div>
              </div>
            </div>

            {/* Additional Custom Menu Items */}
            {availableCustomMenuItems.length > 0 && (
              <div className="border-t border-red-100 pt-2 space-y-1.5">
                <p className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">Add Custom Item (Extra Sabji/Farsan/Sweet)</p>
                <div className="flex gap-2">
                  <select
                    value={selectedCustomItem}
                    onChange={e => setSelectedCustomItem(e.target.value)}
                    className="flex-1 text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-jts-red"
                  >
                    <option value="">Select menu item...</option>
                    {availableCustomMenuItems.map(m => (
                      <option key={m.name} value={m.name}>{m.name} (₹{m.price})</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={customItemQty}
                    onChange={e => setCustomItemQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-12 text-xs text-center border border-gray-200 rounded-lg px-1 py-1.5 bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    disabled={!selectedCustomItem}
                    className="px-2.5 py-1.5 bg-gray-800 hover:bg-black text-white text-xs font-bold rounded-lg disabled:opacity-40 transition"
                  >
                    + Add
                  </button>
                </div>

                {customItems.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {customItems.map((ci, idx) => (
                      <div key={idx} className="flex justify-between items-center text-xs bg-white px-2.5 py-1 rounded border border-gray-200">
                        <span>{ci.name} × {ci.quantity}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold">₹{ci.price * ci.quantity}</span>
                          <button type="button" onClick={() => handleRemoveCustomItem(idx)} className="text-red-500 font-bold hover:text-red-700">✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 4: Delivery Boy & Payment */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Delivery Person</label>
              <select
                value={deliveryPerson}
                onChange={e => setDeliveryPerson(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:ring-2 focus:ring-jts-red focus:outline-none"
              >
                <option value="">Unassigned</option>
                <option value="Dinesh">Dinesh</option>
                <option value="Ramesh">Ramesh</option>
                <option value="Harish">Harish</option>
                <option value="Haresh">Haresh</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={e => setPaymentMethod(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:ring-2 focus:ring-jts-red focus:outline-none"
              >
                <option value="Cash">Cash on Delivery</option>
                <option value="Online">Online / UPI</option>
              </select>
            </div>
          </div>

          {/* Section 5: Pricing Summary */}
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 space-y-1 text-xs">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal ({itemsList.length} items)</span>
              <span>₹{subtotal}</span>
            </div>
            {surcharge > 0 && (
              <div className="flex justify-between text-amber-700 font-medium">
                <span>Delivery Charge</span>
                <span>+₹{surcharge}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-black text-gray-900 border-t border-gray-200 pt-1 mt-1">
              <span>Grand Total</span>
              <span className="text-jts-red">₹{grandTotal}</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-xs transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || itemsList.length === 0}
              className="flex-1 py-2.5 px-4 bg-jts-red hover:bg-jts-crimson text-white font-bold rounded-xl text-xs shadow-md transition disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {submitting ? 'Placing Order...' : `Confirm & Place Order (₹${grandTotal})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Tab 1: Tomorrow's Menu ────────────────────────────────────────────────────
const TIFFIN_DEFAULTS = [
  { name: 'Mini Lunch',   description: '3 Roti, 1/2 Sabji, 1/2 Dal, 1/2 Rice, Salad / Sweet / Namkeen / Farsan', price: 140, available: true, category: 'Lunch' },
  { name: 'Brunch',       description: '6 Roti, Sabji, 1/2 Dal, 1/2 Rice, Salad / Sweet / Namkeen / Farsan', price: 180, available: true, category: 'Lunch' },
  { name: 'Full Lunch',   description: '6 Roti, Sabji, Dal, Rice, Salad / Sweet / Namkeen / Farsan', price: 220, available: true, category: 'Lunch' },
  { name: 'Family Meal',  description: '9 Roti, 1.5 Sabji, 1.5 Dal, 1.5 Rice, Salad / Sweet / Namkeen / Farsan', price: 320, available: true, category: 'Lunch' },
  { name: 'Choviar Special', description: 'Ragdo, 4 Kelawada, Dal Khichdi', price: 160, available: true, category: 'Choviar', qty: 4 },
];

const CHOVIAR_COMBO_NAMES = ['Choviar', 'Full Choviar', 'Choviar Special', 'Family Choviar'];
const isChoviarComboName = (name) => CHOVIAR_COMBO_NAMES.includes(String(name || '').trim());

const computeChoviarComboDefaults = (list) => {
  const baseItems = (list || []).filter(
    i => i.category === 'Choviar' && !isChoviarComboName(i.name) && String(i.name || '').trim() !== ''
  );
  const exactPrice = baseItems.reduce(
    (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.price) || 0)),
    0
  );
  const regularPrice = Math.round(exactPrice / 5) * 5;
  const familyPrice = Math.round((exactPrice * 1.5) / 5) * 5;
  const regularDesc = baseItems
    .map(it => (it.qty && Number(it.qty) > 0 ? `${it.name.trim()} (${it.qty})` : it.name.trim()))
    .join(', ');
  const familyDesc = baseItems
    .map(it => {
      const q = it.qty && Number(it.qty) > 0 ? Number(it.qty) * 1.5 : 1.5;
      return `${q} ${it.name.trim()}`;
    })
    .join(', ');
  return {
    hasBase: baseItems.length > 0,
    regular: { description: regularDesc, price: regularPrice },
    family: { description: familyDesc, price: familyPrice }
  };
};

const syncChoviarCombos = (nextItems, prevItems = null) => {
  const nextDefaults = computeChoviarComboDefaults(nextItems);
  const prevDefaults = prevItems ? computeChoviarComboDefaults(prevItems) : null;
  if (!nextDefaults.hasBase) return nextItems;

  let updated = [...nextItems];

  const syncOne = (matchNames, defaultName, nextDef, prevDef) => {
    const idx = updated.findIndex(i => i.category === 'Choviar' && matchNames.includes(String(i.name || '').trim()));
    if (idx === -1) {
      updated.push({
        name: defaultName,
        description: nextDef.description,
        price: nextDef.price,
        available: true,
        category: 'Choviar'
      });
    } else if (prevDef) {
      const cur = updated[idx];
      const curDesc = String(cur.description || '').trim();
      const shouldUpdateDesc = !curDesc || curDesc === prevDef.description;
      const curPrice = Number(cur.price) || 0;
      const shouldUpdatePrice = curPrice === 0 || curPrice === prevDef.price;
      if (shouldUpdateDesc || shouldUpdatePrice) {
        updated[idx] = {
          ...cur,
          description: shouldUpdateDesc ? nextDef.description : cur.description,
          price: shouldUpdatePrice ? nextDef.price : cur.price
        };
      }
    }
  };

  syncOne(['Choviar', 'Full Choviar', 'Choviar Special'], 'Choviar', nextDefaults.regular, prevDefaults?.regular || null);
  syncOne(['Family Choviar'], 'Family Choviar', nextDefaults.family, prevDefaults?.family || null);
  return updated;
};

function MenuTab({ password, currentMenu, currentMetadata, onMenuSaved }) {
  const [items, setItems]       = useState(() => syncChoviarCombos(currentMenu.length > 0 ? currentMenu : TIFFIN_DEFAULTS));
  const [metadata, setMetadata] = useState({
    sabji: '', sweet: '', dal: '', farsan: '', rice: '',
    announcement: '',
    breadType: 'Roti',
    rotiPrice: '8', puriPrice: '5', parathaPrice: '12', theplaPrice: '12', riceHalfPrice: '15', riceFullPrice: '30',
    sabjiHalfPrice: '25', sabjiFullPrice: '50',
    dalHalfPrice: '25', dalFullPrice: '50',
    farsanPrice: '0', farsanAvailable: 'No',
    sweetPrice: '0', sweetAvailable: 'No',
    ...currentMetadata
  });
  const [saving, setSaving]     = useState(false);
  const [msg, setMsg]           = useState('');
  const [menuHistory, setMenuHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [activeLunchSuggestField, setActiveLunchSuggestField] = useState(null);
  const [activeChoviarSuggestIdx, setActiveChoviarSuggestIdx] = useState(null);

  const fetchMenuHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await getAdminMenuHistory(password);
      setMenuHistory(res.data?.history || []);
    } catch {
      /* ignore history load errors so menu editing still works */
    } finally {
      setLoadingHistory(false);
    }
  }, [password]);

  useEffect(() => {
    if (password) fetchMenuHistory();
  }, [password, fetchMenuHistory]);

  const applyLunchFromHistory = (entry, notify = true) => {
    if (!entry || !entry.lunch) return;
    const l = entry.lunch;
    const nextMeta = {
      ...metadata,
      breadType: l.breadType || 'Roti',
      sabji: l.sabji || '',
      sabjiPrice: l.sabjiPrice !== undefined ? String(l.sabjiPrice) : '',
      dal: l.dal || '',
      rice: l.rice || '',
      farsan: l.farsan || '',
      farsanPrice: l.farsanPrice !== undefined ? String(l.farsanPrice) : '',
      farsanAvailable: l.farsanAvailable || 'No',
      sweet: l.sweet || '',
      sweetPrice: l.sweetPrice !== undefined ? String(l.sweetPrice) : '',
      sweetAvailable: l.sweetAvailable || 'No',
      namkeenAvailable: l.namkeenAvailable || 'No',
      saladAvailable: l.saladAvailable || 'No',
      rotiPrice: l.rotiPrice !== undefined ? String(l.rotiPrice) : metadata.rotiPrice,
      parathaPrice: l.parathaPrice !== undefined ? String(l.parathaPrice) : metadata.parathaPrice,
      puriPrice: l.puriPrice !== undefined ? String(l.puriPrice) : metadata.puriPrice,
      theplaPrice: l.theplaPrice !== undefined ? String(l.theplaPrice) : metadata.theplaPrice,
      sabjiHalfPrice: l.sabjiHalfPrice !== undefined ? String(l.sabjiHalfPrice) : metadata.sabjiHalfPrice,
      sabjiFullPrice: l.sabjiFullPrice !== undefined ? String(l.sabjiFullPrice) : metadata.sabjiFullPrice,
      dalHalfPrice: l.dalHalfPrice !== undefined ? String(l.dalHalfPrice) : metadata.dalHalfPrice,
      dalFullPrice: l.dalFullPrice !== undefined ? String(l.dalFullPrice) : metadata.dalFullPrice,
      riceHalfPrice: l.riceHalfPrice !== undefined ? String(l.riceHalfPrice) : metadata.riceHalfPrice,
      riceFullPrice: l.riceFullPrice !== undefined ? String(l.riceFullPrice) : metadata.riceFullPrice
    };
    setMetadata(nextMeta);

    if (Array.isArray(l.items) && l.items.length > 0) {
      const mealConfig = getDynamicMealConfig(nextMeta);
      setItems(prev => {
        const existingLunchByName = {};
        prev.filter(i => (i.category || 'Lunch') !== 'Choviar').forEach(i => {
          existingLunchByName[i.name] = i;
        });
        const choviarOnly = prev.filter(i => i.category === 'Choviar');
        const restoredLunch = l.items.map(i => {
          const existing = existingLunchByName[i.name];
          const fallbackDesc = mealConfig[i.name]?.description || existing?.description || '';
          const desc = (i.description && String(i.description).trim()) ? i.description : fallbackDesc;
          return {
            name: i.name,
            description: desc,
            price: Number(i.price) || 0,
            basePrice: Number(i.price) || 0,
            available: i.available !== false,
            category: 'Lunch'
          };
        });
        return [...restoredLunch, ...choviarOnly];
      });
    }
    setActiveLunchSuggestField(null);
    if (notify) {
      setMsg(`✅ Autocompleted Lunch menu & prices from ${entry.date}!`);
      setTimeout(() => setMsg(''), 4000);
    }
  };

  const applyChoviarFromHistory = (entry, notify = true) => {
    if (!entry || !entry.choviar) return;
    const c = entry.choviar;
    if (Array.isArray(c.items) && c.items.length > 0) {
      setItems(prev => {
        const lunchOnly = prev.filter(i => (i.category || 'Lunch') !== 'Choviar');
        const restoredChoviar = c.items.map(i => ({
          name: i.name,
          description: i.description || '',
          price: Number(i.price) || 0,
          qty: i.qty || '',
          available: i.available !== false,
          category: 'Choviar'
        }));
        return syncChoviarCombos([...lunchOnly, ...restoredChoviar]);
      });
    }
    setActiveChoviarSuggestIdx(null);
    if (notify) {
      setMsg(`✅ Autocompleted Choviar menu & prices from ${entry.date}!`);
      setTimeout(() => setMsg(''), 4000);
    }
  };

  const applyFullDayFromHistory = (entry) => {
    applyLunchFromHistory(entry, false);
    applyChoviarFromHistory(entry, false);
    setShowHistoryModal(false);
    setMsg(`✅ Loaded full Lunch & Choviar menu from ${entry.date}!`);
    setTimeout(() => setMsg(''), 4000);
  };

  const getLunchSuggestions = (query) => {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    const seen = new Set();
    const matches = [];
    for (const h of menuHistory) {
      const l = h.lunch;
      if (!l) continue;
      const haystack = [l.sabji, l.dal, l.rice, l.farsan, l.sweet, l.breadType].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(q)) continue;
      const sig = `${l.sabji}|${l.dal}|${l.rice}|${l.farsan}|${l.sweet}|${l.breadType}|${(l.items || []).map(i => `${i.name}:${i.price}`).join(',')}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      matches.push(h);
      if (matches.length >= 6) break;
    }
    return matches;
  };

  const getChoviarSuggestions = (query) => {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    const seen = new Set();
    const matches = [];
    for (const h of menuHistory) {
      const cItems = (h.choviar?.items || []).filter(ci => !isChoviarComboName(ci.name));
      if (cItems.length === 0) continue;
      const haystack = cItems.map(i => i.name).join(' ').toLowerCase();
      if (!haystack.includes(q)) continue;
      const sig = cItems.map(i => `${i.name}:${i.qty || ''}:${i.price}`).join('|');
      if (seen.has(sig)) continue;
      seen.add(sig);
      matches.push(h);
      if (matches.length >= 6) break;
    }
    return matches;
  };

  const renderLunchSuggestDropdown = (fieldKey, queryValue) => {
    if (activeLunchSuggestField !== fieldKey) return null;
    const matches = getLunchSuggestions(queryValue);
    if (matches.length === 0) return null;
    return (
      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-gray-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-gray-100">
        <div className="px-3 py-1.5 bg-blue-50 text-[10px] font-bold text-jts-navy uppercase tracking-wide flex justify-between items-center">
          <span>⚡ Autocomplete Full Lunch Menu from History</span>
          <button type="button" onMouseDown={() => setActiveLunchSuggestField(null)} className="text-gray-400 hover:text-gray-700">✕</button>
        </div>
        {matches.map((h) => {
          const l = h.lunch || {};
          const priceSummary = (l.items || []).map(i => `${i.name}: ₹${i.price}`).join(' • ');
          return (
            <button
              key={h.dateKey}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); applyLunchFromHistory(h); }}
              className="w-full text-left px-3 py-2 hover:bg-red-50/60 transition flex flex-col gap-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-gray-900">
                  {[l.sabji, l.dal, l.rice].filter(Boolean).join(' • ') || 'Lunch Menu'}
                </span>
                <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded shrink-0">
                  {h.date}
                </span>
              </div>
              <p className="text-[11px] text-gray-600">
                {l.breadType || 'Roti'}
                {l.farsanAvailable === 'Yes' && l.farsan ? ` • Farsan: ${l.farsan}` : ''}
                {l.sweetAvailable === 'Yes' && l.sweet ? ` • Sweet: ${l.sweet}` : ''}
              </p>
              {priceSummary && (
                <p className="text-[10px] text-jts-red font-semibold truncate">{priceSummary}</p>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  useEffect(() => {
    if (currentMenu.length > 0) {
      setItems(syncChoviarCombos(currentMenu));
    } else {
      setItems([
        { name: 'Mini Lunch',  description: '3 Roti, 1/2 Sabji, 1/2 Dal, 1/2 Rice, Salad / Sweet / Namkeen / Farsan', price: 140, available: true, category: 'Lunch' },
        { name: 'Brunch',      description: '6 Roti, Sabji, 1/2 Dal, 1/2 Rice, Salad / Sweet / Namkeen / Farsan', price: 180, available: true, category: 'Lunch' },
        { name: 'Full Lunch',  description: '6 Roti, Sabji, Dal, Rice, Salad / Sweet / Namkeen / Farsan', price: 220, available: true, category: 'Lunch' },
        { name: 'Family Meal', description: '9 Roti, 1.5 Sabji, 1.5 Dal, 1.5 Rice, Salad / Sweet / Namkeen / Farsan', price: 320, available: true, category: 'Lunch' },
        { name: 'Choviar Special', description: 'Ragdo, 4 Kelawada, Dal Khichdi', price: 160, available: true, category: 'Choviar', qty: 4 },
      ]);
    }
    if (currentMetadata && Object.keys(currentMetadata).length > 0) {
      setMetadata(prev => ({ ...prev, ...currentMetadata }));
    }
  }, [currentMenu, currentMetadata]);

  const getDynamicMealConfig = (meta) => {
    const addons = [];
    if (meta.saladAvailable === 'Yes') addons.push('Salad');
    if (meta.sweetAvailable === 'Yes') addons.push('Sweet');
    if (meta.namkeenAvailable === 'Yes') addons.push('Namkeen');
    if (meta.farsanAvailable === 'Yes') addons.push('Farsan');
    const suffix = addons.length > 0 ? ', ' + addons.join(' / ') : '';
    const bread = meta.breadType || 'Roti';
    
    const defaultMatrix = {
      "Mini Lunch": { Roti: 3, Paratha: 3, Puri: 3, Sabji: 0.5, Dal: 0.5, Rice: 0.5, Sweet: 1, Farsan: 1 },
      "Brunch": { Roti: 6, Paratha: 4, Puri: 6, Sabji: 1, Dal: 0.5, Rice: 0.5, Sweet: 1, Farsan: 1 },
      "Full Lunch": { Roti: 6, Paratha: 4, Puri: 6, Sabji: 1, Dal: 1, Rice: 1, Sweet: 1, Farsan: 1 },
      "Family Meal": { Roti: 9, Paratha: 6, Puri: 9, Sabji: 1.5, Dal: 1.5, Rice: 1.5, Sweet: 2, Farsan: 2 }
    };
    
    const defaultBasePrices = {
      "Mini Lunch": 140,
      "Brunch": 180,
      "Full Lunch": 220,
      "Family Meal": 320
    };

    const fmt = (val) => val === 0.5 ? "1/2" : val;

    return { suffix, bread, defaultMatrix, defaultBasePrices, fmt };
  };

  const updateItem = (idx, field, value) => {
    setItems(prev => {
      const targetItem = prev[idx];
      const newItems = prev.map((item, i) => i === idx ? { ...item, [field]: value } : item);
      
      // If basePrice is changed, recalculate total price
      if (field === 'basePrice' && newItems[idx].category === 'Lunch') {
         const meta = metadata;
         const { defaultMatrix } = getDynamicMealConfig(meta);
         const m = meta.tiffinMatrix?.[newItems[idx].name] || defaultMatrix[newItems[idx].name];
         let newPrice = parseFloat(value) || 0;
         if (m) {
           if (meta.sweetAvailable === 'Yes' && parseFloat(meta.sweetPrice) > 0) newPrice += parseFloat(meta.sweetPrice) * (m.Sweet || 1);
           if (meta.farsanAvailable === 'Yes' && parseFloat(meta.farsanPrice) > 0) newPrice += parseFloat(meta.farsanPrice) * (m.Farsan || 1);
           if (parseFloat(meta.sabjiPrice) > 0) newPrice += parseFloat(meta.sabjiPrice) * (m.Sabji || 1);
         }
         newItems[idx].price = newPrice;
      }

      // If a base Choviar item changed, auto-sync Choviar & Family Choviar combo cards
      if (targetItem && targetItem.category === 'Choviar' && !isChoviarComboName(targetItem.name)) {
        return syncChoviarCombos(newItems, prev);
      }
      return newItems;
    });
  };

  const resetChoviarComboToAuto = (idx) => {
    setItems(prev => {
      const defaults = computeChoviarComboDefaults(prev);
      if (!defaults.hasBase) return prev;
      const target = prev[idx];
      if (!target) return prev;
      const isFamily = String(target.name || '').trim() === 'Family Choviar';
      const def = isFamily ? defaults.family : defaults.regular;
      return prev.map((it, i) => i === idx ? { ...it, description: def.description, price: def.price } : it);
    });
  };

  const updateLunchDescriptions = (meta) => {
    const { suffix, bread, defaultMatrix, defaultBasePrices, fmt } = getDynamicMealConfig(meta);

    setItems(prevItems => prevItems.map(item => {
      if (item.category !== 'Lunch') return item;
      
      const m = meta.tiffinMatrix?.[item.name] || defaultMatrix[item.name];
      if (!m) return item;

      const baseDesc = `${m[bread]} ${bread}, ${fmt(m.Sabji)} Sabji, ${fmt(m.Dal)} Dal, ${fmt(m.Rice)} Rice`;
      
      let basePrice = item.basePrice ?? defaultBasePrices[item.name];
      if (basePrice === undefined) {
         // fallback if it's a custom lunch item
         basePrice = item.price || 0;
      }
      
      let newPrice = basePrice;
      if (meta.sweetAvailable === 'Yes' && parseFloat(meta.sweetPrice) > 0) {
        newPrice += parseFloat(meta.sweetPrice) * (m.Sweet || 1);
      }
      if (meta.farsanAvailable === 'Yes' && parseFloat(meta.farsanPrice) > 0) {
        newPrice += parseFloat(meta.farsanPrice) * (m.Farsan || 1);
      }
      if (parseFloat(meta.sabjiPrice) > 0) {
        newPrice += parseFloat(meta.sabjiPrice) * (m.Sabji || 1);
      }
      
      return { ...item, basePrice, description: baseDesc + suffix, price: newPrice };
    }));
  };

  const updateMeta = (field, value) => {
    setMetadata(prev => {
      const next = { ...prev, [field]: value };
      if (['farsanAvailable', 'sweetAvailable', 'namkeenAvailable', 'saladAvailable', 'breadType', 'farsanPrice', 'sweetPrice', 'sabjiPrice'].includes(field)) {
        updateLunchDescriptions(next);
      }
      return next;
    });
  };

  const loadPresets = () => {
    const { suffix, bread, defaultMatrix, defaultBasePrices, fmt } = getDynamicMealConfig(metadata);

    const getPrice = (name) => {
      const m = metadata.tiffinMatrix?.[name] || defaultMatrix[name];
      let newPrice = defaultBasePrices[name];
      if (metadata.sweetAvailable === 'Yes' && parseFloat(metadata.sweetPrice) > 0) newPrice += parseFloat(metadata.sweetPrice) * (m.Sweet || 1);
      if (metadata.farsanAvailable === 'Yes' && parseFloat(metadata.farsanPrice) > 0) newPrice += parseFloat(metadata.farsanPrice) * (m.Farsan || 1);
      if (parseFloat(metadata.sabjiPrice) > 0) newPrice += parseFloat(metadata.sabjiPrice) * (m.Sabji || 1);
      return newPrice;
    };

    const getDesc = (name) => {
      const m = metadata.tiffinMatrix?.[name] || defaultMatrix[name];
      return `${m[bread]} ${bread}, ${fmt(m.Sabji)} Sabji, ${fmt(m.Dal)} Dal, ${fmt(m.Rice)} Rice${suffix}`;
    };

    setItems([
      { name: 'Mini Lunch',  description: getDesc('Mini Lunch'), basePrice: defaultBasePrices['Mini Lunch'], price: getPrice('Mini Lunch'), available: true, category: 'Lunch' },
      { name: 'Brunch',      description: getDesc('Brunch'), basePrice: defaultBasePrices['Brunch'], price: getPrice('Brunch'), available: true, category: 'Lunch' },
      { name: 'Full Lunch',  description: getDesc('Full Lunch'), basePrice: defaultBasePrices['Full Lunch'], price: getPrice('Full Lunch'), available: true, category: 'Lunch' },
      { name: 'Family Meal', description: getDesc('Family Meal'), basePrice: defaultBasePrices['Family Meal'], price: getPrice('Family Meal'), available: true, category: 'Lunch' },
      { name: 'Choviar Special', description: 'Ragdo, 4 Kelawada, Dal Khichdi', price: 160, available: true, category: 'Choviar' },
    ]);
  };

  const addLunchItem = () => {
    setItems(prev => [...prev, { name: '', description: '', basePrice: 0, price: 0, available: true, category: 'Lunch' }]);
  };

  const addChoviarItem = () => {
    setItems(prev => [...prev, { name: '', description: '', price: 0, available: true, category: 'Choviar', qty: '' }]);
  };

  const removeItem = (idx) => {
    setItems(prev => {
      const removed = prev[idx];
      const next = prev.filter((_, i) => i !== idx);
      if (removed && removed.category === 'Choviar' && !isChoviarComboName(removed.name)) {
        return syncChoviarCombos(next, prev);
      }
      return next;
    });
  };

  const moveChoviarItem = (idx, direction) => {
    setItems(prev => {
      const choviarIndices = prev
        .map((item, i) => (item.category === 'Choviar' && !isChoviarComboName(item.name)) ? i : -1)
        .filter(i => i !== -1);
      const choviarPos = choviarIndices.indexOf(idx);
      const targetPos = choviarPos + direction;
      if (targetPos < 0 || targetPos >= choviarIndices.length) return prev;
      const targetIdx = choviarIndices[targetPos];
      const newItems = [...prev];
      const temp = newItems[idx];
      newItems[idx] = newItems[targetIdx];
      newItems[targetIdx] = temp;
      return syncChoviarCombos(newItems, prev);
    });
  };

  const today = new Date();
  const todayLabel = today.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const todayDateStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowLabel = tomorrow.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const tomorrowDateStr = `${String(tomorrow.getDate()).padStart(2, '0')}/${String(tomorrow.getMonth() + 1).padStart(2, '0')}/${tomorrow.getFullYear()}`;

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    try {
      const targetSyncDate = metadata.liveMenuDate || tomorrowDateStr;
      const res = await updateAdminMenu({ items, metadata, targetDate: targetSyncDate }, password);
      const updatedCount = res.data?.updatedRecurringCount || 0;
      const cancelledCount = res.data?.cancelledRecurringCount || 0;
      let recMsg = '';
      if (updatedCount > 0) recMsg += ` Applied new prices to ${updatedCount} recurring orders.`;
      if (cancelledCount > 0) recMsg += ` Cancelled ${cancelledCount} recurring orders due to meal closure.`;
      setMsg(`✅ Menu saved successfully!${recMsg}`);
      // Notify parent so currentMenu stays in sync — prevents qty/fields resetting on tab switch
      if (onMenuSaved) onMenuSaved(items, metadata);
      fetchMenuHistory();
    } catch (err) {
      setMsg('❌ ' + (err.response?.data?.error || 'Failed to save menu.'));
    } finally {
      setSaving(false);
      setTimeout(() => setMsg(''), 5000);
    }
  };

  const handleMakeLive = async (target = 'tomorrow') => {
    const d = new Date();
    if (target === 'tomorrow') {
      d.setDate(d.getDate() + 1);
    }
    const dateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    
    const newMeta = { ...metadata, liveMenuDate: dateStr };
    setMetadata(newMeta);
    
    setSaving(true);
    setMsg('');
    try {
      const res = await updateAdminMenu({ items, metadata: newMeta, targetDate: dateStr }, password);
      const updatedCount = res.data?.updatedRecurringCount || 0;
      const cancelledCount = res.data?.cancelledRecurringCount || 0;
      let recMsg = '';
      if (updatedCount > 0) recMsg += ` Applied new prices to ${updatedCount} recurring orders.`;
      if (cancelledCount > 0) recMsg += ` Cancelled ${cancelledCount} recurring orders due to meal closure.`;
      setMsg(`✅ Menu is now LIVE for ${target === 'today' ? 'TODAY' : 'TOMORROW'} (${dateStr})!${recMsg}`);
      if (onMenuSaved) onMenuSaved(items, newMeta);
      fetchMenuHistory();
    } catch (err) {
      setMsg('❌ ' + (err.response?.data?.error || 'Failed to make menu live.'));
    } finally {
      setSaving(false);
      setTimeout(() => setMsg(''), 5000);
    }
  };

  const handleSyncRecurring = async () => {
    const syncDate = metadata.liveMenuDate || tomorrowDateStr;
    if (!syncDate) return;
    setSaving(true);
    setMsg('');
    try {
      const res = await recalculateRecurringOrders(syncDate, password);
      const count = res.data?.count || 0;
      const cancelled = res.data?.cancelledCount || 0;
      let syncMsg = `✅ Synced ${count} recurring orders for ${syncDate} with latest menu prices!`;
      if (cancelled > 0) syncMsg += ` (${cancelled} cancelled due to meal closure)`;
      setMsg(syncMsg);
    } catch (err) {
      setMsg('❌ ' + (err.response?.data?.error || 'Failed to sync recurring orders.'));
    } finally {
      setSaving(false);
      setTimeout(() => setMsg(''), 5000);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-jts-gold/20 border border-jts-gold rounded-xl px-4 py-2.5 text-sm text-jts-navy font-semibold flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span>📅 Currently Live:</span>
          {metadata.liveMenuDate ? (
            <span className="font-bold text-green-800 bg-green-100 border border-green-300 px-2.5 py-0.5 rounded-full text-xs">
              🟢 {metadata.liveMenuDate} {metadata.liveMenuDate === todayDateStr ? '(Today)' : metadata.liveMenuDate === tomorrowDateStr ? '(Tomorrow)' : ''}
            </span>
          ) : (
            <span className="font-bold text-gray-600 bg-gray-100 border border-gray-300 px-2.5 py-0.5 rounded-full text-xs">
              ⚪ None
            </span>
          )}
          {metadata.liveMenuDate && (
            <button
              type="button"
              onClick={handleSyncRecurring}
              disabled={saving}
              className="bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-0.5 rounded-full text-xs font-bold transition shadow-sm disabled:opacity-50 flex items-center gap-1"
              title="Re-apply current menu prices to all active recurring orders for this date"
            >
              🔄 Sync Recurring
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            className="bg-white border border-jts-navy/30 text-jts-navy px-3 py-1 rounded-lg text-xs font-bold hover:bg-blue-50 shadow-sm transition flex items-center gap-1"
          >
            📜 Menu History {menuHistory.length > 0 ? `(${menuHistory.length})` : ''}
          </button>
          <button onClick={loadPresets} className="bg-jts-navy text-white px-3 py-1 rounded-lg text-xs font-bold hover:bg-blue-900 shadow-sm transition">
            Load Presets
          </button>
          <button onClick={addLunchItem} className="bg-jts-red text-white px-3 py-1 rounded-lg text-xs font-bold hover:bg-jts-crimson shadow-sm transition">
            + Add Lunch Item
          </button>
        </div>
      </div>

      {/* Quick Dabbawala Holiday Toggle for Live Date */}
      {metadata.liveMenuDate && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xl flex-shrink-0">🚫</span>
            <div>
              <p className="text-xs font-bold text-amber-900">
                Outside Borivali Delivery ({metadata.liveMenuDate})
              </p>
              <p className="text-[10px] text-amber-700">
                {metadata.outsideBlockedDate === metadata.liveMenuDate
                  ? 'Currently BLOCKED for live date (Dabbawala Mama Holiday)'
                  : 'Currently OPEN for live date'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const isCurrentlyBlocked = metadata.outsideBlockedDate === metadata.liveMenuDate;
              setMetadata(prev => ({
                ...prev,
                outsideBlockedDate: isCurrentlyBlocked ? '' : metadata.liveMenuDate
              }));
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-sm ${
              metadata.outsideBlockedDate === metadata.liveMenuDate
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
            }`}
          >
            {metadata.outsideBlockedDate === metadata.liveMenuDate
              ? '🚫 Blocked (Click to Unblock)'
              : 'Block for this Date'}
          </button>
        </div>
      )}

      {/* Announcement Banner Input */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <label className="text-xs font-bold text-gray-800 block">📢 App Announcement Banner</label>
            <p className="text-[11px] text-gray-500">Leave blank to hide. Any text entered here will appear as a banner at the top of the app.</p>
          </div>
          {metadata.announcement && (
            <button
              type="button"
              onClick={() => updateMeta('announcement', '')}
              className="text-xs font-semibold text-gray-500 hover:text-jts-red px-2 py-1 rounded-lg hover:bg-red-50 transition shrink-0"
            >
              Clear
            </button>
          )}
        </div>
        <textarea
          rows={2}
          value={metadata.announcement || ''}
          onChange={e => updateMeta('announcement', e.target.value)}
          placeholder="Type an announcement to display at the top of the app..."
          className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-jts-red focus:outline-none resize-y"
        />
      </div>

      {/* Metadata Section */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-4">
        <h3 className="text-sm font-bold text-gray-800 border-b pb-2">Custom Order & Lunch Details</h3>
        
        {/* Bread Type */}
        <div className="mb-2 border-b border-gray-100 pb-4">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-2">Bread of the Day</label>
          <div className="flex gap-4">
            {[
              { type: 'Roti', price: metadata.rotiPrice || '8' },
              { type: 'Paratha', price: metadata.parathaPrice || '12' },
              { type: 'Puri', price: metadata.puriPrice || '5' }
            ].map(({ type: bType, price: bPrice }) => (
              <label key={bType} className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-gray-700">
                <input
                  type="radio"
                  name="breadType"
                  value={bType}
                  checked={(metadata.breadType || 'Roti') === bType}
                  onChange={e => updateMeta('breadType', e.target.value)}
                  className="w-4 h-4 text-jts-red focus:ring-jts-red"
                />
                {bType} <span className="text-[10px] text-gray-400 font-normal">(₹{bPrice})</span>
              </label>
            ))}
          </div>
        </div>



        {/* Rice */}
        <div className="relative">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Rice Name</label>
          <input
            type="text"
            value={metadata.rice || ''}
            onFocus={() => setActiveLunchSuggestField('rice')}
            onBlur={() => setTimeout(() => setActiveLunchSuggestField(f => f === 'rice' ? null : f), 150)}
            onChange={e => { updateMeta('rice', e.target.value); setActiveLunchSuggestField('rice'); }}
            placeholder="e.g. Jeera Rice"
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none"
          />
          {renderLunchSuggestDropdown('rice', metadata.rice)}
        </div>

        {/* Sabji */}
        <div className="relative">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Sabji</label>
          <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
            <input
              type="text"
              value={metadata.sabji || ''}
              onFocus={() => setActiveLunchSuggestField('sabji')}
              onBlur={() => setTimeout(() => setActiveLunchSuggestField(f => f === 'sabji' ? null : f), 150)}
              onChange={e => { updateMeta('sabji', e.target.value); setActiveLunchSuggestField('sabji'); }}
              placeholder="Name (e.g. Bhindi)"
              className="flex-1 min-w-[120px] text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none"
            />
            <input type="number" value={metadata.sabjiPrice || ''} onChange={e => updateMeta('sabjiPrice', e.target.value)} placeholder="Premium ₹" className="w-24 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          {renderLunchSuggestDropdown('sabji', metadata.sabji)}
        </div>

        {/* Dal / Kadhi */}
        <div className="relative">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Dal / Kadhi Name</label>
          <input
            type="text"
            value={metadata.dal || ''}
            onFocus={() => setActiveLunchSuggestField('dal')}
            onBlur={() => setTimeout(() => setActiveLunchSuggestField(f => f === 'dal' ? null : f), 150)}
            onChange={e => { updateMeta('dal', e.target.value); setActiveLunchSuggestField('dal'); }}
            placeholder="e.g. Gujarati Dal / Kadhi"
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none"
          />
          {renderLunchSuggestDropdown('dal', metadata.dal)}
        </div>

        {/* Farsan */}
        <div className="relative">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Farsan</label>
          <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
            <input
              type="text"
              value={metadata.farsan || ''}
              onFocus={() => setActiveLunchSuggestField('farsan')}
              onBlur={() => setTimeout(() => setActiveLunchSuggestField(f => f === 'farsan' ? null : f), 150)}
              onChange={e => { updateMeta('farsan', e.target.value); setActiveLunchSuggestField('farsan'); }}
              placeholder="e.g. Dhokla"
              className="flex-1 min-w-[120px] text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none"
            />
            <input type="number" value={metadata.farsanPrice || ''} onChange={e => updateMeta('farsanPrice', e.target.value)} placeholder="₹" className="w-16 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
            <label className="flex items-center gap-1 cursor-pointer text-xs font-bold text-gray-600 bg-gray-100 px-2 py-1.5 rounded-lg border border-gray-200 whitespace-nowrap">
              <input type="checkbox" checked={metadata.farsanAvailable === 'Yes'} onChange={e => updateMeta('farsanAvailable', e.target.checked ? 'Yes' : 'No')} className="w-4 h-4 text-jts-red" />
              On
            </label>
          </div>
          {renderLunchSuggestDropdown('farsan', metadata.farsan)}
        </div>

        {/* Sweet */}
        <div className="relative">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Sweet</label>
          <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
            <input
              type="text"
              value={metadata.sweet || ''}
              onFocus={() => setActiveLunchSuggestField('sweet')}
              onBlur={() => setTimeout(() => setActiveLunchSuggestField(f => f === 'sweet' ? null : f), 150)}
              onChange={e => { updateMeta('sweet', e.target.value); setActiveLunchSuggestField('sweet'); }}
              placeholder="e.g. Aamras"
              className="flex-1 min-w-[120px] text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none"
            />
            <input type="number" value={metadata.sweetPrice || ''} onChange={e => updateMeta('sweetPrice', e.target.value)} placeholder="₹" className="w-16 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
            <label className="flex items-center gap-1 cursor-pointer text-xs font-bold text-gray-600 bg-gray-100 px-2 py-1.5 rounded-lg border border-gray-200 whitespace-nowrap">
              <input type="checkbox" checked={metadata.sweetAvailable === 'Yes'} onChange={e => updateMeta('sweetAvailable', e.target.checked ? 'Yes' : 'No')} className="w-4 h-4 text-jts-red" />
              On
            </label>
          </div>
          {renderLunchSuggestDropdown('sweet', metadata.sweet)}
        </div>

        {/* Closed Status */}
        <div className="col-span-1 sm:col-span-2 pt-2 border-t border-gray-100 mt-2 flex flex-wrap gap-4">
          <label className={`flex items-center gap-2 cursor-pointer text-sm font-bold px-3 py-2 rounded-xl flex-1 justify-center transition border ${metadata.lunchClosed === 'Yes' ? 'text-white bg-red-600 border-red-700 shadow-sm' : 'text-red-600 bg-red-50 border-red-200 hover:bg-red-100'}`}>
            <input type="checkbox" checked={metadata.lunchClosed === 'Yes'} onChange={e => updateMeta('lunchClosed', e.target.checked ? 'Yes' : 'No')} className="w-4 h-4 text-red-600" />
            Close Lunch Orders {metadata.liveMenuDate ? `(${metadata.liveMenuDate})` : ''}
          </label>
          <label className={`flex items-center gap-2 cursor-pointer text-sm font-bold px-3 py-2 rounded-xl flex-1 justify-center transition border ${metadata.choviarClosed === 'Yes' ? 'text-white bg-red-600 border-red-700 shadow-sm' : 'text-red-600 bg-red-50 border-red-200 hover:bg-red-100'}`}>
            <input type="checkbox" checked={metadata.choviarClosed === 'Yes'} onChange={e => updateMeta('choviarClosed', e.target.checked ? 'Yes' : 'No')} className="w-4 h-4 text-red-600" />
            Close Choviar Orders {metadata.liveMenuDate ? `(${metadata.liveMenuDate})` : ''}
          </label>
        </div>

        {/* Namkeen and Salad Checkboxes */}
        <div className="flex gap-4">
          <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-gray-700">
            <input type="checkbox" checked={metadata.namkeenAvailable === 'Yes'} onChange={e => updateMeta('namkeenAvailable', e.target.checked ? 'Yes' : 'No')} className="w-4 h-4 text-jts-red rounded" />
            Namkeen Included
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-gray-700">
            <input type="checkbox" checked={metadata.saladAvailable === 'Yes'} onChange={e => updateMeta('saladAvailable', e.target.checked ? 'Yes' : 'No')} className="w-4 h-4 text-jts-red rounded" />
            Salad Included
          </label>
        </div>
      </div>

      {/* Choviar Details Section */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-4">
        <div className="flex items-center justify-between border-b pb-2">
          <h3 className="text-sm font-bold text-gray-800">Choviar Details</h3>
          <button onClick={addChoviarItem} className="text-xs font-bold text-white bg-jts-red hover:bg-jts-crimson px-2 py-1 rounded-lg shadow-sm transition">+ Add Item</button>
        </div>
        
        {items.filter(i => i.category === 'Choviar' && !isChoviarComboName(i.name)).length > 0 ? (
          <div className="overflow-x-auto">
            <div className="flex flex-col gap-2 min-w-[400px] pb-1">
              <div className="grid grid-cols-[1fr_60px_80px_40px_64px] gap-2 text-[10px] font-bold text-gray-500 uppercase tracking-wide px-1">
                <span>Item Name</span>
                <span className="text-center">Qty/Order</span>
                <span>Price (₹)</span>
                <span>Avail</span>
                <span className="text-right">Action</span>
              </div>
              {items.map((item, idx) => {
                if (item.category !== 'Choviar' || isChoviarComboName(item.name)) return null;
                const choviarIndices = items
                  .map((it, i) => (it.category === 'Choviar' && !isChoviarComboName(it.name)) ? i : -1)
                  .filter(i => i !== -1);
                const isFirst = choviarIndices[0] === idx;
                const isLast = choviarIndices[choviarIndices.length - 1] === idx;
                return (
                  <div key={idx} className="relative">
                    <div className="grid grid-cols-[1fr_60px_80px_40px_64px] gap-2 items-center bg-gray-50 p-2 rounded-lg border border-gray-100">
                      <input
                        type="text"
                        value={item.name}
                        onFocus={() => setActiveChoviarSuggestIdx(idx)}
                        onBlur={() => setTimeout(() => setActiveChoviarSuggestIdx(curr => curr === idx ? null : curr), 150)}
                        onChange={e => { updateItem(idx, 'name', e.target.value); setActiveChoviarSuggestIdx(idx); }}
                        className="w-full text-sm border border-gray-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-jts-red bg-white"
                        placeholder="Name"
                      />
                      <input
                        type="number"
                        min="1"
                        value={item.qty || ''}
                        onChange={e => updateItem(idx, 'qty', e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                        className="w-full text-sm text-center border border-gray-200 rounded-md px-1 py-1.5 focus:outline-none focus:ring-1 focus:ring-jts-red bg-white"
                        placeholder="—"
                      />
                      <input type="number" value={item.price} onChange={e => updateItem(idx, 'price', e.target.value)} className="w-full text-sm border border-gray-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-jts-red bg-white" placeholder="₹" />
                      <input type="checkbox" checked={item.available} onChange={e => updateItem(idx, 'available', e.target.checked)} className="w-4 h-4 text-jts-red mx-auto" />
                      <div className="flex items-center gap-1 justify-end">
                        <button 
                          type="button" 
                          onClick={() => moveChoviarItem(idx, -1)} 
                          disabled={isFirst}
                          className="text-gray-500 hover:text-gray-800 disabled:opacity-20 p-0.5 text-xs font-bold transition"
                          title="Move Up"
                        >
                          ▲
                        </button>
                        <button 
                          type="button" 
                          onClick={() => moveChoviarItem(idx, 1)} 
                          disabled={isLast}
                          className="text-gray-500 hover:text-gray-800 disabled:opacity-20 p-0.5 text-xs font-bold transition"
                          title="Move Down"
                        >
                          ▼
                        </button>
                        <button 
                          type="button" 
                          onClick={() => removeItem(idx)} 
                          className="text-red-500 hover:text-red-700 font-bold p-0.5 text-xs ml-0.5 transition"
                          title="Remove"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    {activeChoviarSuggestIdx === idx && (() => {
                      const matches = getChoviarSuggestions(item.name);
                      if (matches.length === 0) return null;
                      return (
                        <div className="mt-1 bg-white border border-orange-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-gray-100">
                          <div className="px-3 py-1.5 bg-orange-50 text-[10px] font-bold text-orange-900 uppercase tracking-wide flex justify-between items-center">
                            <span>⚡ Autocomplete Full Choviar Menu from History</span>
                            <button type="button" onMouseDown={() => setActiveChoviarSuggestIdx(null)} className="text-gray-400 hover:text-gray-700">✕</button>
                          </div>
                          {matches.map((h) => {
                            const cItems = (h.choviar?.items || []).filter(ci => !isChoviarComboName(ci.name));
                            return (
                              <button
                                key={h.dateKey}
                                type="button"
                                onMouseDown={(e) => { e.preventDefault(); applyChoviarFromHistory(h); }}
                                className="w-full text-left px-3 py-2 hover:bg-orange-50/60 transition flex flex-col gap-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-gray-900">
                                    {cItems.map(ci => ci.name).join(' • ')}
                                  </span>
                                  <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded shrink-0">
                                    {h.date}
                                  </span>
                                </div>
                                <p className="text-[10px] text-jts-red font-semibold truncate">
                                  {cItems.map(ci => `${ci.name}${ci.qty ? ` (${ci.qty})` : ''}: ₹${ci.price}`).join(' • ')}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic text-center py-2">No Choviar items added.</p>
        )}
      </div>

      <h3 className="text-sm font-bold text-gray-800 mt-2 px-1">Lunch Menu Cards</h3>
      
      {items.map((item, idx) => {
        if (item.category !== 'Lunch') return null;
        return (
        <div key={idx} className="bg-white rounded-xl border border-gray-100 p-4 flex flex-col gap-3 relative shadow-sm">
          <button onClick={() => removeItem(idx)} className="absolute -top-2 -right-2 bg-red-100 text-red-600 hover:bg-red-200 rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold transition">✕</button>
          
          {/* Header */}
          <div className="flex items-center justify-between">
            <input 
              type="text" 
              value={item.name} 
              onChange={e => updateItem(idx, 'name', e.target.value)}
              placeholder="Item Name"
              className="font-bold text-sm uppercase tracking-wide border-b-2 border-jts-red focus:outline-none focus:border-jts-crimson bg-transparent w-40"
              style={{ fontFamily: "'Oswald', sans-serif" }}
            />
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-medium text-gray-600">Available</span>
              <div
                onClick={() => updateItem(idx, 'available', !item.available)}
                className={`w-10 h-6 rounded-full flex items-center transition-colors ${item.available ? 'bg-green-500' : 'bg-gray-300'}`}
              >
                <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${item.available ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
            </label>
          </div>

          {/* Description */}
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">Description</label>
            <textarea
              value={item.description}
              onChange={e => updateItem(idx, 'description', e.target.value)}
              rows={2}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-jts-red resize-none transition"
            />
          </div>

          {/* Price & Category */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-gray-500">Base Price (₹)</label>
              <input
                type="number"
                min="0"
                value={item.basePrice ?? item.price}
                onChange={e => updateItem(idx, 'basePrice', parseFloat(e.target.value) || 0)}
                className="w-20 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-jts-red transition"
              />
              {item.price !== (item.basePrice ?? item.price) && (
                <span className="text-base font-black text-jts-red ml-2">Total: ₹{item.price}</span>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <label className="text-xs font-medium text-gray-500">Category</label>
              <select
                value={item.category || 'Lunch'}
                onChange={e => updateItem(idx, 'category', e.target.value)}
                className="text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-jts-red transition bg-white"
              >
                <option value="Lunch">Lunch</option>
                <option value="Choviar">Choviar</option>
              </select>
            </div>
          </div>
        </div>
        );
      })}

      <button onClick={addLunchItem} className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold rounded-xl transition text-sm border border-gray-300 border-dashed mb-1">
        + Add Another Lunch Item
      </button>

      {/* Choviar Menu Cards (Editable Description & Price, Auto-Populated from Choviar Details) */}
      {(() => {
        const choviarComboIndices = items
          .map((it, i) => (it.category === 'Choviar' && isChoviarComboName(it.name)) ? i : -1)
          .filter(i => i !== -1);
        const comboDefaults = computeChoviarComboDefaults(items);
        if (choviarComboIndices.length === 0) return null;
        return (
          <>
            <div className="flex items-center justify-between mt-2 px-1">
              <h3 className="text-sm font-bold text-gray-800">Choviar Menu Cards</h3>
              <span className="text-[11px] text-gray-500">Auto-populated from Choviar Details • Editable</span>
            </div>
            {choviarComboIndices.map((idx) => {
              const item = items[idx];
              const isFamily = String(item.name || '').trim() === 'Family Choviar';
              const def = isFamily ? comboDefaults.family : comboDefaults.regular;
              const isCustomized = comboDefaults.hasBase && (
                String(item.description || '').trim() !== def.description ||
                Number(item.price) !== def.price
              );
              return (
                <div key={idx} className="bg-white rounded-xl border border-amber-200 p-4 flex flex-col gap-3 relative shadow-sm">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <input
                      type="text"
                      value={item.name}
                      onChange={e => updateItem(idx, 'name', e.target.value)}
                      placeholder="Card Name"
                      className="font-bold text-sm uppercase tracking-wide border-b-2 border-jts-gold focus:outline-none focus:border-jts-red bg-transparent w-44 text-jts-navy"
                      style={{ fontFamily: "'Oswald', sans-serif" }}
                    />
                    <div className="flex items-center gap-3">
                      {comboDefaults.hasBase && (
                        <button
                          type="button"
                          onClick={() => resetChoviarComboToAuto(idx)}
                          className={`text-[11px] font-bold px-2 py-1 rounded-lg border transition ${
                            isCustomized
                              ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                              : 'bg-gray-50 text-gray-400 border-gray-200 hover:text-gray-600'
                          }`}
                          title="Reset description and price to auto-computed values from Choviar Details"
                        >
                          ↺ Auto
                        </button>
                      )}
                      <label className="flex items-center gap-2 cursor-pointer">
                        <span className="text-xs font-medium text-gray-600">Available</span>
                        <div
                          onClick={() => updateItem(idx, 'available', !item.available)}
                          className={`w-10 h-6 rounded-full flex items-center transition-colors ${item.available ? 'bg-green-500' : 'bg-gray-300'}`}
                        >
                          <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${item.available ? 'translate-x-5' : 'translate-x-0.5'}`} />
                        </div>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-gray-500 mb-1 block">Description</label>
                    <textarea
                      value={item.description || ''}
                      onChange={e => updateItem(idx, 'description', e.target.value)}
                      rows={2}
                      placeholder={def.description || 'Auto-populated from Choviar Details…'}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-jts-red resize-none transition"
                    />
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-medium text-gray-500">Price (₹)</label>
                      <input
                        type="number"
                        min="0"
                        value={item.price ?? 0}
                        onChange={e => updateItem(idx, 'price', parseFloat(e.target.value) || 0)}
                        className="w-24 text-sm font-bold border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-jts-red transition"
                      />
                      {comboDefaults.hasBase && Number(item.price) !== def.price && (
                        <span className="text-xs text-gray-400">(Auto: ₹{def.price})</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        );
      })()}

      {msg && (
        <div className={`rounded-xl px-4 py-3 text-sm font-medium ${msg.startsWith('✅') ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {msg}
        </div>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        className={`w-full py-3 rounded-xl font-bold text-white text-sm transition mb-3
          ${saving ? 'bg-red-300 cursor-not-allowed' : 'bg-jts-red hover:bg-jts-crimson shadow-md'}`}
      >
        {saving ? 'Saving…' : '💾 Save Menu Details (Keep Current Live Date)'}
      </button>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={() => handleMakeLive('today')}
          disabled={saving}
          className={`w-full py-3.5 px-3 rounded-xl font-black text-white text-xs sm:text-sm tracking-wide transition shadow-md flex items-center justify-center gap-1.5
            ${saving ? 'bg-amber-300 cursor-not-allowed' : 'bg-amber-600 hover:bg-amber-700'}`}
        >
          <span>🚀</span>
          <span>MAKE LIVE FOR TODAY ({todayLabel})</span>
        </button>

        <button
          onClick={() => handleMakeLive('tomorrow')}
          disabled={saving}
          className={`w-full py-3.5 px-3 rounded-xl font-black text-white text-xs sm:text-sm tracking-wide transition shadow-md flex items-center justify-center gap-1.5
            ${saving ? 'bg-green-300 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}
        >
          <span>🚀</span>
          <span>MAKE LIVE FOR TOMORROW ({tomorrowLabel})</span>
        </button>
      </div>

      {/* Menu History Modal (Last 1 Year + Date Selector + Search) */}
      {showHistoryModal && (() => {
        const q = historySearch.trim().toLowerCase();
        const filteredHistory = menuHistory.filter(h => {
          if (historyDateFilter && h.dateKey !== historyDateFilter) return false;
          if (!q) return true;
          const l = h.lunch || {};
          const cItems = h.choviar?.items || [];
          const haystack = [
            h.date,
            l.sabji, l.dal, l.rice, l.farsan, l.sweet, l.breadType,
            ...(l.items || []).map(i => i.name),
            ...cItems.map(i => i.name)
          ].filter(Boolean).join(' ').toLowerCase();
          return haystack.includes(q);
        });

        return (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setShowHistoryModal(false)}>
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="p-4 border-b border-gray-100 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-bold text-gray-900 text-base">📜 Menu History (Last 1 Year)</h3>
                  <p className="text-xs text-gray-500">Pick a date or search any dish to view &amp; load past menus with prices</p>
                </div>
                <button type="button" onClick={() => setShowHistoryModal(false)} className="p-2 hover:bg-gray-100 rounded-xl text-gray-500">✕</button>
              </div>

              {/* Date Selector + Dish Search */}
              <div className="p-4 border-b border-gray-100 bg-gray-50/70 space-y-2.5 shrink-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Select Date</label>
                    <input
                      type="date"
                      value={historyDateFilter}
                      onChange={e => setHistoryDateFilter(e.target.value)}
                      className="w-full px-3 py-1.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-jts-red"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Search Dish</label>
                    <input
                      type="text"
                      value={historySearch}
                      onChange={e => setHistorySearch(e.target.value)}
                      placeholder="e.g. Bhindi, Kadhi, Uttapam…"
                      className="w-full px-3 py-1.5 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-jts-red"
                    />
                  </div>
                </div>
                {(historyDateFilter || historySearch) && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Showing {filteredHistory.length} saved menu{filteredHistory.length === 1 ? '' : 's'}</span>
                    <button
                      type="button"
                      onClick={() => { setHistoryDateFilter(''); setHistorySearch(''); }}
                      className="text-jts-red font-bold hover:underline"
                    >
                      Clear Filters
                    </button>
                  </div>
                )}
              </div>

              {/* History List */}
              <div className="p-4 overflow-y-auto space-y-3 flex-1">
                {loadingHistory ? (
                  <p className="text-center text-sm text-gray-500 py-8 animate-pulse">Loading menu history…</p>
                ) : filteredHistory.length === 0 ? (
                  <div className="text-center py-10 text-gray-400">
                    <p className="text-3xl mb-2">📅</p>
                    <p className="text-sm font-semibold text-gray-600">
                      {historyDateFilter
                        ? `No saved menu found for ${formatInputToDate(historyDateFilter)}`
                        : 'No saved menu history yet'}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      Every time you Save or Make Live a menu, it will automatically be stored here.
                    </p>
                  </div>
                ) : (
                  filteredHistory.map((h) => {
                    const l = h.lunch || {};
                    const cItems = h.choviar?.items || [];
                    return (
                      <div key={h.dateKey} className="bg-gray-50 rounded-xl border border-gray-200 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2">
                          <span className="font-extrabold text-jts-navy text-sm">📅 {h.date}</span>
                          <button
                            type="button"
                            onClick={() => applyFullDayFromHistory(h)}
                            className="px-2.5 py-1 bg-jts-navy hover:opacity-90 text-white text-[11px] font-bold rounded-lg transition"
                          >
                            ⚡ Load Full Day
                          </button>
                        </div>

                        {/* Lunch Details */}
                        <div className="bg-white rounded-lg p-2.5 border border-gray-100 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-gray-700 uppercase">🍽️ Lunch</span>
                            <button
                              type="button"
                              onClick={() => { applyLunchFromHistory(h); setShowHistoryModal(false); }}
                              className="px-2 py-0.5 bg-red-50 hover:bg-red-100 text-jts-red border border-red-200 text-[11px] font-bold rounded-md transition"
                            >
                              Load Lunch
                            </button>
                          </div>
                          {l.lunchClosed === 'Yes' ? (
                            <p className="text-xs text-red-600 font-semibold">Closed</p>
                          ) : (
                            <>
                              <p className="text-xs text-gray-800 font-medium">
                                {[
                                  l.breadType || 'Roti',
                                  l.sabji && `Sabji: ${l.sabji}${l.sabjiPrice ? ` (+₹${l.sabjiPrice})` : ''}`,
                                  l.dal && `Dal: ${l.dal}`,
                                  l.rice && `Rice: ${l.rice}`,
                                  l.farsanAvailable === 'Yes' && l.farsan && `Farsan: ${l.farsan}${l.farsanPrice ? ` (₹${l.farsanPrice})` : ''}`,
                                  l.sweetAvailable === 'Yes' && l.sweet && `Sweet: ${l.sweet}${l.sweetPrice ? ` (₹${l.sweetPrice})` : ''}`
                                ].filter(Boolean).join(' • ')}
                              </p>
                              {(l.items || []).length > 0 && (
                                <p className="text-[11px] text-jts-red font-semibold">
                                  {(l.items || []).map(i => `${i.name}: ₹${i.price}`).join(' • ')}
                                </p>
                              )}
                            </>
                          )}
                        </div>

                        {/* Choviar Details */}
                        <div className="bg-white rounded-lg p-2.5 border border-gray-100 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-orange-800 uppercase">🌙 Choviar</span>
                            {cItems.length > 0 && (
                              <button
                                type="button"
                                onClick={() => { applyChoviarFromHistory(h); setShowHistoryModal(false); }}
                                className="px-2 py-0.5 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 text-[11px] font-bold rounded-md transition"
                              >
                                Load Choviar
                              </button>
                            )}
                          </div>
                          {h.choviar?.choviarClosed === 'Yes' ? (
                            <p className="text-xs text-red-600 font-semibold">Closed</p>
                          ) : cItems.length === 0 ? (
                            <p className="text-xs text-gray-400 italic">No Choviar items</p>
                          ) : (
                            <p className="text-xs text-gray-800">
                              {cItems.map(ci => `${ci.name}${ci.qty ? ` (${ci.qty})` : ''} – ₹${ci.price}`).join(' • ')}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── Tab 2: Orders ─────────────────────────────────────────────────────────────
function OrdersTab({ password, currentMetadata, currentMenu }) {
  const getDeliveryDate = () => {
    const d = new Date();
    if (d.getHours() >= 19) d.setDate(d.getDate() + 1);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - (offset * 60 * 1000));
    return local.toISOString().split('T')[0];
  };
  const defaultDate = getDeliveryDate();

  const [orders, setOrders]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const [filterDate, setFilterDate]   = useState(defaultDate);
  const [modalOrder, setModalOrder]   = useState(null);
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [assignments, setAssignments] = useState({});
  const [savingAssignments, setSavingAssignments] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [msg, setMsg] = useState('');
  const [collapsedSections, setCollapsedSections] = useState({
    'Lunch Orders': false,
    'Choviar Orders': false
  });
  const [imageExportData, setImageExportData] = useState(null);
  const [exportingGroup, setExportingGroup] = useState(null);
  const ORDERS_PER_IMAGE_PAGE = 10;

  const toggleSection = (title) => {
    setCollapsedSections(prev => ({ ...prev, [title]: !prev[title] }));
  };

  const convertDate  = (d) => { if (!d) return undefined; const [y, mo, dd] = d.split('-'); return `${dd}/${mo}/${y}`; };

  const fetchOrders = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = {};
      if (filterDate) params.date = convertDate(filterDate);
      const res = await getAdminOrders(params, password);
      const dataOrders = res.data.orders || [];
      setOrders(dataOrders);
      const initial = {};
      dataOrders.forEach(o => {
        initial[o.orderId] = { deliveryPerson: o.deliveryPerson || '', routeOrder: (o.routeOrder && o.routeOrder !== 9999) ? o.routeOrder : '' };
      });
      setAssignments(initial);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch orders.');
    } finally {
      setLoading(false);
    }
  }, [password, filterDate]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const handleCancelOrder = async (order) => {
    if (!order || !order.orderId) return;
    const customerName = order.name || order.customer?.name || order.customerName || 'this customer';
    const confirmed = window.confirm(
      `Cancel order #${order.orderId} for ${customerName} (₹${order.grandTotal}) on ${order.date || convertDate(filterDate)}?\n\nThis will remove the order from Orders, Kitchen, Delivery, and Billing.`
    );
    if (!confirmed) return;

    setCancellingOrderId(order.orderId);
    setMsg('');
    try {
      await updateAdminOrder(
        order.orderId,
        { status: 'CANCELLED', cancelledReason: 'Cancelled by Admin' },
        password
      );
      setOrders(prev => prev.map(o => o.orderId === order.orderId ? { ...o, status: 'CANCELLED' } : o));
      if (modalOrder && modalOrder.orderId === order.orderId) {
        setModalOrder(null);
      }
      setMsg(`✅ Order #${order.orderId} (${customerName}) cancelled.`);
      setTimeout(() => setMsg(''), 4000);
    } catch (err) {
      setMsg(`❌ ${err.response?.data?.error || 'Failed to cancel order.'}`);
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleUpdateAssignment = (orderId, field, value) => {
    setAssignments(prev => ({ ...prev, [orderId]: { ...prev[orderId], [field]: value } }));
  };

  const handleSaveAssignments = async (orderList) => {
    setSavingAssignments(true); setMsg('');
    try {
      const updates = orderList.map(o => ({
        orderId: o.orderId,
        deliveryPerson: assignments[o.orderId]?.deliveryPerson || '',
        routeOrder: assignments[o.orderId]?.routeOrder || ''
      }));
      await updateAdminDeliveryBatch(updates, password);
      setMsg('✅ Delivery assignments saved!');
      setTimeout(() => setMsg(''), 3000);
    } catch (err) {
      setMsg('❌ Failed to save assignments.');
    } finally {
      setSavingAssignments(false);
    }
  };

  const handleDownloadXlsx = (title, groupOrders) => {
    if (!groupOrders || groupOrders.length === 0) {
      alert(`No orders found in ${title} to export.`);
      return;
    }

    const targetDateStr = filterDate ? convertDate(filterDate) : 'All';
    const safeDateStr = (targetDateStr || 'orders').replace(/\//g, '-');
    const isLunch = title.toLowerCase().includes('lunch');
    const sheetName = isLunch ? 'Lunch Orders' : 'Choviar Orders';
    const fileName = `JTS_${isLunch ? 'Lunch' : 'Choviar'}_Orders_${safeDateStr}.xlsx`;

    const headers = [
      'Seq',
      'Order ID',
      'Customer Name',
      'Phone',
      'Amount (₹)',
      'Payment Method',
      'Payment Status',
      'Items',
      'Full Address',
      'Locality',
      'Pincode',
      'Zone',
      'Driver',
      'Special Instructions',
      'Order Type'
    ];

    const dataRows = groupOrders.map(order => {
      const assignedSeq = assignments[order.orderId]?.routeOrder;
      const seq = (assignedSeq && assignedSeq !== 9999) ? assignedSeq : (order.routeOrder && order.routeOrder !== 9999 ? order.routeOrder : '');
      const driver = assignments[order.orderId]?.deliveryPerson || order.deliveryPerson || 'Unassigned';
      const itemsText = order.itemsSummary || (order.items || []).map(i => `${i.name}×${i.quantity}`).join(', ');
      const paymentStatus = order.paymentReceived ? 'Received' : 'Pending';
      const zoneText = order.zone === 'outside' ? 'Outside Borivali' : 'Borivali';
      const orderType = order.isRecurring ? 'Recurring' : 'Daily';

      return [
        seq,
        order.orderId,
        order.name,
        order.phone || '',
        order.grandTotal,
        order.paymentMethod || 'Cash',
        paymentStatus,
        itemsText,
        order.address || '',
        order.locality || '',
        order.pincode || '',
        zoneText,
        driver,
        order.instructions || '',
        orderType
      ];
    });

    const totalAmount = groupOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const totalRow = [
      'Total',
      `${groupOrders.length} orders`,
      '',
      '',
      totalAmount,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      ''
    ];

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows, totalRow]);
    ws['!cols'] = [
      { wch: 6 },  // Seq
      { wch: 12 }, // Order ID
      { wch: 22 }, // Customer Name
      { wch: 14 }, // Phone
      { wch: 12 }, // Amount
      { wch: 15 }, // Payment Method
      { wch: 15 }, // Payment Status
      { wch: 32 }, // Items
      { wch: 45 }, // Full Address
      { wch: 18 }, // Locality
      { wch: 10 }, // Pincode
      { wch: 16 }, // Zone
      { wch: 15 }, // Driver
      { wch: 25 }, // Special Instructions
      { wch: 12 }  // Order Type
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, fileName);
  };

  const handleDownloadImages = async (title, groupOrders) => {
    if (!groupOrders || groupOrders.length === 0) {
      alert(`No orders found in ${title} to export.`);
      return;
    }

    setExportingGroup(title);
    const targetDateStr = filterDate ? convertDate(filterDate) : 'All';
    const totalPages = Math.max(1, Math.ceil(groupOrders.length / ORDERS_PER_IMAGE_PAGE));

    setImageExportData({
      title,
      orders: groupOrders,
      dateStr: targetDateStr,
      totalPages
    });

    setTimeout(async () => {
      try {
        const nodes = document.querySelectorAll('.orders-capture-node');
        if (!nodes || nodes.length === 0) {
          throw new Error('Could not locate render nodes for image generation.');
        }

        const safeDateStr = (targetDateStr || 'orders').replace(/\//g, '-');
        const isLunch = title.toLowerCase().includes('lunch');
        const baseName = `JTS_${isLunch ? 'Lunch' : 'Choviar'}_Orders_${safeDateStr}`;
        const files = [];

        for (let i = 0; i < nodes.length; i++) {
          const blob = await toBlob(nodes[i], { backgroundColor: '#ffffff', pixelRatio: 2 });
          if (!blob) throw new Error(`Failed to render image for Part ${i + 1}`);
          const fileName = totalPages > 1 ? `${baseName}_Part${i + 1}.png` : `${baseName}.png`;
          files.push(new File([blob], fileName, { type: 'image/png' }));
        }

        const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        if (isMobile && navigator.share && navigator.canShare && navigator.canShare({ files })) {
          await navigator.share({
            files,
            title: `${title} - ${targetDateStr}`,
            text: `${title} (${targetDateStr}) - ${groupOrders.length} orders across ${totalPages} image(s)`
          });
        } else {
          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            const url = URL.createObjectURL(f);
            const a = document.createElement('a');
            a.href = url;
            a.download = f.name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            if (i < files.length - 1) {
              await new Promise(res => setTimeout(res, 400));
            }
          }
        }

        setMsg(`✅ Downloaded ${files.length} image(s) for ${title}!`);
        setTimeout(() => setMsg(''), 4000);
      } catch (err) {
        console.error('Image export failed:', err);
        alert('Failed to generate image(s): ' + (err.message || 'Unknown error'));
      } finally {
        setImageExportData(null);
        setExportingGroup(null);
      }
    }, 200);
  };

  const activeOrdersList = orders.filter(o => o.status !== 'CANCELLED');
  const bulkOrders = activeOrdersList.filter(o => o.isBulk || o.category === 'Bulk Food');
  const regularOrders = activeOrdersList.filter(o => !o.isBulk && o.category !== 'Bulk Food');
  const lunchOrders = regularOrders.filter(o => (o.items || []).some(i => i.category !== 'Choviar'));
  const choviarOrders = regularOrders.filter(o => (o.items || []).length > 0 && (o.items || []).every(i => i.category === 'Choviar'));

  const lunchRevenue   = lunchOrders.reduce((s, o) => s + (Number(o.grandTotal) || 0), 0);
  const choviarRevenue = choviarOrders.reduce((s, o) => s + (Number(o.grandTotal) || 0), 0);
  const bulkRevenue    = bulkOrders.reduce((s, o) => s + (Number(o.grandTotal) || 0), 0);
  const totalRevenue   = lunchRevenue + choviarRevenue + bulkRevenue;

  return (
    <div className="flex flex-col gap-4">
      {modalOrder && (
        <OrderModal
          order={modalOrder}
          onClose={() => setModalOrder(null)}
          onCancelOrder={handleCancelOrder}
          cancelling={cancellingOrderId === modalOrder.orderId}
        />
      )}

      {showNewOrderModal && (
        <AdminNewOrderModal
          password={password}
          currentMetadata={currentMetadata}
          currentMenu={currentMenu}
          onClose={() => setShowNewOrderModal(false)}
          onOrderCreated={(orderDate) => {
            setShowNewOrderModal(false);
            setMsg('✅ Order placed successfully!');
            setTimeout(() => setMsg(''), 4000);
            if (orderDate) {
              setFilterDate(orderDate);
            } else {
              fetchOrders();
            }
          }}
        />
      )}

      {/* Action Button: Post-Cutoff Order Placement */}
      <div className="print-hide">
        <button
          type="button"
          onClick={() => setShowNewOrderModal(true)}
          className="w-full py-3 px-4 bg-jts-red hover:bg-jts-crimson text-white rounded-xl font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition active:scale-98"
        >
          <span>➕ Place Order (Post-Cutoff)</span>
        </button>
      </div>

      {/* Delivery Date & Refresh */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 flex flex-col gap-3 print-hide">
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">Delivery Date</label>
          <input
            type="date"
            value={filterDate}
            onChange={e => setFilterDate(e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-jts-red transition"
          />
        </div>
        <button
          type="button"
          onClick={fetchOrders}
          disabled={loading}
          className={`w-full py-3 rounded-xl font-bold text-sm text-white transition
            ${loading ? 'bg-red-300 cursor-not-allowed' : 'bg-jts-red hover:bg-jts-crimson'}`}
        >
          {loading ? 'Loading…' : '🔄 Refresh Order Details'}
        </button>
      </div>

      {msg && (
        <div className={`rounded-xl px-4 py-3 text-sm font-medium ${msg.startsWith('✅') ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {msg}
        </div>
      )}

      {/* Error */}
      {error && <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</div>}

      {/* Orders list */}
      {loading && (
        <div className="flex justify-center py-8">
          <div className="w-8 h-8 border-4 border-red-200 border-t-jts-red rounded-full animate-spin" />
        </div>
      )}

      {!loading && activeOrdersList.length === 0 && !error && (
        <div className="text-center py-12 text-gray-400">
          <p className="text-3xl mb-2">📋</p>
          <p className="font-medium">No orders found</p>
        </div>
      )}

      {!loading && activeOrdersList.length > 0 && (() => {
        const sortByRoute = (a, b) => {
          const rA = parseInt(a.routeOrder, 10) || 9999;
          const rB = parseInt(b.routeOrder, 10) || 9999;
          if (rA !== rB) return rA - rB;
          // At equal sequence, show outside orders first
          const aOut = a.zone === 'outside' ? 0 : 1;
          const bOut = b.zone === 'outside' ? 0 : 1;
          return aOut - bOut;
        };

        // Sort each group: outside orders first (among those with no seq), then by routeOrder
        const sortGroupWithOutsideFirst = (list) => {
          const assigned = list.filter(o => o.routeOrder && o.routeOrder !== 9999);
          const unassigned = list.filter(o => !o.routeOrder || o.routeOrder === 9999);
          const outsideUnassigned = unassigned.filter(o => o.zone === 'outside');
          const borivaliUnassigned = unassigned.filter(o => o.zone !== 'outside');
          return [...assigned.sort(sortByRoute), ...outsideUnassigned, ...borivaliUnassigned];
        };

        const sortedLunch = sortGroupWithOutsideFirst(lunchOrders);
        const sortedChoviar = sortGroupWithOutsideFirst(choviarOrders);

        const renderGroup = (title, groupOrders) => {
          if (groupOrders.length === 0) return null;
          const isCollapsed = collapsedSections[title] || false;

          // Detect potential duplicates: multiple orders in the same meal group with same mobile number & same address
          const getDupKey = (o) => {
            const p = String(o.phone || '').replace(/\D/g, '');
            const a = String(o.address || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return p && a ? `${p}|${a}` : '';
          };
          const dupCounts = {};
          groupOrders.forEach(o => {
            const key = getDupKey(o);
            if (key) dupCounts[key] = (dupCounts[key] || 0) + 1;
          });
          const duplicateOrdersCount = groupOrders.filter(o => {
            const key = getDupKey(o);
            return key && dupCounts[key] > 1;
          }).length;

          return (
            <div className="flex flex-col gap-3 mt-4">
              <div 
                className="flex items-center justify-between cursor-pointer p-3 bg-white hover:bg-gray-50 rounded-xl transition select-none border border-gray-200 shadow-sm border-l-4 border-l-jts-red"
                onClick={() => toggleSection(title)}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-gray-800 text-lg uppercase tracking-wide">{title} ({groupOrders.length})</h3>
                  {duplicateOrdersCount > 0 && (
                    <span className="text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                      ⚠️ {duplicateOrdersCount} Possible Duplicate{duplicateOrdersCount > 1 ? 's' : ''}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                    {isCollapsed ? 'Show' : 'Hide'}
                  </span>
                  <span className="text-sm font-bold text-gray-400">{isCollapsed ? '▼' : '▲'}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap" onClick={e => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => handleDownloadXlsx(title, groupOrders)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-lg transition shadow-sm flex items-center gap-1.5"
                    title={`Download ${title} as XLSX spreadsheet`}
                  >
                    <span>📊 Download XLSX</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadImages(title, groupOrders)}
                    disabled={exportingGroup === title}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-lg transition shadow-sm flex items-center gap-1.5 disabled:bg-blue-300 disabled:cursor-not-allowed"
                    title={`Download ${title} as Image(s)`}
                  >
                    <span>{exportingGroup === title ? '⏳ Generating...' : '🖼️ Download Image'}</span>
                  </button>
                  {!isCollapsed && (
                    <button
                      type="button"
                      onClick={() => handleSaveAssignments(groupOrders)}
                      disabled={savingAssignments}
                      className={`px-3 py-1.5 text-white text-xs font-bold rounded-lg transition ${savingAssignments ? 'bg-red-300 cursor-not-allowed' : 'bg-jts-red hover:bg-jts-crimson shadow-sm'}`}
                    >
                      {savingAssignments ? 'Saving...' : '💾 Save'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleSection(title)}
                    className="p-1.5 text-gray-500 hover:text-gray-800 rounded-lg hover:bg-gray-100 transition"
                    title={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}
                  >
                    <span className="text-sm font-bold">{isCollapsed ? '▼' : '▲'}</span>
                  </button>
                </div>
              </div>
              {!isCollapsed && duplicateOrdersCount > 0 && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2">
                  <span className="text-base shrink-0">⚠️</span>
                  <span>
                    Multiple orders detected from the same mobile number &amp; address (highlighted below). Please verify before preparing and cancel if duplicate.
                  </span>
                </div>
              )}
              {!isCollapsed && (
                <div className="overflow-x-auto bg-white rounded-xl border border-gray-300 shadow-sm">
                  <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-gray-100 border-b border-gray-300 text-gray-800 text-xs uppercase tracking-wider">
                    <tr>
                      <th className="border-r border-gray-300 px-2 py-2 text-center w-16">Seq</th>
                      <th className="border-r border-gray-300 px-3 py-2">Name</th>
                      <th className="border-r border-gray-300 px-2 py-2 text-center w-28">Driver</th>
                      <th className="border-r border-gray-300 px-3 py-2">Address</th>
                      <th className="border-r border-gray-300 px-2 py-2 text-center w-16">Amt</th>
                      <th className="px-2 py-2 text-center w-16">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupOrders.map(order => {
                      const dupKey = getDupKey(order);
                      const isPossibleDuplicate = !!(dupKey && dupCounts[dupKey] > 1);
                      return (
                      <tr
                        key={order.orderId}
                        className={`border-b border-gray-300 transition ${
                          isPossibleDuplicate
                            ? 'bg-amber-50 hover:bg-amber-100/80 border-l-4 border-l-amber-500'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <td className="border-r border-gray-300 px-1 py-1 text-center align-middle">
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={assignments[order.orderId]?.routeOrder || ''}
                            onChange={e => handleUpdateAssignment(order.orderId, 'routeOrder', e.target.value.replace(/\D/g, ''))}
                            className="w-12 px-1 py-1 text-center border border-gray-300 focus:outline-none focus:border-jts-red font-semibold text-sm rounded-none"
                          />
                        </td>
                        <td className="border-r border-gray-300 px-2 py-1 align-middle">
                          <div className="flex items-center justify-between gap-2">
                            <div className="cursor-pointer min-w-0" onClick={() => setModalOrder(order)}>
                              <div className="font-bold text-gray-900 flex items-center gap-1.5 flex-wrap">
                                <span>{order.name}</span>
                                {isPossibleDuplicate && (
                                  <span
                                    title="Multiple orders found from the same mobile number & address"
                                    className="text-[9px] bg-amber-200 text-amber-950 px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider border border-amber-400"
                                  >
                                    ⚠️ Duplicate?
                                  </span>
                                )}
                                {order.zone === 'outside' && <span className="text-[9px] bg-amber-100 text-amber-800 px-1 py-0.5 rounded font-bold uppercase tracking-widest border border-amber-200">Out</span>}
                                {order.isRecurring && <span className="text-[9px] bg-purple-100 text-purple-800 px-1 py-0.5 rounded font-bold uppercase border border-purple-200">R</span>}
                              </div>
                              <div className="text-xs text-gray-500">{order.phone}</div>
                            </div>
                            {order.phone && (
                              <a
                                href={getCustomerWhatsAppLink(order.phone)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={e => e.stopPropagation()}
                                title={`Chat with ${order.name} on WhatsApp`}
                                className="p-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center justify-center transition shadow-sm shrink-0"
                              >
                                <WhatsAppIcon className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="border-r border-gray-300 px-1 py-1 text-center align-middle">
                          <div className="flex flex-col gap-1 pl-1">
                            {['Dabbawala', 'Sagar'].map(driver => (
                              <label key={driver} className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="radio"
                                  name={`driver-${order.orderId}`}
                                  value={driver}
                                  checked={assignments[order.orderId]?.deliveryPerson === driver}
                                  onChange={() => handleUpdateAssignment(order.orderId, 'deliveryPerson', driver)}
                                  className="text-jts-red focus:ring-jts-red w-3 h-3"
                                />
                                <span className="text-[10px] font-medium text-gray-700 leading-none">{driver}</span>
                              </label>
                            ))}
                          </div>
                        </td>
                        <td className="border-r border-gray-300 px-2 py-1 align-middle text-xs text-gray-700 leading-snug break-words">
                          {order.address}
                          {order.instructions && (
                            <div className="mt-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded inline-block">
                              📝 {order.instructions}
                            </div>
                          )}
                        </td>
                        <td className="border-r border-gray-300 px-2 py-1 text-center align-middle font-bold text-gray-800">
                          {order.grandTotal}
                        </td>
                        <td className="px-1.5 py-1 text-center align-middle">
                          <button
                            type="button"
                            disabled={cancellingOrderId === order.orderId}
                            onClick={() => handleCancelOrder(order)}
                            title={`Cancel order #${order.orderId}`}
                            className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md text-[11px] font-bold transition disabled:opacity-50 whitespace-nowrap"
                          >
                            {cancellingOrderId === order.orderId ? '…' : 'Cancel'}
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          );
        };

        return (
          <div className="flex flex-col gap-4">
            {bulkOrders.length > 0 && (
              <div className="bg-white rounded-xl border border-amber-200 overflow-hidden shadow-sm mt-4">
                <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white px-4 py-2.5 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🍲</span>
                    <h3 className="font-bold text-sm tracking-wide">BULK FOOD ORDERS ({bulkOrders.length})</h3>
                  </div>
                  <span className="text-xs bg-white/20 font-bold px-2.5 py-0.5 rounded-full">
                    Total: ₹{bulkOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="divide-y divide-gray-100 p-2">
                  {bulkOrders.map(order => (
                    <div key={order.orderId} className="p-3 hover:bg-amber-50/40 transition rounded-lg">
                      <div className="flex justify-between items-start gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-gray-900 text-sm">{order.name || order.customer?.name || order.customerName}</span>
                            <span className="text-xs font-mono text-gray-500">#{order.orderId}</span>
                            {order.quoteId && <span className="text-[10px] font-mono bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-bold">Quote #{order.quoteId}</span>}
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${order.paymentReceived ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-800'}`}>
                              {order.paymentReceived ? 'Paid' : 'Payment Pending'}
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 mt-0.5">📞 {order.phone || order.customer?.phone}</p>
                          {(order.address || order.customer?.address) && (
                            <p className="text-xs text-gray-700 mt-1">
                              📍 {order.address || order.customer?.address}
                            </p>
                          )}
                          {order.persons && order.ratePerPerson !== undefined ? (
                            <div className="mt-1.5 space-y-1">
                              <span className="text-xs text-amber-950 font-bold bg-amber-100 inline-block px-2 py-0.5 rounded border border-amber-300">
                                👥 {order.persons} persons × ₹{Number(order.ratePerPerson).toLocaleString('en-IN')}/person
                              </span>
                              <p className="text-xs text-amber-900 font-medium bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                🍽️ {(order.bulkMenuItems || (order.items || []).map(i => i.name || i.item)).join(', ')}
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs text-amber-900 font-semibold mt-1.5 bg-amber-50 inline-block px-2 py-1 rounded border border-amber-200">
                              📦 {order.itemsSummary || (order.items || []).map(i => `${i.item || i.name} x${i.quantity}`).join(', ')}
                            </p>
                          )}
                          {order.notes && (
                            <p className="text-xs text-gray-500 italic mt-1">Note: {order.notes}</p>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0 flex flex-col items-end gap-1.5">
                          <div>
                            <span className="text-lg font-black text-jts-red">₹{order.grandTotal}</span>
                            <p className="text-xs text-gray-400 mt-0.5">{order.paymentMode || 'Cash'}</p>
                          </div>
                          <button
                            type="button"
                            disabled={cancellingOrderId === order.orderId}
                            onClick={() => handleCancelOrder(order)}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md text-[11px] font-bold transition disabled:opacity-50"
                          >
                            {cancellingOrderId === order.orderId ? 'Cancelling…' : 'Cancel Order'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {renderGroup('Lunch Orders', sortedLunch)}
            {renderGroup('Choviar Orders', sortedChoviar)}
          </div>
        );
      })()}

      {/* Revenue Summary at Bottom */}
      {!loading && filterDate && (
        <div className="bg-gradient-to-br from-jts-navy to-gray-900 rounded-2xl p-4 text-white shadow-lg mt-2 print-hide">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-300">
              Revenue Summary
            </h3>
            <span className="text-xs font-bold bg-white/10 text-jts-gold px-2.5 py-0.5 rounded-full">
              📅 {convertDate(filterDate)}
            </span>
          </div>
          <div className="flex items-baseline justify-between mb-4">
            <span className="text-xs text-gray-300 font-medium">Total Revenue</span>
            <span className="text-2xl font-black text-jts-gold">
              ₹{totalRevenue.toLocaleString('en-IN')}
            </span>
          </div>
          <div className={`grid ${bulkOrders.length > 0 ? 'grid-cols-3' : 'grid-cols-2'} gap-3`}>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-gray-300 font-medium">🍽️ Lunch</p>
              <p className="text-lg font-black text-white mt-0.5">₹{lunchRevenue.toLocaleString('en-IN')}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{lunchOrders.length} {lunchOrders.length === 1 ? 'order' : 'orders'}</p>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-gray-300 font-medium">🌙 Choviar</p>
              <p className="text-lg font-black text-white mt-0.5">₹{choviarRevenue.toLocaleString('en-IN')}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{choviarOrders.length} {choviarOrders.length === 1 ? 'order' : 'orders'}</p>
            </div>
            {bulkOrders.length > 0 && (
              <div className="bg-white/10 rounded-xl p-3">
                <p className="text-[11px] text-gray-300 font-medium">🍲 Bulk Food</p>
                <p className="text-lg font-black text-white mt-0.5">₹{bulkRevenue.toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-gray-400 mt-0.5">{bulkOrders.length} {bulkOrders.length === 1 ? 'order' : 'orders'}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hidden Orders Template for Image Capturing */}
      {imageExportData && (
        <div className="absolute top-[-9999px] left-[-9999px]" aria-hidden="true">
          {Array.from({ length: imageExportData.totalPages }).map((_, pageIdx) => {
            const pageOrders = imageExportData.orders.slice(
              pageIdx * ORDERS_PER_IMAGE_PAGE,
              (pageIdx + 1) * ORDERS_PER_IMAGE_PAGE
            );
            const isLastPage = pageIdx === imageExportData.totalPages - 1;
            const startNum = pageIdx * ORDERS_PER_IMAGE_PAGE + 1;
            const endNum = pageIdx * ORDERS_PER_IMAGE_PAGE + pageOrders.length;
            const pageTotalAmt = pageOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);

            return (
              <div
                key={pageIdx}
                className="orders-capture-node bg-white p-6 w-[780px] border border-gray-200 mb-8 font-sans text-gray-900"
                style={{ boxSizing: 'border-box' }}
              >
                {/* Header */}
                <div className="border-b-2 border-jts-red pb-3 mb-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2
                        className="text-2xl font-black text-gray-900 uppercase tracking-tight"
                        style={{ fontFamily: "'Oswald', sans-serif" }}
                      >
                        JAIN TIFFIN SERVICE
                      </h2>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-sm font-bold text-jts-red uppercase tracking-wide">
                          {imageExportData.title}
                        </span>
                        <span className="text-gray-300">•</span>
                        <span className="text-xs font-semibold text-gray-600">
                          📅 {imageExportData.dateStr}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="inline-block bg-gray-100 text-gray-800 text-xs font-bold px-2.5 py-1 rounded-md border border-gray-300">
                        Part {pageIdx + 1} of {imageExportData.totalPages}
                      </span>
                      <p className="text-[11px] text-gray-500 mt-1 font-medium">
                        Orders {startNum}–{endNum} of {imageExportData.orders.length}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table className="w-full text-left border-collapse border border-gray-300 text-xs">
                  <thead className="bg-gray-100 text-gray-800 font-bold uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="border border-gray-300 px-2 py-2 text-center w-12">Seq</th>
                      <th className="border border-gray-300 px-2 py-2 w-36">Customer</th>
                      <th className="border border-gray-300 px-2 py-2 w-44">Items</th>
                      <th className="border border-gray-300 px-2 py-2">Address</th>
                      <th className="border border-gray-300 px-2 py-2 text-center w-24">Driver</th>
                      <th className="border border-gray-300 px-2 py-2 text-center w-16">Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageOrders.map((order, oIdx) => {
                      const assignedSeq = assignments[order.orderId]?.routeOrder;
                      const seq = (assignedSeq && assignedSeq !== 9999) ? assignedSeq : (order.routeOrder && order.routeOrder !== 9999 ? order.routeOrder : '-');
                      const driver = assignments[order.orderId]?.deliveryPerson || order.deliveryPerson || '-';
                      const itemsText = order.itemsSummary || (order.items || []).map(i => `${i.name}×${i.quantity}`).join(', ');

                      return (
                        <tr
                          key={order.orderId || oIdx}
                          className={`border-b border-gray-300 ${oIdx % 2 === 1 ? 'bg-gray-50/70' : 'bg-white'}`}
                        >
                          <td className="border-r border-gray-300 px-1 py-2 text-center align-middle font-black text-sm text-jts-red">
                            {seq}
                          </td>
                          <td className="border-r border-gray-300 px-2 py-2 align-top">
                            <div className="font-bold text-gray-900 leading-snug">{order.name}</div>
                            <div className="text-[11px] text-gray-600 font-medium">{order.phone}</div>
                            <div className="flex items-center gap-1 mt-1 flex-wrap">
                              {order.zone === 'outside' && (
                                <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1 py-0.5 rounded border border-amber-300">
                                  OUTSIDE
                                </span>
                              )}
                              {order.isRecurring && (
                                <span className="text-[9px] bg-purple-100 text-purple-800 font-bold px-1 py-0.5 rounded border border-purple-300">
                                  RECURRING
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="border-r border-gray-300 px-2 py-2 align-top font-semibold text-gray-800 text-[11px] leading-snug">
                            {itemsText}
                          </td>
                          <td className="border-r border-gray-300 px-2 py-2 align-top text-[11px] text-gray-700 leading-snug break-words">
                            <div>{order.address}</div>
                            {order.instructions && (
                              <div className="mt-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded inline-block">
                                📝 {order.instructions}
                              </div>
                            )}
                          </td>
                          <td className="border-r border-gray-300 px-1 py-2 text-center align-middle font-bold text-[11px]">
                            {driver === 'Dabbawala' ? (
                              <span className="bg-blue-50 text-blue-800 border border-blue-200 px-1.5 py-0.5 rounded inline-block">
                                Dabbawala
                              </span>
                            ) : driver === 'Sagar' ? (
                              <span className="bg-green-50 text-green-800 border border-green-200 px-1.5 py-0.5 rounded inline-block">
                                Sagar
                              </span>
                            ) : (
                              <span className="text-gray-400 font-normal">-</span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-center align-middle">
                            <div className="font-black text-gray-900 text-sm">₹{order.grandTotal}</div>
                            {order.paymentReceived ? (
                              <span className="text-[9px] font-bold text-green-700 bg-green-50 px-1 py-0.5 rounded border border-green-200 inline-block mt-0.5">
                                Paid
                              </span>
                            ) : (
                              <span className="text-[9px] font-medium text-gray-500 inline-block mt-0.5">
                                Collect
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-gray-100 font-bold text-gray-800 text-[11px] border-t-2 border-gray-300">
                    <tr>
                      <td colSpan={5} className="border-r border-gray-300 px-3 py-2 text-right uppercase">
                        {isLastPage
                          ? `Total for ${imageExportData.title} (${imageExportData.orders.length} orders):`
                          : `Page ${pageIdx + 1} Subtotal (${pageOrders.length} orders):`}
                      </td>
                      <td className="px-2 py-2 text-center text-sm font-black text-jts-red">
                        ₹{isLastPage
                          ? imageExportData.orders.reduce((s, o) => s + (o.grandTotal || 0), 0)
                          : pageTotalAmt}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Footer */}
                <div className="flex items-center justify-between text-[10px] text-gray-400 mt-3 pt-2 border-t border-gray-200">
                  <span>Jain Tiffin Service • Daily Orders Sheet</span>
                  <span>
                    Generated: {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} • Page{' '}
                    {pageIdx + 1} of {imageExportData.totalPages}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Tab 3: Send to Kitchen ────────────────────────────────────────────────────
function KitchenTab({ password, currentMetadata, currentMenu }) {
  const getDeliveryDate = () => {
    const d = new Date();
    if (d.getHours() >= 19) d.setDate(d.getDate() + 1);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - (offset * 60 * 1000));
    return local.toISOString().split('T')[0];
  };
  const defaultDate = getDeliveryDate();

  const [kitchenDate, setKitchenDate] = useState(defaultDate);
  const [summary, setSummary]         = useState(null);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [copied, setCopied]           = useState(false);
  const [printMode, setPrintMode]     = useState(null); // 'lunch' | 'choviar' | null
  const [collapsedSections, setCollapsedSections] = useState({
    lunch: false,
    choviar: false
  });

  const toggleSection = (section) => {
    setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  useEffect(() => {
    if (!printMode) return;
    const handleAfterPrint = () => {
      setPrintMode(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);

    const timer = setTimeout(() => {
      window.print();
      setTimeout(() => setPrintMode(null), 500);
    }, 50);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printMode]);

  const convertDate = (d) => {
    if (!d) return '';
    const [y, mo, dd] = d.split('-');
    return `${dd}/${mo}/${y}`;
  };

  const fetchSummary = async (dateStr) => {
    setLoading(true); setError(''); setSummary(null);
    try {
      const res = await getKitchenSummary(convertDate(dateStr), password);
      setSummary(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch kitchen summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (kitchenDate && password) {
      fetchSummary(kitchenDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitchenDate, password]);

  const buildKitchenText = () => {
    if (!summary) return '';
    const bread = summary.breadType || summary.metadata?.breadType || currentMetadata?.breadType || 'Roti';
    const total = summary.grandTotals?.[bread] ??
      Object.entries(summary.packetSummary?.Bread || {}).reduce((sum, [size, count]) => sum + (Number(size) * Number(count)), 0);

    const lines = [`🍱 Kitchen Order Summary – ${convertDate(kitchenDate)}`, ''];
    lines.push(`Total ${bread}: ${total || 0}`);
    if (summary.grandTotals?.Thepla > 0) {
      lines.push(`Total Thepla: ${summary.grandTotals.Thepla}`);
    }
    lines.push(`Total Sabji: ${summary.grandTotals?.Sabji || 0}`);
    lines.push(`Total Dal: ${summary.grandTotals?.Dal || 0}`);
    lines.push(`Total Rice: ${summary.grandTotals?.Rice || 0}`);
    lines.push(`Total Sweet: ${summary.grandTotals?.Sweet || 0}`);
    lines.push(`Total Farsan: ${summary.grandTotals?.Farsan || 0}`);
    lines.push('');
    lines.push(`Total Lunch Tiffins: ${summary.orderCount || 0}`);

    if (summary.choviarGrandTotals && Object.keys(summary.choviarGrandTotals).length > 0) {
      lines.push('');
      lines.push(`🌙 Choviar Order Summary`);
      for (const [item, qty] of Object.entries(summary.choviarGrandTotals)) {
        if (qty > 0) lines.push(`Total ${item}: ${qty}`);
      }
      lines.push('');
      lines.push(`Total Choviar Orders: ${summary.choviarOrderCount || 0}`);
    }

    return lines.join('\n');
  };

  const handleCopy = () => {
    const text = buildKitchenText();
    navigator.clipboard.writeText(text).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 2500); },
      () => {
        const encoded = encodeURIComponent(text);
        window.open(`https://wa.me/?text=${encoded}`, '_blank');
      }
    );
  };

  const breadType = summary?.breadType || summary?.metadata?.breadType || currentMetadata?.breadType || 'Roti';
  const sabjiName = (summary?.metadata?.sabji || currentMetadata?.sabji || '').trim();
  const dalName = (summary?.metadata?.dal || currentMetadata?.dal || '').trim();
  const riceName = (summary?.metadata?.rice || currentMetadata?.rice || '').trim();
  const sweetName = (summary?.metadata?.sweet || currentMetadata?.sweet || '').trim();
  const farsanName = (summary?.metadata?.farsan || currentMetadata?.farsan || '').trim();
  const breadGrandTotal = summary?.grandTotals?.[breadType] ??
    Object.entries(summary?.packetSummary?.Bread || {}).reduce((sum, [size, count]) => sum + (Number(size) * Number(count)), 0);

  const isChoviarCombo = (name) => {
    const n = (name || '').trim().toLowerCase();
    return n === 'full choviar' || n === 'choviar' || n === 'choviar special' || n === 'family choviar';
  };

  const choviarQtyItemName = summary?.choviarQtyItemName || 
    (currentMenu || []).find(m => m.category === 'Choviar' && !isChoviarCombo(m.name) && m.qty && Number(m.qty) > 0)?.name?.trim() ||
    (currentMenu || []).find(m => m.category === 'Choviar' && m.qty && Number(m.qty) > 0)?.name?.trim();

  const choviarQtyGrandTotal = choviarQtyItemName && (
    summary?.choviarGrandTotals?.[choviarQtyItemName] ??
    Object.entries(summary?.choviarPacketSummary || {}).reduce((sum, [size, count]) => sum + (Number(size) * Number(count)), 0)
  );

  const choviarItemNames = Object.keys(summary?.choviarGrandTotals || {}).sort((a, b) => {
    if (a === choviarQtyItemName) return -1;
    if (b === choviarQtyItemName) return 1;
    return 0;
  });

  const sortedChoviarOrders = [...(summary?.choviarKitchenOrders || [])].sort((a, b) => {
    if ((a.serialNumber || 0) !== (b.serialNumber || 0)) {
      return (a.serialNumber || 0) - (b.serialNumber || 0);
    }
    if (choviarQtyItemName) {
      return (a[choviarQtyItemName] || 0) - (b[choviarQtyItemName] || 0);
    }
    return 0;
  });

  const outsideLunchOrders = (summary?.outsideOrders?.length > 0)
    ? summary.outsideOrders
    : (summary?.kitchenOrders || []).filter(o => o.zone === 'outside');

  const handleDownloadLunchXls = () => {
    if (!summary?.kitchenOrders || summary.kitchenOrders.length === 0) {
      alert('No lunch orders to export for this date.');
      return;
    }

    const gt = summary.grandTotals || {};
    const cols = [
      { key: 'sr', label: 'SR' },
      { key: 'name', label: 'Name' },
      { key: 'locality', label: 'Locality' },
      ...(gt.Tiffins > 0 ? [{ key: 'Tiffins', label: 'Tiffins' }] : []),
      { key: 'bread', label: breadType },
      ...(gt.Thepla > 0 ? [{ key: 'Thepla', label: 'Thepla' }] : []),
      { key: 'Sabji', label: 'Sabji' },
      { key: 'Dal', label: 'Dal' },
      { key: 'Rice', label: 'Rice' },
      ...(gt.Namkeen > 0 ? [{ key: 'Namkeen', label: 'Namkeen' }] : []),
      ...(gt.Salad > 0 ? [{ key: 'Salad', label: 'Salad' }] : []),
      ...(gt.Sweet > 0 ? [{ key: 'Sweet', label: 'Sweet' }] : []),
      ...(gt.Farsan > 0 ? [{ key: 'Farsan', label: 'Farsan' }] : [])
    ];

    const headers = cols.map(c => c.label);
    const dataRows = summary.kitchenOrders.map(order => cols.map(c => {
      switch (c.key) {
        case 'sr': return order.serialNumber || '';
        case 'name': return order.name || '';
        case 'locality': return order.locality || '';
        case 'Tiffins': return order.Tiffins || '';
        case 'bread': return order[breadType] || order.Bread || order.RotiStr || order.Roti || order.Paratha || order.Puri || '';
        case 'Thepla': return order.Thepla || '';
        case 'Sabji': return order.SabjiStr || order.Sabji || '';
        case 'Dal': return order.DalStr || order.Dal || '';
        case 'Rice': return order.RiceStr || order.Rice || '';
        case 'Namkeen': return order.Namkeen || '';
        case 'Salad': return order.Salad || '';
        case 'Sweet': return order.Sweet || '';
        case 'Farsan': return order.Farsan || '';
        default: return '';
      }
    }));

    const totalRow = cols.map(c => {
      switch (c.key) {
        case 'sr': return 'TOTAL';
        case 'name': return `${summary.orderCount} orders`;
        case 'locality': return '';
        case 'Tiffins': return gt.Tiffins || 0;
        case 'bread': return breadGrandTotal || 0;
        case 'Thepla': return gt.Thepla || 0;
        case 'Sabji': return gt.Sabji ?? 0;
        case 'Dal': return gt.Dal ?? 0;
        case 'Rice': return gt.Rice ?? 0;
        case 'Namkeen': return gt.Namkeen || 0;
        case 'Salad': return gt.Salad || 0;
        case 'Sweet': return gt.Sweet || 0;
        case 'Farsan': return gt.Farsan || 0;
        default: return '';
      }
    });

    const formattedDate = convertDate(kitchenDate) || '';
    const menuParts = [
      breadType,
      sabjiName && `Sabji: ${sabjiName}`,
      dalName && `Dal: ${dalName}`,
      riceName && `Rice: ${riceName}`,
      sweetName && `Sweet: ${sweetName}`,
      farsanName && `Farsan: ${farsanName}`
    ].filter(Boolean);

    const titleRow = ['Jain Tiffin Services — Kitchen Packing List'];
    const metaRow = [`Date: ${formattedDate}  |  Meal: Lunch  |  Total Orders: ${summary.orderCount}`];
    const headerBlock = menuParts.length > 0
      ? [titleRow, metaRow, [`Menu: ${menuParts.join(' | ')}`], []]
      : [titleRow, metaRow, []];

    const tableRows = [headers, ...dataRows, headers, totalRow];
    const allRows = [...headerBlock, ...tableRows];
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    const lastCol = Math.max(0, cols.length - 1);
    ws['!merges'] = headerBlock
      .map((_, rIdx) => (rIdx < headerBlock.length - 1 ? { s: { r: rIdx, c: 0 }, e: { r: rIdx, c: lastCol } } : null))
      .filter(Boolean);
    ws['!cols'] = cols.map((c, colIdx) => {
      const maxLen = tableRows.reduce((max, row) => Math.max(max, String(row[colIdx] ?? '').length), c.label.length);
      return { wch: Math.max(5, maxLen + 2) };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kitchen Lunch');
    const safeDate = (formattedDate || 'lunch').replace(/\//g, '-');
    XLSX.writeFile(wb, `JTS_Kitchen_Lunch_${safeDate}.xlsx`);
  };

  const handleDownloadChoviarXls = () => {
    if (!sortedChoviarOrders || sortedChoviarOrders.length === 0) {
      alert('No choviar orders to export for this date.');
      return;
    }

    const cols = [
      { key: 'sr', label: 'SR' },
      { key: 'name', label: 'Name' },
      { key: 'locality', label: 'Locality' },
      ...choviarItemNames.map(item => ({ key: item, label: item }))
    ];

    const headers = cols.map(c => c.label);
    const dataRows = sortedChoviarOrders.map(order => cols.map(c => {
      if (c.key === 'sr') return order.serialNumber || '';
      if (c.key === 'name') return order.name || '';
      if (c.key === 'locality') return order.locality || '';
      return order[c.key] || '';
    }));

    const totalRow = cols.map(c => {
      if (c.key === 'sr') return 'TOTAL';
      if (c.key === 'name') return `${summary.choviarOrderCount} orders`;
      if (c.key === 'locality') return '';
      return summary.choviarGrandTotals?.[c.key] || 0;
    });

    const formattedDate = convertDate(kitchenDate) || '';
    const titleRow = ['Jain Tiffin Services — Kitchen Packing List'];
    const metaRow = [`Date: ${formattedDate}  |  Meal: Choviar  |  Total Orders: ${summary.choviarOrderCount}`];
    const headerBlock = choviarItemNames.length > 0
      ? [titleRow, metaRow, [`Menu: ${choviarItemNames.join(', ')}`], []]
      : [titleRow, metaRow, []];

    const tableRows = [headers, ...dataRows, headers, totalRow];
    const allRows = [...headerBlock, ...tableRows];
    const ws = XLSX.utils.aoa_to_sheet(allRows);
    const lastCol = Math.max(0, cols.length - 1);
    ws['!merges'] = headerBlock
      .map((_, rIdx) => (rIdx < headerBlock.length - 1 ? { s: { r: rIdx, c: 0 }, e: { r: rIdx, c: lastCol } } : null))
      .filter(Boolean);
    ws['!cols'] = cols.map((c, colIdx) => {
      const maxLen = tableRows.reduce((max, row) => Math.max(max, String(row[colIdx] ?? '').length), c.label.length);
      return { wch: Math.max(5, maxLen + 2) };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kitchen Choviar');
    const safeDate = (formattedDate || 'choviar').replace(/\//g, '-');
    XLSX.writeFile(wb, `JTS_Kitchen_Choviar_${safeDate}.xlsx`);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white rounded-xl border border-gray-100 p-4 flex flex-col gap-3 print:hidden">
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">Delivery Date</label>
          <input
            type="date"
            value={kitchenDate}
            onChange={e => setKitchenDate(e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-jts-red transition"
          />
        </div>
        <button
          onClick={() => fetchSummary(kitchenDate)}
          disabled={loading}
          className={`w-full py-3 rounded-xl font-bold text-sm text-white transition
            ${loading ? 'bg-red-300 cursor-not-allowed' : 'bg-jts-red hover:bg-jts-crimson'}`}
        >
          {loading ? 'Loading…' : '🔄 Refresh Kitchen Summary'}
        </button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 print:hidden">{error}</div>}

      {summary && (
        <>
          <div className="bg-white rounded-xl border border-gray-100 p-4 print:p-0 print:border-0 print:rounded-none">
            <div className="flex items-center justify-between mb-4 print:mb-2">
              <div className="flex flex-col gap-0.5">
                <h3 className="font-bold text-gray-800 text-sm print:text-sm">
                  🍱 {convertDate(kitchenDate)} {printMode === 'lunch' ? `— Lunch (${summary.orderCount})` : printMode === 'choviar' ? `— Choviar (${summary.choviarOrderCount})` : printMode === 'outside' ? `— Outside Lunch (${outsideLunchOrders.length})` : ''}
                </h3>
                {printMode === 'lunch' && (
                  <p className="hidden print:block text-[11px] font-semibold text-gray-700">
                    {[breadType, sabjiName && `Sabji: ${sabjiName}`, dalName && `Dal: ${dalName}`, riceName && `Rice: ${riceName}`, sweetName && `Sweet: ${sweetName}`, farsanName && `Farsan: ${farsanName}`].filter(Boolean).join(' • ')}
                  </p>
                )}
                {printMode === 'choviar' && choviarItemNames.length > 0 && (
                  <p className="hidden print:block text-[11px] font-semibold text-gray-700">
                    {choviarItemNames.join(' • ')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap print:hidden">
                {summary.orderCount > 0 && (
                  <>
                    <button
                      onClick={() => setPrintMode('lunch')}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition"
                    >
                      🖨️ Print Lunch
                    </button>
                    <button
                      onClick={handleDownloadLunchXls}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition shadow-sm"
                      title="Download Lunch Kitchen sheet as Excel (.xlsx)"
                    >
                      📊 Download XLS
                    </button>
                  </>
                )}
                {outsideLunchOrders.length > 0 && (
                  <button
                    onClick={() => setPrintMode('outside')}
                    className="bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition border border-amber-300"
                  >
                    🖨️ Print outside Lunch
                  </button>
                )}
                {summary.choviarOrderCount > 0 && (
                  <>
                    <button
                      onClick={() => setPrintMode('choviar')}
                      className="bg-orange-100 hover:bg-orange-200 text-orange-800 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition"
                    >
                      🖨️ Print Choviar
                    </button>
                    <button
                      onClick={handleDownloadChoviarXls}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition shadow-sm"
                      title="Download Choviar Kitchen sheet as Excel (.xlsx)"
                    >
                      📊 Download Choviar XLS
                    </button>
                  </>
                )}
              </div>
            </div>

            {summary.orderCount === 0 && (!summary.choviarOrderCount) ? (
              <p className="text-sm text-gray-400 text-center py-4">No orders for this date</p>
            ) : (
              <div className="flex flex-col gap-10 print:gap-2">
                {/* LUNCH SECTION */}
                {summary.orderCount > 0 && (
                  <div className={printMode === 'choviar' || printMode === 'outside' ? 'print:hidden' : ''}>
                    <div 
                      className="flex items-center justify-between border-b-2 border-gray-200 pb-2 mb-4 cursor-pointer hover:bg-gray-50 p-2 rounded-xl transition select-none print:hidden"
                      onClick={() => toggleSection('lunch')}
                    >
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black text-gray-800">🍽️ LUNCH ({summary.orderCount})</h3>
                        <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md print:hidden">
                          {collapsedSections.lunch ? 'Show' : 'Hide'}
                        </span>
                        <span className="text-sm font-bold text-gray-400 print:hidden">{collapsedSections.lunch ? '▼' : '▲'}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap print:hidden" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setPrintMode('lunch')}
                          className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition"
                        >
                          🖨️ Print Lunch
                        </button>
                        <button
                          onClick={handleDownloadLunchXls}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition shadow-sm"
                          title="Download Lunch Kitchen sheet as Excel (.xlsx)"
                        >
                          📊 Download XLS
                        </button>
                        {outsideLunchOrders.length > 0 && (
                          <button
                            onClick={() => setPrintMode('outside')}
                            className="bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition border border-amber-300"
                          >
                            🖨️ Print outside Lunch
                          </button>
                        )}
                        <button
                          onClick={() => toggleSection('lunch')}
                          className="p-1.5 text-gray-500 hover:text-gray-800 rounded-lg hover:bg-gray-200 transition"
                          title={collapsedSections.lunch ? 'Expand Lunch' : 'Collapse Lunch'}
                        >
                          <span className="text-sm font-bold">{collapsedSections.lunch ? '▼' : '▲'}</span>
                        </button>
                      </div>
                    </div>

                    {(!collapsedSections.lunch || printMode === 'lunch' || printMode === 'outside') && (
                      <>
                    {/* Grand Totals Grid */}
                <h4 className="text-sm font-bold text-gray-800 border-b pb-2 mb-3 print:hidden">🔢 Grand Totals (Bulk Quantities)</h4>
                <div className="grid grid-cols-3 gap-3 mb-6 print:hidden">
                  {[
                    { label: 'Orders', val: summary.orderCount },
                    { label: 'Roti', val: summary.grandTotals?.Roti },
                    { label: 'Paratha', val: summary.grandTotals?.Paratha },
                    { label: 'Puri', val: summary.grandTotals?.Puri },
                    { label: 'Thepla', val: summary.grandTotals?.Thepla },
                    { label: 'Sabji', sublabel: sabjiName, val: summary.grandTotals?.Sabji },
                    { label: 'Dal', sublabel: dalName, val: summary.grandTotals?.Dal },
                    { label: 'Rice', sublabel: riceName, val: summary.grandTotals?.Rice },
                    { label: 'Namkeen', val: summary.grandTotals?.Namkeen },
                    { label: 'Salad', val: summary.grandTotals?.Salad },
                    { label: 'Sweet', sublabel: sweetName, val: summary.grandTotals?.Sweet },
                    { label: 'Farsan', sublabel: farsanName, val: summary.grandTotals?.Farsan },
                  ].filter(stat => stat.val > 0).map(stat => (
                    <div key={stat.label} className="bg-red-50 rounded-lg p-3 text-center border border-red-100">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">{stat.label}</p>
                      {stat.sublabel && (
                        <p className="text-[11px] font-semibold text-gray-600 mt-0.5 leading-tight">{stat.sublabel}</p>
                      )}
                      <p className="text-2xl font-black text-jts-red mt-1">{stat.val || 0}</p>
                    </div>
                  ))}
                </div>

                {/* Packet Summary */}
                {summary.packetSummary && (
                  <div className="mb-6 print:hidden">
                    <h4 className="text-sm font-bold text-gray-800 border-b pb-2 mb-4">📦 Packet Breakdown</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {/* Dal/Rice/Sabji Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-center text-sm border-collapse border border-gray-200 bg-white">
                          <thead>
                            <tr className="bg-gray-100 text-gray-700">
                              <th className="border border-gray-200 p-2"></th>
                              <th className="border border-gray-200 p-2">Dal</th>
                              <th className="border border-gray-200 p-2">Rice</th>
                              <th className="border border-gray-200 p-2">Sabji</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="border border-gray-200 font-bold bg-gray-50 p-2 text-left">Half</td>
                              <td className="border border-gray-200 p-2">{summary.packetSummary.Dal?.Half || 0}</td>
                              <td className="border border-gray-200 p-2">{summary.packetSummary.Rice?.Half || 0}</td>
                              <td className="border border-gray-200 p-2">{summary.packetSummary.Sabji?.Half || 0}</td>
                            </tr>
                            <tr>
                              <td className="border border-gray-200 font-bold bg-gray-50 p-2 text-left">Full</td>
                              <td className="border border-gray-200 p-2">{summary.packetSummary.Dal?.Full || 0}</td>
                              <td className="border border-gray-200 p-2">{summary.packetSummary.Rice?.Full || 0}</td>
                              <td className="border border-gray-200 p-2">{summary.packetSummary.Sabji?.Full || 0}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* Bread Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-center text-sm border-collapse border border-gray-200 bg-white max-w-[250px]">
                          <thead>
                            <tr className="bg-gray-100 text-gray-700">
                              <th className="border border-gray-200 p-2">Pkt Size</th>
                              <th className="border border-gray-200 p-2">Total Pkts</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(summary.packetSummary.Bread || {})
                              .sort((a, b) => Number(a[0]) - Number(b[0]))
                              .map(([breadCount, pktCount], i) => (
                                <tr key={breadCount} className={i % 2 === 1 ? "bg-red-50/50" : ""}>
                                  <td className="border border-gray-200 p-2 text-gray-800">{breadCount} pc pkt</td>
                                  <td className="border border-gray-200 p-2 font-bold">{pktCount}</td>
                                </tr>
                              ))
                            }
                            {Object.keys(summary.packetSummary.Bread || {}).length === 0 && (
                              <tr>
                                <td colSpan={2} className="border border-gray-200 p-4 text-gray-400 italic">No breads</td>
                              </tr>
                            )}
                            <tr className="bg-gray-50 border-t-2 border-gray-300">
                              <td className="border border-gray-200 p-2 text-gray-800 text-left font-bold">Grand Total ({breadType})</td>
                              <td className="border border-gray-200 p-2 font-bold text-jts-red">{breadGrandTotal}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* Thepla Table */}
                      {summary.packetSummary?.Thepla && Object.keys(summary.packetSummary.Thepla).length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-center text-sm border-collapse border border-gray-200 bg-white max-w-[250px]">
                            <thead>
                              <tr className="bg-amber-100 text-amber-900">
                                <th className="border border-gray-200 p-2">Thepla Pkt</th>
                                <th className="border border-gray-200 p-2">Total Pkts</th>
                              </tr>
                            </thead>
                            <tbody>
                              {Object.entries(summary.packetSummary.Thepla || {})
                                .sort((a, b) => Number(a[0]) - Number(b[0]))
                                .map(([theplaCount, pktCount], i) => (
                                  <tr key={theplaCount} className={i % 2 === 1 ? "bg-amber-50/50" : ""}>
                                    <td className="border border-gray-200 p-2 text-gray-800">{theplaCount} pc pkt</td>
                                    <td className="border border-gray-200 p-2 font-bold">{pktCount}</td>
                                  </tr>
                                ))
                              }
                              <tr className="bg-amber-50 border-t-2 border-amber-300">
                                <td className="border border-gray-200 p-2 text-gray-800 text-left font-bold">Grand Total (Thepla)</td>
                                <td className="border border-gray-200 p-2 font-bold text-amber-700">{summary.grandTotals?.Thepla || 0}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Orders Table */}
                {summary.kitchenOrders && summary.kitchenOrders.length > 0 && (
                  <div className="w-full overflow-x-auto print:w-auto print:overflow-visible">
                    <table className="w-full text-left text-xs leading-tight print:w-auto kitchen-lunch-print-table">
                      <thead>
                        <tr className="bg-gray-50 text-gray-500 text-[9px] uppercase tracking-tighter">
                          <th className="py-1.5 px-1 rounded-l-lg font-bold text-center col-sr">SR</th>
                          <th className="py-1.5 px-1 font-bold col-name">Name</th>
                          <th className="py-1.5 px-1 font-bold col-locality">Locality</th>
                          {summary.grandTotals?.Tiffins > 0 && <th className="py-1.5 px-1 text-center font-bold">Tiffins</th>}
                          <th className="py-1.5 px-1 text-center font-bold">{breadType}</th>
                          {summary.grandTotals?.Thepla > 0 && <th className="py-1.5 px-1 text-center font-bold">Thepla</th>}
                          <th className="py-1.5 px-1 text-center font-bold">Sabji</th>
                          <th className="py-1.5 px-1 text-center font-bold">Dal</th>
                          <th className="py-1.5 px-1 text-center font-bold">Rice</th>
                          {summary.grandTotals?.Namkeen > 0 && <th className="py-1.5 px-1 text-center font-bold">Namkeen</th>}
                          {summary.grandTotals?.Salad > 0 && <th className="py-1.5 px-1 text-center font-bold">Salad</th>}
                          {summary.grandTotals?.Sweet > 0 && <th className="py-1.5 px-1 text-center font-bold">Sweet</th>}
                          {summary.grandTotals?.Farsan > 0 && <th className="py-1.5 px-1 rounded-r-lg text-center font-bold">Farsan</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {summary.kitchenOrders.map((order, i) => (
                          <tr key={order.orderId || i} className={`hover:bg-gray-50 transition ${order.zone === 'outside' ? 'bg-orange-50/50' : ''}`}>
                            <td className="py-2 px-1 font-bold text-gray-800 text-center col-sr">{order.serialNumber || '-'}</td>
                            <td className="py-2 px-1 text-gray-800 font-bold whitespace-normal min-w-[100px] leading-snug print:min-w-0 col-name">
                              {order.name}
                            </td>
                            <td className="py-2 px-1 text-gray-600 text-[10px] whitespace-normal min-w-[80px] leading-snug print:min-w-0 col-locality">{order.locality || '-'}</td>
                            {summary.grandTotals?.Tiffins > 0 && <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.Tiffins || '-'}</td>}
                            <td className="py-2 px-1 text-center text-gray-800 font-bold">{order[breadType] || order.Bread || order.RotiStr || order.Roti || order.Paratha || order.Puri || '-'}</td>
                            {summary.grandTotals?.Thepla > 0 && <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.Thepla || '-'}</td>}
                            <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.SabjiStr || order.Sabji || '-'}</td>
                            <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.DalStr || order.Dal || '-'}</td>
                            <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.RiceStr || order.Rice || '-'}</td>
                            {summary.grandTotals?.Namkeen > 0 && <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.Namkeen || '-'}</td>}
                            {summary.grandTotals?.Salad > 0 && <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.Salad || '-'}</td>}
                            {summary.grandTotals?.Sweet > 0 && <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.Sweet || '-'}</td>}
                            {summary.grandTotals?.Farsan > 0 && <td className="py-2 px-1 text-center text-gray-800 font-bold">{order.Farsan || '-'}</td>}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gray-50 text-gray-500 text-[9px] uppercase tracking-tighter border-t-2 border-gray-300">
                          <th className="py-1.5 px-1 rounded-l-lg font-bold text-center col-sr">SR</th>
                          <th className="py-1.5 px-1 font-bold col-name">Name</th>
                          <th className="py-1.5 px-1 font-bold col-locality">Locality</th>
                          {summary.grandTotals?.Tiffins > 0 && <th className="py-1.5 px-1 text-center font-bold">Tiffins</th>}
                          <th className="py-1.5 px-1 text-center font-bold">{breadType}</th>
                          {summary.grandTotals?.Thepla > 0 && <th className="py-1.5 px-1 text-center font-bold">Thepla</th>}
                          <th className="py-1.5 px-1 text-center font-bold">Sabji</th>
                          <th className="py-1.5 px-1 text-center font-bold">Dal</th>
                          <th className="py-1.5 px-1 text-center font-bold">Rice</th>
                          {summary.grandTotals?.Namkeen > 0 && <th className="py-1.5 px-1 text-center font-bold">Namkeen</th>}
                          {summary.grandTotals?.Salad > 0 && <th className="py-1.5 px-1 text-center font-bold">Salad</th>}
                          {summary.grandTotals?.Sweet > 0 && <th className="py-1.5 px-1 text-center font-bold">Sweet</th>}
                          {summary.grandTotals?.Farsan > 0 && <th className="py-1.5 px-1 rounded-r-lg text-center font-bold">Farsan</th>}
                        </tr>
                        <tr className="bg-gray-100 font-bold border-t border-gray-200 text-gray-900">
                          <td colSpan={3} className="py-2 px-1 text-left font-black uppercase text-[10px]">
                            TOTAL ({summary.orderCount})
                          </td>
                          {summary.grandTotals?.Tiffins > 0 && (
                            <td className="py-2 px-1 text-center font-black">{summary.grandTotals.Tiffins}</td>
                          )}
                          <td className="py-2 px-1 text-center font-black text-jts-red">{breadGrandTotal}</td>
                          {summary.grandTotals?.Thepla > 0 && (
                            <td className="py-2 px-1 text-center font-black text-amber-700">{summary.grandTotals.Thepla}</td>
                          )}
                          <td className="py-2 px-1 text-center font-black">{summary.grandTotals?.Sabji ?? 0}</td>
                          <td className="py-2 px-1 text-center font-black">{summary.grandTotals?.Dal ?? 0}</td>
                          <td className="py-2 px-1 text-center font-black">{summary.grandTotals?.Rice ?? 0}</td>
                          {summary.grandTotals?.Namkeen > 0 && (
                            <td className="py-2 px-1 text-center font-black">{summary.grandTotals.Namkeen}</td>
                          )}
                          {summary.grandTotals?.Salad > 0 && (
                            <td className="py-2 px-1 text-center font-black">{summary.grandTotals.Salad}</td>
                          )}
                          {summary.grandTotals?.Sweet > 0 && (
                            <td className="py-2 px-1 text-center font-black">{summary.grandTotals.Sweet}</td>
                          )}
                          {summary.grandTotals?.Farsan > 0 && (
                            <td className="py-2 px-1 text-center font-black">{summary.grandTotals.Farsan}</td>
                          )}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
                      </>
                    )}
                  </div>
                )}

                {/* OUTSIDE LUNCH PRINT SECTION (Hidden on screen, rendered only when printMode === 'outside') */}
                {outsideLunchOrders.length > 0 && (
                  <div className={printMode === 'outside' ? 'block' : 'hidden'}>
                    <div className="border-b-2 border-gray-300 pb-2 mb-4">
                      <h3 className="text-lg font-black text-gray-900">
                        📍 OUTSIDE BORIVALI LUNCH ({outsideLunchOrders.length})
                      </h3>
                    </div>

                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left text-xs leading-tight kitchen-outside-print-table">
                        <thead>
                          <tr className="bg-gray-100 text-gray-700 text-[10px] uppercase tracking-tighter">
                            <th className="py-2 px-2 rounded-l font-bold">SR NO</th>
                            <th className="py-2 px-2 font-bold">Name</th>
                            <th className="py-2 px-2 font-bold">Mobile Number</th>
                            <th className="py-2 px-2 rounded-r font-bold">Address</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {outsideLunchOrders.map((order, i) => (
                            <tr key={order.orderId || i}>
                              <td className="py-2.5 px-2 font-bold text-gray-900">#{order.serialNumber || i + 1}</td>
                              <td className="py-2.5 px-2 font-bold text-gray-900">{order.name}</td>
                              <td className="py-2.5 px-2 font-semibold text-gray-900">
                                {order.phone || '-'}
                              </td>
                              <td className="py-2.5 px-2 text-gray-800 leading-snug whitespace-normal col-address">
                                {order.address || order.locality || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-gray-50 text-gray-500 text-[9px] uppercase tracking-tighter border-t-2 border-gray-300">
                            <th className="py-1.5 px-2 font-bold">SR NO</th>
                            <th className="py-1.5 px-2 font-bold">Name</th>
                            <th className="py-1.5 px-2 font-bold">Mobile Number</th>
                            <th className="py-1.5 px-2 font-bold">Address</th>
                          </tr>
                          <tr className="bg-gray-100 font-bold border-t border-gray-200 text-gray-900">
                            <td colSpan={4} className="py-2 px-2 text-left font-black uppercase text-[10px]">
                              TOTAL OUTSIDE ORDERS: {outsideLunchOrders.length}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}

                {/* CHOVIAR SECTION */}
                {summary.choviarOrderCount > 0 && (
                  <div className={printMode === 'lunch' || printMode === 'outside' ? 'print:hidden' : ''}>
                    <div 
                      className="flex items-center justify-between border-b-2 border-jts-red/20 pb-2 mb-4 cursor-pointer hover:bg-orange-50/50 p-2 rounded-xl transition select-none"
                      onClick={() => toggleSection('choviar')}
                    >
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black text-jts-red">🌙 CHOVIAR ({summary.choviarOrderCount})</h3>
                        <span className="text-xs font-semibold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-md print:hidden">
                          {collapsedSections.choviar ? 'Show' : 'Hide'}
                        </span>
                        <span className="text-sm font-bold text-orange-400 print:hidden">{collapsedSections.choviar ? '▼' : '▲'}</span>
                      </div>
                      <div className="flex items-center gap-2 print:hidden" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setPrintMode('choviar')}
                          className="print:hidden bg-orange-100 hover:bg-orange-200 text-orange-800 text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition"
                        >
                          🖨️ Print Choviar
                        </button>
                        <button
                          onClick={handleDownloadChoviarXls}
                          className="print:hidden bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 transition shadow-sm"
                          title="Download Choviar Kitchen sheet as Excel (.xlsx)"
                        >
                          📊 Download XLS
                        </button>
                        <button
                          onClick={() => toggleSection('choviar')}
                          className="p-1.5 text-gray-500 hover:text-gray-800 rounded-lg hover:bg-orange-100 transition"
                          title={collapsedSections.choviar ? 'Expand Choviar' : 'Collapse Choviar'}
                        >
                          <span className="text-sm font-bold">{collapsedSections.choviar ? '▼' : '▲'}</span>
                        </button>
                      </div>
                    </div>

                    {(!collapsedSections.choviar || printMode === 'choviar') && (
                      <>
                    {/* Choviar Grand Totals Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 print:hidden">
                      {choviarItemNames.map(itemName => (
                        <div key={itemName} className="bg-orange-50 rounded-lg p-3 text-center border border-orange-100">
                          <p className="text-xs font-bold text-gray-600 uppercase tracking-tight truncate px-1">{itemName}</p>
                          <p className="text-2xl font-black text-jts-red mt-1">{summary.choviarGrandTotals?.[itemName] || 0}</p>
                        </div>
                      ))}
                    </div>

                    {/* Choviar Packet Breakdown */}
                    {choviarQtyItemName && summary.choviarPacketSummary && (
                      <div className="mb-6 print:hidden">
                        <h4 className="text-sm font-bold text-gray-800 border-b pb-2 mb-4">📦 {choviarQtyItemName} Packet Breakdown</h4>
                        <div className="overflow-x-auto">
                          <table className="w-full text-center text-sm border-collapse border border-gray-200 bg-white max-w-[250px]">
                            <thead>
                              <tr className="bg-orange-100/60 text-gray-700">
                                <th className="border border-gray-200 p-2">Pkt Size</th>
                                <th className="border border-gray-200 p-2">Total Pkts</th>
                              </tr>
                            </thead>
                            <tbody>
                              {Object.entries(summary.choviarPacketSummary || {})
                                .sort((a, b) => Number(a[0]) - Number(b[0]))
                                .map(([pcCount, pktCount], i) => (
                                  <tr key={pcCount} className={i % 2 === 1 ? "bg-orange-50/50" : ""}>
                                    <td className="border border-gray-200 p-2 text-gray-800">{pcCount} pc pkt</td>
                                    <td className="border border-gray-200 p-2 font-bold">{pktCount}</td>
                                  </tr>
                                ))
                              }
                              {Object.keys(summary.choviarPacketSummary || {}).length === 0 && (
                                <tr>
                                  <td colSpan={2} className="border border-gray-200 p-4 text-gray-400 italic">No {choviarQtyItemName} packets</td>
                                </tr>
                              )}
                              <tr className="bg-orange-50/60 border-t-2 border-orange-200">
                                <td className="border border-gray-200 p-2 text-gray-800 text-left font-bold">Grand Total ({choviarQtyItemName})</td>
                                <td className="border border-gray-200 p-2 font-bold text-jts-red">{choviarQtyGrandTotal || 0}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Choviar Orders Table */}
                    {sortedChoviarOrders.length > 0 && (
                      <div className="w-full overflow-x-auto print:w-auto print:overflow-visible">
                        <table className="w-full text-left text-xs leading-tight print:w-auto kitchen-choviar-print-table">
                          <thead>
                            <tr className="bg-orange-50/50 text-gray-600 text-[9px] uppercase tracking-tighter">
                              <th className="py-1.5 px-1 rounded-l-lg font-bold text-center col-sr">SR</th>
                              <th className="py-1.5 px-1 font-bold col-name">Name</th>
                              <th className="py-1.5 px-1 font-bold col-locality">Locality</th>
                              {choviarItemNames.map(item => (
                                <th key={item} className="py-1.5 px-1 text-center font-bold">{item}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {sortedChoviarOrders.map((order, i) => (
                              <tr key={order.orderId || i} className={`hover:bg-gray-50 transition ${order.zone === 'outside' ? 'bg-orange-50/50' : ''}`}>
                                <td className="py-2 px-1 font-bold text-gray-800 text-center col-sr">{order.serialNumber || '-'}</td>
                                <td className="py-2 px-1 text-gray-800 font-bold whitespace-normal min-w-[100px] leading-snug print:min-w-0 col-name">
                                  {order.name}
                                </td>
                                <td className="py-2 px-1 text-gray-600 text-[10px] whitespace-normal min-w-[80px] leading-snug print:min-w-0 col-locality">{order.locality || '-'}</td>
                                {choviarItemNames.map(item => (
                                  <td key={item} className="py-2 px-1 text-center text-gray-800 font-bold">{order[item] || '-'}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-orange-50 text-gray-600 text-[9px] uppercase tracking-tighter border-t-2 border-orange-300">
                              <th className="py-1.5 px-1 rounded-l-lg font-bold text-center col-sr">SR</th>
                              <th className="py-1.5 px-1 font-bold col-name">Name</th>
                              <th className="py-1.5 px-1 font-bold col-locality">Locality</th>
                              {choviarItemNames.map(item => (
                                <th key={item} className="py-1.5 px-1 text-center font-bold">{item}</th>
                              ))}
                            </tr>
                            <tr className="bg-orange-100/70 font-bold border-t border-orange-200 text-gray-900">
                              <td colSpan={3} className="py-2 px-1 text-left font-black uppercase text-[10px]">
                                TOTAL ({summary.choviarOrderCount})
                              </td>
                              {choviarItemNames.map(item => (
                                <td key={item} className="py-2 px-1 text-center font-black text-jts-red">
                                  {summary.choviarGrandTotals?.[item] || 0}
                                </td>
                              ))}
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {summary.orderCount > 0 && (
            <button
              onClick={handleCopy}
              className={`w-full py-3.5 rounded-xl font-bold text-sm transition print:hidden
                ${copied
                  ? 'bg-green-500 text-white'
                  : 'bg-jts-navy hover:bg-blue-900 text-white'}`}
            >
              {copied ? '✅ Copied to Clipboard!' : '📋 Copy / Send to Kitchen (WhatsApp)'}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ─── AdminPage ─────────────────────────────────────────────────────────────────
// ─── Manage Users View ────────────────────────────────────────────────────────
function ManageUsersView({ adminPassword }) {
  const [phone, setPhone] = useState('');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const searchOrders = async (e) => {
    e.preventDefault();
    if (phone.length !== 10) return setError('Please enter a 10-digit mobile number');
    
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/manage?phone=${encodeURIComponent(phone)}`, {
        headers: { 'x-admin-password': adminPassword }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setOrders(data.orders || []);
      if (data.orders?.length === 0) setError('No upcoming orders found for this number.');
    } catch (err) {
      setError(err.message || 'Failed to fetch orders');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (orderId) => {
    if (!window.confirm('Are you sure you want to cancel this order for the customer?')) return;
    
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/manage/${encodeURIComponent(orderId)}?phone=${encodeURIComponent(phone)}`, {
        method: 'DELETE',
        headers: { 'x-admin-password': adminPassword }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setOrders(orders.filter(o => o.id !== orderId));
    } catch (err) {
      alert(err.message || 'Failed to cancel order');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Manage User Orders</h2>
        <form onSubmit={searchOrders} className="flex gap-2">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit Mobile Number"
            maxLength="10"
            className="flex-1 px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-jts-red focus:outline-none"
          />
          <button type="submit" disabled={loading} className="px-6 py-2 bg-jts-navy text-white font-bold rounded-xl hover:bg-opacity-90">
            {loading ? '...' : 'Search'}
          </button>
        </form>
        {error && <p className="text-sm text-red-600 mt-2 font-medium">{error}</p>}
      </div>

      <div className="space-y-3">
        {orders.map(order => (
          <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex justify-between items-center">
            <div>
              <p className="font-bold text-gray-800 text-sm mb-1">{order.date}</p>
              <p className="text-xs text-gray-500 font-medium">Order: #{order.id}</p>
              <p className="text-xs text-gray-600 mt-1">{order.itemsSummary}</p>
            </div>
            <div className="text-right flex flex-col items-end gap-2">
              <p className="font-extrabold text-jts-red">₹{order.grandTotal}</p>
              <button
                onClick={() => handleCancel(order.id)}
                disabled={loading}
                className="px-3 py-1 bg-red-50 text-red-600 text-xs font-bold rounded-lg hover:bg-red-100"
              >
                Cancel Order
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Customer Search Dropdown ─────────────────────────────────────────────────
function CustomerSearchDropdown({
  password,
  selectedCustomer,
  onSelectCustomer,
  onClear,
  onPromptAddCustomer,
  placeholder = 'Search by name or 10-digit mobile number...'
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const runSearch = useCallback(async (text) => {
    const q = text.trim();
    if (!q) {
      setResults([]);
      setIsOpen(false);
      setHasSearched(false);
      return;
    }

    const isNumeric = /^\d+$/.test(q);
    if (isNumeric && q.length < 10) {
      setResults([]);
      setIsOpen(false);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    try {
      const res = await getAdminCustomers({ search: q }, password);
      const list = res.data?.customers || [];
      setResults(list);
      setIsOpen(true);
    } catch (err) {
      console.error('Customer search error:', err);
      setResults([]);
      setIsOpen(true);
    } finally {
      setLoading(false);
    }
  }, [password]);

  useEffect(() => {
    if (selectedCustomer) return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setIsOpen(false);
      setHasSearched(false);
      return;
    }

    const isNumeric = /^\d+$/.test(q);
    if (isNumeric) {
      if (q.length === 10) {
        runSearch(q);
      } else {
        setResults([]);
        setIsOpen(false);
        setHasSearched(false);
      }
      return;
    }

    const timer = setTimeout(() => {
      runSearch(q);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, selectedCustomer, runSearch]);

  const handleSelect = (cust) => {
    onSelectCustomer(cust);
    setQuery('');
    setIsOpen(false);
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setIsOpen(false);
    setHasSearched(false);
    if (onClear) onClear();
  };

  const cleanQuery = query.trim();
  const isNumeric = /^\d+$/.test(cleanQuery);
  const showNumericHint = isNumeric && cleanQuery.length > 0 && cleanQuery.length < 10;

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div className="relative">
        <input
          type="text"
          value={selectedCustomer ? `${selectedCustomer.name} (${selectedCustomer.phone})` : query}
          onChange={e => {
            if (selectedCustomer && onClear) onClear();
            setQuery(e.target.value);
          }}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full px-3.5 py-2.5 pr-10 border rounded-xl text-sm transition focus:outline-none focus:ring-2 focus:ring-jts-red ${
            selectedCustomer ? 'bg-red-50/50 border-red-200 font-bold text-gray-800' : 'bg-white border-gray-200'
          }`}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-4 h-4 border-2 border-red-200 border-t-jts-red rounded-full animate-spin" />
          </div>
        )}
        {!loading && (query || selectedCustomer) && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 font-bold text-sm"
          >
            ✕
          </button>
        )}
      </div>

      {showNumericHint && (
        <p className="text-[11px] text-gray-500 mt-1 pl-1">
          📱 Enter full 10-digit mobile number ({10 - cleanQuery.length} digits left)
        </p>
      )}

      {/* Dynamic Dropdown */}
      {isOpen && !selectedCustomer && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-64 overflow-y-auto divide-y divide-gray-100">
          {results.length > 0 ? (
            results.map(cust => (
              <div
                key={cust.phone}
                onClick={() => handleSelect(cust)}
                className="p-3 hover:bg-red-50/60 cursor-pointer transition flex justify-between items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 text-sm">{cust.name}</span>
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-mono font-medium">
                      {cust.phone}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
                    {cust.address || `${cust.wingFlat ? cust.wingFlat + ', ' : ''}${cust.building ? cust.building + ', ' : ''}${cust.locality || ''}${cust.pincode ? ' - ' + cust.pincode : ''}`}
                  </p>
                </div>
                <span className="text-xs text-jts-red font-bold">Select →</span>
              </div>
            ))
          ) : hasSearched && !loading ? (
            <div className="p-4 text-center">
              <p className="text-xs text-gray-500 mb-2">
                No customer found matching "<strong>{cleanQuery}</strong>"
              </p>
              {onPromptAddCustomer && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onPromptAddCustomer(cleanQuery);
                  }}
                  className="px-3 py-1.5 bg-jts-red text-white text-xs font-bold rounded-lg hover:bg-jts-crimson transition shadow-sm"
                >
                  ➕ Add New Customer "{cleanQuery}"
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// ─── Add Customer Modal ───────────────────────────────────────────────────────
function AddCustomerModal({ isOpen, onClose, onCustomerCreated, initialQuery, password }) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    wingFlat: '',
    building: '',
    street: '',
    landmark: '',
    locality: '',
    pincode: '',
    instructions: ''
  });
  const [zone, setZone] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      const q = (initialQuery || '').trim();
      if (/^\d{1,10}$/.test(q)) {
        setForm({
          name: '',
          phone: q,
          wingFlat: '',
          building: '',
          street: '',
          landmark: '',
          locality: '',
          pincode: '',
          instructions: ''
        });
      } else {
        setForm({
          name: q,
          phone: '',
          wingFlat: '',
          building: '',
          street: '',
          landmark: '',
          locality: '',
          pincode: '',
          instructions: ''
        });
      }
      setZone(null);
    }
  }, [isOpen, initialQuery]);

  if (!isOpen) return null;

  const checkPincode = (pin) => {
    if (/^\d{6}$/.test(pin)) {
      fetch(`/api/check-pincode?pincode=${pin}`)
        .then(r => r.json())
        .then(d => setZone(d.zone || null))
        .catch(() => setZone(null));
    } else {
      setZone(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Please enter customer name');
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) {
      return setError('Please enter a valid 10-digit Indian mobile number (starts with 6-9)');
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await createAdminCustomer(form, password);
      if (res.data?.success) {
        onCustomerCreated(res.data.customer);
        onClose();
      } else {
        setError(res.data?.error || 'Failed to create customer');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Error creating customer');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-lg p-5 my-8">
        <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="text-xl">👤</span>
            <h2 className="font-bold text-gray-900 text-base">Add New Customer</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 font-bold text-lg">✕</button>
        </div>

        {error && (
          <div className="mb-3 p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Customer Name *</label>
              <input
                type="text"
                placeholder="Full Name"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Mobile Number *</label>
              <input
                type="tel"
                maxLength="10"
                placeholder="10-digit mobile"
                value={form.phone}
                onChange={e => setForm({ ...form, phone: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none font-bold"
                required
              />
            </div>
          </div>

          <div className="border-t border-gray-100 pt-2">
            <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wide block mb-2">Delivery Address</label>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <input
                type="text"
                placeholder="Flat / Wing No."
                value={form.wingFlat}
                onChange={e => setForm({ ...form, wingFlat: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
              <input
                type="text"
                placeholder="Building / Society"
                value={form.building}
                onChange={e => setForm({ ...form, building: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2">
              <input
                type="text"
                placeholder="Street / Road"
                value={form.street}
                onChange={e => setForm({ ...form, street: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
              <input
                type="text"
                placeholder="Landmark (opt)"
                value={form.landmark}
                onChange={e => setForm({ ...form, landmark: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2">
              <input
                type="text"
                placeholder="Locality (e.g. Borivali W)"
                value={form.locality}
                onChange={e => setForm({ ...form, locality: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
              />
              <div>
                <input
                  type="text"
                  maxLength="6"
                  placeholder="Pincode (6-digit)"
                  value={form.pincode}
                  onChange={e => {
                    setForm({ ...form, pincode: e.target.value });
                    checkPincode(e.target.value);
                  }}
                  className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-jts-red focus:outline-none"
                />
                {zone && (
                  <p className={`text-[10px] mt-0.5 font-bold ${zone === 'inside' ? 'text-green-600' : 'text-orange-600'}`}>
                    {zone === 'inside' ? '✓ Free Delivery (Borivali)' : 'ℹ Outside Borivali Delivery'}
                  </p>
                )}
              </div>
            </div>

            <textarea
              placeholder="Delivery Instructions (e.g. Leave at security, call on arrival)"
              value={form.instructions}
              onChange={e => setForm({ ...form, instructions: e.target.value })}
              rows={2}
              className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-jts-red focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-jts-red hover:bg-jts-crimson text-white text-xs font-bold rounded-xl transition shadow-sm"
            >
              {submitting ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Tab: Customers Management ────────────────────────────────────────────────
function CustomersTab({ password }) {
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [name, setName] = useState('');
  const [addresses, setAddresses] = useState([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [initialModalQuery, setInitialModalQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saveError, setSaveError] = useState('');

  const handleSelectCustomer = (cust) => {
    setSelectedCustomer(cust);
    setName(cust.name || '');
    const addrs = (cust.addresses && Array.isArray(cust.addresses) && cust.addresses.length > 0)
      ? cust.addresses
      : [{
          id: 'addr_1',
          name: 'Home',
          wingFlat: cust.wingFlat || '',
          building: cust.building || '',
          street: cust.street || '',
          landmark: cust.landmark || '',
          locality: cust.locality || '',
          pincode: cust.pincode || '',
          instructions: cust.instructions || '',
          isDefault: true
        }];
    setAddresses(addrs);
    setSaveSuccess('');
    setSaveError('');
  };

  const handleClearCustomer = () => {
    setSelectedCustomer(null);
    setName('');
    setAddresses([]);
    setSaveSuccess('');
    setSaveError('');
  };

  const handleAddressChange = (index, field, value) => {
    setAddresses(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleSetDefaultAddress = (index) => {
    setAddresses(prev => prev.map((a, i) => ({
      ...a,
      isDefault: i === index
    })));
  };

  const handleAddAddress = () => {
    setAddresses(prev => [
      ...prev,
      {
        id: `addr_${Date.now()}`,
        name: `Address ${prev.length + 1}`,
        wingFlat: '',
        building: '',
        street: '',
        landmark: '',
        locality: '',
        pincode: '',
        instructions: '',
        isDefault: prev.length === 0
      }
    ]);
  };

  const handleRemoveAddress = (index) => {
    if (addresses.length <= 1) return;
    setAddresses(prev => {
      const copy = prev.filter((_, i) => i !== index);
      if (!copy.some(a => a.isDefault) && copy.length > 0) {
        copy[0].isDefault = true;
      }
      return copy;
    });
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    if (!name.trim()) {
      setSaveError('Customer name cannot be empty');
      return;
    }

    setSaving(true);
    setSaveSuccess('');
    setSaveError('');

    try {
      const defaultAddr = addresses.find(a => a.isDefault) || addresses[0] || {};
      const payload = {
        name: name.trim(),
        wingFlat: defaultAddr.wingFlat || '',
        building: defaultAddr.building || '',
        street: defaultAddr.street || '',
        landmark: defaultAddr.landmark || '',
        locality: defaultAddr.locality || '',
        pincode: defaultAddr.pincode || '',
        instructions: defaultAddr.instructions || '',
        addresses: addresses.map(a => ({
          ...a,
          name: a.name || 'Address'
        }))
      };

      const res = await updateAdminCustomer(selectedCustomer.phone, payload, password);
      if (res.data?.success) {
        setSaveSuccess('✅ Customer details and addresses updated successfully!');
        setSelectedCustomer(res.data.customer);
        setTimeout(() => setSaveSuccess(''), 4000);
      } else {
        setSaveError(res.data?.error || 'Failed to update customer');
      }
    } catch (err) {
      setSaveError(err.response?.data?.error || err.message || 'Error updating customer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
        <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>👥</span> Customer Management
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Search by name (dynamic autocomplete) or 10-digit mobile number to view and edit customer addresses
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setInitialModalQuery('');
              setIsAddModalOpen(true);
            }}
            className="px-3.5 py-2 bg-jts-red hover:bg-jts-crimson text-white text-xs font-bold rounded-xl transition shadow-sm flex items-center gap-1.5"
          >
            <span>➕ Add Customer</span>
          </button>
        </div>

        {/* Dynamic Search Bar */}
        <CustomerSearchDropdown
          password={password}
          selectedCustomer={selectedCustomer}
          onSelectCustomer={handleSelectCustomer}
          onClear={handleClearCustomer}
          onPromptAddCustomer={(query) => {
            setInitialModalQuery(query);
            setIsAddModalOpen(true);
          }}
          placeholder="Type name (autocomplete) or 10-digit phone number..."
        />
      </div>

      {saveSuccess && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-xs font-medium">
          {saveSuccess}
        </div>
      )}

      {saveError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-medium">
          {saveError}
        </div>
      )}

      {/* Customer Edit View */}
      {selectedCustomer ? (
        <form onSubmit={handleSaveCustomer} className="flex flex-col gap-4">
          {/* Customer Summary Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Customer Details
              </h3>
              <a
                href={`https://wa.me/91${selectedCustomer.phone}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-emerald-600 font-bold hover:text-emerald-700"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Customer Name"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 focus:ring-2 focus:ring-jts-red focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wide block mb-1">
                  Mobile Number (Primary ID)
                </label>
                <input
                  type="text"
                  value={selectedCustomer.phone}
                  disabled
                  className="w-full px-3 py-2 border border-gray-100 bg-gray-50 rounded-xl text-sm font-bold text-gray-600 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Addresses Section */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <span>📍</span> Associated Addresses ({addresses.length})
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  View, edit, or add multiple delivery addresses for this customer
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAddress}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-lg transition"
              >
                ➕ Add Address
              </button>
            </div>

            <div className="space-y-4">
              {addresses.map((addr, idx) => (
                <div
                  key={addr.id || idx}
                  className={`p-4 rounded-xl border transition ${
                    addr.isDefault ? 'border-red-300 bg-red-50/20' : 'border-gray-200 bg-white'
                  }`}
                >
                  <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={addr.name || `Address ${idx + 1}`}
                        onChange={e => handleAddressChange(idx, 'name', e.target.value)}
                        placeholder="Address Label (e.g. Home, Office)"
                        className="px-2.5 py-1 text-xs font-bold border border-gray-200 rounded-lg text-gray-800 focus:outline-none focus:ring-1 focus:ring-jts-red bg-white"
                      />
                      {addr.isDefault ? (
                        <span className="text-[10px] bg-red-100 text-jts-red font-bold px-2 py-0.5 rounded-full">
                          ★ Default Address
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetDefaultAddress(idx)}
                          className="text-[10px] text-gray-500 hover:text-jts-red font-bold underline"
                        >
                          Set as Default
                        </button>
                      )}
                    </div>
                    {addresses.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAddress(idx)}
                        className="text-xs text-red-500 hover:text-red-700 font-bold px-2 py-1 rounded hover:bg-red-50 transition"
                        title="Delete Address"
                      >
                        ✕ Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Wing / Flat No."
                      value={addr.wingFlat || ''}
                      onChange={e => handleAddressChange(idx, 'wingFlat', e.target.value)}
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Building / Society"
                      value={addr.building || ''}
                      onChange={e => handleAddressChange(idx, 'building', e.target.value)}
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Street / Road"
                      value={addr.street || ''}
                      onChange={e => handleAddressChange(idx, 'street', e.target.value)}
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Landmark (opt)"
                      value={addr.landmark || ''}
                      onChange={e => handleAddressChange(idx, 'landmark', e.target.value)}
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Locality (e.g. Borivali W)"
                      value={addr.locality || ''}
                      onChange={e => handleAddressChange(idx, 'locality', e.target.value)}
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
                    />
                    <input
                      type="text"
                      maxLength="6"
                      placeholder="Pincode (6-digit)"
                      value={addr.pincode || ''}
                      onChange={e => handleAddressChange(idx, 'pincode', e.target.value)}
                      className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-jts-red focus:outline-none"
                    />
                  </div>

                  <textarea
                    placeholder="Delivery Instructions (e.g. Leave at gate, call on arrival)"
                    value={addr.instructions || ''}
                    onChange={e => handleAddressChange(idx, 'instructions', e.target.value)}
                    rows={1}
                    className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleClearCustomer}
              className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-jts-red hover:bg-jts-crimson text-white text-xs font-bold rounded-xl transition shadow-sm flex items-center gap-2"
            >
              {saving ? 'Saving Changes...' : '💾 Save Customer & Addresses'}
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400">
          <p className="text-3xl mb-2">🔍</p>
          <p className="text-sm font-semibold text-gray-600">No customer selected</p>
          <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
            Use the search box above to find any customer by typing their name or full 10-digit mobile number, or click "Add Customer" to register a new one.
          </p>
        </div>
      )}

      {/* Add Customer Modal */}
      <AddCustomerModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onCustomerCreated={handleSelectCustomer}
        initialQuery={initialModalQuery}
        password={password}
      />
    </div>
  );
}

// ─── Tab: Bulk Food Quotations & Billing ─────────────────────────────────────
function BulkFoodTab({ password, onSwitchToBilling }) {
  const getTomorrowDate = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - (offset * 60 * 1000));
    return local.toISOString().split('T')[0];
  };

  // List state
  const [quotations, setQuotations] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [expandedQuoteId, setExpandedQuoteId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'QUOTED' | 'CONVERTED'

  // View state: 'list' or 'form'
  const [viewMode, setViewMode] = useState('list');
  const [editingQuoteId, setEditingQuoteId] = useState(null);

  // Form state
  const [date, setDate] = useState(getTomorrowDate());
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedAddressIndex, setSelectedAddressIndex] = useState(0);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [promptQuery, setPromptQuery] = useState('');
  const [items, setItems] = useState([{ id: 1, name: '' }]);
  const [persons, setPersons] = useState('');
  const [ratePerPerson, setRatePerPerson] = useState('');
  const [notes, setNotes] = useState('');

  // Action feedback state
  const [submitting, setSubmitting] = useState(false);
  const [convertingId, setConvertingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const fetchQuotations = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await getBulkQuotations(password);
      setQuotations(res.data?.quotations || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load bulk food quotations.');
    } finally {
      setLoadingList(false);
    }
  }, [password]);

  useEffect(() => {
    fetchQuotations();
  }, [fetchQuotations]);

  const resetForm = () => {
    setEditingQuoteId(null);
    setDate(getTomorrowDate());
    setSelectedCustomer(null);
    setSelectedAddressIndex(0);
    setItems([{ id: Date.now(), name: '' }]);
    setPersons('');
    setRatePerPerson('');
    setNotes('');
    setError('');
  };

  const openNewQuoteForm = () => {
    resetForm();
    setBannerMsg('');
    setViewMode('form');
  };

  const openEditQuoteForm = (quote) => {
    setEditingQuoteId(quote.quoteId);
    setDate(formatDateToInput(quote.date) || getTomorrowDate());
    const c = quote.customer || {};
    setSelectedCustomer({
      name: c.name || '',
      phone: c.phone || '',
      address: c.address || '',
      wingFlat: c.wingFlat || '',
      building: c.building || '',
      street: c.street || '',
      landmark: c.landmark || '',
      locality: c.locality || '',
      pincode: c.pincode || '',
      addresses: c.address ? [{ ...c, id: 'quote_addr', isDefault: true }] : []
    });
    setSelectedAddressIndex(0);
    const quoteItems = Array.isArray(quote.items) && quote.items.length > 0
      ? quote.items.map((it, idx) => ({ id: Date.now() + idx, name: typeof it === 'string' ? it : (it?.name || it?.item || '') }))
      : [{ id: Date.now(), name: '' }];
    setItems(quoteItems);
    setPersons(String(quote.persons || ''));
    setRatePerPerson(String(quote.ratePerPerson ?? ''));
    setNotes(quote.notes || '');
    setError('');
    setBannerMsg('');
    setViewMode('form');
  };

  const handleSelectCustomer = (cust) => {
    setSelectedCustomer(cust);
    setSelectedAddressIndex(0);
    setError('');
  };

  const handleClearCustomer = () => {
    setSelectedCustomer(null);
    setSelectedAddressIndex(0);
  };

  const handleItemChange = (index, value) => {
    setItems(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], name: value };
      return copy;
    });
  };

  const handleAddRow = () => {
    if (items.length >= 20) return;
    setItems(prev => [...prev, { id: Date.now() + Math.random(), name: '' }]);
  };

  const handleRemoveRow = (index) => {
    if (items.length <= 1) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const parsedPersons = Number(persons) || 0;
  const parsedRate = Number(ratePerPerson) || 0;
  const totalRate = Math.round(parsedPersons * parsedRate);

  const handleSubmitQuotation = async (e) => {
    e.preventDefault();
    setError('');
    setBannerMsg('');

    if (!selectedCustomer) {
      setError('Please select or add a customer first.');
      return;
    }
    if (!date) {
      setError('Please pick a valid event / delivery date.');
      return;
    }
    const cleanItems = items.map(i => (i.name || '').trim()).filter(Boolean);
    if (cleanItems.length === 0) {
      setError('Please enter at least one menu item.');
      return;
    }
    if (parsedPersons < 1) {
      setError('Number of persons must be at least 1.');
      return;
    }
    if (ratePerPerson === '' || isNaN(parsedRate) || parsedRate < 0) {
      setError('Please enter a valid per-person rate.');
      return;
    }

    setSubmitting(true);
    try {
      const formattedDate = formatInputToDate(date);
      const addrList = selectedCustomer.addresses || [];
      const chosenAddr = addrList[selectedAddressIndex] || addrList[0] || selectedCustomer;

      const payload = {
        date: formattedDate,
        customer: {
          phone: selectedCustomer.phone,
          name: selectedCustomer.name,
          wingFlat: chosenAddr.wingFlat || selectedCustomer.wingFlat || '',
          building: chosenAddr.building || selectedCustomer.building || '',
          street: chosenAddr.street || selectedCustomer.street || '',
          landmark: chosenAddr.landmark || selectedCustomer.landmark || '',
          locality: chosenAddr.locality || selectedCustomer.locality || '',
          pincode: chosenAddr.pincode || selectedCustomer.pincode || '',
          address: chosenAddr.address || selectedCustomer.address || ''
        },
        items: cleanItems,
        persons: parsedPersons,
        ratePerPerson: parsedRate,
        notes: notes.trim()
      };

      const res = editingQuoteId
        ? await updateBulkQuotation(editingQuoteId, payload, password)
        : await createBulkQuotation(payload, password);

      if (res.data?.success && res.data?.quotation) {
        const saved = res.data.quotation;
        await fetchQuotations();
        setExpandedQuoteId(saved.quoteId);
        setViewMode('list');
        setBannerMsg(
          editingQuoteId
            ? `✅ Quotation #${saved.quoteId} updated! You can now re-share the PDF on WhatsApp.`
            : `✅ Quotation #${saved.quoteId} created! Share the PDF on WhatsApp or convert to billing when confirmed.`
        );
        resetForm();
      } else {
        setError(res.data?.error || 'Failed to save quotation.');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Error saving quotation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShareQuote = async (quote) => {
    try {
      const result = await shareQuotationOnWhatsApp(quote);
      if (result?.mode === 'download_and_wa') {
        setBannerMsg(`📄 Downloaded ${result.fileName} and opened WhatsApp chat — attach the PDF and hit Send!`);
      }
    } catch (err) {
      alert('Failed to generate or share quotation PDF: ' + (err.message || 'Unknown error'));
    }
  };

  const handleConvertQuote = async (quote) => {
    const confirmed = window.confirm(
      `Convert Quotation #${quote.quoteId} for ${quote.customer?.name || 'Customer'} (${quote.date}, ₹${(quote.grandTotal || 0).toLocaleString('en-IN')}) into an active Billing & Bulk Food Order?`
    );
    if (!confirmed) return;

    setConvertingId(quote.quoteId);
    setError('');
    setBannerMsg('');
    try {
      const res = await convertBulkQuotation(quote.quoteId, password);
      if (res.data?.success) {
        await fetchQuotations();
        setExpandedQuoteId(quote.quoteId);
        setBannerMsg(`✅ Converted to Billing Order #${res.data.orderId}! It is now visible in Billing and Orders.`);
      } else {
        setError(res.data?.error || 'Failed to convert quotation.');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to convert quotation.');
    } finally {
      setConvertingId(null);
    }
  };

  const handleDeleteQuote = async (quote) => {
    const confirmed = window.confirm(
      `Delete quotation #${quote.quoteId} for ${quote.customer?.name || 'Customer'} (${quote.date})?`
    );
    if (!confirmed) return;

    setDeletingId(quote.quoteId);
    setError('');
    try {
      await deleteBulkQuotation(quote.quoteId, password);
      setQuotations(prev => prev.filter(q => q.quoteId !== quote.quoteId));
      if (expandedQuoteId === quote.quoteId) setExpandedQuoteId(null);
      setBannerMsg(`🗑️ Quotation #${quote.quoteId} deleted.`);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to delete quotation.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredQuotations = quotations.filter(q => {
    if (statusFilter === 'all') return true;
    return q.status === statusFilter;
  });

  const quotedCount = quotations.filter(q => q.status !== 'CONVERTED').length;
  const convertedCount = quotations.filter(q => q.status === 'CONVERTED').length;

  return (
    <div className="flex flex-col gap-4">
      {/* Header card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <span>🍲</span> Bulk Food Quotations &amp; Orders
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Create inquiry quotes, share letterhead PDFs on WhatsApp, and convert confirmed quotes to Billing.
          </p>
        </div>
        {viewMode === 'list' ? (
          <button
            type="button"
            onClick={openNewQuoteForm}
            className="px-4 py-2.5 bg-jts-red hover:bg-jts-crimson text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm transition shrink-0 flex items-center justify-center gap-1.5"
          >
            <span>➕ New Quotation</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => { resetForm(); setViewMode('list'); }}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition shrink-0"
          >
            ← Back to Quotations
          </button>
        )}
      </div>

      {bannerMsg && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-3">
          <span>{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg('')} className="text-green-600 hover:text-green-900 font-bold">✕</button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-medium">
          {error}
        </div>
      )}

      {/* ─── VIEW 1: QUOTATIONS LIST (DATE ORDER) ─── */}
      {viewMode === 'list' && (
        <div className="space-y-3">
          {/* Status filter pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'all' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                All ({quotations.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('QUOTED')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'QUOTED' ? 'bg-amber-500 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                📝 Quoted ({quotedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('CONVERTED')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'CONVERTED' ? 'bg-green-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                ✅ Converted ({convertedCount})
              </button>
            </div>
            <button
              type="button"
              onClick={fetchQuotations}
              disabled={loadingList}
              className="px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl transition"
            >
              {loadingList ? 'Loading…' : '🔄 Refresh'}
            </button>
          </div>

          {loadingList && quotations.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-500 animate-pulse">Loading quotations…</div>
          ) : filteredQuotations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400">
              <p className="text-3xl mb-2">📄</p>
              <p className="text-sm font-semibold text-gray-600">No quotations found</p>
              <p className="text-xs text-gray-400 mt-1">Click &ldquo;➕ New Quotation&rdquo; above to create your first bulk food quote.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredQuotations.map((q) => {
                const isExpanded = expandedQuoteId === q.quoteId;
                const isConverted = q.status === 'CONVERTED';
                const quoteItems = Array.isArray(q.items) ? q.items : [];

                return (
                  <div
                    key={q.quoteId}
                    className={`bg-white rounded-2xl shadow-sm border transition overflow-hidden ${
                      isExpanded ? 'border-jts-red/40 ring-1 ring-jts-red/20' : 'border-gray-100'
                    }`}
                  >
                    {/* Summary Row */}
                    <div
                      onClick={() => setExpandedQuoteId(isExpanded ? null : q.quoteId)}
                      className="p-4 flex items-start justify-between gap-3 cursor-pointer hover:bg-gray-50/70 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-jts-navy bg-blue-50 px-2 py-0.5 rounded-md">
                            📅 {q.date}
                          </span>
                          <span className="font-bold text-gray-900 text-sm">{q.customer?.name || 'Customer'}</span>
                          {isConverted ? (
                            <span className="text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                              Converted ✅
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                              Quoted 📝
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          📞 {q.customer?.phone} • #{q.quoteId}
                          {q.convertedOrderId && <span className="text-green-700 font-semibold"> → Order #{q.convertedOrderId}</span>}
                        </p>
                        <p className="text-xs text-gray-600 mt-1 font-medium">
                          {q.persons} persons × ₹{(Number(q.ratePerPerson) || 0).toLocaleString('en-IN')}/person • {quoteItems.length} item{quoteItems.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-black text-jts-red">
                          ₹{(Number(q.grandTotal) || 0).toLocaleString('en-IN')}
                        </p>
                        <span className="text-xs text-gray-400 font-bold">{isExpanded ? '▲' : '▼'}</span>
                      </div>
                    </div>

                    {/* Expanded Details & Actions */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-gray-50/50 space-y-3">
                        {q.customer?.address && (
                          <p className="text-xs text-gray-600">📍 {q.customer.address}</p>
                        )}

                        <div>
                          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1.5">
                            Quoted Menu Items ({quoteItems.length})
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {quoteItems.map((it, idx) => (
                              <span
                                key={idx}
                                className="text-xs bg-white border border-gray-200 text-gray-800 font-medium px-2.5 py-1 rounded-lg"
                              >
                                {idx + 1}. {typeof it === 'string' ? it : (it?.name || it?.item)}
                              </span>
                            ))}
                          </div>
                        </div>

                        {q.notes && (
                          <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                            📝 <strong>Notes:</strong> {q.notes}
                          </p>
                        )}

                        {/* Action Buttons */}
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200/70">
                          <button
                            type="button"
                            onClick={() => handleShareQuote(q)}
                            className="flex-1 min-w-[140px] py-2 px-3 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            <span>Share PDF on WhatsApp</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadQuotationPdf(q)}
                            className="py-2 px-3 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-xs font-bold rounded-xl transition"
                          >
                            📄 Download PDF
                          </button>

                          {!isConverted ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleConvertQuote(q)}
                                disabled={convertingId === q.quoteId}
                                className="flex-1 min-w-[140px] py-2 px-3 bg-jts-navy hover:opacity-90 text-white text-xs font-bold rounded-xl transition shadow-sm disabled:opacity-50"
                              >
                                {convertingId === q.quoteId ? 'Converting…' : '✅ Convert to Billing'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditQuoteForm(q)}
                                className="py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold rounded-xl transition"
                              >
                                ✏️ Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteQuote(q)}
                                disabled={deletingId === q.quoteId}
                                className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded-xl transition disabled:opacity-50"
                              >
                                {deletingId === q.quoteId ? '…' : '🗑️ Delete'}
                              </button>
                            </>
                          ) : (
                            onSwitchToBilling && (
                              <button
                                type="button"
                                onClick={onSwitchToBilling}
                                className="flex-1 min-w-[140px] py-2 px-3 bg-jts-red hover:bg-jts-crimson text-white text-xs font-bold rounded-xl transition shadow-sm"
                              >
                                💰 Open in Billing Tab →
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── VIEW 2: CREATE / EDIT QUOTATION FORM ─── */}
      {viewMode === 'form' && (
        <form onSubmit={handleSubmitQuotation} className="flex flex-col gap-4">
          {/* Step 1: Customer & Event Date */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              {editingQuoteId ? `Editing Quotation #${editingQuoteId}` : 'Step 1: Customer & Event Date'}
            </h3>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wide block">
                Customer (Search Name or Mobile) *
              </label>
              <CustomerSearchDropdown
                password={password}
                selectedCustomer={selectedCustomer}
                onSelectCustomer={handleSelectCustomer}
                onClear={handleClearCustomer}
                onPromptAddCustomer={(query) => {
                  setPromptQuery(query);
                  setIsAddModalOpen(true);
                }}
                placeholder="Enter name (dropdown) or 10-digit mobile number..."
              />
            </div>

            {selectedCustomer && (
              <div className="p-3.5 bg-red-50/40 border border-red-100 rounded-xl space-y-2">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="font-bold text-gray-900 text-sm">{selectedCustomer.name}</span>
                    <span className="text-xs text-gray-500 ml-2 font-mono">{selectedCustomer.phone}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCustomer}
                    className="text-xs text-red-600 font-bold hover:underline"
                  >
                    Change
                  </button>
                </div>

                {selectedCustomer.addresses && selectedCustomer.addresses.length > 1 && (
                  <div>
                    <label className="text-[11px] font-bold text-gray-600 block mb-1">
                      Select Delivery Address:
                    </label>
                    <select
                      value={selectedAddressIndex}
                      onChange={e => setSelectedAddressIndex(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-1 focus:ring-jts-red font-medium"
                    >
                      {selectedCustomer.addresses.map((a, i) => (
                        <option key={a.id || i} value={i}>
                          {a.name || `Address ${i + 1}`}: {a.wingFlat ? a.wingFlat + ', ' : ''}{a.building || ''} ({a.locality || ''}) {a.isDefault ? '★ Default' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wide block mb-1">
                Event / Delivery Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full sm:w-64 px-3 py-2 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-jts-red"
                required
              />
            </div>
          </div>

          {/* Step 2: Menu Items (Names Only) */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Step 2: Menu Items (Up to 20)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  List the dish / item names included in this quotation
                </p>
              </div>
              <span className="text-xs font-bold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">
                {items.length} / 20
              </span>
            </div>

            <div className="space-y-2">
              {items.map((row, idx) => (
                <div key={row.id || idx} className="flex items-center gap-2">
                  <span className="w-6 text-center text-xs font-bold text-gray-400 shrink-0">{idx + 1}.</span>
                  <input
                    type="text"
                    placeholder={`Item name (e.g. Paneer Sabji, Dal, Naan, Sweet)`}
                    value={row.name}
                    onChange={e => handleItemChange(idx, e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-jts-red"
                    required={idx === 0}
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      className="p-2 text-gray-400 hover:text-red-600 font-bold rounded-lg hover:bg-red-50 transition shrink-0"
                      title="Remove item"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAddRow}
              disabled={items.length >= 20}
              className={`px-3.5 py-2 text-xs font-bold rounded-xl transition flex items-center gap-1.5 ${
                items.length >= 20
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-red-50 text-jts-red hover:bg-red-100'
              }`}
            >
              <span>➕ Add Item</span>
              {items.length >= 20 && <span className="text-[10px] font-normal">(Max 20 reached)</span>}
            </button>
          </div>

          {/* Step 3: Persons, Per-Person Rate & Total */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Step 3: Pricing Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wide block mb-1">
                  Number of Persons *
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="e.g. 50"
                  value={persons}
                  onChange={e => setPersons(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-jts-red"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wide block mb-1">
                  Per-Person Rate (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="e.g. 350"
                  value={ratePerPerson}
                  onChange={e => setRatePerPerson(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-jts-red"
                  required
                />
              </div>
            </div>

            <div className="bg-jts-cream border border-jts-gold/50 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">Total Quotation Amount</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {parsedPersons} persons × ₹{parsedRate.toLocaleString('en-IN')}/person
                </p>
              </div>
              <p className="text-2xl font-black text-jts-red">
                ₹{totalRate.toLocaleString('en-IN')}/-
              </p>
            </div>

            <div>
              <label className="text-[11px] font-bold text-gray-600 block mb-1">
                Notes / Special Instructions (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="e.g. Delivery time 12:30 PM, Jain without onion/garlic, disposable plates included"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-1 focus:ring-jts-red focus:outline-none"
              />
            </div>
          </div>

          {/* Submit */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { resetForm(); setViewMode('list'); }}
              className="px-4 py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedCustomer}
              className={`flex-1 py-3.5 rounded-xl font-black text-sm text-white shadow-md transition flex items-center justify-center gap-2 ${
                submitting || !selectedCustomer
                  ? 'bg-gray-300 cursor-not-allowed'
                  : 'bg-jts-red hover:bg-jts-crimson active:scale-[0.99]'
              }`}
            >
              <span>📄</span>
              <span>
                {submitting
                  ? 'Saving Quotation…'
                  : editingQuoteId
                    ? `Update Quotation • ₹${totalRate.toLocaleString('en-IN')}`
                    : `Save Quotation • ₹${totalRate.toLocaleString('en-IN')}`}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Add Customer Modal */}
      <AddCustomerModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onCustomerCreated={handleSelectCustomer}
        initialQuery={promptQuery}
        password={password}
      />
    </div>
  );
}

// Billing Date Helpers (Integer comparison YYYYMMDD to safely compare dates)
const parseBillingDateToComp = (dStr) => {
  if (!dStr) return 0;
  if (dStr.includes('/')) {
    const parts = dStr.split('/');
    if (parts.length === 3) {
      const [d, m, y] = parts.map(Number);
      if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return y * 10000 + m * 100 + d;
    }
  } else if (dStr.includes('-')) {
    const parts = dStr.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts.map(Number);
      if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return y * 10000 + m * 100 + d;
    }
  }
  return 0;
};

const getBillingTodayComp = () => {
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const ist = new Date(utc + (3600000 * 5.5));
  return ist.getFullYear() * 10000 + (ist.getMonth() + 1) * 100 + ist.getDate();
};

// ─── Billing Tab ──────────────────────────────────────────────────────────────
function BillingTab({ password }) {
  const getTodayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const getMonthStartIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  };

  const [filterMode, setFilterMode] = useState('till_date'); // 'till_date' | 'custom'
  const [customFromDate, setCustomFromDate] = useState(getMonthStartIso);
  const [customToDate, setCustomToDate] = useState(getTodayIso);

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending'); // 'pending' | 'paid' | 'all'
  const [modalOrderFilter, setModalOrderFilter] = useState('all'); // 'all' | 'pending'

  // Hidden references for the shareable bill
  const [shareData, setShareData] = useState(null);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);

  const [refreshKey, setRefreshKey] = useState(0);
  const [recordAmount, setRecordAmount] = useState('');
  const [recordMethod, setRecordMethod] = useState('Gpay');
  const [recordDate, setRecordDate] = useState(getTodayIso);
  const [isRecording, setIsRecording] = useState(false);

  const periodLabel = filterMode === 'till_date'
    ? `Till Date (${formatInputToDate(getTodayIso())})`
    : customFromDate === customToDate
      ? formatInputToDate(customFromDate)
      : `${formatInputToDate(customFromDate)} to ${formatInputToDate(customToDate)}`;

  const periodFileTag = filterMode === 'till_date'
    ? `TillDate_${getTodayIso()}`
    : `${customFromDate}_to_${customToDate}`;

  const openCustomerModal = (cust) => {
    setSelectedCustomer(cust);
    setModalOrderFilter('all');
    const unpaidIds = (cust.unpaidOrders || []).map(o => o.orderId || o.id);
    setSelectedOrderIds(unpaidIds);
    setRecordAmount(cust.totalPending > 0 ? String(cust.totalPending) : '');
  };

  const syncRecordAmountFromSelected = (ids, cust) => {
    if (!cust) return;
    const idSet = new Set(ids);
    const sum = (cust.unpaidOrders || [])
      .filter(o => idSet.has(o.orderId || o.id))
      .reduce((acc, o) => acc + (Number(o.outstanding) || 0), 0);
    setRecordAmount(sum > 0 ? String(sum) : '');
  };

  const toggleOrderSelection = (order) => {
    if (!selectedCustomer) return;
    const id = order.orderId || order.id;
    const nextIds = selectedOrderIds.includes(id)
      ? selectedOrderIds.filter(x => x !== id)
      : [...selectedOrderIds, id];
    setSelectedOrderIds(nextIds);
    syncRecordAmountFromSelected(nextIds, selectedCustomer);
  };

  const handleSelectAllPending = () => {
    if (!selectedCustomer) return;
    const allIds = (selectedCustomer.unpaidOrders || []).map(o => o.orderId || o.id);
    setSelectedOrderIds(allIds);
    syncRecordAmountFromSelected(allIds, selectedCustomer);
  };

  const handleClearPendingSelection = () => {
    setSelectedOrderIds([]);
    setRecordAmount('');
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const totalToPay = Number(recordAmount);
    if (isNaN(totalToPay) || totalToPay <= 0) return alert('Enter a valid amount');
    
    setIsRecording(true);
    try {
      let remaining = totalToPay;
      const updates = [];
      const [year, month, day] = recordDate.split('-');
      const formattedDate = `${day}/${month}/${year}`;
      
      const selectedSet = new Set(selectedOrderIds);
      const baseUnpaid = [...selectedCustomer.unpaidOrders].filter(o => o.outstanding > 0);
      const ordersToPay = selectedOrderIds.length > 0
        ? baseUnpaid.filter(o => selectedSet.has(o.orderId || o.id))
        : baseUnpaid;
      
      for (const order of ordersToPay) {
        if (remaining <= 0) break;
        const applyAmt = Math.min(order.outstanding, remaining);
        remaining -= applyAmt;
        const newPaid = (order.directPaid !== undefined ? order.directPaid : order.paid || 0) + applyAmt;
        
        updates.push({
          orderId: order.orderId || order.id,
          paymentReceived: true,
          paymentMethod: recordMethod,
          amountReceived: newPaid,
          paymentDate: formattedDate
        });
      }
      
      if (remaining > 0) {
        if (updates.length > 0) {
           updates[updates.length - 1].amountReceived += remaining;
        } else if (selectedCustomer.unpaidOrders.length > 0) {
           const lastOrder = selectedCustomer.unpaidOrders[selectedCustomer.unpaidOrders.length - 1];
           updates.push({
             orderId: lastOrder.orderId || lastOrder.id,
             paymentReceived: true,
             paymentMethod: recordMethod,
             amountReceived: (lastOrder.directPaid !== undefined ? lastOrder.directPaid : lastOrder.paid || 0) + remaining,
             paymentDate: formattedDate
           });
        } else if (selectedCustomer.orders.length > 0) {
           const lastOrder = selectedCustomer.orders[selectedCustomer.orders.length - 1];
           updates.push({
             orderId: lastOrder.orderId || lastOrder.id,
             paymentReceived: true,
             paymentMethod: recordMethod,
             amountReceived: (lastOrder.directPaid !== undefined ? lastOrder.directPaid : lastOrder.paid || 0) + remaining,
             paymentDate: formattedDate
           });
        }
      }
      
      const res = await fetch('/api/admin/orders/payment/batch', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-admin-password': password },
        body: JSON.stringify({ updates })
      });
      if (!res.ok) throw new Error('Failed to record payment');
      
      alert('Payment recorded successfully!');
      setRecordAmount('');
      setSelectedOrderIds([]);
      setSelectedCustomer(null);
      setRefreshKey(prev => prev + 1);
    } catch (err) {
      alert(err.message || 'Error recording payment');
    } finally {
      setIsRecording(false);
    }
  };

  useEffect(() => {
    const fetchBilling = async () => {
      if (filterMode === 'custom' && (!customFromDate || !customToDate)) return;
      setLoading(true);
      setError('');
      try {
        const params = filterMode === 'till_date'
          ? { all: 'true' }
          : {
              fromDate: formatInputToDate(customFromDate),
              toDate: formatInputToDate(customToDate)
            };
        const res = await getAdminOrders(params, password);
        
        const orders = res.data.orders || [];
        const todayComp = getBillingTodayComp();
        
        // Aggregate all customer orders (both paid and unpaid)
        const groups = {};
        
        for (const order of orders) {
          if (order.status === 'CANCELLED') continue;
          
          const phone = order.phone || 'Unknown';
          if (!groups[phone]) {
            groups[phone] = {
              name: order.name || 'Unknown',
              phone: phone,
              address: order.address || '',
              totalBilled: 0,
              totalPaid: 0,
              totalPending: 0,
              totalUpcoming: 0,
              deliveredOrdersCount: 0,
              upcomingOrdersCount: 0,
              orders: [],
              unpaidOrders: []
            };
          }
          groups[phone].orders.push(order);
        }

        const sortByDateAsc = (a, b) => {
          const [d1, m1, y1] = (a.date || '').split('/').map(Number);
          const [d2, m2, y2] = (b.date || '').split('/').map(Number);
          return new Date(y1, m1 - 1, d1) - new Date(y2, m2 - 1, d2);
        };

        // For each customer, smartly allocate payments across their orders
        Object.values(groups).forEach(cust => {
          cust.orders.sort(sortByDateAsc);

          // Pass 1: compute direct payment, self-allocation, and excess for each order
          cust.orders.forEach(order => {
            const grandTotal = Number(order.grandTotal) || 0;
            let directPaid = 0;
            if (order.paymentReceived) {
              if (order.amountReceived !== undefined && order.amountReceived !== '') {
                const amount = Number(order.amountReceived);
                directPaid = !isNaN(amount) ? amount : grandTotal;
              } else {
                directPaid = grandTotal;
              }
            }
            order.directPaid = directPaid;
            const appliedToSelf = Math.min(grandTotal, directPaid);
            order.paid = appliedToSelf;
            order.outstanding = Math.max(0, grandTotal - appliedToSelf);
            order.excessPaid = Math.max(0, directPaid - grandTotal);
            order.creditNotes = [];
          });

          // Pass 2: credit excess to previous outstanding orders, then forward to upcoming
          cust.orders.forEach((order, idx) => {
            if (order.excessPaid <= 0) return;
            let remaining = order.excessPaid;

            // 1. Credit previous unpaid orders
            for (let prevIdx = idx - 1; prevIdx >= 0 && remaining > 0; prevIdx--) {
              const prev = cust.orders[prevIdx];
              if (prev.outstanding > 0) {
                const credit = Math.min(prev.outstanding, remaining);
                prev.paid += credit;
                prev.outstanding -= credit;
                prev.creditNotes.push(`₹${credit} credited from payment on ${order.date}`);
                order.creditNotes.push(`₹${credit} applied to ${prev.date} order`);
                remaining -= credit;
              }
            }

            // 2. Credit subsequent unpaid orders if excess remains
            for (let nextIdx = idx + 1; nextIdx < cust.orders.length && remaining > 0; nextIdx++) {
              const next = cust.orders[nextIdx];
              if (next.outstanding > 0) {
                const credit = Math.min(next.outstanding, remaining);
                next.paid += credit;
                next.outstanding -= credit;
                next.creditNotes.push(`₹${credit} credited from advance payment on ${order.date}`);
                order.creditNotes.push(`₹${credit} applied in advance to ${next.date} order`);
                remaining -= credit;
              }
            }

            if (remaining > 0) {
              order.paid += remaining;
            }
          });

          // Pass 3: aggregate totals and categorize delivered vs upcoming
          cust.orders.forEach(order => {
            const grandTotal = Number(order.grandTotal) || 0;
            const orderComp = parseBillingDateToComp(order.date);
            const isTillDate = orderComp <= todayComp;
            order.isTillDate = isTillDate;
            order.isFuture = !isTillDate;

            if (isTillDate) {
              cust.totalBilled += grandTotal;
              cust.totalPaid += order.paid;
              cust.deliveredOrdersCount += 1;
              if (order.outstanding > 0) {
                cust.unpaidOrders.push(order);
              }
            } else {
              cust.totalUpcoming += grandTotal;
              cust.upcomingOrdersCount += 1;
              if (order.paid > 0) {
                cust.totalPaid += order.paid;
              }
            }
          });

          cust.totalPending = Math.max(0, cust.totalBilled - cust.totalPaid);
        });

        const customerList = Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));

        setCustomers(customerList);
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to fetch billing data.');
      } finally {
        setLoading(false);
      }
    };

    fetchBilling();
  }, [filterMode, customFromDate, customToDate, password, refreshKey]);

  const handleShare = async (customer) => {
    setShareData(customer);
    // Wait for state to update and component to render
    setTimeout(async () => {
      const nodes = document.querySelectorAll('.bill-capture-node');
      if (nodes.length > 0) {
        try {
          const files = [];
          for (let i = 0; i < nodes.length; i++) {
            const blob = await toBlob(nodes[i], { backgroundColor: '#ffffff', pixelRatio: 2 });
            if (!blob) throw new Error('Failed to create image blob');
            files.push(new File([blob], `Bill_${customer.name}_${periodFileTag}_Part${i+1}.png`, { type: 'image/png' }));
          }
          
          if (navigator.share && navigator.canShare && navigator.canShare({ files })) {
            await navigator.share({
              files,
              title: `Tiffin Bill - ${customer.name}`,
              text: `Here is your tiffin bill (${periodLabel}). Total pending: ₹${customer.totalPending}/-`,
            });
          } else {
            // Fallback for browsers that don't support file sharing (e.g. desktop)
            files.forEach(f => {
              const url = URL.createObjectURL(f);
              const a = document.createElement('a');
              a.href = url;
              a.download = f.name;
              a.click();
              URL.revokeObjectURL(url);
            });
            alert('Your device does not support direct image sharing. The bill has been downloaded instead.');
          }
        } catch (err) {
          console.error('Error sharing bill:', err);
          alert('Failed to generate or share the bill image.');
        }
      }
      setShareData(null);
    }, 100);
  };

  const getWhatsAppUrl = (cust) => {
    if (!cust) return '';
    let phone = (cust.phone || '').replace(/\D/g, '');
    if (phone.length === 10) {
      phone = '91' + phone;
    } else if (phone.length === 11 && phone.startsWith('0')) {
      phone = '91' + phone.slice(1);
    }

    const lines = [
      `*JAIN TIFFIN SERVICE*`,
      `*Bill: ${periodLabel}*`,
      `--------------------------------`,
      `*Customer:* ${cust.name}`,
      `*Phone:* ${cust.phone}`
    ];
    if (cust.address) {
      lines.push(`*Address:* ${cust.address}`);
    }
    lines.push(`--------------------------------`);

    if (cust.totalPending <= 0) {
      lines.push(`*Order Summary:*`);
      lines.push(`• Total Orders: ${cust.orders.length}`);
      lines.push(`• Total Billed: ₹${(cust.totalBilled || 0).toLocaleString('en-IN')}/-`);
      lines.push(`• Total Paid: ₹${(cust.totalPaid || 0).toLocaleString('en-IN')}/-`);
      lines.push(`--------------------------------`);
      lines.push(`*STATUS: PAID IN FULL ✅*`);
      lines.push(`*Balance Due: ₹0/-*`);
    } else {
      lines.push(`*Pending Orders (Till Date):*`);
      (cust.unpaidOrders || []).forEach(o => {
        let line = `• ${o.date}: ${o.itemsSummary} - ₹${o.outstanding}`;
        if (o.paid > 0 && o.outstanding > 0) {
          line += ` (₹${o.paid} paid)`;
        } else if (o.paid > 0 && o.outstanding < 0) {
          line += ` (Excess ₹${o.paid})`;
        }
        lines.push(line);
      });
      lines.push(`--------------------------------`);
      if (cust.totalPaid > 0) {
        const billedCount = cust.deliveredOrdersCount || cust.orders.filter(o => o.isTillDate).length;
        lines.push(`*Total Billed (Till Date):* ₹${(cust.totalBilled || 0).toLocaleString('en-IN')}/- (${billedCount} orders)`);
        lines.push(`*Total Paid:* ₹${(cust.totalPaid || 0).toLocaleString('en-IN')}/-`);
      }
      lines.push(`*Total Pending: ₹${cust.totalPending.toLocaleString('en-IN')}/-*`);
    }

    lines.push(`--------------------------------`);
    lines.push(`*Payment Mode:*`);
    lines.push(`Gpay / PayTM: 87790 84488 (Keyur Shah)`);
    lines.push(``);
    lines.push(`_Thank you for ordering with us!_`);
    lines.push(``);
    lines.push(`*_Kindly ignore this message if payment has already been made, and please share the payment screenshot for our records._*`);

    const text = encodeURIComponent(lines.join('\n'));
    return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
  };

  const searchedCustomers = customers.filter(c => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q)) ||
      (c.address && c.address.toLowerCase().includes(q))
    );
  });

  const pendingCustomers = searchedCustomers.filter(c => c.totalPending > 0);
  const paidCustomers = searchedCustomers.filter(c => c.totalPending <= 0);

  const displayedCustomers = statusFilter === 'pending'
    ? pendingCustomers
    : statusFilter === 'paid'
      ? paidCustomers
      : searchedCustomers;

  const allPendingCount = customers.filter(c => c.totalPending > 0).length;
  const allPaidCount = customers.filter(c => c.totalPending <= 0).length;
  const allTotalCount = customers.length;

  const totalBilledAmt = customers.reduce((sum, c) => sum + c.totalBilled, 0);
  const totalPaidAmt = customers.reduce((sum, c) => sum + c.totalPaid, 0);
  const totalPendingAmt = customers.filter(c => c.totalPending > 0).reduce((sum, c) => sum + c.totalPending, 0);
  const totalUpcomingAmt = customers.reduce((sum, c) => sum + (c.totalUpcoming || 0), 0);

  return (
    <div className="space-y-4">
      {/* Billing Filter Mode & Print */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3 print:hidden">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFilterMode('till_date')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                filterMode === 'till_date'
                  ? 'bg-jts-red text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>📅 Total Outstanding Till Date</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('custom')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                filterMode === 'custom'
                  ? 'bg-jts-red text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>🗓️ Custom Date Range</span>
            </button>
          </div>
          <button onClick={() => window.print()} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition text-xs sm:text-sm flex items-center justify-center gap-2 shrink-0">
            🖨️ Print Report
          </button>
        </div>

        {filterMode === 'custom' && (
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100">
            <div>
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1">From Date</label>
              <input
                type="date"
                value={customFromDate}
                onChange={(e) => setCustomFromDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-jts-red transition"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1">To Date</label>
              <input
                type="date"
                value={customToDate}
                onChange={(e) => setCustomToDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-jts-red transition"
              />
            </div>
          </div>
        )}
      </div>

      {/* Customer Search Bar */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 print:hidden">
        <div className="relative flex items-center">
          <span className="absolute left-3.5 text-gray-400 text-sm pointer-events-none">🔍</span>
          <input 
            type="text" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer by name, mobile number, or address…"
            className="w-full pl-10 pr-9 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-jts-red transition"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute right-3 text-gray-400 hover:text-gray-600 p-1 text-xs rounded-full"
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>
        {searchQuery.trim() && (
          <p className="text-xs text-gray-500 mt-2 px-1">
            Showing {displayedCustomers.length} matching customer{displayedCustomers.length === 1 ? '' : 's'}
          </p>
        )}
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        <button
          onClick={() => setStatusFilter('pending')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            statusFilter === 'pending'
              ? 'bg-jts-red text-white shadow-sm'
              : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <span>⏳ Pending</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
            statusFilter === 'pending' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
          }`}>
            {searchQuery.trim() ? pendingCustomers.length : allPendingCount}
          </span>
        </button>
        
        <button
          onClick={() => setStatusFilter('paid')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            statusFilter === 'paid'
              ? 'bg-green-600 text-white shadow-sm'
              : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <span>✅ Paid in Full</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
            statusFilter === 'paid' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
          }`}>
            {searchQuery.trim() ? paidCustomers.length : allPaidCount}
          </span>
        </button>
        
        <button
          onClick={() => setStatusFilter('all')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            statusFilter === 'all'
              ? 'bg-gray-900 text-white shadow-sm'
              : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
          }`}
        >
          <span>👥 All Customers</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
            statusFilter === 'all' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700'
          }`}>
            {searchQuery.trim() ? searchedCustomers.length : allTotalCount}
          </span>
        </button>
      </div>

      {loading ? (
        <div className="text-center text-sm text-gray-500 py-6 animate-pulse">Loading billing data...</div>
      ) : error ? (
        <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm font-medium">{error}</div>
      ) : customers.length === 0 ? (
        <div className="text-center text-sm text-gray-500 py-6">No orders found for this period.</div>
      ) : displayedCustomers.length === 0 ? (
        <div className="text-center text-sm text-gray-500 py-10 bg-white rounded-2xl border border-gray-100 p-6">
          <p className="text-3xl mb-2">🔍</p>
          <p className="font-bold text-gray-700">No customers found</p>
          <p className="text-xs text-gray-400 mt-1">
            {searchQuery.trim()
              ? `No customers matching "${searchQuery}" in ${statusFilter} list`
              : statusFilter === 'pending'
                ? 'No pending payments for this period! All customers are paid in full. 🎉'
                : 'No customers found for this filter.'}
          </p>
          {searchQuery.trim() && (
            <button 
              onClick={() => setSearchQuery('')}
              className="mt-3 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition"
            >
              Clear Search
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {displayedCustomers.map((cust) => {
            const isPaid = cust.totalPending <= 0;
            const isPartial = cust.totalPaid > 0 && cust.totalPending > 0;
            
            return (
              <div 
                key={cust.phone} 
                className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:shadow-md transition"
                onClick={() => openCustomerModal(cust)}
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-gray-900 text-lg">{cust.name}</p>
                    {isPaid ? (
                      <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs font-bold rounded-full">Paid in Full ✅</span>
                    ) : isPartial ? (
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-xs font-bold rounded-full">Partially Paid ⚠️</span>
                    ) : (
                      <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs font-bold rounded-full">Pending ⏳</span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500">{cust.phone}</p>
                  <div className="flex items-center gap-3 text-sm mt-1 flex-wrap">
                    {cust.totalPending > 0 ? (
                      <span className="font-bold text-jts-red">
                        Pending: ₹{cust.totalPending.toLocaleString('en-IN')}/-
                      </span>
                    ) : (
                      <span className="font-bold text-green-600">
                        Paid: ₹{cust.totalPaid.toLocaleString('en-IN')}/-
                      </span>
                    )}
                    <span className="text-xs text-gray-400">
                      • {cust.deliveredOrdersCount || cust.orders.filter(o => o.isTillDate).length} delivered (₹{cust.totalBilled.toLocaleString('en-IN')})
                      {cust.upcomingOrdersCount > 0 && ` • ${cust.upcomingOrdersCount} scheduled (₹${(cust.totalUpcoming || 0).toLocaleString('en-IN')})`}
                      {isPartial && ` • ₹${cust.totalPaid.toLocaleString('en-IN')} paid`}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <a 
                    href={getWhatsAppUrl(cust)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={`Send bill to ${cust.name} on WhatsApp`}
                    className="bg-green-600 hover:bg-green-700 text-white font-semibold py-2 px-3 rounded-xl text-sm flex items-center gap-1.5 transition shadow-sm"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    <span className="text-xs font-bold">WhatsApp</span>
                  </a>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleShare(cust); }}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2 px-3 rounded-xl text-sm flex items-center gap-1.5 transition"
                    title="Share or download bill image"
                  >
                    <span>📤</span>
                    <span className="text-xs font-medium">Image</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Financial Summary Card (Bottom of Page) */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 print:hidden">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-3">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Billing Totals</span>
          <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-2.5 py-0.5 rounded-full">{periodLabel}</span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-gray-100 text-center">
          <div className="px-2">
            <p className="text-xs text-gray-400 font-medium mb-0.5 uppercase tracking-wide">Total Billed</p>
            <p className="text-lg sm:text-2xl font-black text-gray-900">
              ₹{totalBilledAmt.toLocaleString('en-IN')}/-
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {allTotalCount} customer{allTotalCount === 1 ? '' : 's'}
              {totalUpcomingAmt > 0 ? ` • ₹${totalUpcomingAmt.toLocaleString('en-IN')} scheduled` : ''}
            </p>
          </div>
          <div className="px-2">
            <p className="text-xs text-green-600 font-medium mb-0.5 uppercase tracking-wide">Total Received</p>
            <p className="text-lg sm:text-2xl font-black text-green-600">
              ₹{totalPaidAmt.toLocaleString('en-IN')}/-
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">{allPaidCount} paid in full</p>
          </div>
          <div className="px-2">
            <p className="text-xs text-jts-red font-medium mb-0.5 uppercase tracking-wide">Outstanding</p>
            <p className="text-lg sm:text-2xl font-black text-jts-red">
              ₹{totalPendingAmt.toLocaleString('en-IN')}/-
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">{allPendingCount} pending</p>
          </div>
        </div>
      </div>

      {/* Hidden Bill Template for capturing */}
      {shareData && (() => {
        const billOrders = shareData.orders && shareData.orders.length > 0 ? shareData.orders : shareData.unpaidOrders;
        const totalPages = Math.max(1, Math.ceil(billOrders.length / 12));
        
        return (
          <div className="absolute top-[-9999px] left-[-9999px]">
            {Array.from({ length: totalPages }).map((_, i) => {
              const pageOrders = billOrders.slice(i * 12, (i + 1) * 12);
              const isLastPage = i === totalPages - 1;
              
              return (
                <div key={i} className="bill-capture-node bg-white p-6 w-[450px] border border-gray-100 mb-10">
                  <div className="text-center border-b border-gray-200 pb-4 mb-4">
                    <h2 className="text-2xl font-black text-gray-900 uppercase" style={{ fontFamily: "'Oswald', sans-serif" }}>Jain Tiffin Service</h2>
                    <p className="text-sm text-gray-500 mt-1">Bill - {periodLabel} {totalPages > 1 ? `(Part ${i+1}/${totalPages})` : ''}</p>
                  </div>
                  
                  {i === 0 && (
                    <div className="mb-4">
                      <p className="font-bold text-gray-900">{shareData.name}</p>
                      <p className="text-sm text-gray-600">{shareData.phone}</p>
                      <p className="text-sm text-gray-600 mt-1">{shareData.address}</p>
                    </div>
                  )}

                  <div className="space-y-3 mb-4">
                    <div className="flex justify-between text-xs font-semibold text-gray-400 uppercase border-b border-gray-100 pb-1">
                      <span>Date & Items</span>
                      <span>Amount</span>
                    </div>
                    {pageOrders.map((order, idx) => (
                      <div key={order.orderId || idx} className="flex justify-between text-sm py-2 border-b border-gray-50 items-start gap-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-gray-800">{order.date}</span>
                          <span className="text-xs text-gray-500 mt-0.5">{order.itemsSummary}</span>
                          {order.isFuture && !order.paid ? (
                            <span className="text-[10px] text-blue-600 font-bold mt-0.5">Scheduled 🕒</span>
                          ) : order.outstanding <= 0 || order.paid >= order.grandTotal ? (
                            <span className="text-[10px] text-green-600 font-bold mt-0.5">Paid ✅</span>
                          ) : order.paid > 0 && order.outstanding > 0 ? (
                            <span className="text-[10px] text-orange-600 font-bold mt-0.5">Partial: ₹{order.paid} paid</span>
                          ) : (
                            <span className="text-[10px] text-red-600 font-bold mt-0.5">Due: ₹{order.outstanding}</span>
                          )}
                        </div>
                        <div className="text-right shrink-0 mt-0.5">
                          <span className="font-bold text-gray-900">₹{(order.grandTotal || 0).toLocaleString('en-IN')}</span>
                          {!order.isFuture && order.outstanding > 0 && order.outstanding !== order.grandTotal && (
                            <span className="block text-[10px] text-jts-red font-bold">Due: ₹{order.outstanding}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {isLastPage && (
                    <div className="space-y-2 mt-6">
                      <div className="flex justify-between items-center text-xs text-gray-500 px-1">
                        <span>Total Billed ({shareData.deliveredOrdersCount ?? shareData.orders.filter(o => o.isTillDate).length} delivered):</span>
                        <span className="font-bold text-gray-700">₹{(shareData.totalBilled || 0).toLocaleString('en-IN')}/-</span>
                      </div>
                      {shareData.upcomingOrdersCount > 0 && (
                        <div className="flex justify-between items-center text-xs text-blue-600 px-1">
                          <span>Upcoming ({shareData.upcomingOrdersCount} scheduled):</span>
                          <span className="font-bold">₹{(shareData.totalUpcoming || 0).toLocaleString('en-IN')}/-</span>
                        </div>
                      )}
                      {shareData.totalPaid > 0 && (
                        <div className="flex justify-between items-center text-xs text-green-600 px-1">
                          <span>Total Paid:</span>
                          <span className="font-bold">₹{(shareData.totalPaid || 0).toLocaleString('en-IN')}/-</span>
                        </div>
                      )}
                      <div className={`flex justify-between items-center ${shareData.totalPending > 0 ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'} rounded-xl p-3 border`}>
                        <span className={`font-bold ${shareData.totalPending > 0 ? 'text-red-700' : 'text-green-700'} uppercase text-xs`}>
                          {shareData.totalPending > 0 ? 'Total Pending' : 'Status'}
                        </span>
                        <span className={`font-black ${shareData.totalPending > 0 ? 'text-jts-red' : 'text-green-700'} text-xl`}>
                          {shareData.totalPending > 0 ? `₹${shareData.totalPending.toLocaleString('en-IN')}/-` : 'PAID IN FULL ✅'}
                        </span>
                      </div>
                    </div>
                  )}
                  
                  <div className="text-center mt-6 pt-4 border-t border-gray-200">
                    <p className="text-xs text-gray-400 font-medium">Thank you for ordering with us!</p>
                    <p className="text-[10px] text-gray-400 mt-1">Gpay / PayTM: 87790 84488 (Keyur Shah)</p>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Detail Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4" onClick={() => setSelectedCustomer(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-center shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-gray-900 text-lg">{selectedCustomer.name}</h3>
                  {selectedCustomer.totalPending <= 0 ? (
                    <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs font-bold rounded-full">Paid ✅</span>
                  ) : selectedCustomer.totalPaid > 0 ? (
                    <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-xs font-bold rounded-full">Partial ⚠️</span>
                  ) : null}
                </div>
                <p className="text-xs text-gray-500">{selectedCustomer.phone} • {periodLabel}</p>
              </div>
              <button onClick={() => setSelectedCustomer(null)} className="p-2 hover:bg-gray-100 rounded-xl transition text-gray-500">✕</button>
            </div>
            
            <div className="p-5 overflow-y-auto space-y-4">
              
              {/* Record Payment form - only if customer has pending amount */}
              {selectedCustomer.totalPending > 0 && (
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-bold text-blue-900 text-sm">Record Payment</h4>
                    {selectedCustomer.unpaidOrders.length > 0 && (
                      <span className="text-[11px] font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                        {selectedOrderIds.length} of {selectedCustomer.unpaidOrders.length} pending selected
                      </span>
                    )}
                  </div>
                  <form onSubmit={handleRecordPayment} className="space-y-3">
                    <div className="flex gap-2">
                      <input 
                        type="number" 
                        placeholder={`Amount (Pending: ₹${selectedCustomer.totalPending})`} 
                        value={recordAmount}
                        onChange={e => setRecordAmount(e.target.value)}
                        className="w-full px-3 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-sm bg-white font-semibold"
                        required
                      />
                      <select 
                        value={recordMethod} 
                        onChange={e => setRecordMethod(e.target.value)}
                        className="px-3 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-sm bg-white"
                      >
                        <option value="Gpay">Gpay</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                    <div className="flex gap-2 items-center">
                      <input 
                        type="date" 
                        value={recordDate}
                        onChange={e => setRecordDate(e.target.value)}
                        className="flex-1 px-3 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-400 outline-none text-sm bg-white"
                        required
                      />
                      <button 
                        type="submit" 
                        disabled={isRecording}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition text-sm disabled:opacity-50 shrink-0"
                      >
                        {isRecording ? '...' : 'Save'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Balance Summary Box */}
              <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 grid grid-cols-3 divide-x divide-gray-200 text-center">
                <div>
                  <span className="block text-[11px] text-gray-500 font-medium">Billed (Till Date)</span>
                  <span className="font-bold text-gray-900 text-sm">₹{(selectedCustomer.totalBilled || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-gray-500 font-medium">Paid</span>
                  <span className="font-bold text-green-600 text-sm">₹{(selectedCustomer.totalPaid || 0).toLocaleString('en-IN')}</span>
                </div>
                <div>
                  <span className="block text-[11px] text-gray-500 font-medium">Outstanding</span>
                  <span className={`font-black text-sm ${selectedCustomer.totalPending > 0 ? 'text-jts-red' : 'text-green-600'}`}>
                    ₹{(selectedCustomer.totalPending || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {selectedCustomer.totalUpcoming > 0 && (
                <div className="bg-blue-50 border border-blue-100 rounded-xl py-1.5 px-3 text-center">
                  <span className="text-xs text-blue-800 font-semibold">
                    🕒 Scheduled (Upcoming): ₹{(selectedCustomer.totalUpcoming || 0).toLocaleString('en-IN')} ({selectedCustomer.upcomingOrdersCount} order{selectedCustomer.upcomingOrdersCount === 1 ? '' : 's'})
                  </span>
                </div>
              )}

              {/* Order Filter & Selection Controls in Modal */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">
                    Orders ({selectedCustomer.orders.length})
                  </span>
                  {selectedCustomer.unpaidOrders.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={handleSelectAllPending}
                        className="text-blue-600 hover:underline font-semibold"
                      >
                        Select All
                      </button>
                      <span className="text-gray-300">|</span>
                      <button
                        type="button"
                        onClick={handleClearPendingSelection}
                        className="text-gray-500 hover:underline font-semibold"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                {selectedCustomer.unpaidOrders.length > 0 && selectedCustomer.totalPaid > 0 && (
                  <div className="flex gap-1 text-xs">
                    <button
                      onClick={() => setModalOrderFilter('all')}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        modalOrderFilter === 'all' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      All ({selectedCustomer.orders.length})
                    </button>
                    <button
                      onClick={() => setModalOrderFilter('pending')}
                      className={`px-2 py-1 rounded-md font-semibold ${
                        modalOrderFilter === 'pending' ? 'bg-jts-red text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      Pending ({selectedCustomer.unpaidOrders.length})
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {(modalOrderFilter === 'pending' ? selectedCustomer.unpaidOrders : selectedCustomer.orders).map((order, idx) => {
                  const orderKey = order.orderId || order.id;
                  const isOrderPaid = order.outstanding <= 0 || order.paid >= order.grandTotal;
                  const isOrderPartial = order.paid > 0 && order.outstanding > 0;
                  const isOrderFuture = order.isFuture && !isOrderPaid;
                  const isSelectable = !isOrderPaid && !isOrderFuture;
                  const isChecked = isSelectable && selectedOrderIds.includes(orderKey);
                  
                  return (
                    <div
                      key={orderKey || idx}
                      onClick={isSelectable ? () => toggleOrderSelection(order) : undefined}
                      className={`rounded-xl p-3 border transition ${
                        isSelectable ? 'cursor-pointer' : ''
                      } ${
                        isChecked
                          ? 'bg-blue-50/60 border-blue-300'
                          : 'bg-gray-50 border-gray-100'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1.5 border-b border-gray-200 pb-1.5">
                        <div className="flex items-center gap-2">
                          {isSelectable && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleOrderSelection(order)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                              aria-label={`Select order on ${order.date} for payment`}
                            />
                          )}
                          <span className="font-bold text-gray-800 text-sm">{order.date}</span>
                          {(order.isBulk || order.category === 'Bulk Food') && (
                            <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-1.5 py-0.5 rounded">🍲 Bulk Food</span>
                          )}
                          {isOrderPaid ? (
                            <span className="text-[10px] bg-green-100 text-green-700 font-bold px-1.5 py-0.5 rounded">Paid ✅</span>
                          ) : isOrderPartial ? (
                            <span className="text-[10px] bg-amber-100 text-amber-700 font-bold px-1.5 py-0.5 rounded">Partial ⚠️</span>
                          ) : isOrderFuture ? (
                            <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0.5 rounded">Scheduled 🕒</span>
                          ) : (
                            <span className="text-[10px] bg-red-100 text-red-700 font-bold px-1.5 py-0.5 rounded">Pending ⏳</span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-gray-900 text-sm">₹{(order.grandTotal || 0).toLocaleString('en-IN')}</span>
                          {!isOrderFuture && order.outstanding > 0 && order.outstanding !== order.grandTotal && (
                            <span className="block text-[11px] text-jts-red font-bold">Due: ₹{order.outstanding}</span>
                          )}
                        </div>
                      </div>
                      {(order.isBulk || order.category === 'Bulk Food') && order.persons && order.ratePerPerson !== undefined ? (
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-jts-navy">
                            👥 {order.persons} persons × ₹{Number(order.ratePerPerson).toLocaleString('en-IN')}/person
                          </p>
                          <p className="text-xs text-gray-600 leading-relaxed">
                            <strong>Items:</strong> {(order.bulkMenuItems || (order.items || []).map(i => i.name || i.item)).join(', ')}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-600 leading-relaxed">{order.itemsSummary}</p>
                      )}
                      {order.directPaid > 0 && (
                        <p className="text-[11px] text-green-700 font-medium mt-1 pt-1 border-t border-gray-100 border-dashed">
                          Payment: ₹{order.directPaid} received {order.paymentMethod ? `via ${order.paymentMethod}` : ''} {order.paymentDate ? `on ${order.paymentDate}` : ''}
                        </p>
                      )}
                      {order.creditNotes && order.creditNotes.length > 0 && (
                        <div className="mt-1 space-y-0.5 pt-1 border-t border-gray-100 border-dashed">
                          {order.creditNotes.map((note, nIdx) => (
                            <p key={nIdx} className="text-[11px] text-emerald-600 font-medium">
                              ↳ {note}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            
            <div className="p-4 border-t border-gray-100 shrink-0 flex gap-2">
              <a 
                href={getWhatsAppUrl(selectedCustomer)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2 shadow-sm text-sm"
              >
                <WhatsAppIcon className="w-5 h-5" />
                <span>Send on WhatsApp</span>
              </a>
              <button 
                onClick={() => { setSelectedCustomer(null); handleShare(selectedCustomer); }}
                className="py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition flex items-center justify-center gap-1.5 shadow-sm text-sm"
                title="Share or download bill image"
              >
                <span>📤 Image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatDateToInput(dStr) {
  if (!dStr || !/^\d{2}\/\d{2}\/\d{4}$/.test(dStr)) return '';
  const [d, m, y] = dStr.split('/');
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function formatInputToDate(isoStr) {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return '';
  const [y, m, d] = isoStr.split('-');
  return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
}

// ─── Tab 5: Settings ───────────────────────────────────────────────────────────
function SettingsTab({ password, currentMetadata, onMetadataSaved }) {
  const [metadata, setMetadata] = useState({
    lunchCutoff: '05:00',
    choviarCutoff: '11:00',
    betaTesting: 'No',
    namkeenAvailable: 'No',
    saladAvailable: 'No',
    tiffinMatrix: {
      "Mini Lunch": { Roti: 3, Paratha: 3, Puri: 3, Namkeen: 1, Salad: 1, Farsan: 1, Sweet: 1, Sabji: 0.5, Dal: 0.5, Rice: 0.5 },
      "Brunch": { Roti: 6, Paratha: 4, Puri: 6, Namkeen: 1, Salad: 1, Farsan: 1, Sweet: 1, Sabji: 1, Dal: 0.5, Rice: 0.5 },
      "Full Lunch": { Roti: 6, Paratha: 4, Puri: 6, Namkeen: 1, Salad: 1, Farsan: 1, Sweet: 1, Sabji: 1, Dal: 1, Rice: 1 },
      "Family Meal": { Roti: 9, Paratha: 6, Puri: 9, Namkeen: 2, Salad: 2, Farsan: 2, Sweet: 2, Sabji: 1.5, Dal: 1.5, Rice: 1.5 }
    },
    ...currentMetadata
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (currentMetadata && Object.keys(currentMetadata).length > 0) {
      setMetadata(prev => ({ ...prev, ...currentMetadata }));
    }
  }, [currentMetadata]);

  const updateMeta = (field, value) => setMetadata(prev => ({ ...prev, [field]: value }));
  const updateMatrix = (tiffin, field, value) => {
    setMetadata(prev => ({
      ...prev,
      tiffinMatrix: {
        ...prev.tiffinMatrix,
        [tiffin]: { ...prev.tiffinMatrix[tiffin], [field]: parseFloat(value) || 0 }
      }
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setMsg('');
    try {
      // Just update metadata. We need to preserve currentMenu.
      const menuRes = await fetch('/api/menu');
      const menuData = await menuRes.json();
      const currentItems = menuData.menu || [];
      await updateAdminMenu({ items: currentItems, metadata }, password);
      setMsg('✅ Settings saved successfully!');
      if (onMetadataSaved) onMetadataSaved(metadata);
    } catch (err) {
      setMsg('❌ ' + (err.response?.data?.error || 'Failed to save settings.'));
      setTimeout(() => setMsg(''), 4000);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Cutoff Times */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-4">
        <h3 className="text-sm font-bold text-gray-800 border-b pb-2">Cutoff Times (24hr format)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Lunch Cutoff Time</label>
            <div className="flex gap-2">
              <input type="time" value={metadata.lunchCutoff || '05:00'} onChange={e => updateMeta('lunchCutoff', e.target.value)} className="w-1/2 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
              <select value={metadata.lunchCutoffDay || 'Same Day'} onChange={e => updateMeta('lunchCutoffDay', e.target.value)} className="w-1/2 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none">
                <option value="Same Day">Same Day</option>
                <option value="Previous Day">Previous Day</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide block mb-1">Choviar Cutoff Time</label>
            <div className="flex gap-2">
              <input type="time" value={metadata.choviarCutoff || '11:00'} onChange={e => updateMeta('choviarCutoff', e.target.value)} className="w-1/2 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
              <select value={metadata.choviarCutoffDay || 'Same Day'} onChange={e => updateMeta('choviarCutoffDay', e.target.value)} className="w-1/2 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none">
                <option value="Same Day">Same Day</option>
                <option value="Previous Day">Previous Day</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Pricing Settings */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-4">
        <h3 className="text-sm font-bold text-gray-800 border-b pb-2">Pricing Settings</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Roti Price</label>
            <input type="number" value={metadata.rotiPrice || ''} onChange={e => updateMeta('rotiPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Puri Price</label>
            <input type="number" value={metadata.puriPrice || ''} onChange={e => updateMeta('puriPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Paratha Price</label>
            <input type="number" value={metadata.parathaPrice || ''} onChange={e => updateMeta('parathaPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Thepla Price</label>
            <input type="number" value={metadata.theplaPrice || ''} onChange={e => updateMeta('theplaPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Sabji (Half)</label>
            <input type="number" value={metadata.sabjiHalfPrice || ''} onChange={e => updateMeta('sabjiHalfPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Sabji (Full)</label>
            <input type="number" value={metadata.sabjiFullPrice || ''} onChange={e => updateMeta('sabjiFullPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Dal / Kadhi (Half)</label>
            <input type="number" value={metadata.dalHalfPrice || ''} onChange={e => updateMeta('dalHalfPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Dal / Kadhi (Full)</label>
            <input type="number" value={metadata.dalFullPrice || ''} onChange={e => updateMeta('dalFullPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Rice (Half)</label>
            <input type="number" value={metadata.riceHalfPrice || ''} onChange={e => updateMeta('riceHalfPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wide">Rice (Full)</label>
            <input type="number" value={metadata.riceFullPrice || ''} onChange={e => updateMeta('riceFullPrice', e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none" />
          </div>
        </div>
        
        {/* Testing Mode */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-blue-900">Beta Testing Mode</p>
            <p className="text-[10px] font-medium text-blue-700">Disables all timing restrictions for ordering</p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <div className={`w-12 h-6 rounded-full flex items-center transition-colors ${metadata.betaTesting === 'Yes' ? 'bg-blue-600' : 'bg-gray-300'}`}>
              <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${metadata.betaTesting === 'Yes' ? 'translate-x-6' : 'translate-x-1'}`} />
            </div>
            <input type="checkbox" className="hidden" checked={metadata.betaTesting === 'Yes'} onChange={e => updateMeta('betaTesting', e.target.checked ? 'Yes' : 'No')} />
          </label>
        </div>
      </div>

      {/* Outside Borivali Delivery (Dabbawala Holiday) */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-4">
        <div className="flex items-center justify-between border-b pb-2">
          <div className="flex items-center gap-2">
            <span className="text-xl">🚫</span>
            <div>
              <h3 className="text-sm font-bold text-gray-800">Outside Borivali Delivery (Dabbawala Holiday)</h3>
              <p className="text-[11px] text-gray-500">Block outside Borivali orders for a specific day due to Dabbawala Mama Holiday</p>
            </div>
          </div>
          {metadata.outsideBlockedDate ? (
            <span className="bg-red-100 text-red-700 text-xs font-bold px-2.5 py-1 rounded-full border border-red-200 animate-pulse">
              Blocked: {metadata.outsideBlockedDate}
            </span>
          ) : (
            <span className="bg-green-100 text-green-700 text-xs font-bold px-2.5 py-1 rounded-full border border-green-200">
              Deliveries Open
            </span>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-xs font-semibold text-gray-600 sm:w-32">Blocked Date:</label>
            <input
              type="date"
              value={formatDateToInput(metadata.outsideBlockedDate)}
              onChange={e => updateMeta('outsideBlockedDate', formatInputToDate(e.target.value))}
              className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-jts-red focus:outline-none"
            />
            {metadata.outsideBlockedDate && (
              <button
                type="button"
                onClick={() => updateMeta('outsideBlockedDate', '')}
                className="text-xs text-red-600 hover:text-red-800 font-bold px-2.5 py-1.5 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 transition"
              >
                ✕ Clear Block
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] text-gray-500 font-medium">Quick Select:</span>
            <button
              type="button"
              onClick={() => {
                const today = new Date();
                const dStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
                updateMeta('outsideBlockedDate', dStr);
              }}
              className="text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 py-1 rounded-lg border border-gray-300 transition"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                const tmrw = new Date();
                tmrw.setDate(tmrw.getDate() + 1);
                const dStr = `${String(tmrw.getDate()).padStart(2, '0')}/${String(tmrw.getMonth() + 1).padStart(2, '0')}/${tmrw.getFullYear()}`;
                updateMeta('outsideBlockedDate', dStr);
              }}
              className="text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 px-2.5 py-1 rounded-lg border border-gray-300 transition"
            >
              Tomorrow
            </button>
          </div>

          <p className="text-[11px] text-gray-500 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
            ⚠️ When set, customers outside Borivali cannot place orders for this date, and a flashing warning banner will appear on the customer menu page.
          </p>
        </div>
      </div>

      {/* Tiffin Matrix */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm flex flex-col gap-4">
        <h3 className="text-sm font-bold text-gray-800 border-b pb-2">Tiffin Quantities Matrix</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-center text-[10px] sm:text-xs min-w-[500px]">
            <thead>
              <tr className="bg-gray-100 text-gray-500 uppercase tracking-wide">
                <th className="p-2 text-left">Tiffin</th>
                <th className="p-2">Roti</th>
                <th className="p-2">Paratha</th>
                <th className="p-2">Puri</th>
                <th className="p-2">Namkeen</th>
                <th className="p-2">Salad</th>
                <th className="p-2">Farsan</th>
                <th className="p-2">Sweet</th>
                <th className="p-2">Sabji</th>
                <th className="p-2">Dal</th>
                <th className="p-2">Rice</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(metadata.tiffinMatrix || {}).map(tiffin => (
                <tr key={tiffin} className="border-t border-gray-100">
                  <td className="p-2 text-left font-bold text-gray-700">{tiffin}</td>
                  {['Roti', 'Paratha', 'Puri', 'Namkeen', 'Salad', 'Farsan', 'Sweet', 'Sabji', 'Dal', 'Rice'].map(field => (
                    <td key={field} className="p-1">
                      <input type="number" min="0" step="0.5" value={metadata.tiffinMatrix[tiffin][field] || 0} onChange={e => updateMatrix(tiffin, field, e.target.value)} className="w-full min-w-[50px] text-center border border-gray-200 rounded px-1 py-1 focus:ring-1 focus:ring-jts-red" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Save Button */}
      {msg && <div className={`p-3 rounded-lg text-sm font-bold shadow-sm ${msg.includes('✅') ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{msg}</div>}
      <button onClick={handleSave} disabled={saving} className={`w-full py-3.5 rounded-xl font-black text-white text-sm tracking-wide transition shadow-sm ${saving ? 'bg-red-300 cursor-not-allowed' : 'bg-jts-red hover:bg-jts-crimson'}`}>
        {saving ? 'SAVING...' : '💾 SAVE SETTINGS'}
      </button>
    </div>
  );
}

const ADMIN_SESSION_KEY = 'jts_admin_session';
const ADMIN_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days of inactivity

function readStoredAdminSession() {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.password !== 'string' || !parsed.password) return null;
    const lastOpenedAt = Number(parsed.lastOpenedAt) || 0;
    if (Date.now() - lastOpenedAt > ADMIN_SESSION_TTL_MS) {
      localStorage.removeItem(ADMIN_SESSION_KEY);
      return null;
    }
    // Slide the 30-day inactivity window forward on every page open
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({
      password: parsed.password,
      lastOpenedAt: Date.now()
    }));
    return parsed.password;
  } catch {
    return null;
  }
}

function saveStoredAdminSession(password) {
  try {
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({
      password,
      lastOpenedAt: Date.now()
    }));
  } catch { /* ignore storage quota/privacy errors */ }
}

function clearStoredAdminSession() {
  try {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch { /* ignore */ }
}

export default function AdminPage() {
  const [initialPassword] = useState(() => readStoredAdminSession());
  const [adminPassword, setAdminPassword] = useState(initialPassword || '');
  const [authenticated, setAuthenticated] = useState(!!initialPassword);
  const [authError, setAuthError]         = useState('');
  const [activeTab, setActiveTab]         = useState(() => {
    try {
      return sessionStorage.getItem('jts_admin_tab') || 'menu';
    } catch {
      return 'menu';
    }
  }); // menu | orders | kitchen
  const [currentMenu, setCurrentMenu]     = useState([]);
  const [currentMetadata, setCurrentMetadata] = useState({});

  useEffect(() => {
    document.title = 'JTS Admin';
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('jts_admin_tab', activeTab);
    } catch { /* ignore */ }
  }, [activeTab]);

  // Verify restored session & hydrate menu/metadata on initial load
  useEffect(() => {
    if (!initialPassword) return;
    let cancelled = false;

    (async () => {
      try {
        await getAdminOrders({}, initialPassword);
        if (cancelled) return;
        saveStoredAdminSession(initialPassword);
        try {
          const menuRes = await fetch('/api/menu');
          const menuData = await menuRes.json();
          if (!cancelled) {
            setCurrentMenu(menuData.menu || []);
            setCurrentMetadata(menuData.metadata || {});
          }
        } catch { /* ignore */ }
      } catch (err) {
        if (!cancelled && err.response?.status === 401) {
          clearStoredAdminSession();
          setAdminPassword('');
          setAuthenticated(false);
          setAuthError('Session expired or password changed. Please sign in again.');
        }
      }
    })();

    return () => { cancelled = true; };
  }, [initialPassword]);

  const handleLogin = async (pass) => {
    setAuthError('');
    try {
      await getAdminOrders({}, pass);
      saveStoredAdminSession(pass);
      setAdminPassword(pass);
      setAuthenticated(true);
      // Also fetch current menu
      try {
        const menuRes = await fetch('/api/menu');
        const menuData = await menuRes.json();
        setCurrentMenu(menuData.menu || []);
        setCurrentMetadata(menuData.metadata || {});
      } catch { /* ignore */ }
    } catch (err) {
      if (err.response?.status === 401) {
        setAuthError('Incorrect password. Please try again.');
      } else {
        setAuthError(err.response?.data?.error || 'Unable to sign in right now.');
      }
    }
  };

  const handleLogout = () => {
    clearStoredAdminSession();
    setAdminPassword('');
    setAuthenticated(false);
    setAuthError('');
  };

  const selectTab = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authenticated) {
    return <LoginScreen onLogin={handleLogin} authError={authError} />;
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Frozen Top Panel (Header + Tabs) */}
      <header className="sticky top-0 z-40 bg-white shadow-sm border-b border-gray-100">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <JtsLogo className="w-9 h-9 flex-shrink-0" />
          <div className="flex-1">
            <h1 className="font-bold text-gray-900 text-sm leading-tight" style={{ fontFamily: "'Oswald', sans-serif" }}>
              Admin Panel
            </h1>
            <p className="text-xs text-gray-500">Jain Tiffin Service</p>
          </div>
          <button
            onClick={handleLogout}
            className="text-xs font-semibold text-gray-500 hover:text-jts-red px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition print:hidden"
            title="Sign out from this device"
          >
            Logout
          </button>
        </div>

        {/* Tabs */}
        <div className="max-w-2xl mx-auto px-4 pb-2.5 print:hidden">
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1 overflow-x-auto hide-scrollbar">
            <TabBtn active={activeTab === 'menu'}      onClick={() => selectTab('menu')}>🍽️ Menu</TabBtn>
            <TabBtn active={activeTab === 'orders'}    onClick={() => selectTab('orders')}>📋 Orders</TabBtn>
            <TabBtn active={activeTab === 'kitchen'}   onClick={() => selectTab('kitchen')}>👨‍🍳 Kitchen</TabBtn>
            <TabBtn active={activeTab === 'billing'}   onClick={() => selectTab('billing')}>💰 Billing</TabBtn>
            <TabBtn active={activeTab === 'customers'} onClick={() => selectTab('customers')}>👥 Customers</TabBtn>
            <TabBtn active={activeTab === 'bulk'}      onClick={() => selectTab('bulk')}>🍲 Bulk Food</TabBtn>
            <TabBtn active={activeTab === 'settings'}  onClick={() => selectTab('settings')}>⚙️ Settings</TabBtn>
          </div>
        </div>
      </header>

      {/* Tab content */}
      <main className="max-w-2xl mx-auto px-4 py-3">
        {activeTab === 'menu'    && <MenuTab    password={adminPassword} currentMenu={currentMenu} currentMetadata={currentMetadata} onMenuSaved={(savedItems, savedMeta) => { setCurrentMenu(savedItems); setCurrentMetadata(savedMeta); }} />}
        {activeTab === 'orders'  && <OrdersTab  password={adminPassword} currentMetadata={currentMetadata} currentMenu={currentMenu} />}
        {activeTab === 'kitchen' && <KitchenTab password={adminPassword} currentMetadata={currentMetadata} currentMenu={currentMenu} />}
        {activeTab === 'billing' && <BillingTab password={adminPassword} />}
        {activeTab === 'customers' && <CustomersTab password={adminPassword} />}
        {activeTab === 'bulk' && <BulkFoodTab password={adminPassword} onSwitchToBilling={() => setActiveTab('billing')} />}
        {activeTab === 'settings' && <SettingsTab password={adminPassword} currentMetadata={currentMetadata} onMetadataSaved={(savedMeta) => setCurrentMetadata(savedMeta)} />}
        {activeTab === 'manage' && (
          <ManageUsersView adminPassword={adminPassword} />
        )}
      </main>
    </div>
  );
}
