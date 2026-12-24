import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { isValidIndianMobile, isValidIndianPincode } from '../lib/format';
import { INDIAN_STATES_AND_UTS } from '../types';

export function AccountPage() {
  const {
    customerAccount,
    googleUser,
    savedAddresses,
    allMyOrders,
    saveAddress,
    deleteAddress,
    logoutCustomer,
    changeCustomerPassword,
    linkGoogleAccount,
    unlinkGoogleAccount,
  } = useStore();

  const [showAddForm, setShowAddForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [houseFlat, setHouseFlat] = useState('');
  const [areaStreet, setAreaStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [addrError, setAddrError] = useState<string | null>(null);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSaveAddress = async (e: FormEvent) => {
    e.preventDefault();
    setAddrError(null);

    if (!isValidIndianMobile(mobile)) {
      setAddrError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!isValidIndianPincode(pincode)) {
      setAddrError('Enter a valid 6-digit Indian PIN code.');
      return;
    }

    await saveAddress({
      fullName: fullName.trim(),
      mobile: mobile.trim(),
      email: email.trim(),
      houseFlat: houseFlat.trim(),
      areaStreet: areaStreet.trim(),
      city: city.trim(),
      state: stateName,
      pincode: pincode.trim(),
    });

    setFullName('');
    setMobile('');
    setEmail('');
    setHouseFlat('');
    setAreaStreet('');
    setCity('');
    setPincode('');
    setShowAddForm(false);
  };

  const handleGoogleLink = async () => {
    setLinkingGoogle(true);
    try {
      await linkGoogleAccount();
    } catch {
      // Handled inside linkGoogleAccount
    } finally {
      setLinkingGoogle(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      {/* Header & Session Summary */}
      <div className="border-b border-slate-200 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#14365D] mb-1">Customer Space</p>
          <h1 className="font-display text-3xl font-semibold text-slate-900">My Account</h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage saved Indian delivery addresses and view your orders with or without signing in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/orders"
            className="px-4 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
          >
            My Orders ({allMyOrders.length})
          </Link>
          <Link
            to="/wishlist"
            className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors"
          >
            Wishlist
          </Link>
        </div>
      </div>

      {/* Email Account Card */}
      <div className="bg-[#F7F8FA] border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {customerAccount ? (
            <>
              <div>
                <p className="text-xs text-slate-500">Signed in with Email &amp; Password</p>
                <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                  {customerAccount.fullName}
                </h2>
                <p className="text-xs text-slate-600 tabular-nums">
                  {customerAccount.email} · +91 {customerAccount.mobile}
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowPwdForm((v) => !v);
                    setPwdMsg(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-[#14365D] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  {showPwdForm ? 'Close' : 'Change Password'}
                </button>
                <button
                  type="button"
                  onClick={logoutCustomer}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Sign Out
                </button>
              </div>
            </>
          ) : (
          <>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Guest Session Active</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                You can save addresses and place orders immediately, or sign in with your email &amp; password.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                to="/login"
                className="px-4 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                Register
              </Link>
            </div>
          </>
        )}
        </div>

        {customerAccount && showPwdForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPwdMsg(null);
              try {
                await changeCustomerPassword(currPwd, newPwd);
                setCurrPwd('');
                setNewPwd('');
                setPwdMsg({ ok: true, text: 'Password updated successfully.' });
              } catch (err) {
                setPwdMsg({
                  ok: false,
                  text: err instanceof Error ? err.message : 'Unable to update password.',
                });
              }
            }}
            className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currPwd}
                onChange={(e) => setCurrPwd(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg"
            >
              Update Password
            </button>
            {pwdMsg && (
              <p className={`sm:col-span-3 text-xs ${pwdMsg.ok ? 'text-emerald-700' : 'text-red-600'}`}>
                {pwdMsg.text}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Saved Delivery Addresses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Saved Indian Delivery Addresses
          </h2>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showAddForm ? 'Cancel' : 'Add Address'}</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleSaveAddress}
            className="border border-slate-200 rounded-xl p-6 bg-white space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name *"
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
              />
              <input
                type="tel"
                required
                maxLength={10}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                placeholder="10-Digit Mobile *"
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#14365D]"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
              />
              <input
                type="text"
                required
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                placeholder="6-Digit PIN Code *"
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#14365D]"
              />
              <input
                type="text"
                required
                value={houseFlat}
                onChange={(e) => setHouseFlat(e.target.value)}
                placeholder="House / Flat / Building *"
                className="sm:col-span-2 border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
              />
              <input
                type="text"
                required
                value={areaStreet}
                onChange={(e) => setAreaStreet(e.target.value)}
                placeholder="Area / Street / Landmark *"
                className="sm:col-span-2 border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
              />
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City *"
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
              />
              <select
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-[#14365D]"
              >
                {INDIAN_STATES_AND_UTS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            {addrError && <p className="text-xs text-red-600">{addrError}</p>}
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
            >
              Save Address
            </button>
          </form>
        )}

        {savedAddresses.length === 0 ? (
          <div className="border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No saved delivery addresses yet. Add one above or during checkout.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {savedAddresses.map((addr, idx) => (
              <div
                key={addr.id || idx}
                className="border border-slate-200 rounded-xl p-5 bg-white flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#14365D]" />
                    <span className="text-sm font-semibold text-slate-900">{addr.fullName}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {addr.houseFlat}, {addr.areaStreet}, {addr.city}, {addr.state} - {addr.pincode}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">+91 {addr.mobile}</p>
                </div>
                {addr.id && (
                  <button
                    type="button"
                    onClick={() => void deleteAddress(addr.id!)}
                    aria-label="Delete address"
                    className="p-2 text-slate-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Strictly Optional Google Account Sync Card */}
      <section className="border border-slate-200 rounded-xl p-6 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Google Account (Optional)</h2>
            <p className="text-xs text-slate-600 mt-1 max-w-xl">
              {googleUser
                ? `Connected as ${googleUser.displayName || googleUser.email}. Your saved addresses and orders sync across devices.`
                : 'Optional: link a Google account if you would like to sync your saved delivery addresses and order history across devices. Not required for shopping or checkout.'}
            </p>
          </div>

          {googleUser ? (
            <button
              type="button"
              onClick={() => void unlinkGoogleAccount()}
              className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors shrink-0"
            >
              Disconnect Google
            </button>
          ) : (
            <button
              type="button"
              disabled={linkingGoogle}
              onClick={() => void handleGoogleLink()}
              className="px-4 py-2 text-xs font-medium text-[#14365D] border border-[#14365D] hover:bg-[#F7F8FA] rounded-lg transition-colors shrink-0"
            >
              {linkingGoogle ? 'Connecting...' : 'Add Google Account'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
