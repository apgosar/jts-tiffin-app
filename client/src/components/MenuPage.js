import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart, getOrderingState, isOutsideBlocked } from '../App';
import { getMenu } from '../services/api';
import LoadingSpinner from './LoadingSpinner';
import JtsLogo from './JtsLogo';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function CountdownBanner({ cutoffTime, targetDate }) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    if (!cutoffTime) return;

    const calculateTimeLeft = () => {
      const now = new Date();
      const diff = cutoffTime - now;

      if (diff <= 0) {
        return 'Orders Closed';
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      const hDisplay = hours > 0 ? `${hours}h ` : '';
      const mDisplay = (minutes > 0 || hours > 0) ? `${minutes}m ` : '';
      const sDisplay = `${seconds}s`;

      return `Closes in ${hDisplay}${mDisplay}${sDisplay}`;
    };

    setTimeLeft(calculateTimeLeft());
    const interval = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);

    return () => clearInterval(interval);
  }, [cutoffTime]);

  if (!cutoffTime || !targetDate) return null;

  return (
    <div className="bg-red-50 border border-red-100 rounded-lg py-2 px-3 flex flex-col items-center justify-center shadow-sm">
      <div className="flex flex-col items-center mb-1 text-[11px] font-bold text-gray-500 uppercase tracking-widest text-center">
        <span>For: {targetDate.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        <span>Cutoff: {cutoffTime.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}</span>
      </div>
      <p className="text-sm font-extrabold text-jts-red uppercase tracking-wide flex items-center gap-1.5">
        ⏰ {timeLeft}
      </p>
    </div>
  );
}

// ─── Quantity Stepper ─────────────────────────────────────────────────────────
// ─── Stepper Button Helper ──────────────────────────────────────────────────────
function QuantityStepper({ quantity, onIncrement, onDecrement, disabled = false }) {
  const [popping, setPopping] = useState(false);
  
  const handleInc = () => {
    setPopping(true);
    setTimeout(() => setPopping(false), 250);
    onIncrement();
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        onClick={onDecrement}
        disabled={quantity === 0}
        className={`w-9 h-9 rounded-full flex items-center justify-center text-xl font-bold transition-all
          ${quantity === 0
            ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
            : 'bg-red-100 text-jts-red hover:bg-red-200 active:scale-90'}`}
        aria-label="Decrease quantity"
      >
        −
      </button>
      <span className={`w-7 text-center font-bold text-base transition-colors
        ${quantity > 0 ? 'text-jts-red' : 'text-gray-400'}`}>
        {quantity}
      </span>
      <button
        onClick={handleInc}
        disabled={disabled}
        className={`w-9 h-9 rounded-full flex items-center justify-center text-xl font-bold transition-all
          ${disabled
            ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
            : 'bg-jts-red text-white hover:bg-jts-crimson shadow-sm'} 
          ${popping ? 'animate-button-pop' : ''}`}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}

// ─── Tiffin Card ──────────────────────────────────────────────────────────────
function TiffinCard({ item, cart, updateQuantity, animDelay }) {
  const unavailable = !item.available;
  
  const currentName = item.name;
  const currentPrice = item.price;
  
  const quantity = cart[currentName]?.quantity || 0;

  const handleInc = () => updateQuantity(currentName, 1, { ...item, name: currentName, price: currentPrice });
  const handleDec = () => updateQuantity(currentName, -1);

  return (
    <div
      className={`card-pop rounded-2xl overflow-hidden shadow-md border transition-all
        ${unavailable
          ? 'border-gray-200 opacity-70'
          : quantity > 0
            ? 'border-jts-red shadow-red-100'
            : 'border-gray-100 hover:border-red-200 hover:shadow-lg'}`}
      style={{ animationDelay: `${animDelay}ms` }}
    >
      {/* Red header */}
      <div className="bg-jts-red px-4 py-3 flex items-center justify-between">
        <h3
          className="text-white font-bold text-lg tracking-wide uppercase"
          style={{ fontFamily: "'Oswald', Impact, sans-serif" }}
        >
          {item.name}
        </h3>
        {unavailable && (
          <span className="bg-gray-800 text-white text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full">
            Unavailable
          </span>
        )}
        {!unavailable && quantity > 0 && (
          <span className="bg-white text-jts-red text-xs font-extrabold px-2 py-0.5 rounded-full">
            ×{quantity}
          </span>
        )}
      </div>

      {/* Body */}
      <div className={`px-4 pt-3 pb-4 flex flex-col gap-3 ${quantity > 0 ? 'bg-jts-cream' : 'bg-white'}`}>
        <p className="text-sm text-gray-600 leading-relaxed">
          {item.description}
        </p>

        <div className="border-t border-dotted border-gray-300 my-1" />

        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="inline-flex items-baseline gap-1 bg-jts-gold rounded-lg px-3 py-1">
              <span className="text-jts-navy font-extrabold text-base">
                ₹{currentPrice}/-
              </span>
              <span className="text-jts-navy text-xs font-semibold opacity-80">per tiffin</span>
            </div>
            <p className="text-[10px] text-gray-400 mt-1.5 font-medium">
              {item.category === 'Choviar' ? 'Choviar delivery only in Borivali' : '₹40 extra per tiffin for delivery outside Borivali'}
            </p>
          </div>
          
          <div className="flex-shrink-0">
            {unavailable ? (
              <span className="text-xs text-gray-400 font-medium">Not available</span>
            ) : (
              <QuantityStepper quantity={quantity} onIncrement={handleInc} onDecrement={handleDec} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Stepper Item for Custom / Individual Orders ──────────────────────────────
function StepperItem({ title, name, price, subtitle, description, qty, cart, updateQuantity, category = 'Lunch', isCustom = false }) {
  const quantity = cart[name]?.quantity || 0;
  const handleInc = () => updateQuantity(name, 1, { name, price: Number(price), available: true, category, isCustom });
  const handleDec = () => updateQuantity(name, -1);
  
  if (!Number(price)) return null;

  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
      <div>
        <div className="flex items-center gap-2">
          <p className="font-bold text-gray-800 text-sm">
            {title} {subtitle && <span className="italic font-normal text-xs text-gray-500">({subtitle})</span>}
          </p>
          {qty && Number(qty) > 0 && !(category === 'Choviar' && isCustom) && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-200">
              {qty} pcs/order
            </span>
          )}
        </div>
        {description && <p className="text-xs text-gray-500 mt-0.5 leading-tight">{description}</p>}
        {!isCustom && category !== 'Individual' && (
          <p className="text-xs text-gray-500 mt-0.5">₹{price}/-</p>
        )}
      </div>
      <QuantityStepper quantity={quantity} onIncrement={handleInc} onDecrement={handleDec} />
    </div>
  );
}

// ─── Custom Order Stepper Items ───────────────────────────────────────────────
const VariantItem = ({ title, subtitle, namePrefix, halfPrice, fullPrice, cart, updateQuantity }) => {
  const [variant, setVariant] = useState('Full'); // 'Half' or 'Full'
  
  const currentName = subtitle ? `${namePrefix} (${variant}) - ${subtitle}` : `${namePrefix} (${variant})`;
  const currentPrice = variant === 'Half' ? halfPrice : fullPrice;
  const quantity = cart[currentName]?.quantity || 0;
  
  const handleInc = () => updateQuantity(currentName, 1, { name: currentName, price: Number(currentPrice), available: true, category: 'Individual' });
  const handleDec = () => updateQuantity(currentName, -1);
  
  if (!Number(halfPrice) && !Number(fullPrice)) return null;

  return (
    <div className="py-3 border-b border-gray-100 last:border-0">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-bold text-gray-800 text-sm">
            {title} {subtitle && <span className="italic font-normal text-xs text-gray-500">({subtitle})</span>}
          </p>
        </div>
        <QuantityStepper quantity={quantity} onIncrement={handleInc} onDecrement={handleDec} />
      </div>
      <div className="flex gap-4 mt-2">
         <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 cursor-pointer">
           <input type="radio" name={`${title}-variant`} checked={variant==='Half'} onChange={() => setVariant('Half')} className="text-jts-red focus:ring-jts-red" />
           Half
         </label>
         <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 cursor-pointer">
           <input type="radio" name={`${title}-variant`} checked={variant==='Full'} onChange={() => setVariant('Full')} className="text-jts-red focus:ring-jts-red" />
           Full
         </label>
      </div>
    </div>
  );
};

const RotiItem = ({ metadata, cart, updateQuantity }) => {
  const breadType = metadata?.breadType || 'Roti';
  const name = `Extra ${breadType}`;
  const getBreadPrice = (type) => {
    const t = (type || '').toLowerCase();
    if (t === 'puri') return Number(metadata?.puriPrice) || 5;
    if (t === 'paratha') return Number(metadata?.parathaPrice) || 12;
    return Number(metadata?.rotiPrice) || 8;
  };
  const price = getBreadPrice(breadType);
  const quantity = cart[name]?.quantity || 0;
  
  const handleSetQuantity = (val) => {
    const clamped = Math.min(50, Math.max(0, val));
    const diff = clamped - quantity;
    if (diff !== 0) {
      updateQuantity(name, diff, { name, price, available: true, category: 'Individual' });
    }
  };

  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
      <div>
        <p className="font-bold text-gray-800 text-sm">{name}</p>
        <p className="text-[10px] text-gray-500 mt-0.5 font-bold uppercase tracking-wider">₹{price} / pc</p>
      </div>
      <div className="flex items-center gap-2">
        <input 
          type="number" 
          min="0"
          max="50"
          value={quantity || ''}
          onChange={(e) => handleSetQuantity(parseInt(e.target.value, 10) || 0)}
          className="w-16 text-center text-sm font-bold border border-gray-300 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-jts-red focus:outline-none"
          placeholder="0"
        />
        <span className="text-xs font-bold text-gray-500">pcs</span>
      </div>
    </div>
  );
};

const TheplaItem = ({ metadata, cart, updateQuantity, category = 'Individual', name = 'Thepla', title = 'Thepla' }) => {
  const price = Number(metadata?.theplaPrice) || 12;
  const quantity = cart[name]?.quantity || 0;
  
  const handleInc = () => {
    if (quantity === 0) {
      updateQuantity(name, 6, { name, title, price, available: true, category, isCustom: true });
    } else {
      const next = Math.min(50, quantity + 1);
      const diff = next - quantity;
      if (diff > 0) updateQuantity(name, diff, { name, title, price, available: true, category, isCustom: true });
    }
  };

  const handleDec = () => {
    if (quantity <= 6) {
      if (quantity > 0) updateQuantity(name, -quantity);
    } else {
      updateQuantity(name, -1);
    }
  };

  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
      <div>
        <p className="font-bold text-gray-800 text-sm">{title}</p>
        <p className="text-[10px] text-gray-500 mt-0.5 font-bold uppercase tracking-wider">
          ₹{price} / pc <span className="text-jts-red font-semibold ml-1">(Min 6 pcs)</span>
        </p>
      </div>
      <QuantityStepper quantity={quantity} onIncrement={handleInc} onDecrement={handleDec} />
    </div>
  );
};

// ─── Custom Order Section ───────────────────────────────────────────────────────────
function CustomOrderSection({ cart, updateQuantity, metadata }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mt-1">
      <div className="px-4 py-1 flex flex-col">
        <RotiItem metadata={metadata} cart={cart} updateQuantity={updateQuantity} />
        <TheplaItem metadata={metadata} cart={cart} updateQuantity={updateQuantity} />
        
        <VariantItem 
          title="Sabji" 
          subtitle={metadata?.sabji} 
          namePrefix="Sabji" 
          halfPrice={metadata?.sabjiHalfPrice} 
          fullPrice={metadata?.sabjiFullPrice} 
          cart={cart}
          updateQuantity={updateQuantity}
        />
        
        <VariantItem 
          title="Dal / Kadhi" 
          subtitle={metadata?.dal} 
          namePrefix="Dal / Kadhi" 
          halfPrice={metadata?.dalHalfPrice} 
          fullPrice={metadata?.dalFullPrice} 
          cart={cart}
          updateQuantity={updateQuantity}
        />
        
        <VariantItem 
          title="Rice" 
          subtitle={metadata?.rice}
          namePrefix="Rice" 
          halfPrice={metadata?.riceHalfPrice} 
          fullPrice={metadata?.riceFullPrice} 
          cart={cart} 
          updateQuantity={updateQuantity} 
        />
        
        {metadata?.farsanAvailable === 'Yes' && metadata?.farsan && (
          <StepperItem title="Farsan" subtitle={metadata.farsan} name={`Farsan - ${metadata.farsan}`} price={metadata.farsanPrice} cart={cart} updateQuantity={updateQuantity} category="Individual" />
        )}
        
        {metadata?.sweetAvailable === 'Yes' && metadata?.sweet && (
          <StepperItem title="Sweet" subtitle={metadata.sweet} name={`Sweet - ${metadata.sweet}`} price={metadata.sweetPrice} cart={cart} updateQuantity={updateQuantity} category="Individual" />
        )}
      </div>
    </div>
  );
}

// ─── Floating Cart Bar ────────────────────────────────────────────────────────
function CartBar({ cartCount, cartSubtotal, isCustomOrder, onViewOrder }) {
  const [bouncing, setBouncing] = useState(false);

  useEffect(() => {
    if (cartCount > 0) {
      setBouncing(true);
      const timer = setTimeout(() => setBouncing(false), 250);
      return () => clearTimeout(timer);
    }
  }, [cartCount]);

  if (cartCount === 0) return null;
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-4 pt-2 bg-gradient-to-t from-jts-cream via-jts-cream/95 to-transparent">
      <div className="max-w-md mx-auto">
        <button
          onClick={onViewOrder}
          className="w-full flex items-center justify-between bg-jts-red hover:bg-jts-crimson active:bg-red-900 text-white rounded-2xl px-5 py-4 shadow-lg transition-colors"
        >
          <span className={`bg-red-700 rounded-lg px-2.5 py-1 text-sm font-bold ${bouncing ? 'animate-button-pop' : ''}`}>
            {cartCount} {cartCount === 1 ? 'item' : 'items'}
          </span>
          <span className="font-bold text-base">View Order</span>
          {!isCustomOrder && (
            <span className="font-bold text-base">₹{cartSubtotal.toLocaleString('en-IN')}</span>
          )}
        </button>
      </div>
    </div>
  );
}

// ─── MenuPage ─────────────────────────────────────────────────────────────────
export default function MenuPage() {
  const navigate = useNavigate();
  const { cart, updateQuantity, menu, setMenu, metadata, setMetadata, cartCount, cartSubtotal } = useCart();

  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  
  // Use ordering state helper
  const { status, isMenuLive, targetDateLabel, targetDate, targetDateStr, lunchCutoffTime, choviarCutoffTime } = getOrderingState(metadata);
  const outsideBlocked = isOutsideBlocked(targetDateStr, metadata);

  useEffect(() => {
    document.title = 'Jain Tiffin Service – Daily Tiffin Order';
    let cancelled = false;
    getMenu()
      .then(res => {
        if (cancelled) return;
        setMenu(res.data.menu || []);
        setMetadata(res.data.metadata || {});
      })
      .catch(err => {
        if (cancelled) return;
        console.error(err);
        setError('Failed to load the menu. Please refresh and try again.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [setMenu, setMetadata]);

  const lunchMenu = menu.filter(m => m.category === 'Lunch' || !m.category).map(m => {
    if (status === 'LUNCH_CLOSED' || metadata.lunchClosed === 'Yes') return { ...m, available: false };
    return m;
  });
  const choviarComboNames = ['Full Choviar', 'Choviar', 'Choviar Special', 'Family Choviar'];
  const baseChoviarMenu = menu.filter(m => m.category === 'Choviar' && !choviarComboNames.includes(m.name)).map(m => {
    if (metadata.choviarClosed === 'Yes') return { ...m, available: false };
    return m;
  });
  const savedChoviarCard = menu.find(m => m.category === 'Choviar' && ['Choviar', 'Full Choviar', 'Choviar Special'].includes(m.name));
  const savedFamilyChoviarCard = menu.find(m => m.category === 'Choviar' && m.name === 'Family Choviar');

  const exactChoviarPrice = baseChoviarMenu.reduce((sum, item) => {
    const qty = Number(item.qty) || 1;
    const rate = Number(item.price) || 0;
    return sum + (qty * rate);
  }, 0);
  const autoChoviarPrice = Math.round(exactChoviarPrice / 5) * 5;
  const autoChoviarDesc = baseChoviarMenu.map(item => item.qty && Number(item.qty) > 0 ? `${item.name} (${item.qty})` : item.name).join(', ');
  
  const autoFamilyChoviarPrice = Math.round((exactChoviarPrice * 1.5) / 5) * 5;
  const autoFamilyChoviarDesc = baseChoviarMenu.map(item => {
    const qty = item.qty && Number(item.qty) > 0 ? Number(item.qty) * 1.5 : 1.5;
    return `${qty} ${item.name}`;
  }).join(', ');

  const choviarComboCard = savedChoviarCard
    ? {
        ...savedChoviarCard,
        name: savedChoviarCard.name || 'Choviar',
        description: (savedChoviarCard.description || '').trim() || autoChoviarDesc,
        price: Number(savedChoviarCard.price) > 0 ? Number(savedChoviarCard.price) : autoChoviarPrice,
        category: 'Choviar',
        available: metadata.choviarClosed !== 'Yes' && savedChoviarCard.available !== false
      }
    : { name: 'Choviar', description: autoChoviarDesc, price: autoChoviarPrice, category: 'Choviar', available: metadata.choviarClosed !== 'Yes' };

  const familyChoviarComboCard = savedFamilyChoviarCard
    ? {
        ...savedFamilyChoviarCard,
        name: 'Family Choviar',
        description: (savedFamilyChoviarCard.description || '').trim() || autoFamilyChoviarDesc,
        price: Number(savedFamilyChoviarCard.price) > 0 ? Number(savedFamilyChoviarCard.price) : autoFamilyChoviarPrice,
        category: 'Choviar',
        available: metadata.choviarClosed !== 'Yes' && savedFamilyChoviarCard.available !== false
      }
    : { name: 'Family Choviar', description: autoFamilyChoviarDesc, price: autoFamilyChoviarPrice, category: 'Choviar', available: metadata.choviarClosed !== 'Yes' };

  const choviarMenu = (baseChoviarMenu.length > 0 || savedChoviarCard || savedFamilyChoviarCard) ? [
    choviarComboCard,
    familyChoviarComboCard,
    ...baseChoviarMenu
  ] : [];

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const isCustomOrder = Object.values(cart).some(i => i.quantity > 0 && (i.category === 'Individual' || i.isCustom));

  return (
    <div className="min-h-screen bg-jts-lcream" style={{ paddingBottom: cartCount > 0 ? '96px' : '24px' }}>
      {/* ── Sticky Header ── */}
      <header className="sticky top-0 z-40 bg-white shadow-sm">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3">
          <JtsLogo className="w-12 h-12 flex-shrink-0" />
          <div className="flex-1 min-w-0 cursor-pointer" onClick={() => window.scrollTo(0,0)}>
            <div className="flex items-baseline gap-0.5 leading-none">
              <span className="text-jts-red font-bold text-2xl" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>J</span>
              <span className="text-gray-900 font-bold text-lg" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>AIN TIFFIN</span>
            </div>
            <div className="text-gray-800 font-semibold text-sm tracking-widest" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>
              SERVICE
            </div>
            <div className="text-xs text-jts-navy font-semibold tracking-wide">BY KEYUR SHAH</div>
          </div>
          <button 
            onClick={() => navigate('/my-orders')}
            className="flex flex-col items-center justify-center p-2 text-jts-navy hover:bg-gray-100 rounded-xl transition-colors"
          >
            <div className="w-8 h-8 bg-blue-50 rounded-full flex items-center justify-center mb-0.5">
              <span className="text-lg">👤</span>
            </div>
            <span className="text-[10px] font-bold tracking-wider">LOGIN</span>
          </button>
        </div>
      </header>

      {/* ── Outside Borivali Blocked Flashing Banner ── */}
      {outsideBlocked && (
        <div className="bg-red-600 text-white font-extrabold text-center py-3 px-4 shadow-md animate-pulse flex items-center justify-center gap-2 text-sm sm:text-base tracking-wide uppercase border-y-2 border-yellow-300">
          <span className="text-xl">⚠️</span>
          <span>Outside Borivali orders are closed because of Dabbawala Mama Holiday</span>
          <span className="text-xl">⚠️</span>
        </div>
      )}

      {/* ── Navy tagline banner ── */}
      <div className="bg-jts-navy">
        <p className="max-w-md mx-auto text-center text-white text-xs font-semibold py-2 px-4 tracking-wide uppercase">
          We make sure you eat healthy and stay healthy
        </p>
      </div>

      {/* ── Ordering-for banner ── */}
      <div className="bg-jts-gold">
        <div className="max-w-md mx-auto text-center py-2 px-4 flex flex-col items-center">
          <span className="text-jts-navy text-xs font-bold uppercase tracking-wide">
            🗓️ Ordering for: {targetDateLabel}
          </span>
        </div>
      </div>

      {/* ── Recurring Orders Banner ── */}
      <div className="bg-jts-navy px-4 py-3 cursor-pointer hover:bg-opacity-90 transition-colors" onClick={() => navigate('/recurring')}>
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-jts-gold rounded-full flex items-center justify-center text-xl shadow-inner">
              📅
            </div>
            <div>
              <p className="text-white font-bold text-sm tracking-wide">SUBSCRIBE & SAVE TIME</p>
              <p className="text-gray-300 text-[11px] mt-0.5">Place recurring orders for multiple days</p>
            </div>
          </div>
          <div className="text-jts-gold font-bold text-lg">›</div>
        </div>
      </div>

      {/* ── Payment Screenshot Reminder Row ── */}
      <div className="bg-blue-50 border-b border-blue-100 text-jts-navy text-center py-2 px-4">
        <p className="max-w-md mx-auto text-xs font-semibold">
          💳 Send payment screenshot if paying online
        </p>
      </div>

      {/* ── Custom Announcement Banner ── */}
      {(metadata?.announcement || '').trim() && (
        <div className="bg-amber-50 border-y border-amber-200 text-amber-950 text-center py-2.5 px-4 shadow-sm">
          <p className="max-w-md mx-auto text-xs sm:text-sm font-semibold leading-snug whitespace-pre-line">
            📢 {metadata.announcement.trim()}
          </p>
        </div>
      )}

      {/* ── Content ── */}
      <main className="max-w-md mx-auto px-4 py-5">
        {!isMenuLive ? (
          <div className="bg-white border-2 border-jts-gold rounded-xl p-6 shadow-md text-center my-10">
            <p className="text-4xl mb-3">🕒</p>
            <h2 className="text-xl font-bold text-jts-gold leading-snug" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>Menu for tomorrow will be updated between 6-8pm.</h2>
          </div>
        ) : status === 'CLOSED' ? (
          <div className="bg-white border-2 border-jts-red rounded-xl p-6 shadow-md text-center my-10">
            <p className="text-4xl mb-3">🕒</p>
            <h2 className="text-xl font-bold text-jts-red leading-snug" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>Menu for tomorrow will be updated between 6-8pm.</h2>
          </div>
        ) : null}

        {isMenuLive && status !== 'CLOSED' && loading && <LoadingSpinner message="Loading menu…" />}

        {isMenuLive && status !== 'CLOSED' && error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-jts-red">
            {error}
          </div>
        )}

        {isMenuLive && status !== 'CLOSED' && !loading && !error && menu.length === 0 && (
          <div className="text-center py-16 text-gray-500">
            <p className="text-5xl mb-3">🍱</p>
            <p className="font-semibold text-lg text-gray-700">Menu not set yet</p>
            <p className="text-sm mt-1">Tomorrow's menu hasn't been configured. Check back soon!</p>
          </div>
        )}

        {isMenuLive && status !== 'CLOSED' && !loading && !error && menu.length > 0 && (
          <div className="flex flex-col gap-6">
            {/* ── Quick Section Navigation (Lunch / Choviar) ── */}
            {lunchMenu.length > 0 && choviarMenu.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => scrollToSection('lunch-section')}
                  className="py-2.5 px-3 bg-white hover:bg-red-50 border border-gray-200 hover:border-jts-red rounded-xl shadow-sm flex items-center justify-center gap-1.5 text-xs font-extrabold text-jts-navy uppercase tracking-wide transition active:scale-95"
                >
                  <span>🍽️</span>
                  <span>Lunch Menu</span>
                  <span className="text-jts-red">↓</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('choviar-section')}
                  className="py-2.5 px-3 bg-jts-navy hover:opacity-95 border border-jts-navy rounded-xl shadow-sm flex items-center justify-center gap-1.5 text-xs font-extrabold text-white uppercase tracking-wide transition active:scale-95"
                >
                  <span>🌙</span>
                  <span>Jump to Choviar</span>
                  <span className="text-jts-gold">↓</span>
                </button>
              </div>
            )}
            
            {/* ── Lunch Section ── */}
            {lunchMenu.length > 0 && (
              <div id="lunch-section" className="flex flex-col gap-4 scroll-mt-24">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <h2 className="text-2xl font-bold text-gray-800 uppercase" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>Lunch</h2>
                    <div className="flex-1 border-b-2 border-gray-300"></div>
                  </div>
                  {metadata.lunchCutoff && metadata.lunchClosed !== 'Yes' && status !== 'LUNCH_CLOSED' && (
                    <CountdownBanner cutoffTime={lunchCutoffTime} targetDate={targetDate} />
                  )}
                </div>
                
                {metadata.lunchClosed === 'Yes' ? (
                  <div className="bg-red-50/70 rounded-2xl border border-red-200 p-5 flex flex-col items-center justify-center shadow-sm text-center">
                    <span className="text-2xl mb-1.5">🚫</span>
                    <p className="text-sm font-bold text-red-700">Lunch is closed for {targetDateLabel}</p>
                    <p className="text-[11px] text-gray-500 font-medium mt-0.5">We are not accepting lunch orders for this date. We apologize for the inconvenience.</p>
                  </div>
                ) : status === 'LUNCH_CLOSED' ? (
                  <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col items-center justify-center shadow-sm text-center">
                    <span className="text-2xl mb-1.5">🕒</span>
                    <p className="text-sm font-bold text-gray-800">Lunch order cutoff has passed for {targetDateLabel}</p>
                    <p className="text-[11px] text-gray-500 font-medium mt-0.5">Orders placed before cutoff will be delivered as scheduled.</p>
                  </div>
                ) : (
                  <>
                    {/* Metadata Banner */}
                    {metadata && (metadata.sabji || (metadata.sweetAvailable === 'Yes' && metadata.sweet) || metadata.dal || (metadata.farsanAvailable === 'Yes' && metadata.farsan) || metadata.rice || metadata.namkeenAvailable === 'Yes' || metadata.saladAvailable === 'Yes') && (
                      <div className="bg-white border-2 border-jts-gold rounded-xl p-3 shadow-sm relative overflow-hidden mb-6">
                        <div className="absolute top-0 right-0 bg-jts-gold text-jts-navy text-[10px] font-bold px-2 py-1 rounded-bl-lg">LUNCH MENU</div>
                        <div className="grid grid-cols-2 gap-y-2 gap-x-4 mt-1">
                          {metadata.breadType && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Bread</span><span className="text-sm font-semibold text-gray-800">{metadata.breadType}</span></div>}
                          {metadata.sabji && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Sabji</span><span className="text-sm font-semibold text-gray-800">{metadata.sabji}</span></div>}
                          {metadata.sweetAvailable === 'Yes' && metadata.sweet && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Sweet</span><span className="text-sm font-semibold text-gray-800">{metadata.sweet}</span></div>}
                          {metadata.dal && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Dal / Kadhi</span><span className="text-sm font-semibold text-gray-800">{metadata.dal}</span></div>}
                          {metadata.farsanAvailable === 'Yes' && metadata.farsan && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Farsan</span><span className="text-sm font-semibold text-gray-800">{metadata.farsan}</span></div>}
                          {metadata.rice && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Rice</span><span className="text-sm font-semibold text-gray-800">{metadata.rice}</span></div>}
                          {metadata.namkeenAvailable === 'Yes' && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Included</span><span className="text-sm font-semibold text-gray-800">Namkeen</span></div>}
                          {metadata.saladAvailable === 'Yes' && <div><span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">Included</span><span className="text-sm font-semibold text-gray-800">Salad</span></div>}
                        </div>
                      </div>
                    )}

                    {lunchMenu.map((item, idx) => (
                      <TiffinCard key={item.name} item={item} cart={cart} updateQuantity={updateQuantity} animDelay={idx * 70} />
                    ))}
                  </>
                )}
              </div>
            )}

            {/* ── Custom Order Section ── */}
            {status !== 'LUNCH_CLOSED' && metadata.lunchClosed !== 'Yes' && (
              <div className="flex flex-col gap-4 mt-2">
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-2xl font-bold text-gray-800 uppercase" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>Custom Order</h2>
                  <div className="flex-1 border-b-2 border-gray-300"></div>
                </div>
                <CustomOrderSection cart={cart} updateQuantity={updateQuantity} metadata={metadata} />
              </div>
            )}

            {/* ── Choviar Section ── */}
            {choviarMenu.length > 0 && (
              <div id="choviar-section" className="flex flex-col gap-4 mt-2 scroll-mt-24">
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <div className="flex items-center gap-2 flex-1">
                      <h2 className="text-2xl font-bold text-gray-800 uppercase" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>Choviar</h2>
                      <div className="flex-1 border-b-2 border-gray-300 mr-2"></div>
                    </div>
                  </div>
                  <div className="mb-4">
                    <div className="bg-gradient-to-r from-amber-100 to-yellow-50 border-l-4 border-amber-400 p-3 rounded-r shadow-sm">
                      <p className="text-amber-900 text-xs font-black uppercase tracking-wider flex items-center gap-2">
                        <span className="text-base">📍</span> Choviar delivery only in Borivali
                      </p>
                    </div>
                  </div>
                  {metadata.choviarCutoff && metadata.choviarClosed !== 'Yes' && status !== 'CHOVIAR_CLOSED' && (
                    <CountdownBanner cutoffTime={choviarCutoffTime} targetDate={targetDate} />
                  )}
                </div>
                {metadata.choviarClosed === 'Yes' ? (
                  <div className="bg-red-50/70 rounded-2xl border border-red-200 p-5 flex flex-col items-center justify-center shadow-sm text-center">
                    <span className="text-2xl mb-1.5">🚫</span>
                    <p className="text-sm font-bold text-red-700">Choviar is closed for {targetDateLabel}</p>
                    <p className="text-[11px] text-gray-500 font-medium mt-0.5">We are not accepting Choviar orders for this date. We apologize for the inconvenience.</p>
                  </div>
                ) : status === 'CHOVIAR_CLOSED' ? (
                  <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col items-center justify-center shadow-sm text-center">
                    <span className="text-2xl mb-1.5">🕒</span>
                    <p className="text-sm font-bold text-gray-800">Choviar order cutoff has passed for {targetDateLabel}</p>
                    <p className="text-[11px] text-gray-500 font-medium mt-0.5">Orders placed before cutoff will be delivered as scheduled.</p>
                  </div>
                ) : (
                  <>
                {/* Choviar Menu Summary Card (Matching Lunch Menu Card) */}
                {baseChoviarMenu.length > 0 && (
                  <div className="bg-white border-2 border-jts-gold rounded-xl p-3 shadow-sm relative overflow-hidden mb-2">
                    <div className="absolute top-0 right-0 bg-jts-gold text-jts-navy text-[10px] font-bold px-2 py-1 rounded-bl-lg">CHOVIAR MENU</div>
                    <div className="grid grid-cols-2 gap-y-2 gap-x-4 mt-1 pr-2">
                      {baseChoviarMenu.map((item, idx) => (
                        <div key={item.name || idx}>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wide block">
                            Item {idx + 1}
                          </span>
                          <span className="text-sm font-semibold text-gray-800">
                            {item.name}
                            {item.qty && Number(item.qty) > 0 ? ` (${item.qty})` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {choviarMenu.filter(item => ['Choviar Special', 'Choviar', 'Full Choviar', 'Family Choviar'].includes(item.name)).map((item, idx) => (
                  <TiffinCard key={item.name} item={item} cart={cart} updateQuantity={updateQuantity} animDelay={idx * 70} />
                ))}

                {/* ── Custom Choviar ── */}
                <div className="flex items-center gap-2 mb-1 mt-2">
                  <h2 className="text-2xl font-bold text-gray-800 uppercase" style={{ fontFamily: "'Oswald', Impact, sans-serif" }}>Custom Choviar</h2>
                  <div className="flex-1 border-b-2 border-gray-300"></div>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mt-1 px-4 py-1 flex flex-col">
                  <TheplaItem metadata={metadata} cart={cart} updateQuantity={updateQuantity} category="Choviar" name="Thepla (Choviar)" title="Thepla" />
                  {choviarMenu.filter(item => !['Choviar Special', 'Choviar', 'Full Choviar', 'Family Choviar', 'Thepla'].includes(item.name)).map((item, idx) => {
                    if (item.qty && Number(item.qty) > 1) {
                      return (
                        <React.Fragment key={item.name}>
                          <StepperItem title={`${item.name} (Single)`} name={`${item.name} (Single)`} price={Number(item.price)} description={`1 pc${item.description ? ` (${item.description})` : ''}`} qty={1} cart={cart} updateQuantity={updateQuantity} category="Choviar" isCustom={true} />
                          <StepperItem title={`${item.name} (Full Plate)`} name={`${item.name} (Full Plate)`} price={Number(item.price) * Number(item.qty)} description={`${item.qty} pcs${item.description ? ` (${item.description})` : ''}`} qty={item.qty} cart={cart} updateQuantity={updateQuantity} category="Choviar" isCustom={true} />
                        </React.Fragment>
                      );
                    }
                    return <StepperItem key={item.name} title={item.name} name={item.name} price={item.price} description={item.description} qty={item.qty} cart={cart} updateQuantity={updateQuantity} category="Choviar" isCustom={true} />;
                  })}
                </div>
                </>
                )}
              </div>
            )}

          </div>
        )}

        {/* ── Order Snacks CTA Button ── */}
        {!loading && !error && (
          <div className="mt-7">
            <a
              href="https://jts-ordering-app-872367953081.asia-south1.run.app"
              target="_blank"
              rel="noopener noreferrer"
              className="group relative flex items-center justify-center gap-2.5 w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-jts-red to-jts-crimson text-white font-extrabold text-base tracking-wide shadow-lg border-2 border-jts-gold hover:brightness-110 active:scale-95 transition-all"
            >
              <span className="animate-bounce text-xl">🥨</span>
              <span className="uppercase drop-shadow-sm">Order Snacks from JTS</span>
              <span className="text-lg font-black text-jts-gold group-hover:translate-x-1 transition-transform">→</span>
            </a>
          </div>
        )}

        {/* ── Contact footer ── */}
        {status !== 'CLOSED' && !loading && !error && menu.length > 0 && (
          <div className="mt-8 bg-jts-navy rounded-2xl p-4 text-center">
            <p className="text-white font-bold text-base" style={{ fontFamily: "'Oswald', sans-serif" }}>Keyur Shah</p>
            <a href="tel:+918779084488" className="text-jts-gold font-semibold text-lg tracking-wide hover:underline mb-1 inline-block">📞 87790 84488</a>
            <p className="text-jts-gold text-xs font-medium">₹40 extra per Lunch tiffin for delivery outside Borivali</p>
            <p className="text-jts-gold text-xs font-medium mt-0.5">Choviar delivery available only in Borivali.</p>
            <p className="text-jts-gold text-xs font-medium mt-0.5">Lunch delivery between Goregaon to Churchgate will be done between 12 - 1.30pm</p>
            
            <div className="mt-4 pt-3 border-t border-blue-900/50 text-gray-300 text-xs flex flex-col gap-1.5 font-medium">
              <p>📞 Calling time: 10 AM – 10 PM</p>
              <p>❗ Kindly avoid repeated calls – will call back!</p>
              <p>✉️ Message if urgent</p>
            </div>
          </div>
        )}
      </main>

      {status !== 'CLOSED' && (
        <CartBar
          cartCount={cartCount}
          cartSubtotal={cartSubtotal}
          isCustomOrder={isCustomOrder}
          onViewOrder={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); navigate('/checkout'); }}
        />
      )}
    </div>
  );
}
