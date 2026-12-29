import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart, getOrderingState, isOutsideBlocked } from '../App';
import { lookupCustomer, placeOrder, updateOrder } from '../services/api';

// ─── Small helpers ────────────────────────────────────────────────────────────
function Field({ label, id, required, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

function TextInput({ id, value, onChange, placeholder, type = 'text', maxLength, inputMode, autoComplete }) {
  return (
    <input
      id={id}
      type={type}
      inputMode={inputMode}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      maxLength={maxLength}
      autoComplete={autoComplete}
      className="w-full px-3 py-3 border border-gray-200 rounded-xl text-sm text-gray-800 placeholder-gray-400
        focus:outline-none focus:ring-2 focus:ring-jts-red focus:border-transparent transition"
    />
  );
}

// ─── Zone Badge ───────────────────────────────────────────────────────────────
function ZoneBadge({ zone, surchargeTotal, outsideBlocked, deliveryDateStr }) {
  if (!zone) return null;
  if (zone === 'outside' && outsideBlocked) {
    return (
      <div className="flex items-start gap-2 bg-red-50 border-2 border-red-500 rounded-xl px-3 py-2.5 shadow-sm">
        <span className="text-red-600 text-xl flex-shrink-0">🚫</span>
        <div>
          <p className="text-xs font-black text-red-700 uppercase tracking-wide">Outside Borivali Delivery Closed</p>
          <p className="text-xs text-red-600 font-semibold mt-0.5">
            Outside Borivali orders are closed because of Dabbawala Mama Holiday{deliveryDateStr ? ` on ${deliveryDateStr}` : ''}.
          </p>
        </div>
      </div>
    );
  }
  if (zone === 'borivali') {
    const fee = surchargeTotal;
    return (
      <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-xl px-3 py-2">
        <span className="text-green-600 text-base">✅</span>
        <div>
          <p className="text-xs font-bold text-green-800">Delivery in Borivali</p>
          {fee > 0 ? (
            <p className="text-[11px] text-green-600">₹30 delivery charge (orders &lt; ₹250)</p>
          ) : (
            <p className="text-[11px] text-green-600">Free delivery</p>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
      <span className="text-amber-600 text-base">⚠️</span>
      <div>
        <p className="text-xs font-bold text-amber-800">Outside Borivali</p>
        <p className="text-[11px] text-amber-700">₹40 extra per tiffin will be added</p>
      </div>
    </div>
  );
}

// ─── Order Row ────────────────────────────────────────────────────────────────
function OrderRow({ item, onIncrement, onDecrement, hidePrices }) {
  const displayName = item.title || (item.name === 'Thepla (Choviar)' ? 'Thepla' : item.name);
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 text-sm border-b border-gray-100 last:border-0">
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-800">{displayName}</p>
        {!hidePrices && <p className="text-xs text-gray-500">₹{item.price}/- each</p>}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={onDecrement}
          className="w-8 h-8 rounded-full bg-red-100 text-jts-red hover:bg-red-200 flex items-center justify-center text-lg font-bold transition-colors"
        >−</button>
        <span className="w-5 text-center font-bold text-jts-red">{item.quantity}</span>
        <button
          type="button"
          onClick={onIncrement}
          className="w-8 h-8 rounded-full bg-jts-red text-white hover:bg-jts-crimson flex items-center justify-center text-lg font-bold transition-colors"
        >+</button>
        {!hidePrices && (
          <span className="font-semibold text-gray-700 min-w-[60px] text-right">
            ₹{(item.price * item.quantity).toLocaleString('en-IN')}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── INITIAL FORM STATE ───────────────────────────────────────────────────────
const EMPTY_FORM = {
  name: '', wingFlat: '', building: '', street: '', landmark: '', locality: '', pincode: '', instructions: ''
};

// ─── CheckoutPage ─────────────────────────────────────────────────────────────
export default function CheckoutPage() {
  const navigate = useNavigate();
  const { cartItems, cartSubtotal, updateQuantity, clearCart, setLastOrder, metadata, editOrder, setEditOrder } = useCart();

  // ── Ordering cutoffs & delivery date ─────────────────────────────────────────
  const { status, targetDate, targetDateStr, targetDateLabel } = getOrderingState(metadata);
  const deliveryDateStr = targetDateStr || (targetDate ? `${String(targetDate.getDate()).padStart(2, '0')}/${String(targetDate.getMonth() + 1).padStart(2, '0')}/${targetDate.getFullYear()}` : null);
  const outsideBlocked = isOutsideBlocked(deliveryDateStr, metadata);

  // Phone lookup & existing orders
  const [phone, setPhone]                     = useState('');
  const [lookupState, setLookupState]         = useState('idle'); // idle | loading | done
  const [savedProfiles, setSavedProfiles]     = useState([]);  // [{ name, address, pincode }]
  const [selectedProfile, setSelectedProfile] = useState(null); // index or -1 (new)
  const [existingOrders, setExistingOrders]   = useState([]);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [confirmedDuplicate, setConfirmedDuplicate] = useState(false);

  // Form
  const [form, setForm]     = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});

  // Pincode / zone
  const [zone, setZone]     = useState(null); // null | 'borivali' | 'outside'
  const isOutsideDeliveryBlocked = zone === 'outside' && outsideBlocked;

  const computeZone = (pincode) => {
    if (/^\d{6}$/.test(pincode)) {
      const dateParam = deliveryDateStr ? `&date=${encodeURIComponent(deliveryDateStr)}` : '';
      fetch(`/api/check-pincode?pincode=${pincode}${dateParam}`)
        .then(r => r.json())
        .then(data => setZone(data.zone || null))
        .catch(() => setZone(null));
    } else {
      setZone(null);
    }
  };

  const applyProfile = (profile, preserveInstructions = false) => {
    if (!profile) return;
    setForm(prev => ({
      ...prev,
      name:     profile.name || '',
      wingFlat: profile.wingFlat || '',
      building: profile.building || '',
      street:   profile.street || '',
      landmark: profile.landmark || '',
      locality: profile.locality || '',
      pincode:  profile.pincode || '',
      instructions: preserveInstructions ? (profile.instructions || '') : '',
    }));
    if (profile.pincode) computeZone(profile.pincode);
  };

  const performLookup = async (val, targetDateString, preferredOrder = null) => {
    const dStr = targetDateString !== undefined ? targetDateString : deliveryDateStr;
    if (/^[6-9]\d{9}$/.test(val)) {
      setLookupState('loading');
      try {
        const res      = await lookupCustomer(val, dStr);
        const profiles = res.data.profiles || [];
        setSavedProfiles(profiles);
        setExistingOrders(res.data.existingOrders || []);
        if (preferredOrder) {
          const norm = (s) => String(s || '').trim().toLowerCase();
          const prefAddr = norm(preferredOrder.address);
          let matchIdx = -1;
          if (profiles.length > 0) {
            matchIdx = profiles.findIndex(p => {
              if (preferredOrder.wingFlat && preferredOrder.pincode) {
                return norm(p.wingFlat) === norm(preferredOrder.wingFlat) &&
                       norm(p.building) === norm(preferredOrder.building) &&
                       norm(p.pincode) === norm(preferredOrder.pincode);
              }
              if (prefAddr) {
                const pAddr = norm([p.wingFlat, p.building, p.street, p.landmark, p.locality].filter(Boolean).join(', '));
                return pAddr && (prefAddr.includes(norm(p.wingFlat)) && prefAddr.includes(norm(p.building)));
              }
              return false;
            });
          }

          if (matchIdx >= 0) {
            setSelectedProfile(matchIdx);
            applyProfile({
              ...profiles[matchIdx],
              instructions: preferredOrder.instructions || ''
            }, true);
          } else if (preferredOrder.wingFlat && preferredOrder.building && preferredOrder.pincode) {
            setSelectedProfile(-1);
            applyProfile(preferredOrder, true);
          } else if (profiles.length > 0) {
            setSelectedProfile(0);
            applyProfile({
              ...profiles[0],
              instructions: preferredOrder.instructions || ''
            }, true);
          } else {
            setSelectedProfile(-1);
            applyProfile(preferredOrder, true);
          }
        } else if (profiles.length > 0) {
          setSelectedProfile(0);
          applyProfile(profiles[0]);
        } else {
          setSelectedProfile(-1);
          setForm(EMPTY_FORM);
          setZone(null);
        }
      } catch {
        setSavedProfiles([]);
        setSelectedProfile(-1);
        if (preferredOrder) {
          applyProfile(preferredOrder);
        } else {
          setForm(EMPTY_FORM);
          setZone(null);
        }
        setExistingOrders([]);
      } finally {
        setLookupState('done');
      }
    } else {
      setLookupState('idle');
      setSavedProfiles([]);
      setSelectedProfile(null);
      setForm(EMPTY_FORM);
      setZone(null);
      setExistingOrders([]);
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem('jts_customer_profile');
      if (saved && !editOrder) {
        const profile = JSON.parse(saved);
        if (profile.phone) {
          setPhone(profile.phone);
          // Pre-fill form instantly from cache
          applyProfile(profile);
          // Trigger automated backend lookup with delivery date
          performLookup(profile.phone, deliveryDateStr);
        }
      } else if (editOrder) {
        // Pre-fill from editOrder and automatically trigger customer/address lookup
        const editPhone = (editOrder.phone || '').replace(/\D/g, '').slice(0, 10);
        setPhone(editPhone);
        applyProfile(editOrder);
        if (/^[6-9]\d{9}$/.test(editPhone)) {
          performLookup(editPhone, editOrder.date || deliveryDateStr, editOrder);
        } else {
          setLookupState('done');
          setSelectedProfile(-1);
        }
      }
    } catch (err) {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryDateStr, editOrder]);

  // Submission
  const [submitting, setSubmitting]   = useState(false);
  const [serverError, setServerError] = useState('');
  const hasLunch = cartItems.some(item => item.category === 'Lunch' || item.category === 'Individual' || !item.category);
  const hasChoviar = cartItems.some(item => item.category === 'Choviar');

  const lunchClosed = metadata.lunchClosed === 'Yes';
  const choviarClosed = metadata.choviarClosed === 'Yes';
  const lunchCutoffPassed = status === 'LUNCH_CLOSED' || status === 'CLOSED';
  const choviarCutoffPassed = status === 'CHOVIAR_CLOSED' || status === 'CLOSED';

  const isCheckoutBlocked =
    status === 'CLOSED' ||
    (hasLunch && (lunchCutoffPassed || lunchClosed)) ||
    (hasChoviar && (choviarCutoffPassed || choviarClosed));
  
  const isCustomOrder = cartItems.some(i => i.category === 'Individual' || i.isCustom);
  
  // ── Derived zone / surcharge ─────────────────────────────────────────────────
  const lunchItems = cartItems.filter(i => i.category === 'Lunch' || i.category === 'Individual' || !i.category);
  const choviarItems = cartItems.filter(i => i.category === 'Choviar');

  const lunchSubtotal = lunchItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const choviarSubtotal = choviarItems.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const lunchQty = lunchItems.reduce((s, i) => s + i.quantity, 0);
  const choviarQty = choviarItems.reduce((s, i) => s + i.quantity, 0);

  let lunchSurcharge = 0;
  let choviarSurcharge = 0;
  let lunchOutsideTiffins = 0;
  let choviarOutsideTiffins = 0;

  if (zone === 'outside') {
    lunchOutsideTiffins = lunchItems.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch')).reduce((s, i) => s + i.quantity, 0);
    if (lunchOutsideTiffins === 0 && lunchItems.length > 0) lunchOutsideTiffins = 1;
    
    choviarOutsideTiffins = choviarItems.filter(i => i.name.includes('Choviar') || i.name.includes('Meal')).reduce((s, i) => s + i.quantity, 0);
    if (choviarOutsideTiffins === 0 && choviarItems.length > 0) choviarOutsideTiffins = 1;

    lunchSurcharge = lunchItems.length > 0 ? 40 * lunchOutsideTiffins : 0;
    choviarSurcharge = choviarItems.length > 0 ? 40 * choviarOutsideTiffins : 0;
  } else if (zone === 'borivali') {
    const hasLunchMeal = lunchItems.some(i => ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'].includes(i.name));
    const hasFullChoviar = choviarItems.some(i => ['Choviar Special', 'Full Choviar', 'Choviar', 'Family Choviar'].includes(i.name));
    
    if (lunchItems.length > 0 && !hasLunchMeal && lunchSubtotal < 250) lunchSurcharge = 30;
    if (choviarItems.length > 0 && !hasFullChoviar && choviarSubtotal < 250) choviarSurcharge = 30;
  }

  const exactLunchTotal = lunchItems.length > 0 ? lunchSubtotal + lunchSurcharge : 0;
  const roundedLunchTotal = Math.round(exactLunchTotal / 5) * 5;
  const lunchRoundOff = roundedLunchTotal - exactLunchTotal;

  const exactChoviarTotal = choviarItems.length > 0 ? choviarSubtotal + choviarSurcharge : 0;
  const roundedChoviarTotal = Math.round(exactChoviarTotal / 5) * 5;
  const choviarRoundOff = roundedChoviarTotal - exactChoviarTotal;

  const surchargeTotal = lunchSurcharge + choviarSurcharge;
  const grandTotal = roundedLunchTotal + roundedChoviarTotal;
  const roundOffAmount = lunchRoundOff + choviarRoundOff;

  // ── Redirect if cart empty ───────────────────────────────────────────────────
  if (cartItems.length === 0 && !submitting) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-6 px-4 pb-20">
        <div className="w-32 h-32 bg-white rounded-full shadow-sm flex items-center justify-center animate-bounce">
          <p className="text-6xl">🛒</p>
        </div>
        <div className="text-center">
          <h2 className="text-2xl font-black text-gray-800 mb-2">Your Tiffin is Empty</h2>
          <p className="text-gray-500 font-medium">Looks like you haven't added anything to your cart yet.</p>
        </div>
        <button
          onClick={() => navigate('/')}
          className="mt-4 px-8 py-3.5 bg-jts-red text-white font-bold rounded-full shadow-lg shadow-red-200 hover:bg-jts-crimson active:scale-95 transition-all w-full max-w-xs"
        >
          Browse Menu
        </button>
      </div>
    );
  }

  // ── Phone change + lookup ────────────────────────────────────────────────────
  const handlePhoneChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 10);
    setPhone(val);
    setConfirmedDuplicate(false);
    if (errors.phone) setErrors(prev => ({ ...prev, phone: '' }));
    performLookup(val, deliveryDateStr);
  };

  const handleFormChange = (field) => (e) => {
    let val = e.target.value;
    if (field === 'pincode') {
      val = val.replace(/\D/g, '').slice(0, 6);
    }
    setForm(prev => ({ ...prev, [field]: val }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }));
    if (field === 'pincode') computeZone(val);
  };

  const selectProfile = (idx) => {
    setSelectedProfile(idx);
    if (idx >= 0) {
      applyProfile(savedProfiles[idx]);
    } else {
      setForm(EMPTY_FORM);
      setZone(null);
    }
  };

  // ── Validation ───────────────────────────────────────────────────────────────
  const validate = () => {
    const e = {};
    if (!phone.trim() || !/^[6-9]\d{9}$/.test(phone.trim()))
      e.phone = 'Enter a valid 10-digit mobile number (starting 6–9)';
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.wingFlat.trim()) e.wingFlat = 'Wing / Flat No is required';
    if (!form.building.trim()) e.building = 'Building name is required';
    if (!form.street.trim()) e.street = 'Street name is required';
    if (!form.locality.trim()) e.locality = 'Locality is required';
    if (!form.pincode.trim()) {
      e.pincode = 'PINCODE is required';
    } else if (!/^\d{6}$/.test(form.pincode.trim())) {
      e.pincode = 'Enter a valid 6-digit PINCODE';
    } else if (zone === 'outside' && outsideBlocked) {
      e.pincode = 'Outside Borivali orders are closed because of Dabbawala Mama Holiday';
    }
    const invalidThepla = cartItems.find(i => (i.name === 'Thepla' || i.name === 'Extra Thepla' || i.name === 'Thepla (Choviar)') && i.quantity < 6);
    if (invalidThepla) {
      e.thepla = 'Minimum order quantity for Thepla is 6 pcs.';
    }
    return e;
  };

  // ── Submit ───────────────────────────────────────────────────────────────────
  const executeOrder = async () => {
    if (zone === 'outside' && outsideBlocked) {
      setServerError('Outside Borivali orders are closed because of Dabbawala Mama Holiday');
      return;
    }
    const invalidThepla = cartItems.find(i => (i.name === 'Thepla' || i.name === 'Extra Thepla' || i.name === 'Thepla (Choviar)') && i.quantity < 6);
    if (invalidThepla) {
      setServerError('Minimum order quantity for Thepla is 6 pcs.');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSubmitting(true);
    setServerError('');

    try {
      const formattedAddress =
        `${form.wingFlat.trim()}, ${form.building.trim()}, ${form.street.trim()}` +
        `${form.landmark ? ', ' + form.landmark.trim() : ''}, ` +
        `${form.locality.trim()} – ${form.pincode.trim()}`;

      const payload = {
        customer: {
          name:    form.name.trim(),
          phone:   phone.trim(),
          wingFlat: form.wingFlat.trim(),
          building: form.building.trim(),
          street:   form.street.trim(),
          landmark: form.landmark.trim(),
          locality: form.locality.trim(),
          pincode:  form.pincode.trim(),
          address:  formattedAddress,
          instructions: form.instructions.trim(),
        },
        items: cartItems.map(({ name, price, quantity, category, isCustom }) => ({ name, price, quantity, category, isCustom })),
        subtotal: cartSubtotal,
      };

      let res;
      if (editOrder) {
        res = await updateOrder(editOrder.orderId, phone.trim(), payload);
      } else {
        res = await placeOrder(payload);
      }

      setLastOrder({
        orderId:        res.data.orderId,
        items:          cartItems,
        subtotal:       cartSubtotal,
        surchargeTotal: res.data.surchargeTotal,
        grandTotal:     res.data.grandTotal,
        zone:           res.data.zone,
        customer:       { ...form, phone },
        date:           res.data.date,
      });
      
      try {
        localStorage.setItem('jts_customer_profile', JSON.stringify({
          phone: phone,
          ...form
        }));
      } catch (err) {}

      clearCart();
      if (editOrder) setEditOrder(null);
      navigate('/confirmation');
    } catch (err) {
      console.error(err);
      setServerError(err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isCheckoutBlocked) return;
    
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstKey = Object.keys(validationErrors)[0];
      document.getElementById(firstKey)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (existingOrders.length > 0 && !editOrder && !confirmedDuplicate) {
      setShowDuplicateModal(true);
      return;
    }

    await executeOrder();
  };


  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white shadow-sm">
        <div className="max-w-2xl mx-auto w-full px-4 py-4 flex items-center gap-3">
          <button
            onClick={() => navigate('/')}
            className="p-2 rounded-xl hover:bg-gray-100 transition text-gray-600 text-xl"
            aria-label="Back to menu"
          >
            ←
          </button>
          <h1 className="font-bold text-gray-900 text-base">{editOrder ? 'Update Order' : 'Checkout'}</h1>
        </div>
      </header>

      <main className="max-w-2xl mx-auto w-full px-4 py-4 flex flex-col gap-5">

        {/* ── Order Summary ── */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="font-bold text-gray-800 flex items-center gap-2">
              <span>🧾</span> Your Order
            </h2>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-semibold text-jts-red hover:text-jts-crimson transition"
            >
              + Add More
            </button>
          </div>

          {/* Lunch Order Section */}
          {lunchItems.length > 0 && (
            <div className="mb-4">
              <h3 className="font-bold text-gray-800 text-sm mb-2 border-b border-gray-100 pb-1">Lunch Order</h3>
              <div className="flex flex-col">
                {lunchItems.map(item => (
                  <OrderRow
                    key={item.name}
                    item={item}
                    hidePrices={isCustomOrder}
                    onIncrement={() => updateQuantity(item.name, 1)}
                    onDecrement={() => {
                      if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && item.quantity <= 6) {
                        updateQuantity(item.name, -item.quantity);
                      } else {
                        updateQuantity(item.name, -1);
                      }
                    }}
                  />
                ))}
              </div>
              
              {!isCustomOrder && (
                <div className="mt-2 pt-2 border-t border-gray-100 space-y-1.5">
                  <div className="flex justify-between text-sm text-gray-700">
                    <span>Items Total ({lunchQty} item{lunchQty !== 1 ? 's' : ''})</span>
                    <span className="font-semibold">₹{lunchSubtotal.toLocaleString('en-IN')}</span>
                  </div>
                  {lunchSurcharge > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-amber-700">
                        {zone === 'borivali' ? 'Delivery Charge (Orders < ₹250)' : `Outside Borivali surcharge (₹40 × ${lunchOutsideTiffins})`}
                      </span>
                      <span className="font-semibold text-amber-700">+₹{lunchSurcharge}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-gray-800 border-t border-gray-50 pt-1 mt-1 text-sm">
                    <span>Lunch Subtotal</span>
                    <span>₹{(lunchSubtotal + lunchSurcharge).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Choviar Order Section */}
          {choviarItems.length > 0 && (
            <div className="mb-2">
              <h3 className="font-bold text-gray-800 text-sm mb-2 border-b border-gray-100 pb-1">Choviar Order</h3>
              <div className="flex flex-col">
                {choviarItems.map(item => (
                  <OrderRow
                    key={item.name}
                    item={item}
                    hidePrices={isCustomOrder}
                    onIncrement={() => updateQuantity(item.name, 1)}
                    onDecrement={() => {
                      if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && item.quantity <= 6) {
                        updateQuantity(item.name, -item.quantity);
                      } else {
                        updateQuantity(item.name, -1);
                      }
                    }}
                  />
                ))}
              </div>
              
              {!isCustomOrder && (
                <div className="mt-2 pt-2 border-t border-gray-100 space-y-1.5">
                  <div className="flex justify-between text-sm text-gray-700">
                    <span>Items Total ({choviarQty} item{choviarQty !== 1 ? 's' : ''})</span>
                    <span className="font-semibold">₹{choviarSubtotal.toLocaleString('en-IN')}</span>
                  </div>
                  {choviarSurcharge > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-amber-700">
                        {zone === 'borivali' ? 'Delivery Charge (Orders < ₹250)' : `Outside Borivali surcharge (₹40 × ${choviarOutsideTiffins})`}
                      </span>
                      <span className="font-semibold text-amber-700">+₹{choviarSurcharge}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-gray-800 border-t border-gray-50 pt-1 mt-1 text-sm">
                    <span>Choviar Subtotal</span>
                    <span>₹{(choviarSubtotal + choviarSurcharge).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Grand Total */}
          <div className="mt-1 pt-1 space-y-1.5">
            {!isCustomOrder && roundOffAmount !== 0 && (
              <div className="flex justify-between text-sm text-gray-700">
                <span>Round Off</span>
                <span className="font-semibold">{roundOffAmount > 0 ? '+' : ''}₹{roundOffAmount}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base pt-2 border-t border-gray-200 mt-2">
              <span className="text-gray-800">Grand Total</span>
              <span className="text-jts-red text-xl">₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </section>

        {isCheckoutBlocked ? (
          <div className="bg-red-50 border-2 border-jts-red rounded-2xl shadow-sm p-6 text-center">
            {hasLunch && lunchClosed ? (
              <>
                <p className="text-3xl mb-2">🚫</p>
                <h2 className="text-lg font-bold text-jts-red mb-1">Lunch is Closed</h2>
                <p className="text-sm text-gray-700 font-medium">
                  Lunch orders are closed for {targetDateLabel}. Please remove lunch items from your cart to proceed.
                </p>
              </>
            ) : hasChoviar && choviarClosed ? (
              <>
                <p className="text-3xl mb-2">🚫</p>
                <h2 className="text-lg font-bold text-jts-red mb-1">Choviar is Closed</h2>
                <p className="text-sm text-gray-700 font-medium">
                  Choviar orders are closed for {targetDateLabel}. Please remove choviar items from your cart to proceed.
                </p>
              </>
            ) : (
              <>
                <p className="text-3xl mb-2">⏰</p>
                <h2 className="text-lg font-bold text-jts-red mb-1">Order Cutoff Passed</h2>
                <p className="text-sm text-gray-700 font-medium">
                  {status === 'CLOSED' 
                    ? "We are now closed for today's orders. We will be back post 7 PM."
                    : `Lunch order cutoff has passed for ${targetDateLabel}. Please remove lunch items from your cart to proceed with Choviar orders.`}
                </p>
              </>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-4" noValidate>
            <h2 className="font-bold text-gray-800 flex items-center gap-2">
              <span>👤</span> Your Details
            </h2>

          {/* STEP 1: Mobile */}
          <Field label="Mobile Number" id="phone" required error={errors.phone}>
            <TextInput
              id="phone"
              value={phone}
              onChange={handlePhoneChange}
              placeholder="10-digit mobile number"
              type="tel"
              inputMode="tel"
              maxLength={10}
              autoComplete="tel"
            />
          </Field>

          {lookupState === 'loading' && (
            <p className="text-sm text-gray-500 font-medium px-1 flex items-center gap-2">
              <span className="inline-block w-4 h-4 border-2 border-jts-red border-t-transparent rounded-full animate-spin" />
              Looking up your details…
            </p>
          )}

          {/* Existing Order Warning Banner */}
          {lookupState === 'done' && !editOrder && existingOrders.length > 0 && (
            <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-3.5 shadow-sm">
              <div className="flex items-start gap-2.5">
                <span className="text-xl leading-none">⚠️</span>
                <div className="flex-1 text-sm">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                    <h4 className="font-bold text-amber-900">
                      You already have {existingOrders.length > 1 ? `${existingOrders.length} orders` : 'an order'} for {deliveryDateStr || 'this date'}!
                    </h4>
                  </div>
                  <p className="text-xs text-amber-800 mb-2.5">
                    An active order is already scheduled for delivery. Review below to avoid placing a duplicate order:
                  </p>
                  <div className="space-y-2">
                    {existingOrders.map((ord, idx) => (
                      <div key={ord.orderId || idx} className="bg-white/90 border border-amber-200 rounded-lg p-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-gray-900 text-xs tracking-wider">#{ord.orderId}</span>
                            {ord.category && (
                              <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                {ord.category}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-700 font-medium mt-0.5">{ord.itemsSummary}</p>
                        </div>
                        <div className="text-right whitespace-nowrap">
                          <span className="text-sm font-black text-amber-900">₹{ord.grandTotal}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-2 border-t border-amber-200/60 flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs text-amber-700 font-medium">Want to change or view your existing order?</span>
                    <button
                      type="button"
                      onClick={() => navigate(`/my-orders?phone=${phone}`)}
                      className="text-xs font-bold text-amber-900 hover:text-amber-950 underline flex items-center gap-1"
                    >
                      View / Modify Order &rarr;
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Saved addresses picker */}
          {lookupState === 'done' && savedProfiles.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-gray-700">Select delivery address:</h3>
              {savedProfiles.map((profile, idx) => (
                <label
                  key={idx}
                  className={`p-3 rounded-xl border flex items-start gap-3 cursor-pointer transition
                    ${selectedProfile === idx ? 'bg-red-50 border-jts-red' : 'bg-white border-gray-200 hover:border-red-200'}`}
                >
                  <input
                    type="radio"
                    name="profileSelection"
                    checked={selectedProfile === idx}
                    onChange={() => selectProfile(idx)}
                    className="mt-0.5"
                  />
                  <div className="text-sm min-w-0">
                    <p className="font-semibold text-gray-800">{profile.name}</p>
                    <p className="text-gray-600 text-xs mt-0.5 break-words">
                      {profile.wingFlat}, {profile.building}, {profile.street}
                      {profile.landmark ? `, ${profile.landmark}` : ''},{' '}
                      {profile.locality} – {profile.pincode}
                    </p>
                  </div>
                </label>
              ))}
              <label
                className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition
                  ${selectedProfile === -1 ? 'bg-red-50 border-jts-red' : 'bg-white border-gray-200 hover:border-red-200'}`}
              >
                <input
                  type="radio"
                  name="profileSelection"
                  checked={selectedProfile === -1}
                  onChange={() => selectProfile(-1)}
                />
                <span className="text-sm font-semibold text-gray-800">Enter a new address</span>
              </label>
            </div>
          )}

          {/* STEP 3: Name + Address form (shown when profile -1 or no profiles) */}
          {lookupState === 'done' && (selectedProfile === -1 || savedProfiles.length === 0) && (
            <>
              <Field label="Full Name" id="name" required error={errors.name}>
                <TextInput
                  id="name"
                  value={form.name}
                  onChange={handleFormChange('name')}
                  placeholder="e.g. Raj Mehta"
                  autoComplete="name"
                />
              </Field>

              <div className="border-t border-gray-100 pt-3">
                <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                  <span>📍</span> Delivery Address
                </h3>
                <div className="flex flex-col gap-3">
                  <Field label="Wing / Flat No" id="wingFlat" required error={errors.wingFlat}>
                    <TextInput id="wingFlat" value={form.wingFlat} onChange={handleFormChange('wingFlat')} placeholder="e.g. B-204" />
                  </Field>
                  <Field label="Building Name" id="building" required error={errors.building}>
                    <TextInput id="building" value={form.building} onChange={handleFormChange('building')} placeholder="e.g. Shanti Apartments" />
                  </Field>
                  <Field label="Street Name" id="street" required error={errors.street}>
                    <TextInput id="street" value={form.street} onChange={handleFormChange('street')} placeholder="e.g. S.V. Road" />
                  </Field>
                  <Field label="Landmark (optional)" id="landmark" error={errors.landmark}>
                    <TextInput id="landmark" value={form.landmark} onChange={handleFormChange('landmark')} placeholder="e.g. Near State Bank ATM" />
                  </Field>
                  <Field label="Locality" id="locality" required error={errors.locality}>
                    <TextInput id="locality" value={form.locality} onChange={handleFormChange('locality')} placeholder="e.g. Borivali West" />
                  </Field>
                  <Field label="PINCODE" id="pincode" required error={errors.pincode}>
                    <TextInput
                      id="pincode"
                      value={form.pincode}
                      onChange={handleFormChange('pincode')}
                      placeholder="6-digit PINCODE"
                      maxLength={6}
                      inputMode="numeric"
                      pattern="[0-9]*"
                    />
                  </Field>

                  {/* Zone Badge */}
                  {form.pincode.length === 6 && zone && !isCustomOrder && (
                    <ZoneBadge zone={zone} surchargeTotal={surchargeTotal} outsideBlocked={outsideBlocked} deliveryDateStr={deliveryDateStr} />
                  )}

                  <Field label="Special Instructions (Optional)" id="instructions" error={errors.instructions}>
                    <textarea 
                      id="instructions" 
                      value={form.instructions} 
                      onChange={handleFormChange('instructions')} 
                      placeholder="e.g. Hand over to Security" 
                      className="w-full px-3 py-3 border border-gray-200 rounded-xl text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-jts-red focus:border-transparent transition"
                      rows="2"
                    />
                  </Field>
                </div>
              </div>
            </>
          )}

          {/* Show zone badge for selected profile */}
          {lookupState === 'done' && selectedProfile >= 0 && zone && !isCustomOrder && (
            <ZoneBadge zone={zone} surchargeTotal={surchargeTotal} outsideBlocked={outsideBlocked} deliveryDateStr={deliveryDateStr} />
          )}

          {/* Special Instructions for Saved Profile */}
          {lookupState === 'done' && selectedProfile >= 0 && (
            <Field label="Special Instructions (Optional)" id="instructions" error={errors.instructions}>
              <textarea 
                id="instructions" 
                value={form.instructions} 
                onChange={handleFormChange('instructions')} 
                placeholder="e.g. Hand over to Security" 
                className="w-full px-3 py-3 border border-gray-200 rounded-xl text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-jts-red focus:border-transparent transition"
                rows="2"
              />
            </Field>
          )}

          {/* Outside Delivery Blocked Warning Banner */}
          {isOutsideDeliveryBlocked && (
            <div className="bg-red-50 border-2 border-red-500 text-red-700 rounded-xl p-3.5 text-xs font-bold text-center flex items-center justify-center gap-2">
              <span className="text-base">🚫</span>
              <span>Outside Borivali orders are closed because of Dabbawala Mama Holiday</span>
            </div>
          )}

          {/* Server error */}
          {serverError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
              {serverError}
            </div>
          )}

          {/* Submit */}
          {lookupState !== 'idle' && (
            <button
              type="submit"
              disabled={submitting || lookupState === 'loading' || isOutsideDeliveryBlocked}
              className={`w-full py-4 rounded-2xl font-bold text-white text-base transition
                ${submitting || lookupState === 'loading' || isOutsideDeliveryBlocked
                  ? 'bg-red-300 cursor-not-allowed opacity-80'
                  : 'bg-jts-red hover:bg-jts-crimson active:bg-red-900 shadow-md'}`}
            >
              {isOutsideDeliveryBlocked
                ? '🚫 Outside Delivery Closed for this Date'
                : submitting ? (editOrder ? 'Updating Order…' : 'Placing Order…') : (editOrder ? '✏️ Update Order' : '🛍️ Place Order')}
            </button>
          )}
        </form>
        )}
      </main>

      {/* Duplicate Order Confirmation Modal */}
      {showDuplicateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3 text-amber-600">
              <span className="text-3xl">⚠️</span>
              <div>
                <h3 className="font-bold text-lg text-gray-900 leading-tight">Duplicate Order Check</h3>
                <p className="text-xs text-gray-500 font-medium">Delivery Date: {deliveryDateStr || 'Upcoming Date'}</p>
              </div>
            </div>

            <p className="text-sm text-gray-700 mb-3">
              You already have <strong className="text-gray-900">{existingOrders.length > 1 ? `${existingOrders.length} active orders` : 'an active order'}</strong> placed for this delivery date:
            </p>

            <div className="space-y-2 mb-4 max-h-48 overflow-y-auto pr-1">
              {existingOrders.map((ord, idx) => (
                <div key={ord.orderId || idx} className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-amber-900">Order #{ord.orderId}</span>
                    <span className="font-bold text-amber-900">₹{ord.grandTotal}</span>
                  </div>
                  <p className="text-gray-700">{ord.itemsSummary}</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-gray-600 mb-5 bg-gray-50 p-2.5 rounded-xl border border-gray-200">
              Are you sure you want to place <strong>another new order</strong> for the same date?
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmedDuplicate(true);
                  setShowDuplicateModal(false);
                  executeOrder();
                }}
                className="w-full py-3 bg-jts-red text-white font-bold rounded-xl text-sm hover:bg-jts-crimson shadow-md active:scale-[0.99] transition"
              >
                Yes, Place Another Order
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDuplicateModal(false);
                  navigate(`/my-orders?phone=${phone}`);
                }}
                className="w-full py-2.5 bg-gray-100 text-gray-800 font-bold rounded-xl text-sm hover:bg-gray-200 transition"
              >
                No, View My Existing Order
              </button>
              <button
                type="button"
                onClick={() => setShowDuplicateModal(false)}
                className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-700 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
